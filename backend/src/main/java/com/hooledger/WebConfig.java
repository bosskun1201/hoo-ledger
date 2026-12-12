package com.hooledger;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.List;
import java.util.UUID;

@Configuration
class WebConfig {
    @Bean
    PasswordEncoder passwords() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    SecurityFilterChain sessionSecurity(HttpSecurity http, @Value("${hoo.web-origin}") String webOrigin)
            throws Exception {
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(webOrigin));
        cors.setAllowCredentials(true);
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH"));
        cors.setAllowedHeaders(List.of("Content-Type", "X-CSRF-TOKEN"));
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);

        // Keep Spring Security's session CSRF protection, including registration and login.
        return http.cors(c -> c.configurationSource(source))
                .logout(logout -> logout.disable())
                .requestCache(cache -> cache.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint((req, res, ex) -> res.setStatus(401)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/session", "/api/register", "/api/login").permitAll()
                        .requestMatchers("/api/**").access((authentication, context) -> {
                            var session = context.getRequest().getSession(false);
                            return new AuthorizationDecision(session != null && session.getAttribute("owner") instanceof UUID);
                        })
                        .anyRequest().permitAll())
                .build();
    }
}
