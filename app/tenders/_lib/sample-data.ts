// Illustrative data for demo mode and for public pages before real tenders exist.
// No real organisation or company names are used, so a demo never implies an
// endorsement. Dates are relative to "now".

import type { Capability, Profile, Tender } from './types';
import { prepareTenderWrite } from './taxonomy';
import type { MemoryData } from './repo';

export const SAMPLE_PREFIX = 's-';
export const isSampleId = (id: string) => id.startsWith(SAMPLE_PREFIX);

export const DEMO_USERS = {
  govt_buyer: 's-u-govt',
  private_buyer: 's-u-pvt',
  manufacturer: 's-u-mfg',
  contractor: 's-u-con',
} as const;

function at(days: number, hour = 15) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setUTCHours(hour - 5, 30, 0, 0); // hour IST
  return d.toISOString();
}
const day = (days: number) => at(days).slice(0, 10);

function T(p: Partial<Tender> & Pick<Tender, 'id' | 'title' | 'buyer' | 'source_portal'>): Tender {
  return prepareTenderWrite({
    sector: 'Government',
    process_tags: [],
    materials: [],
    system_tags: [],
    admin_tags: [],
    required_certifications: [],
    required_registrations: [],
    items: [],
    documents: [],
    lifecycle: 'open',
    visibility: 'public',
    moderation_status: 'approved',
    bid_mode: 'official_portal',
    corrigendum_count: 0,
    view_count: 0,
    ingest_channel: 'manual',
    published_at: at(-4, 11),
    created_at: at(-4, 11),
    source_fetched_at: at(0, 6),
    ...p,
  } as Tender);
}

function C(p: Partial<Capability> & Pick<Capability, 'id' | 'kind' | 'display_name' | 'public_alias'>): Capability {
  return {
    msme_category: 'unknown',
    owner_category: [],
    dpiit_startup: false,
    states_served: [],
    pan_india: false,
    processes: [],
    materials: [],
    machines: [],
    certifications: [],
    registrations: [],
    contractor_classes: [],
    tender_categories: [],
    exclude_keywords: [],
    teaming_roles: [],
    allow_buyer_contact: false,
    public_listing: true,
    verification_level: 'self_declared',
    completeness: 70,
    managed_by_admin: true,
    created_at: at(-60),
    ...p,
  } as Capability;
}

export function sampleTenders(): Tender[] {
  return [
    T({
      id: 's-t01', source_portal: 'gem', source_portal_name: 'GeM', portal_tender_id: 'GEM/2026/B/6812345', reference_no: 'GEM/2026/B/6812345',
      source_url: 'https://bidplus.gem.gov.in/all-bids', ingest_channel: 'crawler',
      title: 'Machined aluminium housing for communication equipment, AL 6061-T6, as per drawing',
      buyer: 'Defence PSU, aerospace division', ministry: 'Ministry of Defence', organisation: 'Defence PSU, aerospace division', department: 'Avionics unit',
      sector: 'Defence', industry: 'defence', state: 'KA', city: 'Bengaluru',
      procurement_category: 'goods', procurement_type: 'gem_bid', bid_system: 'two_bid', evaluation_method: 'l1',
      value: 18_50_000, emd_amount: 37_000, emd_exempt_mse: true, mse_relaxation: true, startup_relaxation: true, mse_purchase_preference: true,
      ppp_mii: 'class_i_only', required_certifications: ['iso_9001'], elig_min_avg_turnover: 50_00_000, elig_min_experience_years: 3,
      bidder_type: 'manufacturer', drawings_availability: 'on_portal', delivery_period_days: 90, quantity_summary: '1,200 nos',
      process_tags: ['cnc_milling', 'cmm_inspection', 'surface_treatment'], materials: ['aluminium'],
      items: [
        { line_no: 1, description: 'Housing, machined, AL 6061-T6, anodised', drawing_no: 'AV-HSG-1042 Rev C', material: 'AL 6061-T6', qty: 800, unit: 'nos' },
        { line_no: 2, description: 'Cover plate, machined', drawing_no: 'AV-CVR-1043 Rev B', material: 'AL 6061-T6', qty: 400, unit: 'nos' },
      ],
      documents: [{ kind: 'tender_document', title: 'Bid document (GeM)', url: 'https://bidplus.gem.gov.in/all-bids', access: 'public' }],
      bid_end_at: at(5), bid_opening_at: at(5, 16),
    }),
    T({
      id: 's-t02', source_portal: 'cppp', source_portal_name: 'CPPP', portal_tender_id: '2026_RLY_418221_1', reference_no: 'RPU/MECH/2026/77',
      source_url: 'https://eprocure.gov.in/cppp/', ingest_channel: 'csv',
      title: 'Supply of EN24 forged and machined shafts for traction motors',
      buyer: 'Railway production unit, Chennai', organisation: 'Railway production unit, Chennai', department: 'Mechanical stores',
      sector: 'Railways', industry: 'railways', state: 'TN', city: 'Chennai',
      procurement_category: 'goods', procurement_type: 'open', bid_system: 'two_bid', evaluation_method: 'l1',
      value: 1_35_00_000, emd_amount: 2_70_000, emd_exempt_mse: true, tender_fee: 5_000, tender_fee_exempt_mse: true, pbg_pct: 5,
      ppp_mii: 'class_i_ii', jv_allowed: false, required_certifications: ['iso_9001'], required_registrations: ['rdso_approved'],
      elig_min_avg_turnover: 2_00_00_000, elig_min_experience_years: 3, elig_similar_work: 'Supplied similar shafts worth 40% of estimated value in any one of last 3 years',
      drawings_availability: 'on_portal', quantity_summary: '640 nos', delivery_period_days: 180,
      items: [{ line_no: 1, description: 'Shaft, traction motor, EN24 forged & machined, induction hardened', drawing_no: 'TM-SH-2210', material: 'EN24', qty: 640, unit: 'nos' }],
      published_at: at(-9, 10), prebid_at: at(2, 11), bid_end_at: at(12), bid_opening_at: at(12, 16), corrigendum_count: 1, bid_end_extensions: 1,
      approved_makes: ['Make-A forgings (approved source)', 'Make-B forgings (approved source)'],
      ai_extracted_at: at(-1, 9),
      ai_summary: {
        model: 'claude-opus-5-5', source: 'Tender document (sample)',
        summary: 'Supply of 640 EN24 forged and induction-hardened traction motor shafts to drawing TM-SH-2210, two-bid, L1 evaluation. RDSO-approved vendors only; forgings from listed approved sources; delivery within 180 days in 4 lots.',
        scope: [{ text: '640 shafts, EN24 forged, rough + finish machined, induction hardened to 50-55 HRC, MPI tested', page: 4 }, { text: 'Delivery in 4 equal lots starting 60 days from PO', page: 5 }],
        eligibility: [
          { criterion: 'Vendor registration', text: 'Bidder must be RDSO-approved for traction motor shafts on the date of bid opening', page: 7 },
          { criterion: 'Turnover', text: 'Average annual turnover of Rs 2 Cr in the last 3 financial years', page: 7 },
          { criterion: 'Past performance', text: 'Supplied similar items worth 40% of estimated value in any one of the last 3 years', page: 8 },
        ],
        required_documents: [{ text: 'RDSO approval letter', page: 9 }, { text: 'CA-certified turnover statement (3 years)', page: 9 }, { text: 'Past POs and completion certificates', page: 9 }, { text: 'MSE (Udyam) certificate for EMD exemption', page: 10 }],
        key_dates: [{ label: 'Pre-bid meeting', text: 'At the stores office, 11:00 IST', page: 2 }, { label: 'Bid end', text: 'Extended by corrigendum 1', page: 1 }],
        financials: [{ label: 'EMD', text: 'Rs 2.7 L; MSEs exempt on Udyam certificate', page: 3 }, { label: 'Performance security', text: '5% of PO value, valid 60 days beyond warranty', page: 11 }, { label: 'Payment', text: '90% on receipt and inspection, 10% after acceptance', page: 12 }],
        risks: [{ severity: 'high', text: 'Forgings must come from listed approved sources only - check supplier lead time', page: 6 }, { severity: 'medium', text: 'Liquidated damages 0.5% per week, capped at 10%', page: 12 }, { severity: 'low', text: 'Third-party inspection charges borne by supplier', page: 11 }],
        approved_makes: ['Make-A forgings (approved source)', 'Make-B forgings (approved source)'],
        extracted: { elig_min_avg_turnover: 20000000, required_certifications: ['iso_9001'], delivery_period_days: 180 },
      },
    }),
    T({
      id: 's-t03', source_portal: 'defproc', source_portal_name: 'Defence eProcurement', portal_tender_id: '2026_MES_552019_1', reference_no: 'CWE/BPL/2026-27/14',
      source_url: 'https://defproc.gov.in/nicgep/app', ingest_channel: 'csv',
      title: 'Fabrication and erection of steel structure for vehicle shed at a military station',
      buyer: 'Military engineering services, Bhopal zone', organisation: 'Military engineering services, Bhopal zone', sector: 'Defence', industry: 'defence',
      state: 'MP', city: 'Bhopal', site_state: 'MP', site_location: 'Military station, Bhopal',
      procurement_category: 'works', procurement_type: 'open', bid_system: 'two_bid',
      value: 9_60_00_000, emd_amount: 9_80_000, emd_exempt_mse: false, tender_fee: 1_000, pbg_pct: 3, jv_allowed: true,
      elig_min_avg_turnover: 6_00_00_000, elig_similar_work: 'Three similar works of 40% or two of 60% or one of 80% of estimated cost in last 7 years',
      elig_similar_work_min_value: 7_68_00_000, contractor_class_required: 'MES Class C or above', bidder_type: 'contractor',
      process_tags: ['structural_erection', 'fabrication_welding', 'civil_industrial'], materials: ['carbon_alloy_steel'],
      prebid_at: at(4, 11), bid_end_at: at(18), delivery_period_days: 270,
    }),
    T({
      id: 's-t04', source_portal: 'state_eproc', source_portal_name: 'Maharashtra eTenders', portal_tender_id: '2026_DOI_998812_1', reference_no: 'GTR/AMC/2026/03',
      source_url: 'https://mahatenders.gov.in/nicgep/app', ingest_channel: 'csv',
      title: 'Annual maintenance contract of CNC machines (VMC and turning centres) at government tool room',
      buyer: 'State government tool room, Pune', organisation: 'State government tool room', sector: 'Government', industry: 'general',
      state: 'MH', city: 'Pune', site_state: 'MH', site_location: 'Pune',
      procurement_category: 'amc', procurement_type: 'open', value: 22_00_000, emd_amount: 44_000, emd_exempt_mse: true,
      process_tags: ['amc_om', 'machine_overhaul'], elig_min_avg_turnover: 30_00_000, bid_end_at: at(9),
    }),
    T({
      id: 's-t05', source_portal: 'gem', source_portal_name: 'GeM', portal_tender_id: 'GEM/2026/R/6790011', reference_no: 'GEM/2026/R/6790011', ingest_channel: 'crawler',
      title: 'Stainless steel 316 machined fittings and fasteners for water treatment skids',
      buyer: 'State water utility', organisation: 'State water utility', sector: 'Government', state: 'GJ', city: 'Vadodara',
      procurement_category: 'goods', procurement_type: 'gem_ra', reverse_auction: true, value: 6_20_000, emd_amount: null,
      quantity_summary: '3,500 nos', bid_end_at: at(3),
    }),
    T({
      id: 's-t06', source_portal: 'psu', source_portal_name: 'Power PSU eTender', portal_tender_id: 'PWR/ER/2026/1180', reference_no: 'PWR/ER/2026/1180',
      title: 'Repair and reclamation of turbine components — journal build-up, machining and grinding',
      buyer: 'Power generation PSU, eastern region', organisation: 'Power generation PSU, eastern region', sector: 'PSU', industry: 'power',
      state: 'WB', city: 'Durgapur', site_state: 'WB', procurement_category: 'job_work', procurement_type: 'limited',
      value: 48_00_000, emd_amount: 96_000, emd_exempt_mse: true, required_certifications: ['iso_9001'],
      process_tags: ['repair_reclamation', 'cylindrical_grinding', 'cnc_turning'], materials: ['carbon_alloy_steel', 'stainless_steel'], bid_end_at: at(14),
    }),
    T({
      id: 's-t07', source_portal: 'private', source_portal_name: 'Open Machining', portal_tender_id: 'OM-RFQ-2611', ingest_channel: 'buyer',
      title: '5-axis machined Ti-6Al-4V brackets — 120 nos (first article + batch)',
      buyer: 'Tier-1 aerospace supplier, Hyderabad', sector: 'Private', industry: 'aerospace', state: 'TS', city: 'Hyderabad',
      procurement_category: 'goods', procurement_type: 'rfq', value: 35_00_000, required_certifications: ['as9100'],
      bid_mode: 'on_platform', verified_buyer: true, posted_by: 's-u-pvt', posted_by_role: 'private_buyer',
      drawings_availability: 'on_request', delivery_period_days: 60, quantity_summary: '120 nos',
      items: [
        { line_no: 1, description: 'Bracket, 5-axis machined, Ti-6Al-4V, FAI per AS9102', drawing_no: 'BR-7781 Rev A', material: 'Ti-6Al-4V', qty: 20, unit: 'nos' },
        { line_no: 2, description: 'Bracket, production batch', drawing_no: 'BR-7781 Rev A', material: 'Ti-6Al-4V', qty: 100, unit: 'nos' },
      ],
      bid_end_at: at(10),
    }),
    T({
      id: 's-t08', source_portal: 'private', source_portal_name: 'Open Machining', portal_tender_id: 'OM-RFQ-2612', ingest_channel: 'buyer',
      title: 'Sheet metal control enclosures with powder coating — 800 sets',
      buyer: 'Tier-1 aerospace supplier, Hyderabad', sector: 'Private', industry: 'heavy_engineering', state: 'MH', city: 'Pune',
      procurement_category: 'goods', procurement_type: 'rfq', value: 28_00_000, visibility: 'invite_only', bid_mode: 'on_platform',
      verified_buyer: true, posted_by: 's-u-pvt', posted_by_role: 'private_buyer',
      process_tags: ['sheet_metal', 'press_brake_bending', 'surface_treatment'], materials: ['carbon_alloy_steel'], bid_end_at: at(6),
    }),
    T({
      id: 's-t09', source_portal: 'private', source_portal_name: 'Open Machining', portal_tender_id: 'OM-RFQ-2598', ingest_channel: 'buyer',
      title: 'CNC turned brass inserts M6/M8 — 50,000 nos',
      buyer: 'Tier-1 aerospace supplier, Hyderabad', sector: 'Private', state: 'TS', city: 'Hyderabad',
      procurement_category: 'goods', procurement_type: 'rfq', value: 9_00_000, bid_mode: 'on_platform', verified_buyer: true,
      posted_by: 's-u-pvt', posted_by_role: 'private_buyer', process_tags: ['cnc_turning', 'swiss_turning'], materials: ['copper_alloys'],
      items: [
        { line_no: 1, description: 'Insert M6, CW614N brass, knurled', part_no: 'INS-M6-12', qty: 30000, unit: 'nos' },
        { line_no: 2, description: 'Insert M8, CW614N brass, knurled', part_no: 'INS-M8-14', qty: 20000, unit: 'nos' },
      ],
      published_at: at(-14), bid_end_at: at(-2),
    }),
    T({
      id: 's-t10', source_portal: 'defproc', source_portal_name: 'Defence eProcurement', portal_tender_id: '2026_DPSU_604411_1', reference_no: 'IND/EOI/2026/09',
      source_url: 'https://defproc.gov.in/nicgep/app', ingest_channel: 'buyer',
      title: 'EOI: indigenisation of hydraulic actuator spares (rods, cylinders, end fittings)',
      buyer: 'Defence PSU, aerospace division', organisation: 'Defence PSU, aerospace division', department: 'Indigenisation cell',
      sector: 'Defence', industry: 'defence', state: 'KA', city: 'Bengaluru', procurement_category: 'goods', procurement_type: 'eoi',
      verified_buyer: true, posted_by: 's-u-govt', posted_by_role: 'govt_buyer', drawings_availability: 'restricted',
      required_certifications: ['iso_9001'], mse_relaxation: true, ppp_mii: 'class_i_only', admin_tags: ['indigenisation'],
      process_tags: ['cnc_turning', 'cylindrical_grinding', 'honing_lapping', 'reverse_engineering'], materials: ['stainless_steel', 'carbon_alloy_steel'],
      bid_end_at: at(20),
    }),
    T({
      id: 's-t11', source_portal: 'defproc', source_portal_name: 'Defence eProcurement', portal_tender_id: '2026_DPSU_587002_1', reference_no: 'LG/PIN/2026/02',
      title: 'Precision ground pins and bushes for landing gear overhaul',
      buyer: 'Defence PSU, aerospace division', organisation: 'Defence PSU, aerospace division', sector: 'Defence', industry: 'defence',
      state: 'KA', procurement_category: 'goods', procurement_type: 'limited', value: 42_00_000, posted_by: 's-u-govt', posted_by_role: 'govt_buyer',
      verified_buyer: true, lifecycle: 'awarded', bid_end_at: at(-40), published_at: at(-70),
      bidder_count: 4, l1_bidder: 'Precision machining unit, Peenya (KA)', l1_value: 36_80_000,
      result_bidders: [{ name: 'Precision machining unit, Peenya (KA)', rank: 1, quoted_value: 36_80_000, outcome: 'won' }, { name: 'Aerospace machining unit, Hyderabad (TS)', rank: 2, quoted_value: 39_40_000, outcome: 'lost' }, { name: 'Turned components maker, Pune (MH)', rank: 3, quoted_value: 41_10_000, outcome: 'lost' }, { name: 'Gear manufacturing unit, Coimbatore (TN)', rank: null, quoted_value: null, outcome: 'disqualified' }], awarded_to: 'Precision machining unit, Peenya (KA)',
      awarded_value: 36_80_000, award_date: day(-12), result_source_url: 'https://defproc.gov.in/nicgep/app',
      process_tags: ['cylindrical_grinding', 'cnc_turning'], materials: ['carbon_alloy_steel'],
    }),
    T({
      id: 's-t12', source_portal: 'cppp', source_portal_name: 'CPPP', portal_tender_id: '2026_SIG_331908_1', reference_no: 'SIG/PUR/2026/31',
      title: 'Supply of CNC turned components for signalling equipment',
      buyer: 'Railway signalling PSU', organisation: 'Railway signalling PSU', sector: 'PSU', industry: 'railways', state: 'UP',
      procurement_category: 'goods', procurement_type: 'open', value: 64_00_000, lifecycle: 'awarded', bid_end_at: at(-55), published_at: at(-80),
      bidder_count: 6, l1_bidder: 'Turned components maker, Pune (MH)', l1_value: 51_20_000,
      result_bidders: [{ name: 'Turned components maker, Pune (MH)', rank: 1, quoted_value: 51_20_000, outcome: 'won' }, { name: 'Precision machining unit, Peenya (KA)', rank: 2, quoted_value: 53_90_000, outcome: 'lost' }, { name: 'Casting & forging unit, Rajkot (GJ)', rank: 3, quoted_value: 58_00_000, outcome: 'lost' }], awarded_to: 'Turned components maker, Pune (MH)',
      awarded_value: 51_20_000, award_date: day(-20), result_source_url: 'https://eprocure.gov.in/cppp/',
      process_tags: ['cnc_turning'], materials: ['stainless_steel', 'copper_alloys'],
    }),
    T({
      id: 's-t13', source_portal: 'state_eproc', source_portal_name: 'Maharashtra eTenders', portal_tender_id: '2026_IDC_771240_1', reference_no: 'IDC/NSK/2026/08',
      title: 'Construction of pre-engineered industrial shed for common facility centre',
      buyer: 'State industrial development corporation', organisation: 'State industrial development corporation', sector: 'Government',
      state: 'MH', site_state: 'MH', site_location: 'Nashik', procurement_category: 'works', procurement_type: 'open', value: 3_10_00_000,
      lifecycle: 'awarded', bid_end_at: at(-62), published_at: at(-95), bidder_count: 9, l1_bidder: 'Fabrication & erection contractor, Nashik (MH)',
      l1_value: 2_86_00_000, awarded_to: 'Fabrication & erection contractor, Nashik (MH)',
      result_bidders: [{ name: 'Fabrication & erection contractor, Nashik (MH)', rank: 1, quoted_value: 2_86_00_000, outcome: 'won' }, { name: 'Structural fabricator, Faridabad (HR)', rank: 2, quoted_value: 2_97_50_000, outcome: 'lost' }], awarded_value: 2_86_00_000, award_date: day(-30),
      result_source_url: 'https://mahatenders.gov.in/nicgep/app', process_tags: ['structural_erection', 'civil_industrial'],
    }),
    T({
      id: 's-t14', source_portal: 'ireps', source_portal_name: 'IREPS', portal_tender_id: '05261147', reference_no: 'NR/LKO/2026/1147',
      title: 'Gear hobbing and spline cutting of axle drive components (job work)',
      buyer: 'Zonal railway workshop, Lucknow', organisation: 'Zonal railway workshop', sector: 'Railways', industry: 'railways',
      state: 'UP', city: 'Lucknow', procurement_category: 'job_work', procurement_type: 'open', value: 12_50_000, emd_amount: 25_000,
      emd_exempt_mse: true, process_tags: ['gear_hobbing', 'gear_shaping'], materials: ['carbon_alloy_steel'], bid_end_at: at(7),
    }),
    T({
      id: 's-t15', source_portal: 'cppp', source_portal_name: 'CPPP', portal_tender_id: '2026_TRC_402115_1', reference_no: 'TRC/BLR/2026/22',
      title: 'Wire-cut EDM and jig grinding of press tool components',
      buyer: 'Central tool room and training centre, Bengaluru', organisation: 'Central tool room', sector: 'Government', state: 'KA', city: 'Bengaluru',
      procurement_category: 'goods', procurement_type: 'limited', value: 4_20_000, emd_amount: 8_400, emd_exempt_mse: true,
      process_tags: ['wire_edm', 'surface_grinding', 'tooling_dies'], materials: ['tool_steel'], bid_end_at: at(15),
    }),
    T({
      id: 's-t16', source_portal: 'state_eproc', source_portal_name: 'Tamil Nadu eTenders', portal_tender_id: '2026_PWD_210488_1', reference_no: 'PWD/ELE/2026/41',
      title: 'Electrical works for workshop expansion including substation and cabling',
      buyer: 'State public works department, electrical wing', organisation: 'State public works department, electrical wing', sector: 'Government', state: 'TN', site_state: 'TN',
      site_location: 'Hosur', procurement_category: 'works', procurement_type: 'open', value: 86_00_000, emd_amount: 1_72_000,
      process_tags: ['electrical_works'], bid_end_at: at(11),
    }),
    T({
      id: 's-t17', source_portal: 'private', source_portal_name: 'Open Machining', portal_tender_id: 'OM-RFQ-2615', ingest_channel: 'buyer',
      title: 'CNC milled fixture plates with dowel and tapped holes — 40 nos',
      buyer: 'Automotive component maker, Chennai', sector: 'Private', industry: 'automotive', state: 'TN', procurement_category: 'goods',
      procurement_type: 'rfq', value: 3_60_000, bid_mode: 'on_platform', moderation_status: 'pending', posted_by: 's-u-pvt2', posted_by_role: 'private_buyer',
      process_tags: ['cnc_milling', 'jigs_fixtures'], materials: ['carbon_alloy_steel'], bid_end_at: at(13),
    }),
    ...historicalAwards(),
  ];
}

function historicalAwards(): Tender[] {
  const rows: [string, string, string, string, string, number, number, string[], string, [string, number][]][] = [
    ['s-t18', 'gem', 'Railway production unit, Chennai', 'Railways', 'TN', 28_00_000, -95, ['cnc_turning'], 'CNC turned bogie pins (2,000 nos)', [['Turned components maker, Pune (MH)', 24_10_000], ['Precision machining unit, Peenya (KA)', 25_30_000], ['Gear manufacturing unit, Coimbatore (TN)', 27_90_000]]],
    ['s-t19', 'defproc', 'Defence PSU, aerospace division', 'Defence', 'KA', 74_00_000, -130, ['five_axis_milling', 'cmm_inspection'], '5-axis machined titanium fittings for airframe', [['Aerospace machining unit, Hyderabad (TS)', 69_50_000], ['Precision machining unit, Peenya (KA)', 71_20_000]]],
    ['s-t20', 'cppp', 'Power generation PSU, eastern region', 'PSU', 'WB', 1_10_00_000, -160, ['repair_reclamation', 'plant_shutdown'], 'Annual shutdown job: turbine bearing and journal reclamation', [['Repair & reclamation services, Kolkata (WB)', 96_00_000], ['Fabrication & erection contractor, Nashik (MH)', 1_04_00_000]]],
    ['s-t21', 'gem', 'Railway production unit, Chennai', 'Railways', 'TN', 46_00_000, -200, ['gear_hobbing', 'heat_treatment'], 'Hardened spur gears for traction drive (spares)', [['Gear manufacturing unit, Coimbatore (TN)', 41_80_000], ['Turned components maker, Pune (MH)', 44_00_000], ['Precision machining unit, Peenya (KA)', 45_10_000]]],
    ['s-t22', 'state_eproc', 'State public works department, electrical wing', 'Government', 'TN', 64_00_000, -230, ['electrical_works'], 'Electrical works for tool room building', [['Electrical contractor, Chennai (TN)', 59_00_000], ['Fabrication & erection contractor, Nashik (MH)', 63_40_000]]],
    ['s-t23', 'defproc', 'Military engineering services, Bhopal zone', 'Defence', 'MP', 3_80_00_000, -260, ['structural_erection', 'civil_industrial'], 'Construction of workshop shed with EOT crane gantry', [['Structural fabricator, Faridabad (HR)', 3_49_00_000], ['Fabrication & erection contractor, Nashik (MH)', 3_55_00_000]]],
  ];
  return rows.map(([id, portal, buyer, sector, state, value, ago, procs, title, bids]) =>
    T({
      id, source_portal: portal, source_portal_name: portal === 'gem' ? 'GeM' : portal === 'cppp' ? 'CPPP' : portal === 'defproc' ? 'Defence eProcurement' : 'State eProcurement',
      portal_tender_id: 'HIST-' + id.toUpperCase(), title, buyer, organisation: buyer, sector, state,
      procurement_category: procs.some((p) => ['electrical_works', 'structural_erection', 'civil_industrial', 'plant_shutdown', 'repair_reclamation'].includes(p)) ? 'works' : 'goods',
      procurement_type: portal === 'gem' ? 'gem_bid' : 'open', value, lifecycle: 'awarded', published_at: at(ago - 30), bid_end_at: at(ago),
      process_tags: procs, bidder_count: bids.length, l1_bidder: bids[0][0], l1_value: bids[0][1], awarded_to: bids[0][0], awarded_value: bids[0][1],
      award_date: day(ago + 20), result_source_url: 'https://eprocure.gov.in/cppp/',
      result_bidders: bids.map(([name, v], i) => ({ name, rank: i + 1, quoted_value: v, outcome: i === 0 ? 'won' : 'lost' })),
    })
  );
}

export function sampleCapabilities(): Capability[] {
  return [
    C({
      id: 's-c-mfg', owner_id: DEMO_USERS.manufacturer, managed_by_admin: false, kind: 'manufacturer',
      display_name: 'Raghu Precision Engineering (demo)', public_alias: 'Precision machining unit, Peenya (KA)', msme_category: 'small',
      year_established: 2009, state: 'KA', city: 'Bengaluru', states_served: ['KA', 'TN', 'TS', 'MH'],
      processes: ['cnc_turning', 'cnc_milling', 'five_axis_milling', 'wire_edm', 'cylindrical_grinding', 'cmm_inspection'],
      materials: ['aluminium', 'stainless_steel', 'carbon_alloy_steel', 'titanium'], max_part_size_mm: 800, best_tolerance_mm: 0.005,
      machines: [{ type: 'VMC', count: 6, envelope: '1000×500×500' }, { type: 'Turning centre', count: 5 }, { type: '5-axis', count: 1, axes: 5 }, { type: 'Wire EDM', count: 1 }, { type: 'CMM', count: 1 }],
      certifications: [{ code: 'iso_9001', valid_till: day(400), verified: true }, { code: 'as9100', valid_till: day(250), verified: false }],
      registrations: ['gem_seller', 'cppp', 'dpsu_aero'], avg_turnover_3y: 14_00_00_000, min_order_value: 2_00_000, max_order_value: 5_00_00_000,
      teaming_roles: ['lead', 'subcontractor', 'capacity_provider'], spare_capacity_note: '5-axis and HMC about 45% free next quarter',
      whatsapp_number: '919800000001', whatsapp_opt_in: true, allow_buyer_contact: true, verification_level: 'documents_checked', completeness: 92,
    }),
    C({
      id: 's-c-con', owner_id: DEMO_USERS.contractor, managed_by_admin: false, kind: 'contractor',
      display_name: 'Sahyadri Engineering Contractors (demo)', public_alias: 'Fabrication & erection contractor, Nashik (MH)', msme_category: 'medium',
      year_established: 2001, state: 'MH', city: 'Nashik', states_served: ['MH', 'GJ', 'MP', 'KA'],
      processes: ['fabrication_welding', 'heavy_fabrication', 'structural_erection', 'mechanical_erection', 'amc_om', 'civil_industrial', 'plant_shutdown', 'piping'],
      materials: ['carbon_alloy_steel', 'stainless_steel'], certifications: [{ code: 'iso_9001', valid_till: day(300), verified: true }, { code: 'iso_3834', valid_till: day(200) }],
      registrations: ['state_pwd', 'psu_power'], contractor_classes: [{ authority: 'Maharashtra PWD', class: 'Class II', value_limit: 5_00_00_000 }],
      largest_similar_work_value: 4_20_00_000, peak_workforce: 180, avg_turnover_3y: 41_00_00_000, min_order_value: 20_00_000, max_order_value: 15_00_00_000,
      teaming_roles: ['lead', 'member'], whatsapp_number: '919800000002', whatsapp_opt_in: true, completeness: 88,
    }),
    C({ id: 's-c-n1', kind: 'manufacturer', display_name: 'Turned components maker, Pune', public_alias: 'Turned components maker, Pune (MH)', msme_category: 'micro', year_established: 2015, state: 'MH', city: 'Pune', states_served: ['MH', 'GJ'], processes: ['cnc_turning', 'swiss_turning', 'turn_mill'], materials: ['copper_alloys', 'stainless_steel', 'carbon_alloy_steel'], certifications: [{ code: 'iso_9001', valid_till: day(180) }], registrations: ['gem_seller'], avg_turnover_3y: 3_20_00_000, min_order_value: 50_000, max_order_value: 80_00_000, whatsapp_number: '919800000011', whatsapp_opt_in: true, teaming_roles: ['subcontractor', 'capacity_provider'] }),
    C({ id: 's-c-n2', kind: 'manufacturer', display_name: 'Gear manufacturing unit, Coimbatore', public_alias: 'Gear manufacturing unit, Coimbatore (TN)', msme_category: 'small', year_established: 1998, state: 'TN', city: 'Coimbatore', pan_india: true, processes: ['gear_hobbing', 'gear_shaping', 'gear_grinding', 'cnc_turning', 'heat_treatment'], materials: ['carbon_alloy_steel'], certifications: [{ code: 'iso_9001', valid_till: day(320), verified: true }], registrations: ['rdso_approved', 'ireps', 'gem_seller'], avg_turnover_3y: 9_50_00_000, min_order_value: 1_00_000, max_order_value: 2_00_00_000, whatsapp_number: '919800000012', whatsapp_opt_in: true, verification_level: 'documents_checked' }),
    C({ id: 's-c-n3', kind: 'manufacturer', display_name: 'Casting & forging unit, Rajkot', public_alias: 'Casting & forging unit, Rajkot (GJ)', msme_category: 'small', year_established: 2004, state: 'GJ', city: 'Rajkot', states_served: ['GJ', 'MH', 'RJ'], processes: ['casting', 'forging', 'cnc_turning', 'cnc_milling'], materials: ['cast_iron', 'carbon_alloy_steel', 'aluminium'], certifications: [{ code: 'iso_9001', valid_till: day(150) }], avg_turnover_3y: 6_00_00_000, min_order_value: 2_00_000, max_order_value: 1_50_00_000, teaming_roles: ['subcontractor'] }),
    C({ id: 's-c-n4', kind: 'manufacturer', display_name: 'Aerospace machining unit, Hyderabad', public_alias: 'Aerospace machining unit, Hyderabad (TS)', msme_category: 'medium', year_established: 2011, state: 'TS', city: 'Hyderabad', states_served: ['TS', 'KA', 'AP'], processes: ['five_axis_milling', 'cnc_milling', 'cnc_turning', 'cmm_inspection'], materials: ['titanium', 'aluminium', 'nickel_alloy', 'stainless_steel'], certifications: [{ code: 'as9100', valid_till: day(500), verified: true }, { code: 'iso_9001', valid_till: day(500), verified: true }, { code: 'nadcap', valid_till: day(200) }], registrations: ['dpsu_aero', 'drdo_lab', 'isro_centre'], avg_turnover_3y: 38_00_00_000, min_order_value: 5_00_000, max_order_value: 10_00_00_000, verification_level: 'site_audited', allow_buyer_contact: true }),
    C({ id: 's-c-n5', kind: 'manufacturer', display_name: 'Sheet metal works, Ludhiana', public_alias: 'Sheet metal works, Ludhiana (PB)', msme_category: 'micro', year_established: 2017, state: 'PB', city: 'Ludhiana', states_served: ['PB', 'HR', 'DL', 'UP'], processes: ['sheet_metal', 'laser_cutting', 'press_brake_bending', 'fabrication_welding', 'surface_treatment'], materials: ['carbon_alloy_steel', 'stainless_steel', 'aluminium'], certifications: [{ code: 'iso_9001', valid_till: day(90) }], registrations: ['gem_seller'], avg_turnover_3y: 2_10_00_000, min_order_value: 50_000, max_order_value: 60_00_000, dpiit_startup: true }),
    C({ id: 's-c-n6', kind: 'manufacturer', display_name: 'Heat treatment & plating shop, Chennai', public_alias: 'Heat treatment & plating shop, Chennai (TN)', msme_category: 'small', year_established: 2006, state: 'TN', city: 'Chennai', states_served: ['TN', 'KA', 'AP'], processes: ['heat_treatment', 'surface_treatment', 'ndt'], materials: ['carbon_alloy_steel', 'stainless_steel', 'tool_steel'], certifications: [{ code: 'iso_9001', valid_till: day(260) }, { code: 'nabl_lab', valid_till: day(260) }], avg_turnover_3y: 4_80_00_000, teaming_roles: ['subcontractor'] }),
    C({ id: 's-c-n7', kind: 'contractor', display_name: 'Structural fabricator, Faridabad', public_alias: 'Structural fabricator, Faridabad (HR)', msme_category: 'small', year_established: 2008, state: 'HR', city: 'Faridabad', states_served: ['HR', 'DL', 'UP', 'RJ', 'PB'], processes: ['heavy_fabrication', 'structural_erection', 'fabrication_welding', 'piping'], materials: ['carbon_alloy_steel'], certifications: [{ code: 'iso_3834', valid_till: day(330) }], registrations: ['cpwd_enlisted', 'mes_enlisted'], contractor_classes: [{ authority: 'MES', class: 'Class C' }], largest_similar_work_value: 2_10_00_000, avg_turnover_3y: 12_00_00_000, min_order_value: 10_00_000, max_order_value: 6_00_00_000, teaming_roles: ['lead', 'member'] }),
    C({ id: 's-c-n8', kind: 'contractor', display_name: 'Repair & reclamation services, Kolkata', public_alias: 'Repair & reclamation services, Kolkata (WB)', msme_category: 'small', year_established: 2003, state: 'WB', city: 'Kolkata', states_served: ['WB', 'OD', 'JH', 'BR'], processes: ['repair_reclamation', 'cylindrical_grinding', 'cnc_turning', 'plant_shutdown', 'machine_overhaul'], materials: ['carbon_alloy_steel', 'stainless_steel'], certifications: [{ code: 'iso_9001', valid_till: day(210) }], registrations: ['psu_power', 'psu_steel'], largest_similar_work_value: 60_00_000, avg_turnover_3y: 7_50_00_000, min_order_value: 5_00_000, max_order_value: 2_00_00_000, tender_categories: ['job_work', 'services', 'amc', 'works'] }),
    C({ id: 's-c-n9', kind: 'manufacturer', display_name: 'Electronics assembly unit, Bengaluru', public_alias: 'Electronics assembly unit, Bengaluru (KA)', msme_category: 'small', year_established: 2013, state: 'KA', city: 'Bengaluru', pan_india: true, processes: ['electronics_assembly', 'cable_harness', 'mechanical_assembly'], materials: [], certifications: [{ code: 'iso_9001', valid_till: day(410) }, { code: 'as9100', valid_till: day(410) }], registrations: ['dpsu_electronics', 'gem_seller'], avg_turnover_3y: 11_00_00_000, owner_category: ['women'] }),
  ];
}

export function sampleProfiles(): Profile[] {
  const consent = at(-30);
  return [
    { id: DEMO_USERS.govt_buyer, role: 'govt_buyer', full_name: 'Purchase Officer (demo)', email: 'purchase.officer@demo.gov.in', org_name: 'Defence PSU, aerospace division', designation: 'Deputy Manager, Purchase', verification_status: 'domain_verified', consent_at: consent },
    { id: DEMO_USERS.private_buyer, role: 'private_buyer', full_name: 'Sourcing Manager (demo)', email: 'sourcing@tier1-demo.in', org_name: 'Tier-1 aerospace supplier, Hyderabad', designation: 'Strategic Sourcing Manager', verification_status: 'admin_verified', consent_at: consent },
    { id: DEMO_USERS.manufacturer, role: 'manufacturer', full_name: 'Raghu (demo)', email: 'raghu@precision-demo.in', org_name: 'Raghu Precision Engineering (demo)', whatsapp_number: '919800000001', whatsapp_opt_in: true, verification_status: 'admin_verified', consent_at: consent, last_feed_seen_at: at(-2) },
    { id: DEMO_USERS.contractor, role: 'contractor', full_name: 'Director (demo)', email: 'director@sahyadri-demo.in', org_name: 'Sahyadri Engineering Contractors (demo)', verification_status: 'admin_verified', consent_at: consent },
    { id: 's-u-pvt2', role: 'private_buyer', full_name: 'Buyer awaiting verification (demo)', email: 'buyer@auto-demo.in', org_name: 'Automotive component maker, Chennai', verification_status: 'pending', consent_at: consent },
  ];
}

export function makeSampleDb(): MemoryData {
  const now = new Date().toISOString();
  return {
    tenders: sampleTenders(),
    capabilities: sampleCapabilities(),
    profiles: sampleProfiles(),
    corrigenda: [
      {
        id: 's-cor1', tender_id: 's-t02', seq: 1, published_at: at(-1, 18), origin: 'manual', created_by: 'admin',
        summary: 'Bid end extended and pre-bid meeting added',
        changes: [
          { field: 'bid_end_at', label: 'Bid end', old: at(7), new: at(12), critical: false },
          { field: 'prebid_at', label: 'Pre-bid meeting', old: null, new: at(2, 11), critical: false },
        ],
      },
    ],
    private: [
      { tender_id: 's-t07', buyer_legal_name: 'Tier-1 aerospace supplier (demo)', contact_name: 'Sourcing Manager', contact_email: 'sourcing@tier1-demo.in', internal_ref: 'PR-44821', target_price: 32_00_000, outcome: {} },
      { tender_id: 's-t09', buyer_legal_name: 'Tier-1 aerospace supplier (demo)', internal_ref: 'PR-44310', target_price: 8_50_000, outcome: {} },
      { tender_id: 's-t10', contact_name: 'Purchase Officer', outcome: {} },
    ],
    pipeline: [
      { id: 's-p1', user_id: DEMO_USERS.manufacturer, tender_id: 's-t01', stage: 'evaluating', user_tags: ['defence', 'drawing-ok'], notes: 'Check anodising subcontractor lead time.', seen_corrigendum_count: 0, created_at: at(-3) },
      { id: 's-p2', user_id: DEMO_USERS.manufacturer, tender_id: 's-t02', stage: 'preparing', user_tags: ['railways'], quote_value: 1_18_00_000, notes: 'Need RDSO registration — asked Open Machining.', seen_corrigendum_count: 0, created_at: at(-6) },
      { id: 's-p3', user_id: DEMO_USERS.manufacturer, tender_id: 's-t15', stage: 'watching', user_tags: [], seen_corrigendum_count: 0, created_at: at(-1) },
      { id: 's-p4', user_id: DEMO_USERS.manufacturer, tender_id: 's-t11', stage: 'won', user_tags: ['defence'], quote_value: 36_80_000, seen_corrigendum_count: 0, created_at: at(-60) },
      { id: 's-p5', user_id: DEMO_USERS.contractor, tender_id: 's-t03', stage: 'preparing', user_tags: ['mes'], notes: 'Similar-work gap: looking for JV partner.', seen_corrigendum_count: 0, created_at: at(-2) },
      { id: 's-p6', user_id: DEMO_USERS.contractor, tender_id: 's-t04', stage: 'watching', user_tags: [], seen_corrigendum_count: 0, created_at: at(-1) },
    ],
    saved_searches: [
      { id: 's-ss1', user_id: DEMO_USERS.manufacturer, name: 'Defence machining, South India', query: 'proc=cnc_milling,cnc_turning,five_axis_milling&sec=Defence&st=KA,TN,TS', frequency: 'daily', last_opened_at: at(-3), created_at: at(-20) },
      { id: 's-ss2', user_id: DEMO_USERS.contractor, name: 'Works in MH/GJ/MP above ₹50 L', query: 'cat=works&site=GJ,MH,MP&vmin=5000000', frequency: 'daily', last_opened_at: at(-5), created_at: at(-25) },
    ],
    interests: [
      { id: 's-i1', tender_id: 's-t02', user_id: DEMO_USERS.manufacturer, profile_id: 's-c-mfg', kind: 'bid_assistance', message: 'Need help with RDSO vendor registration and two-bid documentation.', details: { service: 'registration' }, status: 'in_progress', created_at: at(-4) },
      { id: 's-i2', tender_id: 's-t03', user_id: DEMO_USERS.contractor, profile_id: 's-c-con', kind: 'teaming_partner', message: 'Similar-work criterion: need a JV member with MES works.', details: { gap: 'similar_work', role: 'lead' }, status: 'new', created_at: at(-1) },
      { id: 's-i3', tender_id: 's-t03', user_id: DEMO_USERS.contractor, profile_id: 's-c-con', kind: 'subcontractor_needed', message: 'Need quotes for machined base plates and anchor bolts.', details: { needed_by: day(12), target_profile_ids: ['s-c-n3', 's-c-n7'] }, status: 'new', created_at: at(-1) },
    ],
    questions: [
      { id: 's-q1', tender_id: 's-t07', asked_by: DEMO_USERS.manufacturer, question: 'Is first-article inspection to AS9102 required for both lines or only line 1?', answer: 'Only line 1 (first article). Line 2 needs a CoC and dimensional report per lot.', answered_at: at(-1), visibility: 'all_bidders', created_at: at(-2) },
      { id: 's-q2', tender_id: 's-t07', asked_by: DEMO_USERS.manufacturer, question: 'Can raw material be supplied with mill TC from an approved stockist instead of the mill?', visibility: 'all_bidders', created_at: at(0, 9) },
    ],
    invites: [
      { id: 's-inv1', tender_id: 's-t08', profile_id: 's-c-mfg', invited_by: DEMO_USERS.private_buyer, status: 'invited', created_at: at(-1) },
      { id: 's-inv2', tender_id: 's-t08', profile_id: 's-c-n5', invited_by: DEMO_USERS.private_buyer, status: 'viewed', created_at: at(-1) },
      { id: 's-inv3', tender_id: 's-t07', profile_id: 's-c-n4', invited_by: DEMO_USERS.private_buyer, status: 'quoted', created_at: at(-3) },
    ],
    bids: [
      { id: 's-b1', tender_id: 's-t09', profile_id: 's-c-n1', submitted_by: 's-u-n1', total_amount: 7_95_000, gst_pct: 18, price_basis: 'for_destination', lead_time_days: 35, validity_days: 90, status: 'submitted', revision: 1, submitted_at: at(-3) },
      { id: 's-b2', tender_id: 's-t09', profile_id: 's-c-mfg', submitted_by: DEMO_USERS.manufacturer, total_amount: 8_40_000, gst_pct: 18, price_basis: 'ex_works', lead_time_days: 28, validity_days: 60, deviations: 'Knurl pitch 0.8 instead of 0.7 unless drawing mandates.', status: 'submitted', revision: 2, submitted_at: at(-2) },
      { id: 's-b3', tender_id: 's-t09', profile_id: 's-c-n3', submitted_by: 's-u-n3', total_amount: 9_10_000, gst_pct: 18, price_basis: 'for_destination', lead_time_days: 45, validity_days: 90, status: 'submitted', revision: 1, submitted_at: at(-4) },
      { id: 's-b4', tender_id: 's-t07', profile_id: 's-c-n4', submitted_by: 's-u-n4', total_amount: 33_50_000, gst_pct: 18, price_basis: 'for_destination', lead_time_days: 55, validity_days: 90, status: 'submitted', revision: 1, submitted_at: at(-1) },
    ],
    outreach: [
      { id: 's-o1', tender_id: 's-t10', profile_id: 's-c-mfg', channel: 'whatsapp_link', message: 'Tender notice (standard template)', actor: 'admin', created_at: at(-2) },
      { id: 's-o2', tender_id: 's-t10', profile_id: 's-c-n4', channel: 'whatsapp_link', message: 'Tender notice (standard template)', actor: 'admin', created_at: at(-2) },
      { id: 's-o3', tender_id: 's-t10', profile_id: 's-c-n6', channel: 'email', message: 'Tender notice (standard template)', actor: 'admin', created_at: at(-1) },
    ],
    matches: [],
    notifications: [
      { id: 's-n1', user_id: DEMO_USERS.manufacturer, kind: 'corrigendum', title: 'Corrigendum: EN24 traction motor shafts', body: 'Bid end extended and pre-bid meeting added.', link: '/tenders/s-t02#corrigenda', created_at: at(-1, 18) },
      { id: 's-n2', user_id: DEMO_USERS.manufacturer, kind: 'invite', title: 'Invited to quote: Sheet metal control enclosures', body: 'A verified private buyer invited you to an RFQ.', link: '/tenders/s-t08', created_at: at(-1, 10) },
      { id: 's-n3', user_id: DEMO_USERS.manufacturer, kind: 'saved_search', title: '2 new tenders for "Defence machining, South India"', link: '/tenders/all?proc=cnc_milling,cnc_turning,five_axis_milling&sec=Defence&st=KA,TN,TS', created_at: at(0, 7) },
      { id: 's-n4', user_id: DEMO_USERS.manufacturer, kind: 'guarantee_expiry', title: 'Bank guarantee expires in 21 days', body: 'PBG for landing gear pins - request release or extension.', link: '/tenders/dashboard/guarantees', created_at: at(0, 7) },
      { id: 's-n5', user_id: DEMO_USERS.contractor, kind: 'deadline', title: 'Pre-bid meeting in 4 days: vehicle shed (MES)', link: '/tenders/s-t03', created_at: at(0, 7) },
    ],
    guarantees: [
      { id: 's-g1', user_id: DEMO_USERS.manufacturer, tender_id: 's-t11', tender_label: 'Landing gear pins and bushes', kind: 'pbg', instrument: 'bg', amount: 1_84_000, issuer: 'Public sector bank, Peenya branch', number: 'BG/2026/0412', issued_on: day(-12), expires_on: day(21), claim_until: day(51), status: 'active', created_at: at(-12) },
      { id: 's-g2', user_id: DEMO_USERS.manufacturer, tender_id: 's-t02', tender_label: 'EN24 traction motor shafts', kind: 'emd', instrument: 'bsd', amount: 0, status: 'active', notes: 'MSE exempt - bid security declaration submitted', created_at: at(-2) },
      { id: 's-g3', user_id: DEMO_USERS.contractor, tender_id: 's-t03', tender_label: 'Vehicle shed (MES)', kind: 'emd', instrument: 'surety', amount: 9_80_000, issuer: 'General insurer (surety bond)', number: 'SB-7781', issued_on: day(-1), expires_on: day(200), status: 'active', created_at: at(-1) },
    ],
    vault: [
      { id: 's-d1', user_id: DEMO_USERS.manufacturer, doc_type: 'udyam', title: 'Udyam registration (Small)', number: 'UDYAM-KR-03-00XXXXX', valid_till: null, created_at: at(-90) },
      { id: 's-d2', user_id: DEMO_USERS.manufacturer, doc_type: 'iso', title: 'ISO 9001:2015 certificate', number: 'QMS/2024/118', valid_till: day(400), created_at: at(-90) },
      { id: 's-d3', user_id: DEMO_USERS.manufacturer, doc_type: 'iso', title: 'AS9100D certificate', valid_till: day(25), created_at: at(-90) },
      { id: 's-d4', user_id: DEMO_USERS.manufacturer, doc_type: 'ca_turnover', title: 'CA turnover certificate FY22-FY25', created_at: at(-30) },
      { id: 's-d5', user_id: DEMO_USERS.manufacturer, doc_type: 'gst', title: 'GST registration', number: '29XXXXX1234X1ZX', created_at: at(-90) },
    ],
    api_keys: [],
    audit: [
      { id: 1, actor_label: 'private_buyer:sourcing@tier1-demo.in', action: 'tender.create', entity: 'tender', entity_id: 's-t07', detail: {}, at: at(-5) },
      { id: 2, actor_label: 'admin', action: 'tender.approve', entity: 'tender', entity_id: 's-t07', detail: {}, at: at(-5) },
      { id: 3, actor_label: 'private_buyer:sourcing@tier1-demo.in', action: 'question.answer', entity: 'tender', entity_id: 's-t07', detail: { question_id: 's-q1' }, at: at(-1) },
    ],
    crawl_runs: [
      { id: 's-run1', source: 'gem', started_at: at(0, 6), finished_at: at(0, 6), ok: true, fetched: 412, inserted: 37, updated: 12, corrigenda: 3, message: 'Sample run (demo data)', detail: {} },
    ],
    crawl_state: [],
    vendors: [
      { id: 's-v1', company_name: 'Shree Ganesh CNC Works (demo)', state: 'Maharashtra', address: 'Bhosari MIDC, Pune', number_of_machines: 7, created_at: now },
      { id: 's-v2', company_name: 'Kaveri Tool Room (demo)', state: 'Karnataka', address: 'Peenya Industrial Area, Bengaluru', number_of_machines: 4, created_at: now },
    ],
    machines: [
      { id: 's-m1', vendor_id: 's-v1', machine_type: 'CNC Turning Centre', mapped_subtype: 'Turning' },
      { id: 's-m2', vendor_id: 's-v1', machine_type: 'VMC', mapped_subtype: 'Milling' },
      { id: 's-m3', vendor_id: 's-v2', machine_type: 'Wire EDM', mapped_subtype: 'Wire cut' },
      { id: 's-m4', vendor_id: 's-v2', machine_type: 'Surface Grinder', mapped_subtype: 'Grinding' },
    ],
    orders_received: [
      {
        id: 's-or1', order_no: 'OR-DEMO-0001', company_name: 'Demo Pumps Pvt Ltd (demo)', description: 'Machined pump housings and impeller shafts',
        scope_of_work: 'Machine 200 housings (CI FG260) and 400 shafts (EN19) to drawing; hardness test report; packing in wooden crates',
        quantity: 600, unit: 'pcs', quality_notes: 'First-article inspection; CMM report on 5% of housings', order_value: 1850000,
        order_date: day(-12), due_date: day(40), status: 'in_progress', drawings: [], documents: [], notes: null, created_at: at(-12),
      },
      {
        id: 's-or2', order_no: 'OR-DEMO-0002', company_name: 'Demo Rail Components (demo)', description: 'Wire-cut brackets, small batch',
        scope_of_work: '50 brackets, SS304, wire EDM + deburr', quantity: 50, unit: 'pcs', quality_notes: null, order_value: 210000,
        order_date: day(-3), due_date: day(20), status: 'received', drawings: [], documents: [], notes: null, created_at: at(-3),
      },
    ],
    orders_placed: [
      {
        id: 's-op1', order_no: 'OP-DEMO-0001', received_id: 's-or1', vendor_id: 's-v1', vendor_name: 'Shree Ganesh CNC Works (demo)',
        description: 'Impeller shafts', scope_of_work: 'Turn and grind 400 shafts EN19', quantity: 400, unit: 'pcs', quality_notes: 'Hardness 28–32 HRC',
        order_value: 640000, order_date: day(-10), due_date: day(30), status: 'in_progress', drawings: [], documents: [], notes: null, created_at: at(-10),
      },
      {
        id: 's-op2', order_no: 'OP-DEMO-0002', received_id: 's-or1', vendor_id: 's-v2', vendor_name: 'Kaveri Tool Room (demo)',
        description: 'Pump housings', scope_of_work: 'VMC machining of 200 housings', quantity: 200, unit: 'pcs', quality_notes: null,
        order_value: 720000, order_date: day(-9), due_date: day(35), status: 'placed', drawings: [], documents: [], notes: null, created_at: at(-9),
      },
    ],
  };
}
