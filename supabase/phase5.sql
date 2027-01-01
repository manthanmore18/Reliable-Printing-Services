-- Class Print Options: run once in Supabase SQL Editor.
create table class_print_options (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (length(trim(subject)) between 1 and 60),
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 500),
  storage_path text not null unique,          -- private PDF in order-files bucket
  original_name text not null,
  page_count int not null check (page_count > 0),
  sheets int not null check (sheets between 1 and 5000),        -- physical sheets per copy
  unit_price numeric(10,2) not null check (unit_price >= 0),    -- price for ONE copy
  default_copies int not null default 1 check (default_copies between 1 and 100),
  is_active boolean not null default true,
  closes_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on class_print_options (is_active, subject);

-- Snapshot of each selected option, so later edits never change past orders.
create table order_print_options (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  option_id uuid not null references class_print_options on delete restrict,
  subject_snapshot text not null,
  title_snapshot text not null,
  copies int not null check (copies between 1 and 100),
  sheets_snapshot int not null check (sheets_snapshot between 1 and 5000),
  unit_price_snapshot numeric(10,2) not null check (unit_price_snapshot >= 0),
  created_at timestamptz not null default now(),
  unique (order_id, option_id)
);
create index on order_print_options (order_id);
create index on order_print_options (option_id);

create table admin_notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  type text not null check (type in ('new_order')),
  message text not null,
  read_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index on admin_notifications (archived_at, read_at, created_at);

create trigger touch before update on class_print_options for each row execute function touch();
alter table class_print_options enable row level security;
alter table order_print_options enable row level security;
alter table admin_notifications enable row level security;
