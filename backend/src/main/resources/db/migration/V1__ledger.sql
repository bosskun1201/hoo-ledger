-- Each cross-table reference includes owner_id. Knowing another user's UUID is insufficient.
CREATE TABLE user_accounts (
    id uuid PRIMARY KEY,
    email varchar(254) NOT NULL UNIQUE,
    password_hash text NOT NULL
);

CREATE TABLE tags (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES user_accounts(id),
    name varchar(40) NOT NULL CHECK (btrim(name) <> ''),
    color varchar(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    parent_id uuid,
    UNIQUE(owner_id, id),
    CHECK (parent_id <> id),
    FOREIGN KEY(owner_id, parent_id) REFERENCES tags(owner_id, id)
);

CREATE TABLE recurring_payments (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES user_accounts(id),
    name varchar(100) NOT NULL,
    amount numeric(15, 0) NOT NULL CHECK (amount > 0),
    cycle varchar(7) NOT NULL CHECK (cycle IN ('MONTHLY', 'YEARLY')),
    anchor_day integer NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
    next_date date NOT NULL, -- original schedule start, never advanced by reading
    active boolean NOT NULL DEFAULT true,
    UNIQUE(owner_id, id)
);

CREATE TABLE ledger_transactions (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES user_accounts(id),
    type varchar(7) NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
    amount numeric(15, 0) NOT NULL CHECK (amount > 0),
    occurred_on date NOT NULL,
    merchant varchar(100) NOT NULL CHECK (btrim(merchant) <> ''),
    note varchar(500) NOT NULL DEFAULT '',
    recurring_payment_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(owner_id, id),
    CHECK (recurring_payment_id IS NULL OR type = 'EXPENSE'),
    FOREIGN KEY(owner_id, recurring_payment_id) REFERENCES recurring_payments(owner_id, id)
);
CREATE INDEX transactions_by_owner_date ON ledger_transactions(owner_id, occurred_on DESC, created_at DESC, id DESC);

CREATE TABLE transaction_tags (
    owner_id uuid NOT NULL,
    transaction_id uuid NOT NULL,
    tag_id uuid NOT NULL,
    PRIMARY KEY(transaction_id, tag_id),
    FOREIGN KEY(owner_id, transaction_id) REFERENCES ledger_transactions(owner_id, id) ON DELETE CASCADE,
    FOREIGN KEY(owner_id, tag_id) REFERENCES tags(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX transactions_by_tag ON transaction_tags(owner_id, tag_id, transaction_id);

CREATE TABLE imported_rows (
    owner_id uuid NOT NULL REFERENCES user_accounts(id),
    row_hash varchar(64) NOT NULL,
    PRIMARY KEY(owner_id, row_hash)
);
