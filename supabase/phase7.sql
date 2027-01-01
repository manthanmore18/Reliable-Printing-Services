-- Restrict class prints to one class. Run once in Supabase SQL Editor.
alter table class_print_options add column audience text not null default 'FY IT B'
  check (length(trim(audience)) between 1 and 30);
alter table class_print_options alter column audience drop default;
