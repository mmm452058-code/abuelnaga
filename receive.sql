-- استلام وتسجيل البضاعة (موظف الاستلام + مراجعة صاحب المحل)
alter table public.purchases add column if not exists status text not null default 'approved';
alter table public.purchases add column if not exists by_staff text;
alter table public.purchases add column if not exists paper_total numeric;

create or replace function public.abu_is_receiver() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where role = 'receive' and lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- قايمة الأصناف للموظف: من غير أسعار ولا كميات
create or replace function public.receive_products() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(abu_is_receiver(), false) then raise exception 'الحساب ده مش متسجل كموظف استلام'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'name', name,
    'barcode', coalesce(barcode, ''), 'kg', coalesce(by_weight, false)) order by name), '[]'::jsonb) from products);
end $$;

-- حفظ فاتورة الموظف: تدخل المخزن على طول وتستنى المراجعة
create or replace function public.add_receipt(p_ref text, p_supplier text, p_items jsonb, p_paper numeric) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  i jsonb; done jsonb := '[]'::jsonb; pid text; code text; n text; kg boolean; is_new boolean;
  q numeric; paid numeric; sell numeric; old_cost numeric; t_cost numeric := 0; t_sell numeric := 0; inv bigint;
begin
  if not coalesce(abu_is_receiver(), false) then raise exception 'الحساب ده مش متسجل كموظف استلام'; end if;
  if coalesce(p_ref, '') = '' then raise exception 'الفاتورة ناقصة'; end if;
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
    q := (i->>'qty')::numeric; paid := (i->>'total')::numeric;
    if q is null or paid is null or not (q > 0 and paid > 0) then raise exception 'راجع أرقام %', n; end if;
    is_new := pid is null;
    if is_new then
      if n = '' then raise exception 'اكتب اسم الصنف الجديد'; end if;
      if code is not null and exists (select 1 from products where barcode = code) then
        raise exception 'الباركود % متسجل على صنف تاني', code;
      end if;
      kg := coalesce((i->>'kg')::boolean, false); sell := 0;
      -- الصنف الجديد مايظهرش للزبون لحد ما صاحب المحل يحط سعر البيع
      insert into products (name, price, category, available, by_weight, barcode)
      values (n, 0, 'بضاعة جديدة', false, kg, code) returning id::text into pid;
    else
      select name, coalesce(by_weight, false), price into n, kg, sell from products where id::text = pid;
      if not found then raise exception 'صنف % اتمسح، شيله من الفاتورة', i->>'name'; end if;
    end if;

    old_cost := null;
    select cost into old_cost from inventory where product_id = pid;
    insert into inventory (product_id, stock, cost) values (pid, q, round(paid / q, 4))
    on conflict (product_id) do update set stock = coalesce(inventory.stock, 0) + excluded.stock, cost = excluded.cost;

    t_cost := t_cost + paid;
    t_sell := t_sell + round(q * sell, 2);
    done := done || jsonb_build_object('id', pid, 'name', n, 'kg', kg, 'qty', q, 'total', paid,
      'price', sell, 'new', is_new, 'prev_cost', coalesce(old_cost, 0));
  end loop;

  insert into purchases (ref, supplier, items, total_cost, total_sell, status, by_staff, paper_total)
  values (p_ref, left(coalesce(p_supplier, ''), 80), done, t_cost, t_sell, 'review', auth.jwt() ->> 'email', p_paper)
  returning id into inv;
  return inv;
end $$;

-- مراجعة صاحب المحل: المخزن بيتعدل بالفرق بس
create or replace function public.review_purchase(p_id bigint, p_items jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  inv purchases%rowtype; o jsonb; m jsonb; done jsonb := '[]'::jsonb; pid text; n text;
  q numeric; paid numeric; sell numeric; later boolean; t_cost numeric := 0; t_sell numeric := 0;
begin
  if not coalesce(public.abu_is_owner(), false) then raise exception 'لصاحب المحل بس'; end if;
  select * into inv from purchases where id = p_id for update;
  if not found or inv.status <> 'review' then raise exception 'الفاتورة دي اتراجعت قبل كده'; end if;

  for o in select value from jsonb_array_elements(inv.items) loop
    pid := o->>'id';
    select value into m from jsonb_array_elements(p_items) where value->>'id' = pid limit 1;
    later := exists (select 1 from purchases x where x.id > p_id
      and x.items @> jsonb_build_array(jsonb_build_object('id', pid)));

    if m is null then
      update inventory set stock = stock - (o->>'qty')::numeric,
        cost = case when later then cost else (o->>'prev_cost')::numeric end where product_id = pid;
      -- صنف جديد اتشال من الفاتورة: يتمسح لو مالوش أي استخدام تاني
      if (o->>'new')::boolean and not later
         and exists (select 1 from products where id::text = pid and available = false) then
        delete from inventory where product_id = pid;
        delete from products where id::text = pid;
      end if;
      continue;
    end if;

    q := (m->>'qty')::numeric; paid := (m->>'total')::numeric; sell := (m->>'price')::numeric;
    n := coalesce(nullif(trim(m->>'name'), ''), o->>'name');
    if q is null or paid is null or sell is null or not (q > 0 and paid > 0 and sell > 0) then
      raise exception 'راجع أرقام % (والصنف الجديد محتاج سعر بيع)', n;
    end if;

    update inventory set stock = stock + q - (o->>'qty')::numeric,
      cost = case when later then cost else round(paid / q, 4) end where product_id = pid;

    if (o->>'new')::boolean then
      if trim(coalesce(m->>'category', '')) = '' then raise exception 'اكتب قسم %', n; end if;
      update products set name = n, category = trim(m->>'category'), price = sell, available = true where id::text = pid;
    else
      -- السعر بيتغير بس لو صاحب المحل غيره في المراجعة
      if sell <> (o->>'price')::numeric then
        update products set old_price = null, price = sell where id::text = pid;
      end if;
      n := o->>'name';
    end if;

    t_cost := t_cost + paid;
    t_sell := t_sell + round(q * sell, 2);
    done := done || (o || jsonb_build_object('name', n, 'qty', q, 'total', paid, 'price', sell, 'new', false));
  end loop;

  if jsonb_array_length(done) = 0 then
    delete from purchases where id = p_id;
  else
    update purchases set items = done, total_cost = t_cost, total_sell = t_sell, status = 'approved' where id = p_id;
  end if;
  return true;
end $$;

revoke all on function public.receive_products(), public.add_receipt(text, text, jsonb, numeric),
  public.review_purchase(bigint, jsonb) from public, anon;
grant execute on function public.receive_products(), public.add_receipt(text, text, jsonb, numeric),
  public.review_purchase(bigint, jsonb) to authenticated;
