package com.hooledger.tagging.internal;

import java.util.UUID;

/** FR-03. A tag guards its own attributes. TagHierarchy checks the whole ancestor path. */
public record Tag(UUID id, UUID ownerId, String name, String color, UUID parentId, String type) {
    public Tag {
        requireType(type);
        if (name == null || name.isBlank() || name.strip().length() > 40) {
            throw new IllegalArgumentException("태그 이름은 1~40자로 입력하세요.");
        }
        name = name.strip();
        if (color == null || !color.matches("#[a-fA-F0-9]{6}")) {
            throw new IllegalArgumentException("태그 색상은 #과 여섯 자리 색상 코드로 입력하세요.");
        }
        if (id.equals(parentId)) {
            throw new IllegalArgumentException("자기 자신을 상위 태그로 지정할 수 없습니다.");
        }
    }

    public static void requireType(String type) {
        if (!"EXPENSE".equals(type) && !"INCOME".equals(type)) {
            throw new IllegalArgumentException("태그 유형은 수입 또는 지출이어야 합니다.");
        }
    }

    public Tag rename(String newName, String newColor) {
        return new Tag(id, ownerId, newName, newColor, parentId, type);
    }

    public Tag reparent(UUID newParent) {
        return new Tag(id, ownerId, name, color, newParent, type);
    }
}
