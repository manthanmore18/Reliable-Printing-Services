-- Files a student chose to keep for future orders. Run once in Supabase SQL Editor.
create table saved_files (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes bigint not null check (size_bytes > 0),
  page_count int not null check (page_count > 0),
  created_at timestamptz not null default now()
);
create index on saved_files (student_id);
alter table saved_files enable row level security;
