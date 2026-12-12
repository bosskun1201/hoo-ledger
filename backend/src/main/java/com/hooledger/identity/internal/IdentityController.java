package com.hooledger.identity.internal;

import com.hooledger.identity.IdentityService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class IdentityController {
    private final IdentityService identity;

    IdentityController(IdentityService identity) {
        this.identity = identity;
    }

    record Credentials(String email, String password) {
        @Override public String toString() { return "Credentials[redacted]"; }
    }
    record Status(String email, String csrf) {}

    @GetMapping("/session")
    Status session(@SessionAttribute(value = "email", required = false) String email, CsrfToken token) {
        return new Status(email, token.getToken());
    }

    @PostMapping("/register")
    void register(@RequestBody Credentials credentials, HttpServletRequest request) {
        identity.register(credentials.email(), credentials.password(), new WebSession(request));
    }

    @PostMapping("/login")
    void login(@RequestBody Credentials credentials, HttpServletRequest request) {
        identity.login(credentials.email(), credentials.password(), new WebSession(request));
    }

    @PostMapping("/logout")
    void logout(HttpServletRequest request) {
        identity.logout(new WebSession(request));
    }

    // Replace the pre-login session and its CSRF secret. The client fetches a fresh token afterwards.
    private record WebSession(HttpServletRequest request) implements IdentityService.Session {
        public void signIn(IdentityService.Member member) {
            invalidate();
            var session = request.getSession(true);
            session.setAttribute("owner", member.id());
            session.setAttribute("email", member.email());
        }

        public void invalidate() {
            var session = request.getSession(false);
            if (session != null) session.invalidate();
        }
    }
}
