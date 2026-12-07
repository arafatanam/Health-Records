import Anthropic from "@anthropic-ai/sdk";
import { CaseSummary, Extraction, toToolSchema } from "./schemas";
import { EXTRACTION_SYSTEM, SUMMARY_SYSTEM } from "./prompts";
import { DEMO_EXTRACTION, demoSummary } from "./demo-fixtures";

export const EXTRACTION_MODEL = process.env.EXTRACTION_MODEL ?? "claude-sonnet-5-5";
export const SUMMARY_MODEL = process.env.SUMMARY_MODEL ?? "claude-opus-5-5";

/** Demo mode runs the whole app with canned AI output. No API key, no cost. */
export const isDemoMode = () => !process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
function anthropic() {
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// Photos are resized in the browser before upload (see upload-report.tsx),
// because Cloudflare Workers cannot run native image libraries.
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

async function callTool<T>(opts: {
  model: string;
  system: string;
  content: Anthropic.ContentBlockParam[];
  toolName: string;
  toolDescription: string;
  schema: import("zod").ZodType<T>;
  maxTokens: number;
}): Promise<T> {
  const res = await anthropic().messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens,
    system: opts.system,
    tools: [
      {
        name: opts.toolName,
        description: opts.toolDescription,
        input_schema: toToolSchema(opts.schema),
      },
    ],
    tool_choice: { type: "tool", name: opts.toolName },
    messages: [{ role: "user", content: opts.content }],
  });

  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") {
    throw new Error(`Model returned no ${opts.toolName} call (stop_reason: ${res.stop_reason})`);
  }
  // Validate. A schema failure is surfaced to the doctor as a failed upload, never saved silently.
  return opts.schema.parse(block.input);
}

export async function extractReport(file: { bytes: Buffer; mimeType: string; fileName: string }) {
  if (isDemoMode()) {
    await new Promise((r) => setTimeout(r, 1200));
    return { extraction: DEMO_EXTRACTION, model: "demo-fixture" };
  }

  const fileBlock: Anthropic.ContentBlockParam =
    file.mimeType === "application/pdf"
      ? {
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: file.bytes.toString("base64") },
        }
      : {
          type: "image",
          source: {
            type: "base64",
            media_type: (IMAGE_TYPES as readonly string[]).includes(file.mimeType)
              ? (file.mimeType as ImageType)
              : "image/jpeg",
            data: file.bytes.toString("base64"),
          },
        };

  const extraction = await callTool({
    model: EXTRACTION_MODEL,
    system: EXTRACTION_SYSTEM,
    content: [fileBlock, { type: "text", text: `File name: ${file.fileName}\nExtract this report.` }],
    toolName: "record_extraction",
    toolDescription: "Save the structured facts extracted from one medical report.",
    schema: Extraction,
    maxTokens: 8000,
  });
  return { extraction, model: EXTRACTION_MODEL };
}

export type SummaryInputFact = {
  ref: string; // F1, F2, ...
  tags: string[]; // e.g. ["handwritten", "noted on prescription"]
  category: string;
  label: string;
  value: string;
  date: string | null;
  source: string; // report title + date
};

export async function summarizeCase(patient: { age: number | null; sex: string | null }, facts: SummaryInputFact[]) {
  if (isDemoMode()) {
    await new Promise((r) => setTimeout(r, 1200));
    return { summary: demoSummary(facts), model: "demo-fixture" };
  }

  const lines = facts.map(
    (f) => `${f.ref}${f.tags.map((t) => ` [${t}]`).join("")} | ${f.category} | ${f.label}: ${f.value} | date: ${f.date ?? "n/a"} | source: ${f.source}`,
  );
  const text = [
    `Patient: ${patient.age ?? "unknown"} years, ${patient.sex ?? "sex unknown"}`,
    `Verified facts (${facts.length}):`,
    ...lines,
  ].join("\n");

  const summary = await callTool({
    model: SUMMARY_MODEL,
    system: SUMMARY_SYSTEM,
    content: [{ type: "text", text }],
    toolName: "record_summary",
    toolDescription: "Save the oncology case summary for this patient.",
    schema: CaseSummary,
    maxTokens: 8000,
  });
  return { summary, model: SUMMARY_MODEL };
}
