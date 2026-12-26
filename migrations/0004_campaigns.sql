-- Phase 6: front-page campaign banners
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                              -- internal name, never shown to customers
  mode TEXT NOT NULL DEFAULT 'text' CHECK (mode IN ('text','image')),
  title TEXT, subtitle TEXT, button_text TEXT,
  link_url TEXT,                                   -- /path on the shop or https://...
  promo_code TEXT,                                 -- shown with a copy button
  bg_color TEXT NOT NULL DEFAULT '#1f1a17',
  text_color TEXT NOT NULL DEFAULT '#ffffff',
  image_url TEXT,                                  -- background (text mode) or the banner itself (image mode)
  image_mobile_url TEXT,                           -- optional phone version
  alt_text TEXT,
  starts_at TEXT, ends_at TEXT,                    -- Jakarta dates YYYY-MM-DD, inclusive
  priority INTEGER NOT NULL DEFAULT 0,             -- higher shows first
  is_active INTEGER NOT NULL DEFAULT 1,
  views INTEGER NOT NULL DEFAULT 0,                -- home page loads while live
  clicks INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES admins(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO permissions (code, description) VALUES
  ('campaign.view', 'View banner campaigns and their performance'),
  ('campaign.manage', 'Create, edit, schedule and delete banner campaigns');
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p
  WHERE r.name IN ('IT Admin','Pricing & Promo Staff') AND p.code IN ('campaign.view','campaign.manage');
