/*
  Tender Management module (/tenders)
  ═══════════════════════════════════════════════════════════════════════════════
  Everything for /tenders lives in NEW objects prefixed `tm_`. This migration
  does not read, alter or add policies to any existing table or function, so
  the current website and its data are untouched.

  Access model: deny by default. The /tenders API routes use the service-role
  key and enforce permissions in code (see 008: no anon/authenticated access).

  Run after 005. Safe to re-run.
*/

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── Profiles (one per signed-in user) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_profiles (
  id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role                text NOT NULL CHECK (role IN ('govt_buyer','private_buyer','manufacturer','contractor','admin')),
  full_name           text NOT NULL,
  email               text NOT NULL,
  phone               text,
  whatsapp_number     text,
  whatsapp_opt_in     boolean NOT NULL DEFAULT false,
  org_name            text,
  designation         text,
  verification_status text NOT NULL DEFAULT 'pending'
                      CHECK (verification_status IN ('pending','domain_verified','admin_verified','rejected')),
  consent_at          timestamptz NOT NULL,
  last_feed_seen_at   timestamptz,
  created_at          timestamptz DEFAULT now(),
  updated_at          timestamptz DEFAULT now()
);

-- ── Tenders (structured) ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_tenders (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- source
  source_portal         text NOT NULL,              -- gem, cppp, defproc, ireps, state_eproc, psu, private, other
  source_portal_name    text,
  portal_tender_id      text,
  reference_no          text,
  source_url            text,
  source_fetched_at     timestamptz,
  last_verified_at      timestamptz,
  ingest_channel        text NOT NULL DEFAULT 'manual' CHECK (ingest_channel IN ('crawler','manual','csv','buyer')),
  -- what & who
  title                 text NOT NULL,
  description           text,
  buyer                 text NOT NULL,              -- display name (mask for private buyers who choose it)
  ministry              text,
  organisation          text,
  department            text,
  sector                text NOT NULL DEFAULT 'Government' CHECK (sector IN ('Government','PSU','Defence','Railways','Private')),
  verified_buyer        boolean NOT NULL DEFAULT false,
  posted_by             uuid REFERENCES tm_profiles(id) ON DELETE SET NULL,
  posted_by_role        text,
  -- geography
  state                 text,
  city                  text,
  site_state            text,
  site_location         text,
  -- classification
  procurement_category  text CHECK (procurement_category IN ('goods','works','services','job_work','amc','consultancy')),
  procurement_type      text CHECK (procurement_type IN ('open','limited','single','eoi','rfq','rfp','gem_bid','gem_ra','rate_contract','empanelment')),
  bid_system            text CHECK (bid_system IN ('single','two_bid','three_bid')),
  evaluation_method     text CHECK (evaluation_method IN ('l1','qcbs','other')),
  reverse_auction       boolean,
  process_tags          text[] NOT NULL DEFAULT '{}',
  materials             text[] NOT NULL DEFAULT '{}',
  industry              text,
  system_tags           text[] NOT NULL DEFAULT '{}',
  admin_tags            text[] NOT NULL DEFAULT '{}',
  -- money (NULL = not stated)
  value                 numeric,
  emd_amount            numeric,
  emd_exempt_mse        boolean,
  tender_fee            numeric,
  tender_fee_exempt_mse boolean,
  pbg_pct               numeric,
  -- policy
  mse_relaxation        boolean,
  startup_relaxation    boolean,
  mse_purchase_preference boolean,
  ppp_mii               text CHECK (ppp_mii IN ('class_i_only','class_i_ii','not_applicable')),
  jv_allowed            boolean,
  -- eligibility
  elig_min_avg_turnover numeric,
  elig_min_experience_years int,
  elig_similar_work     text,
  elig_similar_work_min_value numeric,
  required_certifications text[] NOT NULL DEFAULT '{}',
  required_registrations  text[] NOT NULL DEFAULT '{}',
  contractor_class_required text,
  bidder_type           text CHECK (bidder_type IN ('manufacturer','oem','oem_or_dealer','contractor','service_provider','any')),
  -- scope
  items                 jsonb NOT NULL DEFAULT '[]',   -- [{line_no, description, part_no, drawing_no, material, qty, unit}]
  quantity_summary      text,
  delivery_period_days  int,
  drawings_availability text CHECK (drawings_availability IN ('on_portal','on_request','restricted','not_applicable')),
  documents             jsonb NOT NULL DEFAULT '[]',   -- [{kind, title, url?, storage_path?, access}]
  -- dates
  published_at          timestamptz,
  prebid_at             timestamptz,
  bid_end_at            timestamptz,
  bid_opening_at        timestamptz,
  -- lifecycle & visibility
  lifecycle             text NOT NULL DEFAULT 'open' CHECK (lifecycle IN ('draft','open','under_evaluation','awarded','cancelled','closed')),
  visibility            text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','invite_only')),
  moderation_status     text NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending','approved','rejected')),
  moderation_note       text,
  bid_mode              text NOT NULL DEFAULT 'official_portal' CHECK (bid_mode IN ('official_portal','on_platform')),
  corrigendum_count     int NOT NULL DEFAULT 0,
  view_count            int NOT NULL DEFAULT 0,
  -- public result
  bidder_count          int,
  l1_bidder             text,
  l1_value              numeric,
  awarded_to            text,
  awarded_value         numeric,
  award_date            date,
  result_source_url     text,
  -- search
  search_tsv            tsvector,
  search_codes          text,
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tm_tenders_portal_tid_uidx ON tm_tenders (source_portal, portal_tender_id)
  WHERE portal_tender_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tm_tenders_tsv        ON tm_tenders USING gin (search_tsv);
CREATE INDEX IF NOT EXISTS tm_tenders_codes_trgm ON tm_tenders USING gin (search_codes gin_trgm_ops);
CREATE INDEX IF NOT EXISTS tm_tenders_proc       ON tm_tenders USING gin (process_tags);
CREATE INDEX IF NOT EXISTS tm_tenders_mat        ON tm_tenders USING gin (materials);
CREATE INDEX IF NOT EXISTS tm_tenders_systags    ON tm_tenders USING gin (system_tags);
CREATE INDEX IF NOT EXISTS tm_tenders_admintags  ON tm_tenders USING gin (admin_tags);
CREATE INDEX IF NOT EXISTS tm_tenders_certs      ON tm_tenders USING gin (required_certifications);
CREATE INDEX IF NOT EXISTS tm_tenders_bid_end    ON tm_tenders (bid_end_at);
CREATE INDEX IF NOT EXISTS tm_tenders_published  ON tm_tenders (published_at DESC);
CREATE INDEX IF NOT EXISTS tm_tenders_listing    ON tm_tenders (lifecycle, visibility, moderation_status);
CREATE INDEX IF NOT EXISTS tm_tenders_state      ON tm_tenders (state);
CREATE INDEX IF NOT EXISTS tm_tenders_site_state ON tm_tenders (site_state);
CREATE INDEX IF NOT EXISTS tm_tenders_portal     ON tm_tenders (source_portal);
CREATE INDEX IF NOT EXISTS tm_tenders_category   ON tm_tenders (procurement_category);
CREATE INDEX IF NOT EXISTS tm_tenders_value      ON tm_tenders (value);
CREATE INDEX IF NOT EXISTS tm_tenders_posted_by  ON tm_tenders (posted_by);

-- search_tsv / search_codes are maintained by trigger
CREATE OR REPLACE FUNCTION tm_tenders_derive() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.search_tsv :=
      setweight(to_tsvector('simple', coalesce(NEW.title, '')), 'A')
   || setweight(to_tsvector('simple', concat_ws(' ', NEW.reference_no, NEW.portal_tender_id, NEW.organisation,
                                                NEW.department, NEW.ministry, NEW.buyer)), 'B')
   || setweight(to_tsvector('simple', concat_ws(' ', NEW.description, NEW.quantity_summary, NEW.items::text,
                                                array_to_string(NEW.process_tags, ' '), array_to_string(NEW.materials, ' '))), 'C');
  NEW.search_codes := upper(concat_ws(' ',
      regexp_replace(coalesce(NEW.reference_no, ''), '[^A-Za-z0-9]', '', 'g'),
      regexp_replace(coalesce(NEW.portal_tender_id, ''), '[^A-Za-z0-9]', '', 'g'),
      (SELECT string_agg(regexp_replace(concat_ws(' ', i->>'part_no', i->>'drawing_no'), '[^A-Za-z0-9 ]', '', 'g'), ' ')
         FROM jsonb_array_elements(coalesce(NEW.items, '[]'::jsonb)) i)));
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS tm_tenders_derive_trg ON tm_tenders;
CREATE TRIGGER tm_tenders_derive_trg BEFORE INSERT OR UPDATE ON tm_tenders
  FOR EACH ROW EXECUTE FUNCTION tm_tenders_derive();

-- ── Private facts about a tender (owner/admin only) ─────────────────────────
CREATE TABLE IF NOT EXISTS tm_private (
  tender_id        uuid PRIMARY KEY REFERENCES tm_tenders(id) ON DELETE CASCADE,
  buyer_legal_name text,
  contact_name     text,
  contact_email    text,
  contact_phone    text,
  internal_ref     text,
  target_price     numeric,
  outcome          jsonb NOT NULL DEFAULT '{}',
  cancel_reason    text,
  admin_notes      text,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

-- ── Corrigenda (auto diff, manual, crawler) ────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_corrigenda (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id    uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  seq          int  NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  summary      text NOT NULL,
  changes      jsonb NOT NULL DEFAULT '[]',   -- [{field, label, old, new, critical}]
  origin       text NOT NULL CHECK (origin IN ('auto_diff','manual','crawler')),
  created_by   text,
  UNIQUE (tender_id, seq)
);

-- ── Capability profiles (manufacturers & contractors) ───────────────────────
CREATE TABLE IF NOT EXISTS tm_capabilities (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid UNIQUE REFERENCES tm_profiles(id) ON DELETE CASCADE,  -- NULL = admin-managed network profile
  vendor_id          uuid,                                                      -- id in tm_vendors (migration 009)
  managed_by_admin   boolean NOT NULL DEFAULT false,
  kind               text NOT NULL CHECK (kind IN ('manufacturer','contractor')),
  display_name       text NOT NULL,
  public_alias       text NOT NULL,
  legal_name         text,
  gstin              text,
  udyam_no           text,
  msme_category      text NOT NULL DEFAULT 'unknown' CHECK (msme_category IN ('micro','small','medium','not_msme','unknown')),
  owner_category     text[] NOT NULL DEFAULT '{}',
  dpiit_startup      boolean NOT NULL DEFAULT false,
  year_established   int,
  state              text,
  city               text,
  states_served      text[] NOT NULL DEFAULT '{}',
  pan_india          boolean NOT NULL DEFAULT false,
  processes          text[] NOT NULL DEFAULT '{}',
  materials          text[] NOT NULL DEFAULT '{}',
  max_part_size_mm   numeric,
  best_tolerance_mm  numeric,
  machines           jsonb NOT NULL DEFAULT '[]',
  certifications     jsonb NOT NULL DEFAULT '[]',   -- [{code, valid_till, verified}]
  registrations      text[] NOT NULL DEFAULT '{}',
  contractor_classes jsonb NOT NULL DEFAULT '[]',   -- [{authority, class, value_limit}]
  largest_similar_work_value numeric,
  peak_workforce     int,
  avg_turnover_3y    numeric,
  min_order_value    numeric,
  max_order_value    numeric,
  tender_categories  text[] NOT NULL DEFAULT '{}',
  exclude_keywords   text[] NOT NULL DEFAULT '{}',
  teaming_roles      text[] NOT NULL DEFAULT '{}',
  spare_capacity_note text,
  contact_email      text,
  contact_phone      text,
  whatsapp_number    text,
  whatsapp_opt_in    boolean NOT NULL DEFAULT false,
  allow_buyer_contact boolean NOT NULL DEFAULT false,
  public_listing     boolean NOT NULL DEFAULT true,
  verification_level text NOT NULL DEFAULT 'self_declared' CHECK (verification_level IN ('self_declared','documents_checked','site_audited')),
  last_verified_at   timestamptz,
  completeness       int NOT NULL DEFAULT 0,
  created_at         timestamptz DEFAULT now(),
  updated_at         timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_cap_processes ON tm_capabilities USING gin (processes);
CREATE INDEX IF NOT EXISTS tm_cap_materials ON tm_capabilities USING gin (materials);
CREATE INDEX IF NOT EXISTS tm_cap_states    ON tm_capabilities USING gin (states_served);
CREATE INDEX IF NOT EXISTS tm_cap_kind      ON tm_capabilities (kind);

-- ── Vendor workspace ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_pipeline (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES tm_profiles(id) ON DELETE CASCADE,
  tender_id     uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  stage         text NOT NULL DEFAULT 'watching' CHECK (stage IN
                ('watching','evaluating','preparing','submitted','tech_opened','price_opened','won','lost','no_bid','cancelled')),
  reason_code   text,
  notes         text,
  user_tags     text[] NOT NULL DEFAULT '{}',
  quote_value   numeric,
  seen_corrigendum_count int NOT NULL DEFAULT 0,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now(),
  UNIQUE (user_id, tender_id)
);

CREATE TABLE IF NOT EXISTS tm_saved_searches (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES tm_profiles(id) ON DELETE CASCADE,
  name           text NOT NULL,
  query          text NOT NULL,
  frequency      text NOT NULL DEFAULT 'daily' CHECK (frequency IN ('off','daily','instant')),
  last_opened_at timestamptz NOT NULL DEFAULT now(),
  created_at     timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tm_matches (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id     uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  profile_id    uuid NOT NULL REFERENCES tm_capabilities(id) ON DELETE CASCADE,
  score         int  NOT NULL,
  verdict       text NOT NULL,
  reasons       jsonb NOT NULL DEFAULT '[]',
  blockers      jsonb NOT NULL DEFAULT '[]',
  unknowns      jsonb NOT NULL DEFAULT '[]',
  algo_version  text NOT NULL,
  state         text NOT NULL DEFAULT 'new' CHECK (state IN ('new','seen','dismissed','interested','notified')),
  dismissed_reason text,
  notified_at   timestamptz,
  computed_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tender_id, profile_id)
);

-- ── Private RFQs: invites, quotes, clarifications ───────────────────────────
CREATE TABLE IF NOT EXISTS tm_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id   uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  profile_id  uuid NOT NULL REFERENCES tm_capabilities(id) ON DELETE CASCADE,
  invited_by  uuid REFERENCES tm_profiles(id) ON DELETE SET NULL,
  status      text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','viewed','declined','quoted')),
  created_at  timestamptz DEFAULT now(),
  UNIQUE (tender_id, profile_id)
);

CREATE TABLE IF NOT EXISTS tm_bids (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id      uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  profile_id     uuid NOT NULL REFERENCES tm_capabilities(id) ON DELETE CASCADE,
  submitted_by   uuid NOT NULL REFERENCES tm_profiles(id),
  total_amount   numeric NOT NULL CHECK (total_amount > 0),
  gst_pct        numeric,
  price_basis    text NOT NULL CHECK (price_basis IN ('ex_works','for_destination')),
  lead_time_days int NOT NULL CHECK (lead_time_days > 0),
  validity_days  int NOT NULL DEFAULT 90,
  deviations     text,
  notes          text,
  status         text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','withdrawn','awarded','not_awarded')),
  revision       int NOT NULL DEFAULT 1,
  submitted_at   timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz DEFAULT now(),
  UNIQUE (tender_id, profile_id)
);

CREATE TABLE IF NOT EXISTS tm_questions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id    uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  asked_by     uuid NOT NULL REFERENCES tm_profiles(id),
  question     text NOT NULL,
  answer       text,
  answered_at  timestamptz,
  visibility   text NOT NULL DEFAULT 'all_bidders' CHECK (visibility IN ('all_bidders','asker_only')),
  created_at   timestamptz DEFAULT now()
);

-- ── Matchmaking: requests and outreach ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_interests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id   uuid REFERENCES tm_tenders(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES tm_profiles(id) ON DELETE SET NULL,
  profile_id  uuid REFERENCES tm_capabilities(id) ON DELETE SET NULL,
  kind        text NOT NULL CHECK (kind IN ('interested','bid_assistance','teaming_partner','subcontract_offer',
                                            'subcontractor_needed','intro_request','data_correction')),
  message     text,
  details     jsonb NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','introduced','won','closed')),
  admin_notes text,
  created_at  timestamptz DEFAULT now(),
  updated_at  timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tm_outreach (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id   uuid NOT NULL REFERENCES tm_tenders(id) ON DELETE CASCADE,
  profile_id  uuid REFERENCES tm_capabilities(id) ON DELETE SET NULL,
  channel     text NOT NULL CHECK (channel IN ('whatsapp_link','email','phone','in_app','other')),
  message     text,
  actor       text NOT NULL,
  created_at  timestamptz DEFAULT now()
);

-- ── Audit log (append-only) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_audit (
  id          bigserial PRIMARY KEY,
  actor_id    uuid,
  actor_label text NOT NULL,
  action      text NOT NULL,
  entity      text NOT NULL,
  entity_id   text,
  detail      jsonb NOT NULL DEFAULT '{}',
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tm_audit_entity ON tm_audit (entity, entity_id, at);

-- ── Crawler runs and per-source cursor ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS tm_crawl_runs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source      text NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  ok          boolean,
  fetched     int NOT NULL DEFAULT 0,
  inserted    int NOT NULL DEFAULT 0,
  updated     int NOT NULL DEFAULT 0,
  corrigenda  int NOT NULL DEFAULT 0,
  message     text,
  detail      jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS tm_crawl_runs_source ON tm_crawl_runs (source, started_at DESC);

CREATE TABLE IF NOT EXISTS tm_crawl_state (
  source     text PRIMARY KEY,
  cursor     jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz DEFAULT now()
);

-- ── updated_at triggers (own function; the existing one is not used) ──────
CREATE OR REPLACE FUNCTION tm_set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tm_profiles','tm_private','tm_capabilities','tm_pipeline','tm_bids','tm_interests'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_updated_at', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION tm_set_updated_at()', t || '_updated_at', t);
  END LOOP;
END $$;

-- ── Row level security: deny by default ─────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tm_profiles','tm_tenders','tm_private','tm_corrigenda','tm_capabilities','tm_pipeline',
                           'tm_saved_searches','tm_matches','tm_invites','tm_bids','tm_questions','tm_interests',
                           'tm_outreach','tm_audit','tm_crawl_runs','tm_crawl_state'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS tm_tenders_public_read ON tm_tenders;
CREATE POLICY tm_tenders_public_read ON tm_tenders FOR SELECT TO anon, authenticated
  USING (visibility = 'public' AND moderation_status = 'approved' AND lifecycle <> 'draft');

DROP POLICY IF EXISTS tm_corrigenda_public_read ON tm_corrigenda;
CREATE POLICY tm_corrigenda_public_read ON tm_corrigenda FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM tm_tenders t WHERE t.id = tender_id));

REVOKE UPDATE, DELETE ON tm_audit FROM anon, authenticated;

-- ── Private storage bucket for RFQ drawings ─────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('tm-tender-files', 'tm-tender-files', false, 52428800)
ON CONFLICT (id) DO NOTHING;
