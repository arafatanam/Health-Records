"use client";

import { useState, useTransition } from "react";
import type { Fact, SummaryRow } from "@/lib/types";
import { generateSummary } from "@/app/actions";

const FLAG_STYLE = {
  high: "border-red-200 bg-red-50 text-red-900",
  medium: "border-amber-200 bg-amber-50 text-amber-900",
  low: "border-slate-200 bg-slate-50 text-slate-800",
} as const;

const FLAG_TYPE_LABEL = {
  possible_error: "Possible error",
  inconsistency: "Inconsistency",
  missing_information: "Missing information",
  review_point: "Review point",
} as const;

export function SummaryPanel({
  patientId,
  summary,
  facts,
  verifiedCount,
}: {
  patientId: string;
  summary: SummaryRow | null;
  facts: Fact[];
  verifiedCount: number;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const factById = new Map(facts.map((f) => [f.id, f]));
  const stale = summary && summary.fact_count !== verifiedCount;

  const generate = () =>
    start(async () => {
      setError(null);
      const res = await generateSummary(patientId);
      if (res?.error) setError(res.error);
    });

  return (
    <section className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Case summary</h2>
            <p className="text-xs text-slate-500">
              {summary
                ? `Generated ${new Date(summary.created_at).toLocaleString()} from ${summary.fact_count} approved facts`
                : "Built only from facts you have approved"}
            </p>
          </div>
          <button onClick={generate} disabled={pending || verifiedCount === 0} className="btn-primary">
            {pending ? "Summarising…" : summary ? "Regenerate" : "Generate summary"}
          </button>
        </div>
        {stale && (
          <p className="mt-3 rounded-md bg-blue-50 p-2 text-xs text-blue-800">
            Approved facts changed since this summary ({summary.fact_count} → {verifiedCount}). Regenerate to include them.
          </p>
        )}
        {verifiedCount === 0 && (
          <p className="mt-3 text-sm text-slate-500">Upload a report and approve its facts to build the summary.</p>
        )}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>

      {summary && (
        <>
          {summary.content.flags.length > 0 && (
            <div className="card space-y-2 p-4">
              <h3 className="text-sm font-semibold">Flags for review ({summary.content.flags.length})</h3>
              {summary.content.flags.map((flag, i) => (
                <div key={i} className={`rounded-md border p-3 text-sm ${FLAG_STYLE[flag.severity]}`}>
                  <p className="text-xs font-semibold uppercase tracking-wide">
                    {flag.severity} · {FLAG_TYPE_LABEL[flag.type]}
                  </p>
                  <p className="mt-1">
                    {flag.message}
                    <Refs factById={factById} ids={flag.fact_refs} />
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="card space-y-5 p-4 text-sm">
            <p className="text-base font-medium leading-relaxed">{summary.content.one_liner}</p>

            <Block title="Diagnosis">
              <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1">
                {(
                  [
                    ["Primary site", summary.content.diagnosis.primary_site],
                    ["Histology", summary.content.diagnosis.histology],
                    ["Grade", summary.content.diagnosis.grade],
                    ["Stage", summary.content.diagnosis.stage],
                  ] as const
                ).map(([k, v]) => (
                  <Row key={k} k={k} v={v ?? "Not recorded"} />
                ))}
              </dl>
              <Refs factById={factById} ids={summary.content.diagnosis.fact_refs} />
              {summary.content.diagnosis.biomarkers.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.content.diagnosis.biomarkers.map((b) => (
                    <span key={b.name} className="rounded-md border border-slate-200 px-2 py-1 text-xs">
                      <span className="font-semibold">{b.name}</span> {b.result}
                      <Refs factById={factById} ids={b.fact_refs} />
                    </span>
                  ))}
                </div>
              )}
            </Block>

            {summary.content.treatment_history.length > 0 && (
              <Block title="Treatment so far">
                <ul className="space-y-1.5">
                  {summary.content.treatment_history.map((t, i) => (
                    <li key={i}>
                      <span className="text-slate-500">{t.date ?? "undated"}</span>{" "}
                      <span className="font-medium capitalize">{t.modality}</span>: {t.details}
                      <Refs factById={factById} ids={t.fact_refs} />
                    </li>
                  ))}
                </ul>
              </Block>
            )}

            <Block title="Response and current status">
              <p>{summary.content.response_and_status}</p>
            </Block>

            {summary.content.timeline.length > 0 && (
              <Block title="Timeline">
                <ol className="relative space-y-2 border-l border-slate-200 pl-4">
                  {summary.content.timeline.map((t, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-teal-500" />
                      <span className="font-mono text-xs text-slate-500">{t.date}</span>
                      <p>
                        {t.event}
                        <Refs factById={factById} ids={t.fact_refs} />
                      </p>
                    </li>
                  ))}
                </ol>
              </Block>
            )}

            {summary.content.questions_for_team.length > 0 && (
              <Block title="Open questions">
                <ul className="list-disc space-y-1 pl-5">
                  {summary.content.questions_for_team.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </Block>
            )}

            <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
              AI-generated from approved facts ({summary.model}). Check each point against the source reports. Clinical
              decisions stay with the treating oncologist.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function Refs({ ids, factById }: { ids: string[]; factById: Map<string, Fact> }) {
  if (ids.length === 0) return null;
  return (
      <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
        {ids.map((id, i) => {
          const f = factById.get(id);
          return (
            <a
              key={id}
              href={`#fact-${id}`}
              title={f ? `${f.label}: ${f.value}${f.source_quote ? `\n“${f.source_quote}”` : ""}` : "Fact removed"}
              className={`rounded px-1 text-[10px] font-medium ${
                f ? "bg-teal-50 text-teal-700 hover:bg-teal-100" : "bg-slate-100 text-slate-400 line-through"
              }`}
            >
              src {i + 1}
            </a>
          );
        })}
      </span>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-slate-500">{k}</dt>
      <dd>{v}</dd>
    </>
  );
}
