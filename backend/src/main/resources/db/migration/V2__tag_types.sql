-- A legacy tag can be attached to income, expenses, or both. Preserve existing
-- IDs for single-type tags and copy only the shared parts of the hierarchy.
ALTER TABLE tags ADD COLUMN type varchar(7) NOT NULL DEFAULT 'EXPENSE'
    CHECK (type IN ('INCOME', 'EXPENSE'));
ALTER TABLE transaction_tags ADD COLUMN type varchar(7) NOT NULL DEFAULT 'EXPENSE';
UPDATE transaction_tags link SET type = 'INCOME'
FROM ledger_transactions entry
WHERE entry.id = link.transaction_id AND entry.type = 'INCOME';

-- A tag used by a descendant is needed in that tree even if it has no direct links.
CREATE TEMPORARY TABLE income_tags ON COMMIT DROP AS
WITH RECURSIVE usage(tag_id, type) AS (
    SELECT tag_id, type FROM transaction_tags
    UNION
    SELECT tag.parent_id, usage.type
    FROM usage JOIN tags tag ON tag.id = usage.tag_id
    WHERE tag.parent_id IS NOT NULL
)
SELECT tag_id, CASE WHEN bool_or(type = 'EXPENSE') THEN gen_random_uuid() ELSE tag_id END AS income_id
FROM usage GROUP BY tag_id HAVING bool_or(type = 'INCOME');
ALTER TABLE income_tags ADD PRIMARY KEY (tag_id);

INSERT INTO tags (id, owner_id, name, color, parent_id, type)
SELECT mapping.income_id, tag.owner_id, tag.name, tag.color, parent.income_id, 'INCOME'
FROM tags tag JOIN income_tags mapping ON mapping.tag_id = tag.id
LEFT JOIN income_tags parent ON parent.tag_id = tag.parent_id
WHERE mapping.income_id <> tag.id;

UPDATE tags tag SET type = 'INCOME',
    parent_id = (SELECT income_id FROM income_tags WHERE tag_id = tag.parent_id)
FROM income_tags mapping WHERE mapping.tag_id = tag.id AND mapping.income_id = tag.id;

-- Unused descendants stay with their existing parent. Unused roots default to expenses.
WITH RECURSIVE inherited(id) AS (
    SELECT id FROM tags WHERE type = 'INCOME'
    UNION
    SELECT child.id FROM tags child JOIN inherited ON child.parent_id = inherited.id
    WHERE child.type = 'EXPENSE'
)
UPDATE tags SET type = 'INCOME' WHERE type = 'EXPENSE' AND id IN (SELECT id FROM inherited);

UPDATE transaction_tags link SET tag_id = mapping.income_id
FROM income_tags mapping WHERE link.type = 'INCOME' AND link.tag_id = mapping.tag_id
    AND mapping.income_id <> link.tag_id;

-- The same owner and type must appear on both sides of each relationship.
ALTER TABLE tags ADD UNIQUE (owner_id, id, type);
ALTER TABLE tags DROP CONSTRAINT tags_owner_id_parent_id_fkey,
    ADD FOREIGN KEY (owner_id, parent_id, type) REFERENCES tags(owner_id, id, type);
ALTER TABLE ledger_transactions ADD UNIQUE (owner_id, id, type);
ALTER TABLE transaction_tags
    DROP CONSTRAINT transaction_tags_owner_id_transaction_id_fkey,
    DROP CONSTRAINT transaction_tags_owner_id_tag_id_fkey,
    -- An edit updates the transaction before replacing its links in the same unit of work.
    ADD FOREIGN KEY (owner_id, transaction_id, type) REFERENCES ledger_transactions(owner_id, id, type)
        ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    ADD FOREIGN KEY (owner_id, tag_id, type) REFERENCES tags(owner_id, id, type) ON DELETE CASCADE;
