package com.hooledger.tagging.internal;

import com.hooledger.tagging.Suggestion;
import java.util.List;

/** FR-07. Suggestions are read-only. The user decides which IDs go into the transaction. */
@FunctionalInterface
public interface TagSuggestionStrategy {
    List<Suggestion> suggest(String merchant, List<Tag> candidates);
}
