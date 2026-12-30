-- Loyalty campaigns table for multipliers and flat bonuses
CREATE TABLE IF NOT EXISTS point_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('multiplier', 'bonus_flat')),
  value REAL NOT NULL,
  min_subtotal INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT,
  ends_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Default loyalty settings in the existing settings table
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('loyalty_enabled', '1'),
  ('loyalty_earn_rate_pct', '5'),
  ('loyalty_max_redeem_pct', '100'),
  ('loyalty_stackable_promo', '1');
