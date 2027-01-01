-- Expenditure: paper bought and toner refills. Run once in Supabase SQL Editor.
create table paper_purchases (
  id uuid primary key default gen_random_uuid(),
  bought_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  reams int not null check (reams > 0 and reams <= 1000),
  total_cost numeric(10,2) not null check (total_cost >= 0 and total_cost <= 1000000),
  note text,
  created_at timestamptz not null default now()
);
create table toner_refills (
  id uuid primary key default gen_random_uuid(),
  refilled_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  amount numeric(10,2) not null check (amount >= 0 and amount <= 1000000),
  yield_sheets int not null check (yield_sheets between 100 and 20000),
  note text,
  created_at timestamptz not null default now()
);
alter table paper_purchases enable row level security;
alter table toner_refills enable row level security;
