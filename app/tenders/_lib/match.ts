// Deterministic, explainable tender × vendor fit score (algorithm m1.0).
// No randomness, no learning, no paid factors. Same code runs on the server
// and in demo mode.

import type { Capability, Tender } from './types';
import { CERTIFICATIONS, REGISTRATIONS, familyOf, labelOf, processLabel, stateName } from './taxonomy';
import { formatINR } from './format';

export const ALGO_VERSION = 'm1.0';

export type Verdict = 'eligible' | 'eligible_with_partner' | 'not_eligible' | 'unknown';
export interface Reason { code: string; text: string; points: number }
export interface Blocker { code: string; text: string; remedy?: string }
export interface Unknown { code: string; text: string }
export interface MatchResult {
  score: number;
  verdict: Verdict;
  reasons: Reason[];
  blockers: Blocker[];
  unknowns: Unknown[];
  benefits: string[];
  algoVersion: string;
}

// MSE Procurement Policy benefits (EMD exemption, relaxations, preference) apply to micro and small enterprises only.
const MSE = ['micro', 'small'];
const WORKS_CATS = ['works', 'services', 'amc'];

export function defaultCategories(kind: Capability['kind']) {
  return kind === 'manufacturer' ? ['goods', 'job_work'] : ['works', 'services', 'amc', 'job_work'];
}

function listLabels(slugs: string[], fn: (s: string) => string, max = 3) {
  const l = slugs.slice(0, max).map(fn);
  return slugs.length > max ? `${l.join(', ')} +${slugs.length - max}` : l.join(', ');
}

/**
 * Returns null when the tender is not a candidate for this vendor at all
 * (closed, excluded category, excluded keyword, invite-only and not invited).
 */
export function matchTender(
  t: Tender,
  p: Capability,
  opts: { now?: number; invited?: boolean; ignoreVisibility?: boolean; ignorePrefilters?: boolean; forOthers?: boolean } = {}
): MatchResult | null {
  const now = opts.now ?? Date.now();
  if (!opts.ignorePrefilters) {
    if (t.lifecycle !== 'open') return null;
    if (t.bid_end_at && new Date(t.bid_end_at).getTime() < now) return null;
    if (t.visibility === 'invite_only' && !opts.invited && !opts.ignoreVisibility) return null;
    const cats = p.tender_categories.length ? p.tender_categories : defaultCategories(p.kind);
    if (t.procurement_category && !cats.includes(t.procurement_category)) return null;
    const text = `${t.title} ${t.description ?? ''}`.toLowerCase();
    if (p.exclude_keywords.some((k) => k && new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text))) return null;
  }

  // When the result is shown to anyone other than the vendor (buyers, admin, other vendors),
  // never reveal the vendor's own money figures.
  const yours = (v: number | null | undefined) => (opts.forOthers ? '' : `; yours ${formatINR(v)}`);
  const reasons: Reason[] = [];
  const blockers: Blocker[] = [];
  const unknowns: Unknown[] = [];
  const benefits: string[] = [];
  let score = 0;
  const isMse = MSE.includes(p.msme_category);

  // 1. Process overlap (40)
  const T = t.process_tags;
  const P = p.processes;
  let processOverlap = 0;
  if (!T.length) {
    score += 20;
    unknowns.push({ code: 'process_unstated', text: 'Required processes are not stated in the tender' });
  } else {
    const exact = T.filter((x) => P.includes(x));
    const famPartial = T.filter((x) => !P.includes(x) && P.some((y) => familyOf(y) && familyOf(y) === familyOf(x)));
    processOverlap = exact.length + famPartial.length * 0.5;
    const pts = Math.round((40 * processOverlap) / T.length);
    score += pts;
    if (exact.length) reasons.push({ code: 'process', text: `Makes required process: ${listLabels(exact, processLabel)}`, points: pts });
    else if (famPartial.length) reasons.push({ code: 'process_family', text: `Related process capability: ${listLabels(famPartial, processLabel)}`, points: pts });
    if (!exact.length && !famPartial.length)
      blockers.push({ code: 'no_process', text: `None of the required processes (${listLabels(T, processLabel)}) are in your profile` });
  }

  // 2. Material (10)
  if (!t.materials.length) {
    score += 5;
    unknowns.push({ code: 'material_unstated', text: 'Material not stated' });
  } else if (t.materials.some((m) => p.materials.includes(m))) {
    score += 10;
    reasons.push({ code: 'material', text: `Works with ${t.materials.filter((m) => p.materials.includes(m)).join(', ').replace(/_/g, ' ')}`, points: 10 });
  }

  // 3. Geography (10)
  const S = t.site_state ?? t.state;
  const served = new Set([...(p.states_served ?? []), ...(p.state ? [p.state] : [])]);
  if (!S) {
    score += 5;
    unknowns.push({ code: 'location_unstated', text: 'Delivery/site state not stated' });
  } else if (WORKS_CATS.includes(t.procurement_category ?? '')) {
    if (p.pan_india || served.has(S)) {
      score += 10;
      reasons.push({ code: 'geo', text: `Site in ${stateName(S)} is within your operating states`, points: 10 });
    } else {
      blockers.push({ code: 'site_out_of_area', text: `Site in ${stateName(S)} is outside your operating states`, remedy: 'Add the state to your profile or team with a local contractor' });
    }
  } else if (p.state === S) {
    score += 10;
    reasons.push({ code: 'geo', text: `Delivery in ${stateName(S)} — your state`, points: 10 });
  } else if (p.pan_india || served.has(S)) {
    score += 7;
    reasons.push({ code: 'geo', text: `You supply to ${stateName(S)}`, points: 7 });
  } else {
    score += 4;
  }

  // 4. Value vs capacity (10)
  const v = t.value;
  if (!v) {
    score += 5;
    unknowns.push({ code: 'value_unstated', text: 'Estimated value not disclosed' });
  } else {
    const lo = p.min_order_value ?? 0;
    const hi = p.max_order_value ?? Infinity;
    if (v >= lo && v <= hi) {
      score += 10;
      reasons.push({ code: 'value', text: `${formatINR(v)} fits ${opts.forOthers ? 'the vendor\'s' : 'your'} order range`, points: 10 });
    } else if (v >= lo * 0.5 && v <= hi * 2) {
      score += 5;
    }
    if (Number.isFinite(hi) && v > hi * 3)
      blockers.push({ code: 'too_large', text: opts.forOthers ? `${formatINR(v)} is above the vendor's usual order size` : `${formatINR(v)} is well above your usual maximum order (${formatINR(hi)})`, remedy: 'Consider teaming' });
  }

  // 5. Certifications (10)
  const R = t.required_certifications;
  if (!R.length) score += 10;
  else {
    const endTs = t.bid_end_at ? new Date(t.bid_end_at).getTime() : now;
    const valid = new Set(
      p.certifications.filter((c) => !c.valid_till || new Date(c.valid_till).getTime() >= endTs).map((c) => c.code)
    );
    const have = R.filter((c) => valid.has(c));
    score += Math.round((10 * have.length) / R.length);
    if (have.length) reasons.push({ code: 'cert', text: `${listLabels(have, (c) => labelOf(CERTIFICATIONS, c))} required — you have it`, points: Math.round((10 * have.length) / R.length) });
    for (const c of R.filter((x) => !valid.has(x))) {
      const expired = p.certifications.some((x) => x.code === c);
      blockers.push({
        code: `missing_cert:${c}`,
        text: `${labelOf(CERTIFICATIONS, c)} required${expired ? ' — yours expires before bid end' : ''}`,
        remedy: 'Team with a certified partner',
      });
    }
  }

  // 6. Financial eligibility (10)
  const req = t.elig_min_avg_turnover;
  if (!req) score += 10;
  else if (p.avg_turnover_3y === null || p.avg_turnover_3y === undefined) {
    score += 5;
    unknowns.push({ code: 'turnover_unknown', text: `Avg turnover of ${formatINR(req)} required — add yours to your profile` });
  } else if (p.avg_turnover_3y >= req) {
    score += 10;
    reasons.push({ code: 'turnover', text: `Avg turnover required ${formatINR(req)}${opts.forOthers ? ' — met' : yours(p.avg_turnover_3y)}`, points: 10 });
  } else if (t.mse_relaxation && isMse) {
    score += 8;
    reasons.push({ code: 'turnover_relaxed', text: 'Turnover criterion relaxed for MSEs in this tender', points: 8 });
  } else if (t.startup_relaxation && p.dpiit_startup) {
    score += 8;
    reasons.push({ code: 'turnover_relaxed', text: 'Turnover criterion relaxed for startups in this tender', points: 8 });
  } else {
    blockers.push({ code: 'turnover_gap', text: `Avg turnover required ${formatINR(req)}${opts.forOthers ? ' — not met' : yours(p.avg_turnover_3y)}`, remedy: 'Team with a lead bidder' });
  }
  if (p.kind === 'contractor' && t.elig_similar_work_min_value) {
    if (p.largest_similar_work_value === null || p.largest_similar_work_value === undefined)
      unknowns.push({ code: 'similar_work_unknown', text: `Similar work of ${formatINR(t.elig_similar_work_min_value)} required — add your largest completed work` });
    else if (p.largest_similar_work_value < t.elig_similar_work_min_value) {
      // CPWD/MES style clauses usually allow 3 works of 40% / 2 of 60% / 1 of 80%.
      // We only know the largest single work, so a value ≥ 40% of the estimate may still qualify.
      const multiPath = !!t.value && p.largest_similar_work_value >= 0.4 * t.value && /40\s*%|60\s*%|three|two/i.test(t.elig_similar_work ?? '');
      if (multiPath) unknowns.push({ code: 'similar_work_multi', text: `Largest single work ${opts.forOthers ? 'is' : `(${formatINR(p.largest_similar_work_value)}) is`} below the 1-work threshold, but you may qualify via the 3×40% / 2×60% path — check your completed works` });
      else blockers.push({
        code: 'similar_work_gap',
        text: `Largest similar work required ${formatINR(t.elig_similar_work_min_value)}${opts.forOthers ? ' — not met' : yours(p.largest_similar_work_value)}`,
        remedy: 'Consider a JV',
      });
    } else reasons.push({ code: 'similar_work', text: opts.forOthers ? 'Similar work requirement met' : `Similar work requirement met (${formatINR(p.largest_similar_work_value)})`, points: 0 });
  }

  // 7. Registrations & bidder type (5)
  const regs = t.required_registrations;
  if (!regs.length) score += 5;
  else {
    const missing = regs.filter((r) => !p.registrations.includes(r));
    if (!missing.length) {
      score += 5;
      reasons.push({ code: 'registration', text: `Registered: ${listLabels(regs, (r) => labelOf(REGISTRATIONS, r))}`, points: 5 });
    }
    for (const r of missing)
      blockers.push({ code: `missing_registration:${r}`, text: `${labelOf(REGISTRATIONS, r)} registration required`, remedy: 'Ask Open Machining about vendor registration' });
  }
  if (t.bidder_type === 'oem' && p.kind === 'contractor')
    blockers.push({ code: 'bidder_type', text: 'Only OEMs may bid' });
  if (t.contractor_class_required) {
    // Match on both the registering authority and the class; text overlap alone is not enough.
    const req = t.contractor_class_required!.toLowerCase();
    const AUTH = ['mes', 'cpwd', 'pwd', 'railway', 'rlys', 'nhai', 'irrigation', 'municipal'];
    const reqAuth = AUTH.filter((a) => req.includes(a));
    const ok = p.contractor_classes.some((c) => {
      if (!c.class) return false;
      const auth = (c.authority ?? '').toLowerCase();
      const authOk = !reqAuth.length || reqAuth.some((a) => auth.includes(a) && !(a === 'pwd' && auth.includes('cpwd') !== req.includes('cpwd')));
      const cls = c.class.toLowerCase().replace(/^class\s*/, '').trim();
      return authOk && !!cls && new RegExp(`class\\s*${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(req);
    });
    if (ok) reasons.push({ code: 'class', text: `Contractor class matches "${t.contractor_class_required}"`, points: 0 });
    else unknowns.push({ code: 'class_check', text: `Class "${t.contractor_class_required}" required — check whether the department accepts your class` });
  }

  // 8. Experience (5)
  const reqYears = t.elig_min_experience_years;
  if (!reqYears) score += 5;
  else if (!p.year_established) {
    score += 2;
    unknowns.push({ code: 'experience_unknown', text: `${reqYears} years' experience required — add your year of establishment` });
  } else {
    const years = new Date(now).getFullYear() - p.year_established;
    if (years >= reqYears) {
      score += 5;
      reasons.push({ code: 'experience', text: `${years} years in business (${reqYears} required)`, points: 5 });
    } else if ((t.mse_relaxation && isMse) || (t.startup_relaxation && p.dpiit_startup)) score += 4;
    else blockers.push({ code: 'experience_gap', text: `${reqYears} years' experience required; you have ${years}`, remedy: 'Team with an experienced partner' });
  }

  // Benefits (0 points)
  if (t.emd_exempt_mse && isMse) benefits.push('EMD exempt for MSEs in this tender');
  if (t.tender_fee_exempt_mse && isMse) benefits.push('Tender fee waived for MSEs');
  if (t.mse_purchase_preference && isMse) benefits.push('MSE purchase preference applies');
  if (t.ppp_mii === 'class_i_only' && p.kind === 'manufacturer') benefits.push('Make in India Class-I tender — local manufacturing qualifies');

  // Caps
  if (blockers.some((b) => b.code === 'no_process')) score = Math.min(score, 25);
  // No detected process → we cannot know it is relevant; keep below the default feed threshold.
  if (!T.length) score = Math.min(score, 35);
  if (unknowns.length >= 4) score = Math.min(score, 60);
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Verdict
  const codes = blockers.map((b) => b.code.split(':')[0]);
  const hard = codes.some((c) => ['no_process', 'site_out_of_area', 'bidder_type'].includes(c));
  const partnerable = ['turnover_gap', 'similar_work_gap', 'experience_gap', 'too_large', 'missing_cert', 'missing_registration'];
  let verdict: Verdict;
  if (hard || (codes.some((c) => c === 'missing_cert' || c === 'missing_registration') && t.jv_allowed === false)) verdict = 'not_eligible';
  else if (codes.length && codes.every((c) => partnerable.includes(c)) && t.jv_allowed !== false && processOverlap > 0) verdict = 'eligible_with_partner';
  else if (codes.length) verdict = 'not_eligible';
  else if (unknowns.length >= 3) verdict = 'unknown';
  else verdict = 'eligible';

  reasons.sort((a, b) => b.points - a.points);
  return { score, verdict, reasons, blockers, unknowns, benefits, algoVersion: ALGO_VERSION };
}

export const VERDICT_LABELS: Record<Verdict, string> = {
  eligible: 'Eligible',
  eligible_with_partner: 'Eligible with partner',
  not_eligible: 'Not eligible',
  unknown: 'Check details',
};

/** Profile completeness 0–100 and the missing fields that matter for matching. */
export function completeness(p: Partial<Capability>) {
  const checks: [boolean, string][] = [
    [!!p.processes?.length, 'processes'],
    [!!p.materials?.length, 'materials'],
    [!!p.state, 'base state'],
    [p.min_order_value != null || p.max_order_value != null, 'order value range'],
    [!!p.msme_category && p.msme_category !== 'unknown', 'MSME category'],
    [!!p.certifications?.length, 'certifications'],
    [!!p.registrations?.length, 'vendor registrations'],
    [p.avg_turnover_3y != null, 'average turnover'],
    [!!p.year_established, 'year established'],
    [!!p.states_served?.length || !!p.pan_india, 'states served'],
    [p.kind !== 'contractor' || p.largest_similar_work_value != null, 'largest similar work'],
    [!!p.whatsapp_number, 'WhatsApp number'],
  ];
  const done = checks.filter(([ok]) => ok).length;
  return { pct: Math.round((100 * done) / checks.length), missing: checks.filter(([ok]) => !ok).map(([, l]) => l) };
}
