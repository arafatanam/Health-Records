import Link from "next/link";
import { requireDoctor } from "@/lib/supabase/server";
import type { Patient } from "@/lib/types";
import { NewPatientForm } from "./new-patient-form";

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const { supabase } = await requireDoctor();

  let request = supabase
    .from("patients")
    .select("*, documents(count)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (query) {
    const safe = query.replace(/[%,()]/g, "");
    request = request.or(`full_name.ilike.%${safe}%,mrn.ilike.%${safe}%,phone.ilike.%${safe}%`);
  }
  const { data: patients } = await request;
  const rows = (patients ?? []) as (Patient & { documents: { count: number }[] })[];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <h1 className="text-lg font-semibold">Patients</h1>
          <form className="w-full sm:w-72">
            <input name="q" defaultValue={query} placeholder="Search name, MRN or phone" className="input" />
          </form>
        </div>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            {query ? "No patients match this search." : "No patients yet. Add your first patient on the right."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((p) => (
              <li key={p.id}>
                <Link href={`/patients/${p.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50">
                  <div>
                    <p className="font-medium">{p.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {[p.mrn && `MRN ${p.mrn}`, p.sex, p.dob].filter(Boolean).join(" · ") || "No details"}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">{p.documents?.[0]?.count ?? 0} reports</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside className="card h-fit p-4">
        <h2 className="font-semibold">New patient</h2>
        <NewPatientForm />
      </aside>
    </div>
  );
}
