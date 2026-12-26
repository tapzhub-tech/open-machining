// Row shapes for the tm_* tables (snake_case = column names).

export type Role = 'govt_buyer' | 'private_buyer' | 'manufacturer' | 'contractor' | 'admin';
export const VENDOR_ROLES: Role[] = ['manufacturer', 'contractor'];
export const BUYER_ROLES: Role[] = ['govt_buyer', 'private_buyer'];

export interface TenderItem {
  line_no?: number;
  description: string;
  part_no?: string | null;
  drawing_no?: string | null;
  material?: string | null;
  qty?: number | null;
  unit?: string | null;
}

export interface TenderDocument {
  kind: string;
  title: string;
  url?: string | null;
  storage_path?: string | null;
  access?: 'public' | 'bidders' | 'invited';
}

export interface Tender {
  id: string;
  source_portal: string;
  source_portal_name?: string | null;
  portal_tender_id?: string | null;
  reference_no?: string | null;
  source_url?: string | null;
  source_fetched_at?: string | null;
  last_verified_at?: string | null;
  ingest_channel?: 'crawler' | 'manual' | 'csv' | 'buyer';
  title: string;
  description?: string | null;
  buyer: string;
  ministry?: string | null;
  organisation?: string | null;
  department?: string | null;
  sector: string;
  verified_buyer?: boolean;
  posted_by?: string | null;
  posted_by_role?: string | null;
  state?: string | null;
  city?: string | null;
  site_state?: string | null;
  site_location?: string | null;
  procurement_category?: string | null;
  procurement_type?: string | null;
  bid_system?: string | null;
  evaluation_method?: string | null;
  reverse_auction?: boolean | null;
  process_tags: string[];
  materials: string[];
  industry?: string | null;
  system_tags: string[];
  admin_tags: string[];
  value?: number | null;
  emd_amount?: number | null;
  emd_exempt_mse?: boolean | null;
  tender_fee?: number | null;
  tender_fee_exempt_mse?: boolean | null;
  pbg_pct?: number | null;
  mse_relaxation?: boolean | null;
  startup_relaxation?: boolean | null;
  mse_purchase_preference?: boolean | null;
  ppp_mii?: string | null;
  jv_allowed?: boolean | null;
  elig_min_avg_turnover?: number | null;
  elig_min_experience_years?: number | null;
  elig_similar_work?: string | null;
  elig_similar_work_min_value?: number | null;
  required_certifications: string[];
  required_registrations: string[];
  contractor_class_required?: string | null;
  bidder_type?: string | null;
  items: TenderItem[];
  quantity_summary?: string | null;
  delivery_period_days?: number | null;
  drawings_availability?: string | null;
  documents: TenderDocument[];
  published_at?: string | null;
  prebid_at?: string | null;
  bid_end_at?: string | null;
  bid_opening_at?: string | null;
  lifecycle: string;
  visibility: 'public' | 'invite_only';
  moderation_status: 'pending' | 'approved' | 'rejected';
  moderation_note?: string | null;
  bid_mode: 'official_portal' | 'on_platform';
  corrigendum_count: number;
  view_count: number;
  bidder_count?: number | null;
  l1_bidder?: string | null;
  l1_value?: number | null;
  awarded_to?: string | null;
  awarded_value?: number | null;
  award_date?: string | null;
  result_source_url?: string | null;
  result_bidders?: ResultBidder[];
  bid_end_extensions?: number;
  approved_makes?: string[];
  ai_summary?: AiSummary | null;
  ai_extracted_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ResultBidder {
  name: string;
  rank?: number | null;
  quoted_value?: number | null;
  outcome?: 'won' | 'l1' | 'qualified' | 'disqualified' | 'lost' | null;
}

export interface Cited { text: string; page?: number | null }
export interface AiSummary {
  model: string;
  source: string; // document title analysed
  summary: string;
  scope: Cited[];
  eligibility: (Cited & { criterion: string })[];
  required_documents: Cited[];
  key_dates: (Cited & { label: string; date?: string | null })[];
  financials: (Cited & { label: string })[];
  risks: (Cited & { severity: 'high' | 'medium' | 'low' })[];
  approved_makes: string[];
  extracted: Partial<Pick<Tender,
    'value' | 'emd_amount' | 'emd_exempt_mse' | 'tender_fee' | 'mse_relaxation' | 'startup_relaxation' | 'jv_allowed' | 'ppp_mii' |
    'elig_min_avg_turnover' | 'elig_min_experience_years' | 'elig_similar_work' | 'elig_similar_work_min_value' |
    'required_certifications' | 'process_tags' | 'materials' | 'delivery_period_days' | 'bid_end_at' | 'prebid_at'>>;
}

export interface Notification {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body?: string | null;
  link?: string | null;
  dedupe_key?: string | null;
  read_at?: string | null;
  emailed_at?: string | null;
  created_at: string;
}

export interface Guarantee {
  id: string;
  user_id: string;
  tender_id?: string | null;
  tender_label?: string | null;
  kind: 'emd' | 'pbg' | 'advance_bg' | 'surety_bond' | 'other';
  instrument?: string | null;
  amount: number;
  issuer?: string | null;
  number?: string | null;
  issued_on?: string | null;
  expires_on?: string | null;
  claim_until?: string | null;
  status: 'active' | 'released' | 'forfeited' | 'expired';
  notes?: string | null;
  created_at?: string;
}

export interface VaultDoc {
  id: string;
  user_id: string;
  doc_type: string;
  title: string;
  number?: string | null;
  valid_till?: string | null;
  storage_path?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface OrderFile {
  name: string;
  storage_path: string;
}

/** Order Open Machining receives from a customer (admin order book). */
export interface OrderReceived {
  id: string;
  order_no: string;
  company_name: string;
  description?: string | null;
  scope_of_work?: string | null;
  quantity?: number | null;
  unit?: string | null;
  quality_notes?: string | null;
  order_value?: number | null;
  order_date?: string | null;
  due_date?: string | null;
  status: 'received' | 'in_progress' | 'delivered' | 'closed' | 'cancelled';
  drawings: OrderFile[];
  documents: OrderFile[];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Order Open Machining places with a vendor to fulfil part of a received order. */
export interface OrderPlaced {
  id: string;
  order_no: string;
  received_id: string;
  vendor_id?: string | null;
  vendor_name: string;
  description?: string | null;
  scope_of_work?: string | null;
  quantity?: number | null;
  unit?: string | null;
  quality_notes?: string | null;
  order_value?: number | null;
  order_date?: string | null;
  due_date?: string | null;
  status: 'placed' | 'in_progress' | 'delivered' | 'accepted' | 'rejected' | 'cancelled';
  drawings: OrderFile[];
  documents: OrderFile[];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  key_hash: string;
  created_by: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  email: string;
  phone?: string | null;
  whatsapp_number?: string | null;
  whatsapp_opt_in?: boolean;
  org_name?: string | null;
  designation?: string | null;
  verification_status: 'pending' | 'domain_verified' | 'admin_verified' | 'rejected';
  consent_at: string;
  last_feed_seen_at?: string | null;
  created_at?: string;
}

export interface Certification {
  code: string;
  valid_till?: string | null;
  verified?: boolean;
}

export interface Capability {
  id: string;
  owner_id?: string | null;
  vendor_id?: string | null;
  managed_by_admin?: boolean;
  kind: 'manufacturer' | 'contractor';
  display_name: string;
  public_alias: string;
  legal_name?: string | null;
  gstin?: string | null;
  udyam_no?: string | null;
  msme_category: string;
  owner_category: string[];
  dpiit_startup: boolean;
  year_established?: number | null;
  state?: string | null;
  city?: string | null;
  states_served: string[];
  pan_india: boolean;
  processes: string[];
  materials: string[];
  max_part_size_mm?: number | null;
  best_tolerance_mm?: number | null;
  machines: { type: string; count?: number; envelope?: string; axes?: number }[];
  certifications: Certification[];
  registrations: string[];
  contractor_classes: { authority: string; class: string; value_limit?: number | null }[];
  largest_similar_work_value?: number | null;
  peak_workforce?: number | null;
  avg_turnover_3y?: number | null;
  min_order_value?: number | null;
  max_order_value?: number | null;
  tender_categories: string[];
  exclude_keywords: string[];
  teaming_roles: string[];
  spare_capacity_note?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  whatsapp_number?: string | null;
  whatsapp_opt_in?: boolean;
  allow_buyer_contact: boolean;
  public_listing: boolean;
  verification_level: 'self_declared' | 'documents_checked' | 'site_audited';
  last_verified_at?: string | null;
  completeness: number;
  created_at?: string;
  updated_at?: string;
}

export interface Corrigendum {
  id: string;
  tender_id: string;
  seq: number;
  published_at: string;
  summary: string;
  changes: { field: string; label: string; old: any; new: any; critical?: boolean }[];
  origin: 'auto_diff' | 'manual' | 'crawler';
  created_by?: string | null;
}

export interface PipelineItem {
  id: string;
  user_id: string;
  tender_id: string;
  stage: string;
  reason_code?: string | null;
  notes?: string | null;
  user_tags: string[];
  quote_value?: number | null;
  seen_corrigendum_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface SavedSearch {
  id: string;
  user_id: string;
  name: string;
  query: string;
  frequency: 'off' | 'daily' | 'instant';
  last_opened_at: string;
  created_at?: string;
}

export interface Bid {
  id: string;
  tender_id: string;
  profile_id: string;
  submitted_by: string;
  total_amount: number;
  gst_pct?: number | null;
  price_basis: 'ex_works' | 'for_destination';
  lead_time_days: number;
  validity_days: number;
  deviations?: string | null;
  notes?: string | null;
  status: 'submitted' | 'withdrawn' | 'awarded' | 'not_awarded';
  revision: number;
  submitted_at: string;
  updated_at?: string;
}

export interface Question {
  id: string;
  tender_id: string;
  asked_by: string;
  question: string;
  answer?: string | null;
  answered_at?: string | null;
  visibility: 'all_bidders' | 'asker_only';
  created_at: string;
}

export interface Interest {
  id: string;
  tender_id?: string | null;
  user_id?: string | null;
  profile_id?: string | null;
  kind: string;
  message?: string | null;
  details: Record<string, any>;
  status: 'new' | 'in_progress' | 'introduced' | 'won' | 'closed';
  admin_notes?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Invite {
  id: string;
  tender_id: string;
  profile_id: string;
  invited_by?: string | null;
  status: 'invited' | 'viewed' | 'declined' | 'quoted';
  created_at: string;
}

export interface MatchRow {
  id: string;
  tender_id: string;
  profile_id: string;
  score: number;
  verdict: string;
  reasons: any[];
  blockers: any[];
  unknowns: any[];
  algo_version: string;
  state: 'new' | 'seen' | 'dismissed' | 'interested' | 'notified';
  dismissed_reason?: string | null;
  notified_at?: string | null;
  computed_at: string;
}

export interface Outreach {
  id: string;
  tender_id: string;
  profile_id?: string | null;
  channel: string;
  message?: string | null;
  actor: string;
  created_at: string;
}

export interface AuditRow {
  id?: number | string;
  actor_id?: string | null;
  actor_label: string;
  action: string;
  entity: string;
  entity_id?: string | null;
  detail: Record<string, any>;
  at: string;
}

export interface PrivateInfo {
  tender_id: string;
  buyer_legal_name?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  internal_ref?: string | null;
  target_price?: number | null;
  outcome: Record<string, any>;
  cancel_reason?: string | null;
  admin_notes?: string | null;
}

export interface CrawlRun {
  id: string;
  source: string;
  started_at: string;
  finished_at?: string | null;
  ok?: boolean | null;
  fetched: number;
  inserted: number;
  updated: number;
  corrigenda: number;
  message?: string | null;
  detail?: Record<string, any>;
}

/** Who is calling a service operation. */
export type Principal =
  | { kind: 'anon' }
  | { kind: 'admin'; userId: null; label: string }
  | { kind: 'user'; userId: string; email: string; profile: Profile | null };

export const roleOf = (p: Principal): Role | null =>
  p.kind === 'admin' ? 'admin' : p.kind === 'user' ? p.profile?.role ?? null : null;
