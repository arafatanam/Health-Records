/**
 * Accuracy test before the pilot.
 *
 * 1. Put 50+ de-identified reports (JPG, PNG, PDF) in ./eval/reports
 * 2. ANTHROPIC_API_KEY=sk-... npx tsx scripts/eval-extraction.ts
 * 3. Open eval/results.csv, give it to the oncologist, and fill the "correct" column (y/n) per fact.
 * 4. Accuracy = correct facts / all facts. Also note facts the model missed.
 */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { extractReport, isDemoMode } from "../src/lib/ai/claude";

const DIR = path.resolve("eval/reports");
const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function main() {
  if (isDemoMode()) throw new Error("Set ANTHROPIC_API_KEY to run the eval.");
  const files = (await readdir(DIR)).filter((f) => MIME[path.extname(f).toLowerCase()]);
  console.log(`Found ${files.length} reports`);

  const rows = [["file", "document_type", "category", "label", "value", "source_quote", "confidence", "correct", "notes"]];
  for (const file of files) {
    const started = Date.now();
    try {
      const { extraction } = await extractReport({
        bytes: await readFile(path.join(DIR, file)),
        mimeType: MIME[path.extname(file).toLowerCase()],
        fileName: file,
      });
      for (const f of extraction.facts) {
        rows.push([file, extraction.document_type, f.category, f.label, f.value, f.source_quote, String(f.confidence), "", ""]);
      }
      console.log(`✓ ${file}: ${extraction.facts.length} facts in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    } catch (e) {
      rows.push([file, "ERROR", "", "", String(e), "", "", "", ""]);
      console.log(`✗ ${file}: ${e}`);
    }
  }

  await mkdir("eval", { recursive: true });
  await writeFile("eval/results.csv", rows.map((r) => r.map(csvCell).join(",")).join("\n"));
  console.log("Wrote eval/results.csv");
}

main();
