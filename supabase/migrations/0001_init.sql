-- OncoRecords demo schema
-- Run in Supabase SQL editor (or `supabase db push`).
-- Demo scope: one doctor. Every row belongs to the doctor who created it.
-- Hospital rollout: add hospital_id + memberships and switch the policies (see README).

create extension if not exists pgcrypto;

-- ---------- Patients ----------
create table public.patients (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mrn         text,                       -- hospital registration / record number
  full_name   text not null,
  dob         date,
  sex         text check (sex in ('female', 'male', 'other')),
  phone       text,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (doctor_id, mrn)
);

-- ---------- Uploaded reports ----------
create table public.documents (
  id                 uuid primary key default gen_random_uuid(),
  patient_id         uuid not null references public.patients(id) on delete cascade,
  doctor_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_path          text not null,         -- path inside the private "reports" bucket
  file_name          text not null,
  mime_type          text not null,
  status             text not null default 'uploaded'
                     check (status in ('uploaded', 'processing', 'needs_review', 'approved', 'failed')),
  document_type      text,                  -- pathology, imaging, lab, prescription, ...
  title              text,
  report_date        text,                  -- kept as text: reports use many date formats
  institution        text,
  legibility_issues  jsonb not null default '[]'::jsonb,
  raw_extraction     jsonb,                 -- exactly what the model returned
  model              text,
  error              text,
  approved_at        timestamptz,
  created_at         timestamptz not null default now()
);

-- ---------- Facts pulled out of each report ----------
create table public.facts (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  patient_id   uuid not null references public.patients(id) on delete cascade,
  doctor_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category     text not null,
  label        text not null,               -- e.g. "Ki-67", "ER status", "Docetaxel"
  value        text not null,               -- e.g. "70%", "Negative", "75 mg/m2 q3w x4"
  fact_date    text,
  source_quote text,                        -- exact text from the report
  page         int,
  confidence   numeric(3,2),
  verified     boolean not null default false,
  edited       boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------- AI case summaries (versioned, never overwritten) ----------
create table public.summaries (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.patients(id) on delete cascade,
  doctor_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content         jsonb not null,
  model           text not null,
  prompt_version  text not null,
  fact_count      int not null,
  created_at      timestamptz not null default now()
);

-- ---------- Audit trail ----------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  doctor_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action      text not null,                -- patient.create, document.upload, fact.edit, ...
  entity      text not null,
  entity_id   uuid,
  detail      jsonb,
  created_at  timestamptz not null default now()
);

create index on public.documents (patient_id, created_at desc);
create index on public.facts (patient_id, verified);
create index on public.facts (document_id);
create index on public.summaries (patient_id, created_at desc);
create index on public.audit_log (entity, entity_id);

-- ---------- Row Level Security ----------
alter table public.patients  enable row level security;
alter table public.documents enable row level security;
alter table public.facts     enable row level security;
alter table public.summaries enable row level security;
alter table public.audit_log enable row level security;

create policy "own patients"  on public.patients  for all using (doctor_id = auth.uid()) with check (doctor_id = auth.uid());
create policy "own documents" on public.documents for all using (doctor_id = auth.uid()) with check (doctor_id = auth.uid());
create policy "own facts"     on public.facts     for all using (doctor_id = auth.uid()) with check (doctor_id = auth.uid());
create policy "own summaries" on public.summaries for all using (doctor_id = auth.uid()) with check (doctor_id = auth.uid());

-- Audit log: insert and read only. No updates, no deletes.
create policy "read own audit"   on public.audit_log for select using (doctor_id = auth.uid());
create policy "insert own audit" on public.audit_log for insert with check (doctor_id = auth.uid());

-- ---------- Private storage bucket ----------
-- Files live at reports/<doctor_id>/<patient_id>/<uuid>-<filename>
insert into storage.buckets (id, name, public, file_size_limit)
values ('reports', 'reports', false, 20971520)
on conflict (id) do nothing;

create policy "doctor reads own reports" on storage.objects for select
  using (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "doctor uploads own reports" on storage.objects for insert
  with check (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "doctor deletes own reports" on storage.objects for delete
  using (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);
