// Tender document analysis with Claude: reads the tender PDF and returns a
// structured, page-cited summary (eligibility, documents, dates, money,
// risks, approved makes) plus machine-readable fields for matching.

import Anthropic from '@anthropic-ai/sdk';
import type { AiSummary } from '../types';
import { CERTIFICATIONS, MATERIALS, PROCESSES } from '../taxonomy';
import type { AiAdapter } from '../service';

const MODEL = 'claude-opus-5-5';

const cited = { type: 'object', properties: { text: { type: 'string' }, page: { type: ['integer', 'null'] } }, required: ['text', 'page'], additionalProperties: false };
const nullable = (t: string) => ({ type: [t, 'null'] });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'scope', 'eligibility', 'required_documents', 'key_dates', 'financials', 'risks', 'approved_makes', 'extracted'],
  properties: {
    summary: { type: 'string' },
    scope: { type: 'array', items: cited },
    eligibility: { type: 'array', items: { ...cited, properties: { ...cited.properties, criterion: { type: 'string' } }, required: ['criterion', 'text', 'page'] } },
    required_documents: { type: 'array', items: cited },
    key_dates: { type: 'array', items: { ...cited, properties: { ...cited.properties, label: { type: 'string' }, date: nullable('string') }, required: ['label', 'date', 'text', 'page'] } },
    financials: { type: 'array', items: { ...cited, properties: { ...cited.properties, label: { type: 'string' } }, required: ['label', 'text', 'page'] } },
    risks: { type: 'array', items: { ...cited, properties: { ...cited.properties, severity: { type: 'string', enum: ['high', 'medium', 'low'] } }, required: ['severity', 'text', 'page'] } },
    approved_makes: { type: 'array', items: { type: 'string' } },
    extracted: {
      type: 'object',
      additionalProperties: false,
      required: [
        'value', 'emd_amount', 'emd_exempt_mse', 'tender_fee', 'mse_relaxation', 'startup_relaxation', 'jv_allowed', 'ppp_mii',
        'elig_min_avg_turnover', 'elig_min_experience_years', 'elig_similar_work', 'elig_similar_work_min_value',
        'required_certifications', 'process_tags', 'materials', 'delivery_period_days', 'bid_end_at', 'prebid_at',
      ],
      properties: {
        value: nullable('number'),
        emd_amount: nullable('number'),
        emd_exempt_mse: nullable('boolean'),
        tender_fee: nullable('number'),
        mse_relaxation: nullable('boolean'),
        startup_relaxation: nullable('boolean'),
        jv_allowed: nullable('boolean'),
        ppp_mii: { type: ['string', 'null'], enum: ['class_i_only', 'class_i_ii', 'not_applicable', null] },
        elig_min_avg_turnover: nullable('number'),
        elig_min_experience_years: nullable('integer'),
        elig_similar_work: nullable('string'),
        elig_similar_work_min_value: nullable('number'),
        required_certifications: { type: 'array', items: { type: 'string', enum: CERTIFICATIONS.map((c) => c.value) } },
        process_tags: { type: 'array', items: { type: 'string', enum: PROCESSES.map((p) => p.value) } },
        materials: { type: 'array', items: { type: 'string', enum: MATERIALS.map((m) => m.value) } },
        delivery_period_days: nullable('integer'),
        bid_end_at: nullable('string'),
        prebid_at: nullable('string'),
      },
    },
  },
} as const;

const SYSTEM = `You read Indian public and private tender documents (NIT, RFQ, GeM bid documents, BOQs) for manufacturers and contractors deciding whether to bid.

Extract only what the document states. Never guess: if a value is not in the document, use null (or an empty list). Give the 1-based PDF page number for every item you cite.

Guidance:
- summary: 2-4 sentences: what is being bought, quantity, bid system / evaluation, the most important eligibility condition and delivery period.
- eligibility: one item per criterion (turnover, experience, similar work, registration, OEM/authorisation, certifications, bidder type, MSE/startup relaxation).
- required_documents: every document the bidder must upload or submit.
- key_dates: label + ISO date-time with +05:30 offset when the document gives one.
- financials: EMD/bid security and exemptions, tender fee, performance security, payment terms, LD/penalties, price basis, taxes.
- risks: conditions that commonly cause rejection or loss (restrictive specs, approved-source-only materials, tight delivery, heavy LD, inspection costs, unusual clauses). Severity reflects impact on a small manufacturer.
- approved_makes: brand or approved-source names the document lists for materials or bought-out items.
- extracted: amounts in rupees as plain numbers (convert lakh/crore). process_tags and materials use only the allowed values that clearly apply to the scope. bid_end_at / prebid_at as ISO 8601 with +05:30.`;

export function createAiAdapter(): AiAdapter | undefined {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return undefined;
  const client = new Anthropic();
  return {
    async analyse({ pdfBase64, title, tenderTitle }) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA as any } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 }, title },
              { type: 'text', text: `Tender: ${tenderTitle}\nAnalyse the attached document and return the JSON.` },
            ],
          },
        ],
      } as any);
      if (response.stop_reason === 'refusal') throw new Error('The document could not be analysed (declined by the model).');
      if (response.stop_reason === 'max_tokens') throw new Error('The document is too long to analyse in one pass — upload the NIT / eligibility section.');
      const text = response.content.map((b: any) => (b.type === 'text' ? b.text : '')).join('');
      let parsed: Omit<AiSummary, 'model' | 'source'>;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('The analysis came back in an unexpected format. Please try again.');
      }
      return { ...parsed, model: response.model ?? MODEL, source: title };
    },
  };
}
