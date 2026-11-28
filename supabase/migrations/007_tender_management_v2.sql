/*
  Tender Management v2 (/tenders): results depth, document AI, alerts,
  EMD/BG register, document vault, public API keys.
  Only tm_* objects are touched. Run after 006. Safe to re-run.
*/

-- ── Tenders: results, AI extraction, competition signals ────────────────────
ALTER TABLE tm_tenders ADD COLUMN IF NOT EXISTS result_bidders  jsonb NOT NULL DEFAULT '[]';  -- [{name, rank, quoted_value, outcome}]
ALTER TABLE tm_tenders ADD COLUMN IF NOT EXISTS bid_end_extensions int NOT NULL DEFAULT 0;
ALTER TABLE tm_tenders ADD COLUMN IF NOT EXISTS approved_makes  text[] NOT NULL DEFAULT '{}';
ALTER TABLE tm_tenders ADD COLUMN IF NOT EXISTS ai_summary      jsonb;
ALTER TABLE tm_tenders ADD COLUMN IF NOT EXISTS ai_extracted_at timestamptz;
CREATE INDEX IF NOT EXISTS tm_tenders_makes ON tm_tenders USING gin (approved_makes);
CREATE INDEX IF NOT EXISTS tm_tenders_org   ON tm_tenders (organisation);
CREATE INDEX IF NOT EXISTS tm_tenders_award ON tm_tenders (award_date DESC);

-- Surety-bond help joins the request types
ALTER TABLE tm_interests DROP CONSTRAINT IF EXISTS tm_interests_kind_check;
ALTER TABLE tm_interests ADD CONSTRAINT tm_interests_kind_check CHECK (kind IN
  ('interested','bid_assistance','teaming_partner','subcontract_offer','subcontractor_needed','intro_request','data_correction','surety_bond'));

ALTER TABLE tm_saved_searches ADD COLUMN IF NOT EXISTS last_digest_at timestamptz;

-- ── In-app notifications (also the email digest queue) ─────────────────────
CREATE TABLE IF NOT EXISTS tm_notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES tm_profiles(id) ON DELETE CASCADE,
  kind        text NOT NULL,           -- saved_search, deadline, corrigendum, guarantee_expiry, vault_expiry, invite, award, request_update
  title       text NOT NULL,
  body        text,
  link        text,
  dedupe_key  text,
  read_at     timestamptz,
  emailed_at  timestamptz,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS tm_notifications_user ON tm_notifications (user_id, created_at DESC);

-- ── EMD / bank guarantee / surety register ─────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_guarantees (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES tm_profiles(id) ON DELETE CASCADE,
  tender_id   uuid REFERENCES tm_tenders(id) ON DELETE SET NULL,
  tender_label text,
  kind        text NOT NULL CHECK (kind IN ('emd','pbg','advance_bg','surety_bond','other')),
  instrument  text CHECK (instrument IN ('bg','dd','fdr','online','surety','bsd','other')),
  amount      numeric NOT NULL CHECK (amount >= 0),
  issuer      text,
  number      text,
  issued_on   date,
  expires_on  date,
  claim_until date,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','released','forfeited','expired')),
  notes       text,
  created_at  timestamptz DEFAULT now(),
  updated_at  timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_guarantees_user ON tm_guarantees (user_id, expires_on);

-- ── Document vault (company certificates for bids) ─────────────────────────
CREATE TABLE IF NOT EXISTS tm_vault (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES tm_profiles(id) ON DELETE CASCADE,
  doc_type     text NOT NULL,          -- gst, pan, udyam, iso, balance_sheet, itr, po, completion_certificate, oem_authorisation, other
  title        text NOT NULL,
  number       text,
  valid_till   date,
  storage_path text,
  notes        text,
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_vault_user ON tm_vault (user_id, valid_till);

-- ── Public API keys (hashed) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_api_keys (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  prefix       text NOT NULL,
  key_hash     text NOT NULL UNIQUE,
  created_by   text NOT NULL,
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz DEFAULT now()
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tm_notifications','tm_guarantees','tm_vault','tm_api_keys'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['tm_guarantees','tm_vault'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_updated_at', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION tm_set_updated_at()', t || '_updated_at', t);
  END LOOP;
END $$;
