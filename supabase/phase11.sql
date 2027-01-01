-- Optional student accounts. Run once in Supabase SQL Editor.
-- Each account can own one roll number; orders under that roll show in "My orders".
alter table students add column auth_user_id uuid unique references auth.users on delete set null;
