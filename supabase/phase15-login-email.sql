-- Optional email on accounts, usable for login. Run once in Supabase SQL Editor.
alter table students add column email text check (email is null or length(email) <= 120);
create unique index students_email_key on students (email) where email is not null;
