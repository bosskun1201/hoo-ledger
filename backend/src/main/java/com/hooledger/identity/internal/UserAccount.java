package com.hooledger.identity.internal;

import java.util.UUID;

public record UserAccount(UUID id, String email, String passwordHash) {
    @Override
    public String toString() {
        return "UserAccount[" + id + "]";
    }
}
