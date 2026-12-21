-- Cloudflare D1 (SQLite) schema for Solana Token Maker
-- Run: wrangler d1 execute solana-token-maker-db --file=./migrations/0001_init.sql

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'general',
  message TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'XX',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
  ON contact_messages (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status
  ON contact_messages (status);

CREATE TABLE IF NOT EXISTS deployments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mint_address TEXT NOT NULL,
  tx_signature TEXT NOT NULL DEFAULT '',
  wallet_address TEXT NOT NULL DEFAULT '',
  token_name TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  program TEXT NOT NULL CHECK (program IN ('spl', 'token2022')),
  fee_sol REAL NOT NULL,
  network TEXT NOT NULL CHECK (network IN ('devnet', 'mainnet')),
  country TEXT NOT NULL DEFAULT 'XX',
  metadata_uri TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'pending', 'failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_deployments_created_at
  ON deployments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_deployments_network
  ON deployments (network);

CREATE INDEX IF NOT EXISTS idx_deployments_country
  ON deployments (country);
