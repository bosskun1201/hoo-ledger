package com.hooledger.tagging;

import com.hooledger.tagging.internal.Tag;
import com.hooledger.tagging.internal.TagHierarchy;
import com.hooledger.tagging.internal.TagRepository;
import com.hooledger.tagging.internal.TagSuggestionStrategy;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TaggingService {
    public record Command(String name, String color, UUID parentId, String type) {
        public Command(String name, String color, UUID parentId) {
            this(name, color, parentId, null);
        }
    }
    public record View(UUID id, String name, String color, UUID parentId, String type) {
        static View of(Tag tag) {
            return new View(tag.id(), tag.name(), tag.color(), tag.parentId(), tag.type());
        }
    }

    private final TagRepository tags;
    private final TagSuggestionStrategy strategy;

    public TaggingService(TagRepository tags, TagSuggestionStrategy strategy) {
        this.tags = tags;
        this.strategy = strategy;
    }

    public List<View> list(UUID owner) {
        return tags.findAll(owner).stream().map(View::of).toList();
    }

    // FR-03 / NFR-03. Lock before reading so concurrent A → B and B → A cannot both succeed.
    private TagHierarchy lockAndRead(UUID owner) {
        tags.lockTree(owner);
        return new TagHierarchy(tags.findAll(owner));
    }

    @Transactional
    public View createTag(UUID owner, Command command) {
        var tag = new Tag(UUID.randomUUID(), owner, command.name(),
                command.color() == null ? "#277C67" : command.color(), command.parentId(),
                command.type() == null ? "EXPENSE" : command.type());
        lockAndRead(owner).checkParent(tag);
        tags.insert(tag);
        return View.of(tag);
    }

    @Transactional
    public View update(UUID owner, UUID id, Command command) {
        TagHierarchy tree = lockAndRead(owner);
        Tag original = tree.get(id);
        if (command.type() != null && !original.type().equals(command.type())) {
            throw new IllegalArgumentException("태그의 수입·지출 유형은 변경할 수 없습니다.");
        }
        Tag changed = original.rename(command.name(), command.color() == null ? original.color() : command.color())
                .reparent(command.parentId());
        tree.checkParent(changed);
        tags.update(changed);
        return View.of(changed);
    }

    @Transactional
    public void deleteTag(UUID owner, UUID id) {
        lockAndRead(owner).checkDeletion(id);
        tags.delete(owner, id);
    }

    /** Ledger calls this before writing transaction-tag links. */
    public void verifyTags(UUID owner, List<UUID> tagIds, String transactionType) {
        if (!tagIds.isEmpty()) {
            new TagHierarchy(tags.findAll(owner)).verifyLinks(tagIds, transactionType);
        }
    }

    /** Ledger uses the union of the selected branches in its queries. */
    public Set<UUID> expand(UUID owner, List<UUID> tagIds) {
        if (tagIds.isEmpty()) {
            return Set.of();
        }
        return new TagHierarchy(tags.findAll(owner)).expand(tagIds);
    }

    public List<Suggestion> suggest(UUID owner, String merchant, String type) {
        Tag.requireType(type);
        if (merchant.isBlank()) return List.of();
        var candidates = tags.findAll(owner).stream().filter(tag -> tag.type().equals(type)).toList();
        return strategy.suggest(merchant, candidates);
    }
}
