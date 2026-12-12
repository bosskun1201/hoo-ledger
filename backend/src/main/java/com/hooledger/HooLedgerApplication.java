package com.hooledger;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.context.annotation.Bean;
import java.time.Clock;
import java.time.ZoneId;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class HooLedgerApplication {
    public static void main(String[] args) {
        SpringApplication.run(HooLedgerApplication.class, args);
    }

    @Bean
    Clock ledgerClock() {
        return Clock.system(ZoneId.of("Asia/Seoul"));
    }
}
