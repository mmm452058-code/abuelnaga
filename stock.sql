-- المخزن والأرباح (لصاحب المحل بس)
create table if not exists public.inventory (
  product_id text primary key,
  stock numeric not null default 0,
  cost numeric not null default 0 check (cost >= 0),
  low numeric not null default 0 check (low >= 0)
);
create table if not exists public.sales (
  id bigint generated always as identity primary key,
  order_id text not null,
  product_id text not null,
  name text, kg boolean not null default false,
  qty numeric not null, price numeric not null, cost numeric,
  sold_at timestamptz not null default now()
);
alter table public.inventory enable row level security;
alter table public.sales enable row level security;
drop policy if exists inventory_owner on public.inventory;
create policy inventory_owner on public.inventory for all to authenticated using (public.abu_is_owner()) with check (public.abu_is_owner());
drop policy if exists sales_owner on public.sales;
create policy sales_owner on public.sales for select to authenticated using (public.abu_is_owner());
revoke all on public.inventory, public.sales from anon;
grant select, insert, update on public.inventory to authenticated;
grant select on public.sales to authenticated;

-- لما الطلب يبقى "اتسلم" الكمية تتخصم، ولو رجعت الحالة ترجع الكمية
create or replace function public.abu_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare i jsonb; all_items jsonb; c numeric; q numeric; p numeric;
begin
  if new.status = 'اتسلم' and old.status is distinct from 'اتسلم' then
    all_items := to_jsonb(new.items);
    if jsonb_typeof(all_items) is distinct from 'array' then return new; end if;
    for i in select value from jsonb_array_elements(all_items) loop
      if i->>'id' is null or i->>'id' = 'note' then continue; end if;
      if coalesce(i->>'qty','') !~ '^[0-9]+(\.[0-9]+)?$' or coalesce(i->>'price','') !~ '^[0-9]+(\.[0-9]+)?$' then continue; end if;
      q := (i->>'qty')::numeric; p := (i->>'price')::numeric; c := null;
      if i->>'id' = 'delivery' then c := 0;
      else update inventory set stock = stock - q where product_id = i->>'id' returning nullif(cost, 0) into c;
      end if;
      insert into sales (order_id, product_id, name, kg, qty, price, cost)
      values (new.id::text, i->>'id', i->>'name', coalesce(i->>'kg' = 'true', false), q, p, c);
    end loop;
  elsif old.status = 'اتسلم' and new.status is distinct from 'اتسلم' then
    update inventory v set stock = v.stock + s.qty
    from (select product_id, sum(qty) as qty from sales where order_id = new.id::text group by product_id) s
    where v.product_id = s.product_id;
    delete from sales where order_id = new.id::text;
  end if;
  return new;
end $$;
drop trigger if exists abu_stock on public.orders;
create trigger abu_stock after update of status on public.orders for each row execute function public.abu_stock();
