-- مصاريف المحل (لصاحب المحل بس)
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  ref text not null unique,
  kind text not null check (kind in ('salary','waste','other')),
  name text not null,
  amount numeric not null check (amount >= 0),
  product_id text,
  qty numeric,
  kg boolean not null default false,
  spent_at timestamptz not null default now()
);
alter table public.expenses enable row level security;
drop policy if exists expenses_owner on public.expenses;
create policy expenses_owner on public.expenses for select to authenticated using (public.abu_is_owner());
revoke all on public.expenses from anon, authenticated;
grant select on public.expenses to authenticated;

-- الهالك بيتخصم من المخزن وقيمته بسعر الجملة
create or replace function public.add_expense(p_ref text, p_kind text, p_name text, p_amount numeric, p_product text, p_qty numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare v numeric := p_amount; n text := trim(coalesce(p_name, '')); w boolean := false; c numeric; s numeric;
begin
  if not coalesce(public.abu_is_owner(), false) then raise exception 'لصاحب المحل بس'; end if;
  perform pg_advisory_xact_lock(hashtext(p_ref));
  select amount into c from expenses where ref = p_ref;
  if found then return c; end if;
  if p_kind = 'waste' then
    select name, coalesce(by_weight, false) into n, w from products where id::text = p_product;
    if not found then raise exception 'الصنف مش موجود'; end if;
    if p_qty is null or not (p_qty > 0) then raise exception 'اكتب كمية صحيحة'; end if;
    select cost, stock into c, s from inventory where product_id = p_product for update;
    if s is not null and p_qty > s then raise exception 'الموجود في المخزن % بس', trim_scale(s); end if;
    update inventory set stock = stock - p_qty where product_id = p_product;
    v := round(p_qty * coalesce(c, 0), 2);
  else
    if n = '' then raise exception 'اكتب البيان'; end if;
    if v is null or not (v > 0) then raise exception 'اكتب مبلغ صحيح'; end if;
    p_product := null; p_qty := null;
  end if;
  insert into expenses (ref, kind, name, amount, product_id, qty, kg)
  values (p_ref, p_kind, left(n, 120), v, p_product, p_qty, w);
  return v;
end $$;

-- مسح مصروف اتكتب غلط، والهالك كميته ترجع للمخزن
create or replace function public.delete_expense(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare e expenses;
begin
  if not coalesce(public.abu_is_owner(), false) then raise exception 'لصاحب المحل بس'; end if;
  delete from expenses where id = p_id returning * into e;
  if e.kind = 'waste' then update inventory set stock = stock + e.qty where product_id = e.product_id; end if;
end $$;
revoke all on function public.add_expense(text, text, text, numeric, text, numeric) from public, anon;
revoke all on function public.delete_expense(bigint) from public, anon;
grant execute on function public.add_expense(text, text, text, numeric, text, numeric) to authenticated;
grant execute on function public.delete_expense(bigint) to authenticated;
