-- فواتير المشتريات (لصاحب المحل بس)
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  ref text not null unique,
  supplier text not null default '',
  items jsonb not null,
  total_cost numeric not null,
  total_sell numeric not null,
  created_at timestamptz not null default now()
);
alter table public.purchases enable row level security;
drop policy if exists purchases_owner on public.purchases;
create policy purchases_owner on public.purchases for select to authenticated using (public.abu_is_owner());
revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;

-- الفاتورة كلها بتتحفظ مرة واحدة: يا كلها يا ولا حاجة
create or replace function public.add_purchase(p_ref text, p_supplier text, p_items jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  i jsonb; done jsonb := '[]'::jsonb; pid text; code text; n text;
  q numeric; paid numeric; price_new numeric; unit numeric;
  t_cost numeric := 0; t_sell numeric := 0; inv bigint;
begin
  if not coalesce(public.abu_is_owner(), false) then raise exception 'لصاحب المحل بس'; end if;
  if coalesce(p_ref, '') = '' then raise exception 'الفاتورة ناقصة'; end if;
  -- لو النت قطع ودوست حفظ تاني، الكمية ماتتضافش مرتين
  perform pg_advisory_xact_lock(hashtext(p_ref));
  select id into inv from purchases where ref = p_ref;
  if inv is not null then return inv; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'الفاتورة فاضية';
  end if;

  for i in select value from jsonb_array_elements(p_items) loop
    pid := nullif(i->>'id', '');
    n := trim(coalesce(i->>'name', ''));
    code := nullif(trim(coalesce(i->>'barcode', '')), '');
    q := (i->>'qty')::numeric; paid := (i->>'total')::numeric; price_new := (i->>'price')::numeric;
    if q is null or paid is null or price_new is null or not (q > 0 and paid > 0 and price_new > 0) then
      raise exception 'راجع أرقام %', n;
    end if;
    unit := round(paid / q, 4);

    if pid is null then
      if n = '' or trim(coalesce(i->>'category', '')) = '' then raise exception 'الصنف الجديد محتاج اسم وقسم'; end if;
      if code is not null and exists (select 1 from products where barcode = code) then
        raise exception 'الباركود % متسجل على صنف تاني', code;
      end if;
      insert into products (name, price, category, available, by_weight, barcode)
      values (n, price_new, trim(i->>'category'), true, coalesce((i->>'kg')::boolean, false), code)
      returning id::text into pid;
    else
      update products set
        old_price = case when price = price_new then old_price else null end,
        price = price_new, available = true
      where id::text = pid returning name into n;
      if not found then raise exception 'صنف % اتمسح، شيله من الفاتورة', i->>'name'; end if;
    end if;

    insert into inventory (product_id, stock, cost) values (pid, q, unit)
    on conflict (product_id) do update set stock = coalesce(inventory.stock, 0) + excluded.stock, cost = excluded.cost;

    t_cost := t_cost + paid;
    t_sell := t_sell + round(q * price_new, 2);
    done := done || jsonb_build_object('id', pid, 'name', n, 'kg', coalesce((i->>'kg')::boolean, false),
      'qty', q, 'total', paid, 'price', price_new);
  end loop;

  insert into purchases (ref, supplier, items, total_cost, total_sell)
  values (p_ref, left(coalesce(p_supplier, ''), 80), done, t_cost, t_sell)
  returning id into inv;
  return inv;
end $$;
revoke all on function public.add_purchase(text, text, jsonb) from public, anon;
grant execute on function public.add_purchase(text, text, jsonb) to authenticated;
