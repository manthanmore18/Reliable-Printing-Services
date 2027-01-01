-- Custom price per sheet for individual students. Run once in Supabase SQL Editor.
alter table students add column custom_rate numeric(8,2)
  check (custom_rate is null or (custom_rate >= 0.5 and custom_rate <= 100));
