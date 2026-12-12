package com.hooledger.identity;

import com.hooledger.identity.internal.UserAccount;
import com.hooledger.identity.internal.UserAccountRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class IdentityService {
    public record Member(UUID id, String email) {}
    public interface Session {
        void signIn(Member member);
        void invalidate();
    }

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private final UserAccountRepository users;
    private final PasswordEncoder passwords;
    private final String dummyHash;

    public IdentityService(UserAccountRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    public void register(String email, String password, Session session) {
        var account = new UserAccount(UUID.randomUUID(), normalize(email), passwords.encode(check(password)));
        if (!users.insert(account)) throw new IllegalArgumentException("이미 가입된 이메일입니다.");
        session.signIn(new Member(account.id(), account.email()));
    }

    public void login(String email, String password, Session session) {
        var found = users.byEmail(normalize(email));
        boolean matches = passwords.matches(check(password), found.map(UserAccount::passwordHash).orElse(dummyHash));
        if (!matches || found.isEmpty()) throw new IllegalArgumentException("이메일 또는 비밀번호를 확인해 주세요.");
        var account = found.get();
        session.signIn(new Member(account.id(), account.email()));
    }

    public void logout(Session session) {
        session.invalidate();
    }

    private String normalize(String email) {
        String value = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        if (value.length() > 254 || !EMAIL.matcher(value).matches()) {
            throw new IllegalArgumentException("이메일 형식이 올바르지 않습니다.");
        }
        return value;
    }

    private String check(String password) {
        if (password == null || password.isBlank() || password.length() < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("비밀번호는 8자 이상, UTF-8 기준 72바이트 이하로 입력하세요.");
        }
        return password;
    }
}
