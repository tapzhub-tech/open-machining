/*
  Order book for the /admin console.
    orders_received  an order Open Machining receives from a customer
    orders_placed    an order Open Machining places with one of its vendors to
                     fulfil part of a received order (one received -> many placed)

  Only creates these two new tables. Existing tables are not changed:
  orders_placed.vendor_id references vendors(id) with ON DELETE SET NULL, so
  deleting a vendor keeps its orders (the vendor name is stored on the order).
  Independent of the tenders migrations 006-009. Safe to re-run.

  Files (drawings, other documents) are stored in the existing private
  `rfq-files` bucket under orders/; the tables keep only their storage paths.
*/

CREATE TABLE IF NOT EXISTS orders_received (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no       text NOT NULL UNIQUE,
  company_name   text NOT NULL,
  description    text,
  scope_of_work  text,
  quantity       numeric,
  unit           text,
  quality_notes  text,          -- quality / inspection requirements
  order_value    numeric,       -- INR
  order_date     date,
  due_date       date,
  status         text NOT NULL DEFAULT 'Received'
                 CHECK (status IN ('Received', 'In progress', 'Delivered', 'Closed', 'Cancelled')),
  drawings       jsonb NOT NULL DEFAULT '[]',   -- [{name, path}]
  documents      jsonb NOT NULL DEFAULT '[]',   -- [{name, path}]
  notes          text,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders_placed (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no       text NOT NULL UNIQUE,
  received_id    uuid NOT NULL REFERENCES orders_received(id) ON DELETE CASCADE,
  vendor_id      uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name    text NOT NULL,
  description    text,
  scope_of_work  text,
  quantity       numeric,
  unit           text,
  quality_notes  text,
  order_value    numeric,       -- INR paid to the vendor
  order_date     date,
  due_date       date,
  status         text NOT NULL DEFAULT 'Placed'
                 CHECK (status IN ('Placed', 'In progress', 'Delivered', 'Accepted', 'Rejected', 'Cancelled')),
  drawings       jsonb NOT NULL DEFAULT '[]',
  documents      jsonb NOT NULL DEFAULT '[]',
  notes          text,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_placed_received ON orders_placed (received_id);
CREATE INDEX IF NOT EXISTS orders_placed_vendor ON orders_placed (vendor_id);

-- Service role only (the /admin API); no access for signed-in or anonymous users.
ALTER TABLE orders_received ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders_placed ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION orders_set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS orders_received_updated_at ON orders_received;
CREATE TRIGGER orders_received_updated_at BEFORE UPDATE ON orders_received FOR EACH ROW EXECUTE FUNCTION orders_set_updated_at();
DROP TRIGGER IF EXISTS orders_placed_updated_at ON orders_placed;
CREATE TRIGGER orders_placed_updated_at BEFORE UPDATE ON orders_placed FOR EACH ROW EXECUTE FUNCTION orders_set_updated_at();
