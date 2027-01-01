-- Security questions for PIN reset. Run once in Supabase SQL Editor.
alter table students
  add column security_question smallint check (security_question between 1 and 5),
  add column security_answer_hash text,
  add column pin_failed_attempts int not null default 0,
  add column pin_locked_until timestamptz;
