package com.hooledger.tagging.internal;

import java.util.List;
import java.util.UUID;

public interface TagRepository {
    void lockTree(UUID owner);
    List<Tag> findAll(UUID owner);
    void insert(Tag tag);
    void update(Tag tag);
    void delete(UUID owner, UUID id);
}
