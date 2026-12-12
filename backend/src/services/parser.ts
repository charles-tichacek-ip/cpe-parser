import { getModel, resolveModel } from '../lib/model.js';

export interface ParsedCPE {
  provider: string;
  course_title: string;
  completion_date: string;       // ISO date string or ""
  credit_hours: number | null;
  delivery_method: string;
  designations: string[];        // ["CIA","CISA",...]
  categories: Record<string, string>; // { CIA: "Ethics", CISA: "IS Audit" }
  is_verifiable: boolean;
  is_ethics: boolean;            // course is explicitly about professional ethics
  notes: string;
  confidence: number;            // 0–1
  low_conf_fields: string[];
}

const SYSTEM_PROMPT = `You are a CPE (Continuing Professional Education) certificate parser for professional accounting and audit designations.

Extract structured data from CPE certificates, completion emails, or course descriptions.

Return ONLY valid JSON matching this exact shape — no markdown, no preamble:
{
  "provider": "string — organization that issued the CPE",
  "course_title": "string — full course or activity name",
  "completion_date": "string — ISO 8601 (YYYY-MM-DD) or empty string if unknown. For multi-day events use the LAST day",
  "credit_hours": number or null — CPE hours (see CREDIT HOURS below),
  "delivery_method": "one of: Live Webinar, On-Demand / Self-Study, In-Person, Conference, University Course, Other",
  "designations": ["array of applicable designations from: CIA, CISA, CPA, CITP, BABL"],
  "categories": {
    "CIA": "category string if CIA applies, else omit key",
    "CISA": "category string if CISA applies, else omit key",
    "CPA": "category string if CPA applies, else omit key",
    "CITP": "category string if CITP applies, else omit key"
  },
  "is_verifiable": true or false,
  "is_ethics": true or false — true ONLY if the course is explicitly about professional ethics (see CATEGORIES),
  "notes": "string — any caveats, prerequisites, or relevant context",
  "confidence": number 0–1,
  "low_conf_fields": ["array of field names you were uncertain about"]
}

DESIGNATION RULES — INCLUDE BROADLY:
Default to including CIA, CISA, and CPA unless the content is clearly irrelevant to a designation. Most professional development, leadership, ethics, technology, audit, finance, and business content qualifies for all three. Include CITP whenever the content touches the CITP body of knowledge described below (CITP hours must fall within it, so do not add CITP for generic content). Err on the side of inclusion — the reviewer will remove designations that don't apply.

Only exclude a designation if the content is unambiguously outside its scope:
- Exclude CIA only if content has zero relevance to audit, risk, governance, or internal controls
- Exclude CISA only if content has zero relevance to IT, systems, data, or information security
- Exclude CPA only if content has zero relevance to business, finance, accounting, or professional competency
- Exclude CITP only if content has zero relevance to the CITP body of knowledge (AICPA Global CITP content specification outline, three modules):
    I. Information Security & Cyber Risks: information security governance and strategy, policies and standards, logical and physical access controls, authentication, business continuity / disaster recovery / incident response, cybersecurity threats, data breaches and privacy, vulnerability management, SOC for Cybersecurity
    II. Business Intelligence, Data Management & Analytics: data management and governance, data analytics (including predictive and audit data analytics), business intelligence, digital transformation and technology disruptors, data integration and warehousing
    III. IT Governance, Risks & Controls: IT governance and strategy, IT risk assessment, IT control frameworks, IT general and application controls, business process management, change management, assessment of IT controls, SOC reporting (System and Organization Controls)
  Generic leadership, soft-skills or pure accounting content with no technology angle does not belong to CITP.
- Include BABL for: AI governance, AI risk management, AI auditing, emerging technology, data ethics, algorithmic accountability, or any content touching AI/ML systems and their oversight

CATEGORIES — BE SPECIFIC AND STRICT:
For each included designation, assign the most specific category:
- CIA: "Technical" | "Ethics" | "Other"
- CISA: "IS Audit Process" | "IT Governance" | "Systems Acquisition" | "IT Operations" | "Protection of Information Assets"
- CPA: "Verifiable" | "Ethics" | "Other"
- CITP: "Technical" | "Management" | "Other"

Only mark a category as "Ethics" if the course is explicitly about professional ethics — not just governance or conduct.

CREDIT HOURS:
- Use the CPE credit hours stated on the document. A stated figure always wins.
- If no credit figure is stated but a duration is, use 1 CPE hour per 50 minutes of instruction (excluding breaks and meals), rounded to the nearest quarter hour, and add "credit_hours" to low_conf_fields.
- If neither is available, return null and add "credit_hours" to low_conf_fields.
- Do not add preparation time or apply multipliers. The reviewer handles presentations and other special cases.

VERIFIABILITY (CPA Ontario):
- Always set is_verifiable = true. Every document in this system is a certificate of completion or formal provider confirmation.

CONFIDENCE:
- 0.9+: clear certificate with all fields explicit
- 0.7–0.9: most fields clear, minor inference required
- Below 0.7: significant fields missing or ambiguous — populate low_conf_fields`;

// Claude's PDF input limit is 32MB (and 100 pages); stay under it.
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const MAX_TEXT_CHARS = 60_000;
const REQUEST_TIMEOUT_MS = 120_000;

function buildContent(text: string, pdf?: Buffer) {
  if (pdf) {
    // Scanned / image-only PDF: no text layer to extract, so let Claude read the pages directly.
    return [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') } },
      { type: 'text', text: 'Parse this CPE document. It is a scanned or image-based PDF with no extractable text layer.' },
    ];
  }
  return `Parse this CPE document:\n\n${text.slice(0, MAX_TEXT_CHARS)}`;
}

async function callClaude(content: unknown): Promise<Response> {
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: getModel(),
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content }],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strArray = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

// Never trust the model to return every field: a missing confidence used to be stored as NULL and shown as 0%.
function normalize(p: any): ParsedCPE {
  const confidence = Number(p?.confidence);
  const hours = p?.credit_hours === null || p?.credit_hours === undefined ? NaN : Number(p.credit_hours);
  return {
    provider: str(p?.provider),
    course_title: str(p?.course_title),
    completion_date: str(p?.completion_date),
    credit_hours: Number.isFinite(hours) ? hours : null,
    delivery_method: str(p?.delivery_method) || 'Other',
    designations: strArray(p?.designations),
    categories: p?.categories && typeof p.categories === 'object' && !Array.isArray(p.categories) ? p.categories : {},
    is_verifiable: typeof p?.is_verifiable === 'boolean' ? p.is_verifiable : true,
    is_ethics: p?.is_ethics === true,
    notes: str(p?.notes),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
    low_conf_fields: strArray(p?.low_conf_fields),
  };
}

/**
 * Parse a certificate. Pass `pdf` (instead of relying on `text`) when the PDF has no extractable text.
 */
export async function parseCPEText(text: string, pdf?: Buffer): Promise<ParsedCPE> {
  if (pdf && pdf.length > MAX_PDF_BYTES) {
    throw new Error('PDF has no extractable text and is too large (over 30MB) to read as images');
  }
  const content = buildContent(text, pdf);

  let response = await callClaude(content);

  if (response.status === 404) {
    await resolveModel();
    response = await callClaude(content);
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Claude API error ${response.status}${detail ? `: ${detail}` : ''}`);
  }

  const data = await response.json() as any;
  if (data.stop_reason === 'max_tokens') {
    throw new Error('Claude response was cut off before the JSON finished');
  }
  const raw: string = data.content?.find((b: any) => b.type === 'text')?.text ?? '';

  // Tolerate code fences or stray prose around the JSON object.
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error(`Claude returned no JSON (stop_reason: ${data.stop_reason ?? 'unknown'})`);
  }
  try {
    return normalize(JSON.parse(raw.slice(start, end + 1)));
  } catch {
    throw new Error('Failed to parse Claude response as JSON');
  }
}
