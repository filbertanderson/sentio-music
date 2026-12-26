-- Phase 5: order notes, follow-up tracking, new permissions
CREATE TABLE order_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  admin_id INTEGER REFERENCES admins(id),
  kind TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note','followup')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_order_notes_order ON order_notes(order_id);
ALTER TABLE orders ADD COLUMN last_followup_at TEXT;

INSERT OR IGNORE INTO permissions (code, description) VALUES
  ('order.edit', 'Edit customer delivery details and tracking number on orders'),
  ('order.note', 'Add internal notes and log customer follow-ups');
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p WHERE r.name = 'IT Admin' AND p.code IN ('order.edit','order.note');
