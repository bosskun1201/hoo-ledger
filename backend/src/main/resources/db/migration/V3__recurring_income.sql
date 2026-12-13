-- Existing schedules were all expenses. The amount stays positive in either direction.
ALTER TABLE recurring_payments
    ADD COLUMN type varchar(7) NOT NULL DEFAULT 'EXPENSE' CHECK (type IN ('INCOME', 'EXPENSE')),
    ADD UNIQUE (owner_id, id, type);

-- A logged transaction may link to a schedule only for the same owner and cash flow.
ALTER TABLE ledger_transactions
    DROP CONSTRAINT ledger_transactions_check,
    DROP CONSTRAINT ledger_transactions_owner_id_recurring_payment_id_fkey,
    ADD FOREIGN KEY (owner_id, recurring_payment_id, type)
        REFERENCES recurring_payments(owner_id, id, type);

-- Recurring owns these links. Changes to a schedule never retag historical transactions.
CREATE TABLE recurring_payment_tags (
    owner_id uuid NOT NULL,
    recurring_payment_id uuid NOT NULL,
    tag_id uuid NOT NULL,
    type varchar(7) NOT NULL,
    PRIMARY KEY (recurring_payment_id, tag_id),
    FOREIGN KEY (owner_id, recurring_payment_id, type)
        REFERENCES recurring_payments(owner_id, id, type) ON DELETE CASCADE,
    FOREIGN KEY (owner_id, tag_id, type)
        REFERENCES tags(owner_id, id, type) ON DELETE CASCADE
);
CREATE INDEX recurring_payments_by_tag ON recurring_payment_tags(owner_id, tag_id);
