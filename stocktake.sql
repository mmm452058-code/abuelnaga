-- الجرد (لصاحب المحل بس)
create table if not exists public.stocktakes (
  id bigint generated always as identity primary key,
  ref text not null unique,
  items jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.stocktakes enable row level security;
drop policy if exists stocktakes_owner on public.stocktakes;
create policy stocktakes_owner on public.stocktakes for select to authenticated using (public.abu_is_owner());
revoke all on public.stocktakes from anon, authenticated;
grant select on public.stocktakes to authenticated;

create or replace function public.add_stocktake(p_ref text, p_items jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare i jsonb; done jsonb := '[]'::jsonb; pid text; n text; kg boolean;
  sell numeric; c numeric; sys numeric; q numeric; res bigint;
begin
  if not coalesce(public.abu_is_owner(), false) then raise exception 'لصاحب المحل بس'; end if;
  if coalesce(p_ref, '') = '' or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'الجرد فاضي';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_ref));
  select id into res from stocktakes where ref = p_ref;
  if res is not null then return res; end if;

  for i in select value from jsonb_array_elements(p_items) loop
    pid := i->>'id'; q := (i->>'counted')::numeric; sys := (i->>'sys')::numeric;
    if q is null or not (q >= 0) then raise exception 'راجع الكميات'; end if;
    select name, coalesce(by_weight, false), price into n, kg, sell from products where id::text = pid;
    if not found then raise exception 'صنف % اتمسح، شيله من الجرد', i->>'name'; end if;
    select nullif(cost, 0) into c from inventory where product_id = pid;
    if not found then c := null; end if;
    -- بنضيف الفرق بس، عشان اللي اتباع بعد ما عديت ما يضيعش
    insert into inventory (product_id, stock) values (pid, q)
    on conflict (product_id) do update set stock =
      case when sys is null or inventory.stock is null then q else inventory.stock + (q - sys) end;
    done := done || jsonb_build_object('id', pid, 'name', n, 'kg', kg, 'price', sell, 'cost', c, 'sys', sys, 'counted', q);
  end loop;

  insert into stocktakes (ref, items) values (p_ref, done) returning id into res;
  return res;
end $$;
revoke all on function public.add_stocktake(text, jsonb) from public, anon;
grant execute on function public.add_stocktake(text, jsonb) to authenticated;
