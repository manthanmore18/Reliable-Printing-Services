-- Block a student. Run once in Supabase SQL Editor.
alter table students add column blocked_at timestamptz;
