ALTER TABLE orders ADD COLUMN razorpay_order_id TEXT;
ALTER TABLE orders ADD COLUMN razorpay_payment_id TEXT;

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT,
  repair_id TEXT,
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  event_id TEXT,
  raw_event TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS payments_order_id_idx ON payments (order_id);
CREATE INDEX IF NOT EXISTS payments_repair_id_idx ON payments (repair_id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_event_id_idx ON payments (event_id) WHERE event_id IS NOT NULL;
