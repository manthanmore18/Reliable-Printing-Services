alter table orders add column if not exists spiral_count int not null default 0 check (spiral_count between 0 and 100);
