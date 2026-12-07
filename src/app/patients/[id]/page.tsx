import { notFound } from "next/navigation";
import { requireDoctor } from "@/lib/supabase/server";
import type { DocumentRow, Fact, Patient, SummaryRow } from "@/lib/types";
import { UploadReport } from "./upload-report";
import { DocumentCard } from "./document-card";
import { SummaryPanel } from "./summary-panel";

// Extraction and summaries call the model inside server actions on this page.
export const maxDuration = 120;

export default async function PatientPage({ params }: PageProps<"/patients/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireDoctor();

  const [{ data: patient }, { data: documents }, { data: facts }, { data: summaries }] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).maybeSingle(),
    supabase.from("documents").select("*").eq("patient_id", id).order("created_at", { ascending: false }),
    supabase.from("facts").select("*").eq("patient_id", id).order("created_at"),
    supabase.from("summaries").select("*").eq("patient_id", id).order("created_at", { ascending: false }).limit(1),
  ]);
  if (!patient) notFound();

  const p = patient as Patient;
  const docs = (documents ?? []) as DocumentRow[];
  const allFacts = (facts ?? []) as Fact[];
  const summary = (summaries?.[0] ?? null) as SummaryRow | null;
  const verifiedCount = allFacts.filter((f) => f.verified).length;
  const toReview = docs.filter((d) => d.status === "needs_review").length;

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <h1 className="text-xl font-semibold">{p.full_name}</h1>
          <p className="text-sm text-slate-500">
            {[p.mrn && `MRN ${p.mrn}`, p.sex, p.dob && `DOB ${p.dob}`, p.phone].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex gap-6 text-center text-sm">
          <Stat label="Reports" value={docs.length} />
          <Stat label="To review" value={toReview} highlight={toReview > 0} />
          <Stat label="Approved facts" value={verifiedCount} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SummaryPanel patientId={p.id} summary={summary} facts={allFacts} verifiedCount={verifiedCount} />

        <section className="space-y-4">
          <UploadReport patientId={p.id} doctorId={user.id} />
          {docs.length === 0 ? (
            <p className="card p-6 text-center text-sm text-slate-500">
              No reports yet. Upload pathology, imaging, labs, prescriptions or treatment plans.
            </p>
          ) : (
            docs.map((d) => (
              <DocumentCard key={d.id} doc={d} facts={allFacts.filter((f) => f.document_id === d.id)} />
            ))
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div>
      <p className={`text-lg font-semibold ${highlight ? "text-amber-600" : ""}`}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
