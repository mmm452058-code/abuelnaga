create table if not exists public.staff (email text primary key);
alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;

create or replace function public.abu_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- طلبات التجهيز من غير أسعار
create or replace function public.staff_orders() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(abu_is_staff(), false) then raise exception 'الحساب ده مش متسجل كموظف تجهيز'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'name', o.customer_name, 'status', o.status, 'delivery', o.delivery, 'created_at', o.created_at,
      'items', (select coalesce(jsonb_agg(i - 'price'), '[]'::jsonb)
                from jsonb_array_elements(case when jsonb_typeof(to_jsonb(o.items)) = 'array' then to_jsonb(o.items) else '[]'::jsonb end) i
                where i ->> 'id' is distinct from 'delivery')
    ) order by o.id), '[]'::jsonb)
    from orders o where o.status in ('جديد','بيتجهز','جاهز'));
end $$;

-- الموظف يغير الحالة لـ "بيتجهز" أو "جاهز" بس
create or replace function public.staff_set_status(order_id text, new_status text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(abu_is_staff(), false) then raise exception 'الحساب ده مش متسجل كموظف تجهيز'; end if;
  if new_status not in ('بيتجهز','جاهز') then raise exception 'مش مسموح'; end if;
  update orders set status = new_status where id::text = order_id and status in ('جديد','بيتجهز','جاهز');
  return found;
end $$;
revoke execute on function public.staff_orders(), public.staff_set_status(text, text) from public, anon;
grant execute on function public.staff_orders(), public.staff_set_status(text, text) to authenticated;
