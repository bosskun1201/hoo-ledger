package com.hooledger.identity.internal;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.Optional;
import java.util.UUID;

@Repository
public class UserAccountRepository {
    private final JdbcTemplate jdbc;

    public UserAccountRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean insert(UserAccount user) {
        return jdbc.update("""
                INSERT INTO user_accounts(id, email, password_hash) VALUES (?, ?, ?)
                ON CONFLICT (email) DO NOTHING
                """, user.id(), user.email(), user.passwordHash()) == 1;
    }

    public Optional<UserAccount> byEmail(String email) {
        return jdbc.query("SELECT id, email, password_hash FROM user_accounts WHERE email = ?",
                (rs, row) -> new UserAccount(rs.getObject("id", UUID.class),
                        rs.getString("email"), rs.getString("password_hash")), email).stream().findFirst();
    }
}
