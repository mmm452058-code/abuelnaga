alter table public.staff add column if not exists role text not null default 'prep';

-- موظف التجهيز بس
create or replace function public.abu_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where role = 'prep' and lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- طلبات آخر 24 ساعة لموظف التواصل، من غير أسعار
create or replace function public.contact_orders() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from staff where role = 'contact' and lower(email) = lower(auth.jwt() ->> 'email'))
  then raise exception 'الحساب ده مش متسجل كموظف تواصل'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'name', o.customer_name, 'phone', o.phone, 'address', o.address,
      'delivery', o.delivery, 'status', o.status, 'created_at', o.created_at, 'total', o.total,
      'items', (select coalesce(jsonb_agg(i - 'price'), '[]'::jsonb)
                from jsonb_array_elements(case when jsonb_typeof(to_jsonb(o.items)) = 'array' then to_jsonb(o.items) else '[]'::jsonb end) i
                where i ->> 'id' is distinct from 'delivery')
    ) order by o.id desc), '[]'::jsonb)
    from orders o where o.status <> 'ملغي' and o.created_at > now() - interval '24 hours');
end $$;
revoke execute on function public.contact_orders() from public, anon;
grant execute on function public.contact_orders() to authenticated;
