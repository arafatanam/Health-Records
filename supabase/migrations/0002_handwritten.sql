-- Handwritten prescription support
alter table public.documents add column handwritten boolean not null default false;

alter table public.facts add column alternative_readings jsonb not null default '[]'::jsonb;
alter table public.facts add column source_kind text not null default 'primary_report'
  check (source_kind in ('primary_report', 'noted_on_prescription'));
