import type { Database } from 'better-sqlite3';

/**
 * Idempotent schema creation. Runs on every boot.
 * Using IF NOT EXISTS so we don't need a separate migration framework
 * for a project of this scope.
 */
export function createSchema(db: Database): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name          TEXT NOT NULL,
      role          TEXT NOT NULL CHECK(role IN ('customer', 'restaurant')),
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id              INTEGER NOT NULL UNIQUE,
      name                  TEXT NOT NULL,
      description           TEXT,
      address               TEXT NOT NULL,
      phone                 TEXT,
      image                 TEXT,
      dine_in_code          TEXT,
      dine_in_code_updated  TEXT,
      created_at            TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL,
      name          TEXT NOT NULL,
      description   TEXT,
      price         INTEGER NOT NULL CHECK(price >= 0),
      category      TEXT NOT NULL DEFAULT 'Main',
      image         TEXT,
      is_available  INTEGER NOT NULL DEFAULT 1 CHECK(is_available IN (0, 1)),
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items(restaurant_id);

    CREATE TABLE IF NOT EXISTS orders (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id      INTEGER NOT NULL,
      restaurant_id    INTEGER NOT NULL,
      status           TEXT NOT NULL DEFAULT 'pending'
                       CHECK(status IN ('pending','confirmed','preparing','ready','completed','cancelled')),
      fulfillment_type TEXT NOT NULL CHECK(fulfillment_type IN ('delivery', 'dine_in')),
      delivery_address TEXT,
      table_number     TEXT,
      check_in_code    TEXT,
      total_cents      INTEGER NOT NULL DEFAULT 0,
      notes            TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
      CHECK (
        (fulfillment_type = 'delivery' AND delivery_address IS NOT NULL)
        OR
        (fulfillment_type = 'dine_in' AND (table_number IS NOT NULL OR check_in_code IS NOT NULL))
      )
    );

    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_restaurant ON orders(restaurant_id);

    CREATE TABLE IF NOT EXISTS order_items (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id         INTEGER NOT NULL,
      menu_item_id     INTEGER NOT NULL,
      quantity         INTEGER NOT NULL CHECK(quantity > 0),
      unit_price_cents INTEGER NOT NULL,
      item_name        TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    );

    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  `);
}
