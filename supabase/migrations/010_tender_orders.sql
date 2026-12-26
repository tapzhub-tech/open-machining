/*
  Tender Management: order book (admin only).
    tm_orders_received  an order Open Machining receives from a customer
    tm_orders_placed    an order Open Machining places with a vendor to fulfil part
                        of a received order (one received order -> many placed orders)
  Creates new tm_* tables only. Run after 009. Safe to re-run.
  Files (drawings, other documents) go to the private `tm-tender-files` bucket
  created by 006; the tables hold only their storage paths.
*/

CREATE TABLE IF NOT EXISTS tm_orders_received (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no          text NOT NULL UNIQUE,
  company_name      text NOT NULL,
  description       text,
  scope_of_work     text,
  quantity          numeric,
  unit              text,
  quality_notes     text,          -- quality / inspection requirements
  order_value       numeric,       -- INR
  order_date        date,
  due_date          date,
  status            text NOT NULL DEFAULT 'received'
                    CHECK (status IN ('received', 'in_progress', 'delivered', 'closed', 'cancelled')),
  drawings          jsonb NOT NULL DEFAULT '[]',   -- [{name, storage_path}]
  documents         jsonb NOT NULL DEFAULT '[]',   -- [{name, storage_path}]
  notes             text,
  created_at        timestamptz DEFAULT now(),
  updated_at        timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tm_orders_placed (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no          text NOT NULL UNIQUE,
  received_id       uuid NOT NULL REFERENCES tm_orders_received(id) ON DELETE CASCADE,
  vendor_id         uuid REFERENCES tm_vendors(id) ON DELETE SET NULL,
  vendor_name       text NOT NULL,
  description       text,
  scope_of_work     text,
  quantity          numeric,
  unit              text,
  quality_notes     text,
  order_value       numeric,       -- INR, what Open Machining pays the vendor
  order_date        date,
  due_date          date,
  status            text NOT NULL DEFAULT 'placed'
                    CHECK (status IN ('placed', 'in_progress', 'delivered', 'accepted', 'rejected', 'cancelled')),
  drawings          jsonb NOT NULL DEFAULT '[]',
  documents         jsonb NOT NULL DEFAULT '[]',
  notes             text,
  created_at        timestamptz DEFAULT now(),
  updated_at        timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_orders_placed_received ON tm_orders_placed (received_id);
CREATE INDEX IF NOT EXISTS tm_orders_placed_vendor ON tm_orders_placed (vendor_id);

ALTER TABLE tm_orders_received ENABLE ROW LEVEL SECURITY;   -- no policies: service role only
ALTER TABLE tm_orders_placed ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS tm_orders_received_updated_at ON tm_orders_received;
CREATE TRIGGER tm_orders_received_updated_at BEFORE UPDATE ON tm_orders_received FOR EACH ROW EXECUTE FUNCTION tm_set_updated_at();
DROP TRIGGER IF EXISTS tm_orders_placed_updated_at ON tm_orders_placed;
CREATE TRIGGER tm_orders_placed_updated_at BEFORE UPDATE ON tm_orders_placed FOR EACH ROW EXECUTE FUNCTION tm_set_updated_at();
