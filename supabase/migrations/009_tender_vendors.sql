/*
  Tender Management: own vendor-registration and machine tables.
  /tenders no longer reads the existing `vendors` / `machines` tables; it uses
  these copies instead. Seeded with clearly-marked demo rows.
  Run after 008. Safe to re-run.

  Remove the demo rows later with:
    DELETE FROM tm_vendors WHERE is_demo;
*/

CREATE TABLE IF NOT EXISTS tm_vendors (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name       text NOT NULL,
  state              text,
  city               text,
  address            text,
  gst_no             text,
  email              text,
  phone_number       text,
  number_of_machines integer,
  is_demo            boolean NOT NULL DEFAULT false,
  created_at         timestamptz DEFAULT now(),
  updated_at         timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tm_machines (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id      uuid NOT NULL REFERENCES tm_vendors(id) ON DELETE CASCADE,
  machine_type   text NOT NULL,
  mapped_subtype text,
  created_at     timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_machines_vendor ON tm_machines (vendor_id);

ALTER TABLE tm_vendors ENABLE ROW LEVEL SECURITY;   -- no policies: service role only
ALTER TABLE tm_machines ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS tm_vendors_updated_at ON tm_vendors;
CREATE TRIGGER tm_vendors_updated_at BEFORE UPDATE ON tm_vendors FOR EACH ROW EXECUTE FUNCTION tm_set_updated_at();

-- Demo rows (fixed ids so re-running does not duplicate them)
INSERT INTO tm_vendors (id, company_name, state, city, address, gst_no, email, phone_number, number_of_machines, is_demo) VALUES
  ('00000000-0000-4000-8000-000000000001', 'Shree Ganesh CNC Works (demo)', 'Maharashtra', 'Pune', 'Bhosari MIDC, Pune', NULL, 'demo-ganesh@example.in', NULL, 7, true),
  ('00000000-0000-4000-8000-000000000002', 'Kaveri Tool Room (demo)', 'Karnataka', 'Bengaluru', 'Peenya Industrial Area, Bengaluru', NULL, 'demo-kaveri@example.in', NULL, 4, true),
  ('00000000-0000-4000-8000-000000000003', 'Sabarmati Precision Engineering (demo)', 'Gujarat', 'Ahmedabad', 'Vatva GIDC, Ahmedabad', NULL, 'demo-sabarmati@example.in', NULL, 5, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO tm_machines (id, vendor_id, machine_type, mapped_subtype) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', 'CNC Turning Centre', 'Turning'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', 'VMC', 'Milling'),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000002', 'Wire EDM', 'Wire cut'),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000002', 'Surface Grinder', 'Grinding'),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000003', 'HMC', 'Horizontal machining'),
  ('00000000-0000-4000-8000-000000000106', '00000000-0000-4000-8000-000000000003', 'CMM', 'Inspection')
ON CONFLICT (id) DO NOTHING;
