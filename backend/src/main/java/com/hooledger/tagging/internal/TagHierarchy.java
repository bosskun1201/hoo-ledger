package com.hooledger.tagging.internal;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

/** A snapshot of one owner's tags. Both traversals work even for deep trees. */
public class TagHierarchy {
    private final Map<UUID, Tag> tags = new HashMap<>();

    public TagHierarchy(List<Tag> owned) {
        owned.forEach(tag -> tags.put(tag.id(), tag));
    }

    public Tag get(UUID id) {
        Tag tag = tags.get(id);
        if (tag == null) {
            throw new NoSuchElementException("태그를 찾을 수 없습니다.");
        }
        return tag;
    }

    public void checkParent(Tag candidate) {
        Set<UUID> visited = new HashSet<>();
        visited.add(candidate.id());
        UUID parent = candidate.parentId();
        while (parent != null) {
            if (!visited.add(parent)) {
                throw new IllegalArgumentException("하위 태그를 상위 태그로 지정할 수 없습니다.");
            }
            Tag ancestor = tags.get(parent);
            if (ancestor == null || !ancestor.ownerId().equals(candidate.ownerId())) {
                throw new IllegalArgumentException("상위 태그를 확인하세요.");
            }
            if (!candidate.type().equals(ancestor.type())) {
                throw new IllegalArgumentException("같은 유형의 상위 태그를 선택하세요.");
            }
            parent = ancestor.parentId();
        }
    }

    public void checkDeletion(UUID id) {
        get(id);
        if (tags.values().stream().anyMatch(tag -> id.equals(tag.parentId()))) {
            throw new IllegalArgumentException("하위 태그를 먼저 이동하거나 삭제하세요.");
        }
    }

    public void verifyLinks(List<UUID> ids, String transactionType) {
        verifyTags(ids);
        if (ids.stream().anyMatch(id -> !tags.get(id).type().equals(transactionType))) {
            throw new IllegalArgumentException("거래와 같은 유형의 태그를 선택하세요.");
        }
    }

    // Filters may combine both branches, but an individual transaction cannot.
    private void verifyTags(List<UUID> ids) {
        if (!tags.keySet().containsAll(ids)) {
            throw new IllegalArgumentException("선택한 태그를 확인하세요.");
        }
        if (new HashSet<>(ids).size() != ids.size()) {
            throw new IllegalArgumentException("같은 태그를 여러 번 연결할 수 없습니다.");
        }
    }

    public Set<UUID> expand(List<UUID> ids) {
        verifyTags(ids);
        Map<UUID, List<UUID>> children = new HashMap<>();
        for (Tag tag : tags.values()) {
            children.computeIfAbsent(tag.parentId(), ignored -> new ArrayList<>()).add(tag.id());
        }
        Set<UUID> result = new HashSet<>();
        var pending = new ArrayDeque<>(ids);
        while (!pending.isEmpty()) {
            UUID id = pending.removeFirst();
            if (result.add(id)) {
                pending.addAll(children.getOrDefault(id, List.of()));
            }
        }
        return result;
    }
}
