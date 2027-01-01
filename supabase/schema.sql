-- Run once in Supabase: SQL Editor > New query > Run
create table students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 80),
  class_name text not null check (class_name = upper(trim(class_name))),
  roll_number text not null check (roll_number = upper(trim(roll_number))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_name, roll_number)
);
create table orders (
  id uuid primary key default gen_random_uuid(),
  public_code text not null unique default 'PS-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  student_id uuid not null references students on delete restrict,
  order_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  description text not null default '',
  copies int not null check (copies between 1 and 100),
  duplex boolean not null default false,
  sheets int not null check (sheets between 1 and 5000), -- physical sheets per copy
  rate numeric(8,2) not null check (rate > 0),
  estimated_price numeric(10,2) generated always as (sheets * copies * rate) stored,
  final_price numeric(10,2) check (final_price >= 0),     -- set by admin
  payment_preference text not null check (payment_preference in ('cash','upi')),
  status text not null default 'pending' check (status in ('pending','accepted','printing','ready','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  page_count int check (page_count > 0),
  created_at timestamptz not null default now()
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  method text not null check (method in ('cash','upi')),
  note text,
  created_at timestamptz not null default now()
);
create table advances (
  student_id uuid primary key references students on delete cascade,
  declared numeric(10,2) not null default 0 check (declared >= 0),
  verified numeric(10,2) not null default 0 check (verified >= 0),
  updated_at timestamptz not null default now()
);
create table advance_history (
  id bigint generated always as identity primary key,
  student_id uuid not null references students on delete cascade,
  kind text not null check (kind in ('declared','verified')),
  old_amount numeric(10,2) not null,
  new_amount numeric(10,2) not null,
  created_at timestamptz not null default now()
);
create table advance_permissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  token_hash text not null unique, -- the link token itself is never stored
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create table settings (
  id int primary key default 1 check (id = 1),
  rate numeric(8,2) not null default 2,
  closing_time time not null default '22:30',
  override text not null default 'auto' check (override in ('auto','open','closed')),
  override_until timestamptz,
  updated_at timestamptz not null default now()
);
insert into settings default values;
create table daily_reports (
  report_date date primary key,
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on orders (student_id);
create index on orders (order_date, status);
create index on order_files (order_id);
create index on payments (order_id);
create index on advance_history (student_id);
create index on advance_permissions (student_id);

create function touch() returns trigger language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['students','orders','advances','settings','daily_reports'] loop
    execute format('create trigger touch before update on %I for each row execute function touch()', t);
  end loop;
end $$;

create function log_advance() returns trigger language plpgsql as $$
declare d numeric := 0; v numeric := 0;
begin
  if tg_op = 'UPDATE' then d := old.declared; v := old.verified; end if;
  if new.declared <> d then insert into advance_history(student_id,kind,old_amount,new_amount) values (new.student_id,'declared',d,new.declared); end if;
  if new.verified <> v then insert into advance_history(student_id,kind,old_amount,new_amount) values (new.student_id,'verified',v,new.verified); end if;
  return new;
end $$;
create trigger log_advance after insert or update on advances for each row execute function log_advance();

-- RLS on, with no policies: the public key can read and write nothing.
-- Only our server code (secret key) touches data.
do $$ declare t text; begin
  foreach t in array array['students','orders','order_files','payments','advances','advance_history','advance_permissions','settings','daily_reports'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public) values ('order-files','order-files',false), ('reports','reports',false);
