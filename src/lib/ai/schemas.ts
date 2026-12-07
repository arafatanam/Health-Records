import { z } from "zod";

// ---------- Step 1: extraction (one report -> structured facts) ----------

export const DOCUMENT_TYPES = [
  "pathology",
  "imaging",
  "lab",
  "genetic",
  "prescription",
  "treatment_plan",
  "radiotherapy_plan",
  "discharge_summary",
  "clinical_note",
  "other",
] as const;

export const FACT_CATEGORIES = [
  "demographics",
  "diagnosis",
  "histology",
  "staging",
  "biomarker",
  "imaging_finding",
  "lab_value",
  "surgery",
  "chemotherapy",
  "radiotherapy",
  "systemic_therapy",
  "medication",
  "response",
  "family_history",
  "other",
] as const;

export const ExtractedFact = z.object({
  category: z.enum(FACT_CATEGORIES),
  label: z.string().describe("Short name of the fact, e.g. 'Ki-67', 'ER status', 'Docetaxel'"),
  value: z.string().describe("Value as written, normalised only for clarity, e.g. '70%', 'Negative'"),
  date: z.string().nullable().describe("Date this fact applies to, ISO YYYY-MM-DD when possible, else as written"),
  source_quote: z.string().describe("Exact text copied from the report that supports this fact"),
  page: z.number().int().nullable().describe("1-based page number, null for single images"),
  confidence: z.number().min(0).max(1).describe("How sure you are the text was read correctly"),
  alternative_readings: z
    .array(z.string())
    .describe("Other plausible readings of handwritten text for this value. Empty if the reading is clear."),
  source_kind: z
    .enum(["primary_report", "noted_on_prescription"])
    .describe("primary_report = read from the original report; noted_on_prescription = a doctor's summary of another report"),
});

export const Extraction = z.object({
  document_type: z.enum(DOCUMENT_TYPES),
  handwritten: z.boolean().describe("True if the document is mostly handwritten"),
  title: z.string().describe("Short title, e.g. 'Histopathology - left breast lumpectomy'"),
  report_date: z.string().nullable(),
  institution: z.string().nullable(),
  facts: z.array(ExtractedFact),
  legibility_issues: z
    .array(z.string())
    .describe("Anything unreadable, cut off or ambiguous. Empty if none."),
});
export type Extraction = z.infer<typeof Extraction>;

// ---------- Step 2: case summary (all verified facts -> one view) ----------

const FactRefs = z.array(z.string()).describe("IDs of the facts (e.g. 'F3') supporting this item");

export const CaseSummary = z.object({
  one_liner: z.string().describe("One sentence: age, sex, cancer, stage, current phase of care"),
  diagnosis: z.object({
    primary_site: z.string().nullable(),
    histology: z.string().nullable(),
    grade: z.string().nullable(),
    stage: z.string().nullable(),
    biomarkers: z.array(z.object({ name: z.string(), result: z.string(), fact_refs: FactRefs })),
    fact_refs: FactRefs,
  }),
  treatment_history: z.array(
    z.object({
      date: z.string().nullable(),
      modality: z.string().describe("surgery, chemotherapy, radiotherapy, immunotherapy, targeted, hormonal, other"),
      details: z.string(),
      fact_refs: FactRefs,
    }),
  ),
  response_and_status: z.string().describe("Latest known response to treatment and current status"),
  timeline: z.array(z.object({ date: z.string(), event: z.string(), fact_refs: FactRefs })),
  flags: z.array(
    z.object({
      severity: z.enum(["high", "medium", "low"]),
      type: z.enum(["possible_error", "inconsistency", "missing_information", "review_point"]),
      message: z.string(),
      fact_refs: FactRefs,
    }),
  ),
  questions_for_team: z.array(z.string()).describe("Open questions the treating team may want to resolve"),
});
export type CaseSummary = z.infer<typeof CaseSummary>;

/** JSON Schema for a Claude tool's input_schema. */
export function toToolSchema(schema: z.ZodType) {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json as { type: "object"; [k: string]: unknown };
}
