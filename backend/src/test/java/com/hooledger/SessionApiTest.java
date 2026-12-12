package com.hooledger;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SessionApiTest {
    private static final String PASSWORD = "test-only-passphrase";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    private record Browser(MockHttpSession session, String csrf) {
        MockHttpServletRequestBuilder send(MockHttpServletRequestBuilder request) {
            return request.session(session).header("X-CSRF-TOKEN", csrf).contentType(APPLICATION_JSON);
        }
    }

    private String field(MvcResult result, String name) throws Exception {
        return json.readTree(result.getResponse().getContentAsByteArray()).required(name).asText();
    }

    // Follow the SPA's actual handshake, including session replacement and fresh CSRF token.
    private Browser signIn(String endpoint, String email) throws Exception {
        var initial = mvc.perform(get("/api/session")).andExpect(status().isOk()).andReturn();
        var anonymous = new Browser((MockHttpSession) initial.getRequest().getSession(false), field(initial, "csrf"));
        var credentials = json.writeValueAsBytes(Map.of("email", email, "password", PASSWORD));
        var response = mvc.perform(anonymous.send(post(endpoint)).content(credentials))
                .andExpect(status().isOk()).andReturn();
        var session = (MockHttpSession) response.getRequest().getSession(false);
        assertThat(anonymous.session().isInvalid()).isTrue();
        var signedIn = mvc.perform(get("/api/session").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.passwordHash").doesNotExist()).andReturn();
        return new Browser(session, field(signedIn, "csrf"));
    }

    @Test
    void onlyAnAuthenticatedSessionWithItsOwnCsrfTokenCanWrite() throws Exception {
        mvc.perform(get("/api/transactions")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/register")).andExpect(status().isForbidden());
        String email = UUID.randomUUID() + "@example.com";
        Browser first = signIn("/api/register", email);
        String hash = jdbc.queryForObject("select password_hash from user_accounts where email = ?", String.class, email);
        assertThat(hash).startsWith("$2").doesNotContain(PASSWORD);

        mvc.perform(first.send(post("/api/logout"))).andExpect(status().isOk());
        assertThat(first.session().isInvalid()).isTrue();
        Browser next = signIn("/api/login", email);
        mvc.perform(post("/api/logout").session(next.session()).header("X-CSRF-TOKEN", first.csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(next.send(get("/api/transactions"))).andExpect(status().isOk());
        mvc.perform(next.send(post("/api/logout"))).andExpect(status().isOk());
        assertThat(next.session().isInvalid()).isTrue();
    }

    private String create(Browser user, String path, Map<String, ?> body) throws Exception {
        var result = mvc.perform(user.send(post(path)).content(json.writeValueAsBytes(body)))
                .andExpect(status().isCreated()).andReturn();
        return field(result, "id");
    }

    @Test
    void knowingAnotherAccountsIdsCannotGrantReadWriteLinkOrExportAccess() throws Exception {
        Browser a = signIn("/api/register", UUID.randomUUID() + "@example.com");
        Browser b = signIn("/api/register", UUID.randomUUID() + "@example.com");
        String tag = create(a, "/api/tags", Map.of("name", "구독"));
        String plan = create(a, "/api/recurring", Map.of(
                "name", "음악", "cycle", "MONTHLY", "amount", 10000, "startDate", "2024-01-31"));
        var expense = Map.of("type", "EXPENSE", "amount", 10000, "occurredOn", "2024-01-31",
                "merchant", "PrivateMusic", "recurringPaymentId", plan);
        String txn = create(a, "/api/transactions", expense);
        String path = "/api/transactions/" + txn;

        mvc.perform(b.send(get(path))).andExpect(status().isNotFound());
        mvc.perform(b.send(put(path)).content(json.writeValueAsBytes(expense))).andExpect(status().isNotFound());
        mvc.perform(b.send(delete(path))).andExpect(status().isNotFound());
        mvc.perform(b.send(delete("/api/tags/" + tag))).andExpect(status().isNotFound());
        mvc.perform(b.send(patch("/api/recurring/" + plan + "/pause"))).andExpect(status().isNotFound());
        mvc.perform(b.send(post("/api/transactions")).content(json.writeValueAsBytes(Map.of(
                "type", "EXPENSE", "amount", 10000, "occurredOn", "2024-01-31",
                "merchant", "PrivateMusic", "tagIds", List.of(tag))))).andExpect(status().isBadRequest());

        // The composite FK is the final guard against linking another account's schedule.
        mvc.perform(b.send(post("/api/transactions")).content(json.writeValueAsBytes(expense)))
                .andExpect(status().isConflict());
        mvc.perform(b.send(get("/api/transactions"))).andExpect(jsonPath("$.total").value(0));
        assertThat(export(a)).contains("PrivateMusic");
        assertThat(export(b)).contains("merchant").doesNotContain("PrivateMusic");
    }

    private String export(Browser user) throws Exception {
        return mvc.perform(user.send(get("/api/csv/export"))).andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("text/csv")).andReturn().getResponse().getContentAsString();
    }
}
