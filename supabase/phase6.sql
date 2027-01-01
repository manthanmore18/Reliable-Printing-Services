-- Student class-print selection: run once in Supabase SQL Editor.
-- An order can now hold only class prints, so sheets can be 0 and the
-- estimate includes class print prices. The estimate becomes a stored value.
alter table orders drop constraint orders_sheets_check;
alter table orders add constraint orders_sheets_check check (sheets between 0 and 5000);
alter table orders rename column estimated_price to old_estimated;
alter table orders add column estimated_price numeric(10,2) not null default 0 check (estimated_price >= 0);
update orders set estimated_price = old_estimated;
alter table orders drop column old_estimated;
