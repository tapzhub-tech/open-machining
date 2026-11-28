// Open Machining tender vocabularies. Original to Open Machining: built from
// Indian procurement practice (GFR, MSE policy, PPP-MII) and shop-floor process
// names, not from any aggregator's taxonomy.

export type Option = { value: string; label: string };

const opts = (pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));
export const labelOf = (list: Option[], v?: string | null) => (v ? list.find((o) => o.value === v)?.label ?? v : '');

export const PORTALS = opts([
  ['gem', 'GeM'],
  ['cppp', 'CPPP (eprocure.gov.in)'],
  ['defproc', 'Defence eProcurement'],
  ['ireps', 'IREPS (Railways)'],
  ['state_eproc', 'State eProcurement'],
  ['psu', 'PSU portal'],
  ['private', 'Private buyer (on Open Machining)'],
  ['other', 'Other'],
]);

export const SECTORS = opts([
  ['Government', 'Government'],
  ['PSU', 'PSU'],
  ['Defence', 'Defence'],
  ['Railways', 'Railways'],
  ['Private', 'Private'],
]);

export const CATEGORIES = opts([
  ['goods', 'Goods / supply'],
  ['works', 'Works'],
  ['services', 'Services'],
  ['job_work', 'Job work'],
  ['amc', 'AMC / maintenance'],
  ['consultancy', 'Consultancy'],
]);

export const PROCUREMENT_TYPES = opts([
  ['open', 'Open tender'],
  ['limited', 'Limited tender'],
  ['single', 'Single tender'],
  ['eoi', 'EOI'],
  ['rfq', 'RFQ'],
  ['rfp', 'RFP'],
  ['gem_bid', 'GeM bid'],
  ['gem_ra', 'GeM reverse auction'],
  ['rate_contract', 'Rate contract'],
  ['empanelment', 'Empanelment'],
]);

export const BID_SYSTEMS = opts([
  ['single', 'Single bid'],
  ['two_bid', 'Two-bid (technical + financial)'],
  ['three_bid', 'Three-bid'],
]);

export const MII_OPTIONS = opts([
  ['class_i_only', 'Class-I local suppliers only'],
  ['class_i_ii', 'Class-I and Class-II'],
  ['not_applicable', 'Not applicable'],
]);

export const INDUSTRIES = opts([
  ['defence', 'Defence'],
  ['aerospace', 'Aerospace'],
  ['railways', 'Railways'],
  ['power', 'Power & energy'],
  ['oil_gas', 'Oil & gas'],
  ['automotive', 'Automotive'],
  ['heavy_engineering', 'Heavy engineering'],
  ['infrastructure', 'Infrastructure'],
  ['general', 'General'],
]);

export const LIFECYCLES = opts([
  ['open', 'Open'],
  ['under_evaluation', 'Under evaluation'],
  ['awarded', 'Awarded'],
  ['cancelled', 'Cancelled'],
  ['closed', 'Closed'],
  ['draft', 'Draft'],
]);

export const DRAWINGS = opts([
  ['on_portal', 'Drawings on portal'],
  ['on_request', 'Drawings on request'],
  ['restricted', 'Restricted (collect from buyer)'],
  ['not_applicable', 'Not applicable'],
]);

export const BIDDER_TYPES = opts([
  ['manufacturer', 'Manufacturer'],
  ['oem', 'OEM only'],
  ['oem_or_dealer', 'OEM or authorised dealer'],
  ['contractor', 'Contractor'],
  ['service_provider', 'Service provider'],
  ['any', 'Any'],
]);

// ── Processes (with families) ───────────────────────────────────────────────
export type Process = { value: string; label: string; family: string; kw: RegExp };

export const PROCESS_FAMILIES = [
  'Turning', 'Milling', 'Grinding & finishing', 'Non-conventional', 'Gears', 'Sheet & structure',
  'Primary forming', 'Treatments', 'Assembly & electronics', 'Engineering', 'Works & services',
] as const;

export const PROCESSES: Process[] = [
  { value: 'cnc_turning', label: 'CNC turning', family: 'Turning', kw: /\bcnc\b.*turn|turned (part|component|item)|\bturning\b|machined (shaft|bush|pin|sleeve)|\bshafts?\b.*(machin|forg|turn)|(machin|forg|turn).*\bshafts?\b|bushings?\b|\bsleeves?\b.*machin/i },
  { value: 'turn_mill', label: 'Turn-mill', family: 'Turning', kw: /turn[- ]?mill|mill[- ]?turn/i },
  { value: 'swiss_turning', label: 'Swiss / sliding-head', family: 'Turning', kw: /swiss|sliding head/i },
  { value: 'conventional_turning', label: 'Conventional machining', family: 'Turning', kw: /conventional machin/i },
  { value: 'cnc_milling', label: 'CNC milling (VMC)', family: 'Milling', kw: /\bvmc\b|milling|milled|\bmachined\b|machining|precision machin/i },
  { value: 'hmc_milling', label: 'HMC milling', family: 'Milling', kw: /\bhmc\b|horizontal machining/i },
  { value: 'five_axis_milling', label: '5-axis milling', family: 'Milling', kw: /5[- ]?axis|five[- ]axis|impeller|blisk/i },
  { value: 'boring', label: 'Boring', family: 'Milling', kw: /\bboring\b|jig boring/i },
  { value: 'cylindrical_grinding', label: 'Cylindrical grinding', family: 'Grinding & finishing', kw: /cylindrical grind|grinding/i },
  { value: 'surface_grinding', label: 'Surface grinding', family: 'Grinding & finishing', kw: /surface grind/i },
  { value: 'centreless_grinding', label: 'Centreless grinding', family: 'Grinding & finishing', kw: /cent(re|er)less/i },
  { value: 'honing_lapping', label: 'Honing / lapping', family: 'Grinding & finishing', kw: /honing|lapping|superfinish/i },
  { value: 'wire_edm', label: 'Wire EDM', family: 'Non-conventional', kw: /wire[- ]?(cut|edm)/i },
  { value: 'sinker_edm', label: 'Sinker EDM', family: 'Non-conventional', kw: /\bedm\b|spark erosion/i },
  { value: 'laser_cutting', label: 'Laser cutting', family: 'Non-conventional', kw: /laser cut/i },
  { value: 'waterjet_cutting', label: 'Waterjet cutting', family: 'Non-conventional', kw: /water ?jet/i },
  { value: 'gear_hobbing', label: 'Gear hobbing', family: 'Gears', kw: /\bgear|hobbing|spline|pinion|sprocket/i },
  { value: 'gear_shaping', label: 'Gear shaping', family: 'Gears', kw: /gear shap/i },
  { value: 'gear_grinding', label: 'Gear grinding', family: 'Gears', kw: /gear grind/i },
  { value: 'sheet_metal', label: 'Sheet metal', family: 'Sheet & structure', kw: /sheet ?metal|enclosure|cabinet|panel box|\bpanel(s)?\b|chassis/i },
  { value: 'press_brake_bending', label: 'Press brake / bending', family: 'Sheet & structure', kw: /bending|press brake|pressed (part|component)|stamping/i },
  { value: 'fabrication_welding', label: 'Fabrication & welding', family: 'Sheet & structure', kw: /fabricat|weld|frame(s)?\b|bracket|stand(s)?\b|trolley/i },
  { value: 'heavy_fabrication', label: 'Heavy fabrication', family: 'Sheet & structure', kw: /heavy fabricat|structural steel|pressure vessel|tank(s)?\b|skid/i },
  { value: 'casting', label: 'Casting', family: 'Primary forming', kw: /casting|foundry|cast (iron|steel|alumin)/i },
  { value: 'forging', label: 'Forging', family: 'Primary forming', kw: /forg(ed|ing)/i },
  { value: 'injection_moulding', label: 'Injection moulding', family: 'Primary forming', kw: /mould|molded|moulded|injection|plastic (part|component)/i },
  { value: 'heat_treatment', label: 'Heat treatment', family: 'Treatments', kw: /heat treat|harden|carburi|nitrid|induction/i },
  { value: 'surface_treatment', label: 'Plating / anodising / painting', family: 'Treatments', kw: /plating|anodi|powder coat|painting|galvani|phosphat|passivat/i },
  { value: 'ndt', label: 'NDT', family: 'Treatments', kw: /\bndt\b|radiograph|ultrasonic test|dye penetrant|magnetic particle/i },
  { value: 'mechanical_assembly', label: 'Mechanical assembly', family: 'Assembly & electronics', kw: /assembl|sub-?assembl|kit\b/i },
  { value: 'electronics_assembly', label: 'Electronics assembly', family: 'Assembly & electronics', kw: /pcb|electronic|circuit board|smt\b/i },
  { value: 'cable_harness', label: 'Cable harness', family: 'Assembly & electronics', kw: /harness|cable assembl|wiring loom/i },
  { value: 'reverse_engineering', label: 'Reverse engineering', family: 'Engineering', kw: /reverse engineer|indigeni[sz]/i },
  { value: 'jigs_fixtures', label: 'Jigs & fixtures', family: 'Engineering', kw: /\bjig|fixture/i },
  { value: 'tooling_dies', label: 'Tooling & dies', family: 'Engineering', kw: /\bdie(s)?\b|tooling|press tool|mould making/i },
  { value: 'prototyping', label: 'Prototyping', family: 'Engineering', kw: /prototyp/i },
  { value: 'cmm_inspection', label: 'CMM inspection', family: 'Engineering', kw: /\bcmm\b|inspection|metrology/i },
  { value: 'mechanical_erection', label: 'Mechanical erection', family: 'Works & services', kw: /erection|installation of (machine|equipment|plant)/i },
  { value: 'structural_erection', label: 'Structural erection', family: 'Works & services', kw: /structural (work|erection)|shed|roof truss|peb\b/i },
  { value: 'piping', label: 'Piping', family: 'Works & services', kw: /piping|pipeline|pipe line/i },
  { value: 'amc_om', label: 'AMC / O&M', family: 'Works & services', kw: /\bamc\b|annual maintenance|o ?& ?m\b|operation and maintenance|\bcamc\b/i },
  { value: 'plant_shutdown', label: 'Plant shutdown jobs', family: 'Works & services', kw: /shutdown|turnaround|overhaul of (boiler|turbine)/i },
  { value: 'civil_industrial', label: 'Industrial civil works', family: 'Works & services', kw: /civil work|construction of|foundation|flooring|building/i },
  { value: 'electrical_works', label: 'Electrical works', family: 'Works & services', kw: /electrical work|substation|cabling|lighting|transformer/i },
  { value: 'repair_reclamation', label: 'Repair & reclamation', family: 'Works & services', kw: /repair|reclamation|refurbish|recondition/i },
  { value: 'job_work_machining', label: 'Job-work machining', family: 'Works & services', kw: /job ?work/i },
  { value: 'machine_overhaul', label: 'Machine overhaul / retrofit', family: 'Works & services', kw: /retrofit|overhaul|rebuild/i },
  { value: 'manpower_services', label: 'Manpower services', family: 'Works & services', kw: /manpower|outsourc|housekeeping|security service/i },
];

export const PROCESS_BY_VALUE = Object.fromEntries(PROCESSES.map((p) => [p.value, p])) as Record<string, Process>;
export const MACHINING_FAMILIES = ['Turning', 'Milling', 'Grinding & finishing', 'Non-conventional', 'Gears'];
export const processLabel = (v: string) => PROCESS_BY_VALUE[v]?.label ?? v;
export const familyOf = (v: string) => PROCESS_BY_VALUE[v]?.family;

// ── Materials ──────────────────────────────────────────────────────────────
export const MATERIALS: (Option & { kw: RegExp })[] = [
  { value: 'aluminium', label: 'Aluminium', kw: /alumin|\b(6061|6063|7075|2014|2024|5083)\b|\bhe ?(15|30)\b/i },
  { value: 'stainless_steel', label: 'Stainless steel', kw: /stainless|\bss ?(304|316|410|420|431)|17-?4 ?ph|\bss\b/i },
  { value: 'carbon_alloy_steel', label: 'Carbon & alloy steel', kw: /\ben ?(8|9|19|24|31|353)\b|mild steel|\bms\b|alloy steel|is ?2062|c45|42crmo4|carbon steel/i },
  { value: 'tool_steel', label: 'Tool steel', kw: /tool steel|\bd2\b|\bh13\b|\bohns\b|hss\b/i },
  { value: 'cast_iron', label: 'Cast iron', kw: /cast iron|\bci\b|\bsg iron|ductile iron|fg ?260/i },
  { value: 'titanium', label: 'Titanium', kw: /titanium|ti-?6al/i },
  { value: 'nickel_alloy', label: 'Nickel alloys', kw: /inconel|nimonic|monel|hastelloy|nickel alloy/i },
  { value: 'copper_alloys', label: 'Copper / brass / bronze', kw: /brass|bronze|copper|gun ?metal|phosphor/i },
  { value: 'engineering_plastics', label: 'Engineering plastics', kw: /nylon|delrin|acetal|ptfe|teflon|peek|uhmw|polycarbonate|plastic/i },
  { value: 'composites', label: 'Composites', kw: /composite|carbon fib|grp|frp/i },
  { value: 'rubber', label: 'Rubber / elastomers', kw: /rubber|elastomer|o-?ring|gasket/i },
];

// ── Certifications & registrations ─────────────────────────────────────────
export const CERTIFICATIONS = opts([
  ['iso_9001', 'ISO 9001'],
  ['as9100', 'AS9100'],
  ['iatf_16949', 'IATF 16949'],
  ['iso_14001', 'ISO 14001'],
  ['iso_45001', 'ISO 45001'],
  ['iso_3834', 'ISO 3834 (welding)'],
  ['en_15085', 'EN 15085 (rail welding)'],
  ['nadcap', 'NADCAP'],
  ['nabl_lab', 'NABL lab'],
  ['asme_stamp', 'ASME stamp'],
  ['ibr', 'IBR'],
  ['bis_licence', 'BIS licence'],
  ['cemilac', 'CEMILAC'],
  ['dgaqa', 'DGAQA'],
]);

export const REGISTRATIONS = opts([
  ['gem_seller', 'GeM seller'],
  ['cppp', 'CPPP bidder (DSC enrolled)'],
  ['ireps', 'IREPS vendor'],
  ['rdso_approved', 'RDSO approved'],
  ['dgqa', 'DGQA registered'],
  ['dpsu_aero', 'Aerospace DPSU vendor'],
  ['dpsu_electronics', 'Defence electronics PSU vendor'],
  ['dpsu_land_systems', 'Land systems DPSU vendor'],
  ['dpsu_shipyard', 'Shipyard vendor'],
  ['ordnance_units', 'Ordnance units vendor'],
  ['drdo_lab', 'DRDO lab vendor'],
  ['isro_centre', 'Space centre vendor'],
  ['railway_pu', 'Railway production unit vendor'],
  ['cpwd_enlisted', 'CPWD enlisted'],
  ['mes_enlisted', 'MES enlisted'],
  ['state_pwd', 'State PWD registered'],
  ['psu_power', 'Power PSU vendor'],
  ['psu_oil_gas', 'Oil & gas PSU vendor'],
  ['psu_steel', 'Steel PSU vendor'],
  ['nsic', 'NSIC registered'],
]);

export const MSME_CATEGORIES = opts([
  ['micro', 'Micro'],
  ['small', 'Small'],
  ['medium', 'Medium'],
  ['not_msme', 'Not MSME'],
  ['unknown', 'Not stated'],
]);

export const TEAMING_ROLES = opts([
  ['lead', 'Lead bidder'],
  ['member', 'JV / consortium member'],
  ['subcontractor', 'Subcontractor'],
  ['capacity_provider', 'Spare machine capacity'],
]);

export const PIPELINE_STAGES = opts([
  ['watching', 'Watching'],
  ['evaluating', 'Evaluating'],
  ['preparing', 'Preparing bid'],
  ['submitted', 'Submitted'],
  ['tech_opened', 'Tech opened'],
  ['price_opened', 'Price opened / RA'],
  ['won', 'Won'],
  ['lost', 'Lost'],
  ['no_bid', 'No-bid'],
  ['cancelled', 'Cancelled'],
]);

export const REASON_CODES = opts([
  ['price', 'Price'],
  ['eligibility', 'Eligibility'],
  ['capacity', 'Capacity'],
  ['drawing_unavailable', 'Drawing unavailable'],
  ['time', 'Not enough time'],
  ['location', 'Location'],
  ['margin', 'Margin too low'],
  ['other', 'Other'],
]);

export const INTEREST_KINDS = opts([
  ['interested', 'Interested'],
  ['bid_assistance', 'Bid help'],
  ['teaming_partner', 'Teaming / JV partner'],
  ['subcontract_offer', 'Offer to subcontract'],
  ['subcontractor_needed', 'Subcontractor needed'],
  ['intro_request', 'Introduction request'],
  ['data_correction', 'Data correction'],
  ['surety_bond', 'Surety bond / BG help'],
]);

// ── States & UTs ───────────────────────────────────────────────────────────
export const STATES = opts([
  ['AN', 'Andaman & Nicobar'], ['AP', 'Andhra Pradesh'], ['AR', 'Arunachal Pradesh'], ['AS', 'Assam'], ['BR', 'Bihar'],
  ['CH', 'Chandigarh'], ['CG', 'Chhattisgarh'], ['DN', 'Dadra & Nagar Haveli and Daman & Diu'], ['DL', 'Delhi'], ['GA', 'Goa'],
  ['GJ', 'Gujarat'], ['HR', 'Haryana'], ['HP', 'Himachal Pradesh'], ['JK', 'Jammu & Kashmir'], ['JH', 'Jharkhand'],
  ['KA', 'Karnataka'], ['KL', 'Kerala'], ['LA', 'Ladakh'], ['LD', 'Lakshadweep'], ['MP', 'Madhya Pradesh'],
  ['MH', 'Maharashtra'], ['MN', 'Manipur'], ['ML', 'Meghalaya'], ['MZ', 'Mizoram'], ['NL', 'Nagaland'],
  ['OD', 'Odisha'], ['PY', 'Puducherry'], ['PB', 'Punjab'], ['RJ', 'Rajasthan'], ['SK', 'Sikkim'],
  ['TN', 'Tamil Nadu'], ['TS', 'Telangana'], ['TR', 'Tripura'], ['UP', 'Uttar Pradesh'], ['UK', 'Uttarakhand'],
  ['WB', 'West Bengal'],
]);
export const stateName = (code?: string | null) => (code ? labelOf(STATES, code) : '');

/** Best-effort state code from free text (GeM addresses, city names). */
export function guessState(text?: string | null): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  for (const s of STATES) if (t.includes(s.label.toLowerCase())) return s.value;
  const cities: [RegExp, string][] = [
    [/bengaluru|bangalore|mysuru|hubli|belagavi/, 'KA'], [/mumbai|pune|nashik|nagpur|aurangabad|thane/, 'MH'],
    [/chennai|coimbatore|madurai|trichy|tiruchirappalli|hosur/, 'TN'], [/hyderabad|secunderabad/, 'TS'],
    [/kolkata|durgapur|kharagpur/, 'WB'], [/new delhi/, 'DL'], [/lucknow|kanpur|noida|varanasi|prayagraj|ghaziabad/, 'UP'],
    [/ahmedabad|vadodara|surat|rajkot/, 'GJ'], [/jaipur|jodhpur|kota|udaipur/, 'RJ'], [/bhopal|indore|jabalpur|gwalior/, 'MP'],
    [/visakhapatnam|vijayawada|tirupati/, 'AP'], [/bhubaneswar|rourkela|cuttack/, 'OD'], [/kochi|thiruvananthapuram|trivandrum/, 'KL'],
    [/dehradun|haridwar/, 'UK'], [/ranchi|jamshedpur|bokaro|dhanbad/, 'JH'], [/patna/, 'BR'], [/guwahati/, 'AS'],
    [/ludhiana|amritsar|jalandhar|mohali/, 'PB'], [/gurugram|gurgaon|faridabad|ambala/, 'HR'], [/raipur|bhilai/, 'CG'],
  ];
  for (const [re, code] of cities) if (re.test(t)) return code;
  return null;
}

// ── Auto-tagging & system tags ─────────────────────────────────────────────
/** Tenders that buy a machine tool (capital equipment), not machined parts. */
export function isMachinePurchase(text: string) {
  const t = text.toLowerCase();
  const machine = /\b(cnc|vmc|hmc|lathe|milling|grinding|edm|wire ?cut|press brake|boring)\b[^.]{0,40}\b(machine|machines|machining cent(er|re)s?)\b|\b(machining cent(er|re)|lathe machine|cnc machine|vmc machine)\b|^\s*(vmc|hmc|cnc lathe)\b/;
  const parts = /machined|machining of|\bparts?\b|components?|spares?|job ?work|fabricat|as per drawing|repair|amc|maintenance|overhaul/;
  return machine.test(t) && !parts.test(t);
}

export function autoProcesses(text: string): string[] {
  if (isMachinePurchase(text)) return [];
  return PROCESSES.filter((p) => p.kw.test(text)).map((p) => p.value);
}
export function autoMaterials(text: string): string[] {
  return MATERIALS.filter((m) => m.kw.test(text)).map((m) => m.value);
}

export const SYSTEM_TAG_LABELS: Record<string, string> = {
  'mse-emd-exempt': 'MSE EMD exempt',
  'mse-relaxation': 'MSE relaxation',
  'startup-relaxation': 'Startup relaxation',
  'make-in-india-class-i': 'Make in India Class-I',
  'two-bid': 'Two-bid',
  'reverse-auction': 'Reverse auction',
  'jv-allowed': 'JV allowed',
  'drawing-based': 'Drawing-based',
  'drawings-on-portal': 'Drawings on portal',
  defence: 'Defence',
  railways: 'Railways',
  'high-value': '₹1 Cr+',
  'small-value': 'Under ₹10 L',
  'has-corrigendum': 'Corrigendum',
  'verified-buyer': 'Verified buyer',
  'private-rfq': 'Private RFQ',
  'bid-on-platform': 'Quote on Open Machining',
  'site-visit': 'Site work',
  'needs-registration': 'Vendor registration needed',
  machining: 'Machining',
  'works-scope': 'Works scope',
  'low-competition': 'Bid end extended / few bidders',
  'machine-purchase': 'Machine tool purchase',
  'has-result': 'Result published',
  'tender-fee-exempt': 'Tender fee waived for MSEs',
  'om-prime': 'Open Machining team bid',
  'network-fit': 'Network fit',
  indigenisation: 'Indigenisation',
};

export function deriveSystemTags(t: {
  emd_exempt_mse?: boolean | null; mse_relaxation?: boolean | null; startup_relaxation?: boolean | null;
  ppp_mii?: string | null; bid_system?: string | null; reverse_auction?: boolean | null; jv_allowed?: boolean | null;
  items?: { drawing_no?: string | null }[] | null; drawings_availability?: string | null; sector?: string | null;
  industry?: string | null; value?: number | null; corrigendum_count?: number | null; verified_buyer?: boolean | null;
  source_portal?: string | null; bid_mode?: string | null; procurement_category?: string | null; prebid_at?: string | null;
  site_location?: string | null; required_registrations?: string[] | null; process_tags?: string[] | null;
  bid_end_extensions?: number | null; bidder_count?: number | null; awarded_value?: number | null; l1_value?: number | null;
  result_bidders?: unknown[] | null; tender_fee_exempt_mse?: boolean | null;
}): string[] {
  const tags = new Set<string>();
  if (t.emd_exempt_mse) tags.add('mse-emd-exempt');
  if (t.mse_relaxation) tags.add('mse-relaxation');
  if (t.startup_relaxation) tags.add('startup-relaxation');
  if (t.ppp_mii === 'class_i_only') tags.add('make-in-india-class-i');
  if (t.bid_system === 'two_bid' || t.bid_system === 'three_bid') tags.add('two-bid');
  if (t.reverse_auction) tags.add('reverse-auction');
  if (t.jv_allowed) tags.add('jv-allowed');
  if ((t.items ?? []).some((i) => i?.drawing_no) || (t.drawings_availability && t.drawings_availability !== 'not_applicable'))
    tags.add('drawing-based');
  if (t.drawings_availability === 'on_portal') tags.add('drawings-on-portal');
  if (t.sector === 'Defence' || t.industry === 'defence') tags.add('defence');
  if (t.sector === 'Railways' || t.industry === 'railways') tags.add('railways');
  if ((t.value ?? 0) >= 1_00_00_000) tags.add('high-value');
  if (t.value && t.value > 0 && t.value < 10_00_000) tags.add('small-value');
  if ((t.corrigendum_count ?? 0) > 0) tags.add('has-corrigendum');
  if (t.verified_buyer) tags.add('verified-buyer');
  if (t.source_portal === 'private') tags.add('private-rfq');
  if (t.bid_mode === 'on_platform') tags.add('bid-on-platform');
  const works = ['works', 'services', 'amc'].includes(t.procurement_category ?? '');
  if (works && (t.prebid_at || t.site_location)) tags.add('site-visit');
  if ((t.required_registrations ?? []).length) tags.add('needs-registration');
  const procs = t.process_tags ?? [];
  if (procs.some((p) => MACHINING_FAMILIES.includes(familyOf(p) ?? ''))) tags.add('machining');
  if (procs.some((p) => familyOf(p) === 'Works & services')) tags.add('works-scope');
  // Low competition: bid end extended (typically for lack of bids) or ≤2 bidders on record.
  if ((t.bid_end_extensions ?? 0) > 0 || (t.bidder_count != null && t.bidder_count <= 2)) tags.add('low-competition');
  if (t.awarded_value || t.l1_value || (t.result_bidders ?? []).length) tags.add('has-result');
  if (t.tender_fee_exempt_mse) tags.add('tender-fee-exempt');
  if (isMachinePurchase(`${(t as any).title ?? ''} ${(t as any).description ?? ''}`)) tags.add('machine-purchase');
  return Array.from(tags).sort();
}

/** Fill derived fields on every write path (API, crawler, CSV, demo). */
export function prepareTenderWrite<T extends Record<string, any>>(t: T): T {
  const text = [t.title, t.description, t.quantity_summary, ...((t.items ?? []) as any[]).map((i) => `${i.description ?? ''} ${i.material ?? ''}`)]
    .filter(Boolean)
    .join(' ');
  const out: Record<string, any> = { ...t };
  if (!out.process_tags?.length) out.process_tags = autoProcesses(text);
  if (!out.materials?.length) out.materials = autoMaterials(text);
  out.system_tags = deriveSystemTags(out);
  return out as T;
}

export const ROLE_LABELS: Record<string, string> = {
  govt_buyer: 'Government buyer',
  private_buyer: 'Private buyer',
  manufacturer: 'Manufacturer',
  contractor: 'Contractor',
  admin: 'Open Machining admin',
};

export const GUARANTEE_KINDS = opts([
  ['emd', 'EMD / bid security'],
  ['pbg', 'Performance bank guarantee'],
  ['advance_bg', 'Advance payment BG'],
  ['surety_bond', 'Surety bond'],
  ['other', 'Other'],
]);

export const INSTRUMENTS = opts([
  ['bg', 'Bank guarantee'],
  ['dd', 'Demand draft'],
  ['fdr', 'FDR'],
  ['online', 'Online payment'],
  ['surety', 'Insurance surety bond'],
  ['bsd', 'Bid security declaration'],
  ['other', 'Other'],
]);

export const VAULT_TYPES = opts([
  ['gst', 'GST registration'],
  ['pan', 'PAN'],
  ['udyam', 'Udyam / MSME certificate'],
  ['iso', 'ISO / quality certificate'],
  ['balance_sheet', 'Audited balance sheet'],
  ['itr', 'Income tax return'],
  ['ca_turnover', 'CA turnover certificate'],
  ['po', 'Past purchase order'],
  ['completion_certificate', 'Work completion certificate'],
  ['oem_authorisation', 'OEM authorisation'],
  ['vendor_registration', 'Vendor registration certificate'],
  ['other', 'Other'],
]);

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}
