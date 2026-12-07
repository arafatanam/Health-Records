"use client";

import { useState, useTransition } from "react";
import type { DocumentRow, Fact } from "@/lib/types";
import { approveDocument, deleteFact, getDocumentUrl, retryExtraction, updateFact } from "@/app/actions";

const STATUS_STYLE: Record<DocumentRow["status"], string> = {
  uploaded: "bg-slate-100 text-slate-700",
  processing: "bg-blue-100 text-blue-800",
  needs_review: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
};

const STATUS_LABEL: Record<DocumentRow["status"], string> = {
  uploaded: "Uploaded",
  processing: "Reading…",
  needs_review: "Needs review",
  approved: "Approved",
  failed: "Failed",
};

export function DocumentCard({ doc, facts }: { doc: DocumentRow; facts: Fact[] }) {
  const [pending, start] = useTransition();
  const lowConfidence = facts.filter(
    (f) => !f.verified && ((f.confidence ?? 1) < 0.7 || (!f.edited && f.alternative_readings?.length > 0)),
  ).length;

  const openOriginal = () =>
    start(async () => {
      const url = await getDocumentUrl(doc.file_path);
      if (url) window.open(url, "_blank", "noopener");
    });

  return (
    <details className="card group" open={doc.status !== "approved"}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-4">
        <div className="min-w-0">
          <p className="truncate font-medium">{doc.title ?? doc.file_name}</p>
          <p className="text-xs text-slate-500">
            {[doc.document_type?.replace(/_/g, " "), doc.report_date, doc.institution].filter(Boolean).join(" · ") ||
              doc.file_name}
          </p>
        </div>
        <span className="flex items-center gap-1.5">
          {doc.handwritten && (
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800">Handwritten</span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[doc.status]}`}>
            {STATUS_LABEL[doc.status]}
          </span>
        </span>
      </summary>

      <div className="space-y-3 border-t border-slate-100 p-4">
        {doc.status === "failed" && <p className="text-sm text-red-600">{doc.error}</p>}

        {doc.legibility_issues?.length > 0 && (
          <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Reading issues</p>
            <ul className="mt-1 list-disc pl-5">
              {doc.legibility_issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        {facts.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {facts.map((f) => (
              <FactRow key={f.id} fact={f} />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button onClick={openOriginal} disabled={pending} className="btn">
            View original
          </button>
          {(doc.status === "failed" || doc.status === "needs_review") && (
            <button onClick={() => start(() => retryExtraction(doc.id))} disabled={pending} className="btn">
              {pending ? "Working…" : "Re-read report"}
            </button>
          )}
          {doc.status === "needs_review" && (
            <button
              onClick={() => start(() => approveDocument(doc.id))}
              disabled={pending}
              className="btn-primary ml-auto"
              title="Mark every fact in this report as checked against the original"
            >
              Approve all {facts.length} facts
            </button>
          )}
        </div>
        {doc.status === "needs_review" && lowConfidence > 0 && (
          <p className="text-xs text-amber-700">
            {lowConfidence} fact{lowConfidence > 1 ? "s" : ""} read with low confidence or more than one possible reading. Check against the original
            before approving.
          </p>
        )}
      </div>
    </details>
  );
}

function FactRow({ fact }: { fact: Fact }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(fact.value);
  const [pending, start] = useTransition();
  const low = (fact.confidence ?? 1) < 0.7;
  const alternatives = fact.edited ? [] : (fact.alternative_readings ?? []);

  return (
    <li id={`fact-${fact.id}`} className="py-2 text-sm">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-24 shrink-0 text-xs uppercase tracking-wide text-slate-400">
          {fact.category.replace(/_/g, " ")}
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  await updateFact(fact.id, { value, verified: true });
                  setEditing(false);
                });
              }}
            >
              <span className="shrink-0 py-1.5 font-medium">{fact.label}:</span>
              <input value={value} onChange={(e) => setValue(e.target.value)} className="input py-1" autoFocus />
              <button disabled={pending} className="btn-primary py-1">Save</button>
              <button type="button" onClick={() => setEditing(false)} className="btn py-1">Cancel</button>
            </form>
          ) : (
            <p>
              <span className="font-medium">{fact.label}:</span> {fact.value}
              {fact.fact_date && <span className="text-slate-400"> · {fact.fact_date}</span>}
              {fact.source_kind === "noted_on_prescription" && (
                <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs text-slate-600" title="Doctor's note of another report. Original report not uploaded.">
                  noted
                </span>
              )}
              {fact.edited && <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs text-slate-600">edited</span>}
              {low && !fact.verified && (
                <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-800">
                  low confidence {Math.round((fact.confidence ?? 0) * 100)}%
                </span>
              )}
            </p>
          )}
          {alternatives.length > 0 && !editing && (
            <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-violet-800">
              <span>Could also read:</span>
              {alternatives.map((alt) => (
                <button
                  key={alt}
                  disabled={pending}
                  onClick={() => start(() => updateFact(fact.id, { value: alt, verified: true }))}
                  title="Use this reading and approve"
                  className="rounded border border-violet-200 bg-violet-50 px-1.5 hover:bg-violet-100"
                >
                  {alt}
                </button>
              ))}
            </p>
          )}
          {fact.source_quote && (
            <p className="mt-0.5 truncate font-mono text-xs text-slate-500" title={fact.source_quote}>
              “{fact.source_quote}”{fact.page ? ` · p.${fact.page}` : ""}
            </p>
          )}
        </div>
        {!editing && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => start(() => updateFact(fact.id, { verified: !fact.verified }))}
              disabled={pending}
              title={fact.verified ? "Approved. Click to unapprove." : "Approve this fact"}
              className={`grid h-7 w-7 place-items-center rounded-md border text-xs ${
                fact.verified
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-slate-300 text-slate-400 hover:border-emerald-500 hover:text-emerald-600"
              }`}
            >
              ✓
            </button>
            <button onClick={() => setEditing(true)} className="rounded-md px-1.5 py-1 text-xs text-slate-500 hover:bg-slate-100">
              Edit
            </button>
            <button
              onClick={() => {
                if (confirm(`Remove "${fact.label}: ${fact.value}"?`)) start(() => deleteFact(fact.id));
              }}
              className="rounded-md px-1.5 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
