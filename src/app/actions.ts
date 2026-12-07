"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, requireDoctor } from "@/lib/supabase/server";
import { extractReport, summarizeCase, type SummaryInputFact } from "@/lib/ai/claude";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import type { CaseSummary } from "@/lib/ai/schemas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function audit(supabase: Supabase, action: string, entity: string, entityId: string | null, detail?: unknown) {
  await supabase.from("audit_log").insert({ action, entity, entity_id: entityId, detail: detail ?? null });
}

// ---------- Auth ----------

export async function signIn(_: unknown, formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  if (error) return { error: error.message };
  redirect("/patients");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Patients ----------

const NewPatient = z.object({
  full_name: z.string().trim().min(2, "Name is required"),
  mrn: z.string().trim().optional(),
  dob: z.string().optional(),
  sex: z.enum(["female", "male", "other"]).optional(),
  phone: z.string().trim().optional(),
});

export async function createPatient(_: unknown, formData: FormData) {
  const { supabase } = await requireDoctor();
  const parsed = NewPatient.safeParse(
    Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")),
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { data, error } = await supabase.from("patients").insert(parsed.data).select("id").single();
  if (error) {
    return { error: error.code === "23505" ? "A patient with this MRN already exists." : error.message };
  }
  await audit(supabase, "patient.create", "patient", data.id);
  redirect(`/patients/${data.id}`);
}

// ---------- Documents ----------

/** Called after the browser has uploaded the file to storage. Creates the row, then runs extraction. */
export async function registerDocument(input: {
  patientId: string;
  filePath: string;
  fileName: string;
  mimeType: string;
}) {
  const { supabase, user } = await requireDoctor();
  if (!input.filePath.startsWith(`${user.id}/${input.patientId}/`)) throw new Error("Invalid file path");

  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      patient_id: input.patientId,
      file_path: input.filePath,
      file_name: input.fileName,
      mime_type: input.mimeType,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await audit(supabase, "document.upload", "document", doc.id, { file_name: input.fileName });
  await runExtraction(supabase, doc.id);
  revalidatePath(`/patients/${input.patientId}`);
}

export async function retryExtraction(documentId: string) {
  const { supabase } = await requireDoctor();
  await supabase.from("facts").delete().eq("document_id", documentId).eq("verified", false);
  const patientId = await runExtraction(supabase, documentId);
  revalidatePath(`/patients/${patientId}`);
}

async function runExtraction(supabase: Supabase, documentId: string) {
  const { data: doc } = await supabase.from("documents").select("*").eq("id", documentId).single();
  if (!doc) throw new Error("Document not found");

  await supabase.from("documents").update({ status: "processing", error: null }).eq("id", documentId);

  try {
    const { data: blob, error: dlError } = await supabase.storage.from("reports").download(doc.file_path);
    if (dlError || !blob) throw new Error(dlError?.message ?? "Download failed");

    const { extraction, model } = await extractReport({
      bytes: Buffer.from(await blob.arrayBuffer()),
      mimeType: doc.mime_type,
      fileName: doc.file_name,
    });

    if (extraction.facts.length > 0) {
      const { error: factError } = await supabase.from("facts").insert(
        extraction.facts.map((f) => ({
          document_id: documentId,
          patient_id: doc.patient_id,
          category: f.category,
          label: f.label,
          value: f.value,
          fact_date: f.date,
          source_quote: f.source_quote,
          page: f.page,
          confidence: f.confidence,
          alternative_readings: f.alternative_readings,
          source_kind: f.source_kind,
        })),
      );
      if (factError) throw new Error(factError.message);
    }

    await supabase
      .from("documents")
      .update({
        status: "needs_review",
        document_type: extraction.document_type,
        handwritten: extraction.handwritten,
        title: extraction.title,
        report_date: extraction.report_date,
        institution: extraction.institution,
        legibility_issues: extraction.legibility_issues,
        raw_extraction: extraction,
        model,
      })
      .eq("id", documentId);
    await audit(supabase, "document.extract", "document", documentId, { model, facts: extraction.facts.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Extraction failed";
    await supabase.from("documents").update({ status: "failed", error: message }).eq("id", documentId);
    await audit(supabase, "document.extract_failed", "document", documentId, { error: message });
  }
  return doc.patient_id as string;
}

export async function getDocumentUrl(filePath: string) {
  const { supabase } = await requireDoctor();
  const { data } = await supabase.storage.from("reports").createSignedUrl(filePath, 300);
  return data?.signedUrl ?? null;
}

// ---------- Fact review ----------

export async function updateFact(factId: string, patch: { value?: string; label?: string; verified?: boolean }) {
  const { supabase } = await requireDoctor();
  const { data: before } = await supabase.from("facts").select("*").eq("id", factId).single();
  if (!before) throw new Error("Fact not found");

  const changedText =
    (patch.value !== undefined && patch.value !== before.value) ||
    (patch.label !== undefined && patch.label !== before.label);

  await supabase
    .from("facts")
    .update({ ...patch, ...(changedText ? { edited: true } : {}) })
    .eq("id", factId);

  await audit(supabase, changedText ? "fact.edit" : "fact.verify", "fact", factId, {
    before: { label: before.label, value: before.value, verified: before.verified },
    after: patch,
  });
  revalidatePath(`/patients/${before.patient_id}`);
}

export async function deleteFact(factId: string) {
  const { supabase } = await requireDoctor();
  const { data: before } = await supabase.from("facts").select("*").eq("id", factId).single();
  if (!before) return;
  await supabase.from("facts").delete().eq("id", factId);
  await audit(supabase, "fact.delete", "fact", factId, { label: before.label, value: before.value });
  revalidatePath(`/patients/${before.patient_id}`);
}

/** Marks every fact in a report as checked by the doctor. */
export async function approveDocument(documentId: string) {
  const { supabase } = await requireDoctor();
  const { data: doc } = await supabase.from("documents").select("patient_id").eq("id", documentId).single();
  if (!doc) throw new Error("Document not found");

  await supabase.from("facts").update({ verified: true }).eq("document_id", documentId);
  await supabase
    .from("documents")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", documentId);
  await audit(supabase, "document.approve", "document", documentId);
  revalidatePath(`/patients/${doc.patient_id}`);
}

// ---------- Case summary ----------

function ageFrom(dob: string | null) {
  if (!dob) return null;
  const d = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) age--;
  return age;
}

export async function generateSummary(patientId: string) {
  const { supabase } = await requireDoctor();

  const [{ data: patient }, { data: facts }, { data: docs }] = await Promise.all([
    supabase.from("patients").select("dob, sex").eq("id", patientId).single(),
    supabase.from("facts").select("*").eq("patient_id", patientId).eq("verified", true).order("fact_date"),
    supabase.from("documents").select("id, title, report_date, handwritten").eq("patient_id", patientId),
  ]);
  if (!patient) throw new Error("Patient not found");
  if (!facts || facts.length === 0) return { error: "Approve at least one report before generating a summary." };

  const handwrittenDocs = new Set((docs ?? []).filter((d) => d.handwritten).map((d) => d.id));
  const docLabel = new Map((docs ?? []).map((d) => [d.id, `${d.title ?? "Report"} (${d.report_date ?? "undated"})`]));

  // Short refs (F1, F2...) keep the prompt small and stop the model inventing UUIDs.
  const refToId = new Map<string, string>();
  const input: SummaryInputFact[] = facts.map((f, i) => {
    const ref = `F${i + 1}`;
    refToId.set(ref, f.id);
    const tags: string[] = [];
    if (handwrittenDocs.has(f.document_id)) tags.push("handwritten");
    if (f.source_kind === "noted_on_prescription") tags.push("noted on prescription");
    if (!f.edited && Array.isArray(f.alternative_readings) && f.alternative_readings.length > 0) {
      tags.push(`other readings: ${f.alternative_readings.join(" / ")}`);
    }
    if (f.edited) tags.push("corrected by doctor");
    return {
      ref,
      tags,
      category: f.category,
      label: f.label,
      value: f.value,
      date: f.fact_date,
      source: docLabel.get(f.document_id) ?? "Report",
    };
  });

  try {
    const { summary, model } = await summarizeCase({ age: ageFrom(patient.dob), sex: patient.sex }, input);
    const content = mapRefsToIds(summary, refToId);

    const { data: saved, error } = await supabase
      .from("summaries")
      .insert({ patient_id: patientId, content, model, prompt_version: PROMPT_VERSION, fact_count: facts.length })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await audit(supabase, "summary.generate", "summary", saved.id, { model, facts: facts.length });
    revalidatePath(`/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Summary failed" };
  }
}

function mapRefsToIds(summary: CaseSummary, refToId: Map<string, string>): CaseSummary {
  const map = (refs: string[]) => refs.map((r) => refToId.get(r.trim())).filter((x): x is string => !!x);
  return {
    ...summary,
    diagnosis: {
      ...summary.diagnosis,
      fact_refs: map(summary.diagnosis.fact_refs),
      biomarkers: summary.diagnosis.biomarkers.map((b) => ({ ...b, fact_refs: map(b.fact_refs) })),
    },
    treatment_history: summary.treatment_history.map((t) => ({ ...t, fact_refs: map(t.fact_refs) })),
    timeline: summary.timeline.map((t) => ({ ...t, fact_refs: map(t.fact_refs) })),
    flags: summary.flags.map((f) => ({ ...f, fact_refs: map(f.fact_refs) })),
  };
}
