-- UPI payment QR settings. Run once in Supabase SQL Editor.
alter table settings
  add column upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,255}@[A-Za-z]{2,64}$'),
  add column upi_name text check (upi_name is null or length(upi_name) <= 60);
update settings set upi_id = 'manthanmore0812@oksbi', upi_name = 'Manthan More' where id = 1;
