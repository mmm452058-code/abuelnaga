alter table public.inventory alter column stock drop not null;
alter table public.inventory alter column stock drop default;
update public.inventory set stock = null where stock = 0;

create or replace function public.abu_items(x jsonb) returns table(pid text, qty numeric)
language sql immutable as $$
  select i->>'id', sum((i->>'qty')::numeric)
  from jsonb_array_elements(case when jsonb_typeof(x) = 'array' then x else '[]'::jsonb end) i
  where coalesce(i->>'qty','') ~ '^[0-9]+(\.[0-9]+)?$'
  group by 1
$$;

create or replace function public.abu_available() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(v.product_id, greatest(v.stock - coalesce(r.qty, 0), 0)), '{}'::jsonb)
  from inventory v
  left join (
    select t.pid, sum(t.qty) as qty from orders o, abu_items(to_jsonb(o.items)) t
    where o.status in ('جديد','بيتجهز','جاهز') group by t.pid
  ) r on r.pid = v.product_id
  where v.stock is not null
$$;
grant execute on function public.abu_available() to anon, authenticated;

create or replace function public.abu_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare t record; left_qty numeric;
begin
  perform 1 from inventory where product_id in (select pid from abu_items(to_jsonb(new.items))) order by product_id for update;
  for t in select * from abu_items(to_jsonb(new.items)) loop
    left_qty := (abu_available()->>t.pid)::numeric;
    if t.qty > left_qty then
      raise exception 'المتوفر من % هو % بس', (select name from products where id::text = t.pid), trim_scale(left_qty);
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists abu_check on public.orders;
create trigger abu_check before insert on public.orders for each row execute function public.abu_check();
