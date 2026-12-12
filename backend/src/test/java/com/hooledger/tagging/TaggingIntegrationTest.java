package com.hooledger.tagging;

import com.hooledger.tagging.TaggingService.Command;
import com.hooledger.tagging.internal.TagRepository;
import com.hooledger.tagging.internal.TagSuggestionStrategy;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
class TaggingIntegrationTest {
    @Autowired TaggingService service;
    @Autowired TagRepository repository;
    @Autowired JdbcTemplate jdbc;

    private UUID account() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into user_accounts(id, email, password_hash) values (?, ?, ?)",
                id, id + "@example.com", "test");
        return id;
    }

    private UUID create(UUID owner, String name, UUID parent) {
        return service.createTag(owner, new Command(name, null, parent)).id();
    }

    @Test
    @Transactional
    void rejectsDeepCyclesAndDuplicateLinksAndRequiresMovingChildrenBeforeDeleting() {
        UUID owner = account();
        UUID root = create(owner, "생활", null);
        UUID middle = create(owner, "식비", root);
        UUID leaf = create(owner, "카페", middle);

        assertThat(service.expand(owner, List.of(root, leaf))).containsExactlyInAnyOrder(root, middle, leaf);
        assertThatIllegalArgumentException().isThrownBy(() -> service.verifyTags(owner, List.of(leaf, leaf)));
        assertThatIllegalArgumentException().isThrownBy(() -> service.update(owner, root, new Command("생활", null, leaf)));
        assertThatIllegalArgumentException().isThrownBy(() -> service.update(owner, leaf, new Command("카페", null, leaf)));
        assertThatIllegalArgumentException().isThrownBy(() -> service.deleteTag(owner, middle));

        service.update(owner, leaf, new Command("디저트", "#345abc", root));
        service.deleteTag(owner, middle);
        assertThat(service.expand(owner, List.of(root))).containsExactlyInAnyOrder(root, leaf);
        assertThat(service.list(owner)).contains(new TaggingService.View(leaf, "디저트", "#345abc", root));
    }

    @Test
    @Transactional
    void ownerScopeIsAppliedToLookupsWritesAndRecommendations() {
        UUID owner = account();
        UUID other = account();
        UUID mine = create(owner, "카페", null);
        UUID theirs = create(other, "카페", null);
        assertThat(service.suggest(owner, "스타벅스 정릉점")).singleElement().satisfies(suggestion -> {
            assertThat(suggestion.tagId()).isEqualTo(mine);
            assertThat(suggestion.reason()).contains("스타벅스");
        });
        assertThatIllegalArgumentException().isThrownBy(() -> service.verifyTags(owner, List.of(theirs)));
        assertThatIllegalArgumentException().isThrownBy(() -> service.expand(owner, List.of(theirs)));
        assertThatIllegalArgumentException().isThrownBy(() -> create(owner, "생활", theirs));
        assertThatThrownBy(() -> service.update(owner, theirs, new Command("변경", null, null)))
                .isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> service.deleteTag(owner, theirs)).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    @Transactional
    void replaceKeywordStrategyWithoutChangingLedger() {
        UUID owner = account();
        UUID tag = create(owner, "학교", null);
        assertThat(service.suggest(owner, "학교")).isEmpty();

        TagSuggestionStrategy exactMatch = (merchant, candidates) -> candidates.stream()
                .filter(candidate -> merchant.equals(candidate.name()))
                .map(candidate -> new Suggestion(candidate.id(), "태그 이름과 일치"))
                .toList();
        var alternate = new TaggingService(repository, exactMatch);
        assertThat(alternate.suggest(owner, "학교")).containsExactly(new Suggestion(tag, "태그 이름과 일치"));
    }

    @Test
    void concurrentOppositeMovesLeaveOnlyOneParentLink() throws Exception {
        // Independent transactions need committed setup data, so this test cleans up explicitly.
        UUID owner = account();
        try (var workers = Executors.newFixedThreadPool(2)) {
            UUID a = create(owner, "A", null);
            UUID b = create(owner, "B", null);
            var start = new CyclicBarrier(2);
            var first = workers.submit(() -> move(start, owner, a, "A", b));
            var second = workers.submit(() -> move(start, owner, b, "B", a));

            assertThat(first.get(15, TimeUnit.SECONDS)).isNotEqualTo(second.get(15, TimeUnit.SECONDS));
            assertThat(service.list(owner)).filteredOn(tag -> tag.parentId() != null).hasSize(1);
        } finally {
            jdbc.update("delete from tags where owner_id = ?", owner);
            jdbc.update("delete from user_accounts where id = ?", owner);
        }
    }

    private boolean move(CyclicBarrier start, UUID owner, UUID id, String name, UUID parent) throws Exception {
        start.await(10, TimeUnit.SECONDS);
        try {
            service.update(owner, id, new Command(name, null, parent));
            return true;
        } catch (IllegalArgumentException cycle) {
            assertThat(cycle).hasMessageContaining("하위 태그");
            return false;
        }
    }
}
