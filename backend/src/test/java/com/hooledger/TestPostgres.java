package com.hooledger;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.springframework.boot.test.util.TestPropertyValues;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import java.io.IOException;
import java.io.UncheckedIOException;

/** One temporary real PostgreSQL cluster per test JVM, separate from the user's database. */
public class TestPostgres implements ApplicationContextInitializer<ConfigurableApplicationContext> {
    private static final EmbeddedPostgres DB = start();

    private static EmbeddedPostgres start() {
        try {
            return EmbeddedPostgres.builder().setServerConfig("listen_addresses", "127.0.0.1").start();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public void initialize(ConfigurableApplicationContext context) {
        TestPropertyValues.of(
                "spring.datasource.url=jdbc:postgresql://127.0.0.1:" + DB.getPort() + "/postgres",
                "spring.datasource.username=postgres",
                "spring.datasource.password="
        ).applyTo(context);
    }
}
