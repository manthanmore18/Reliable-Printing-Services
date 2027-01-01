-- Dashboard "Sheets today" now includes class print sheets. Run once in Supabase SQL Editor.
create or replace function dashboard_stats() returns json language sql stable as $$
with t as (select (now() at time zone 'Asia/Kolkata')::date as today),
live as (
  select o.*, coalesce(o.final_price, o.estimated_price) as price,
    coalesce((select sum(amount) from payments p where p.order_id = o.id), 0) as paid
  from orders o where o.status <> 'cancelled'
)
select json_build_object(
  'orders_today', (select count(*) from live, t where order_date = today),
  'sheets_today', (select coalesce(sum(sheets * copies), 0) from live, t where order_date = today)
     + (select coalesce(sum(op.sheets_snapshot * op.copies), 0)
        from order_print_options op join live l on l.id = op.order_id, t where l.order_date = today),
  'value_today', (select coalesce(sum(price), 0) from live, t where order_date = today),
  'collected', (select coalesce(sum(amount), 0) from payments),
  'outstanding', (select coalesce(sum(greatest(price - paid, 0)), 0) from live where status <> 'pending'),
  'declared', (select coalesce(sum(declared), 0) from advances),
  'verified', (select coalesce(sum(verified), 0) from advances),
  'week', (select json_agg(json_build_object('day', to_char(d, 'DD Mon'),
             'orders', (select count(*) from live where order_date = d::date)) order by d)
           from t, generate_series(today - 6, today, interval '1 day') d)
) $$;
revoke execute on function dashboard_stats() from public, anon, authenticated;
grant execute on function dashboard_stats() to service_role;
