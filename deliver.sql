alter table public.orders add column if not exists delivered_at timestamptz;

create or replace function public.contact_orders() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from staff where role = 'contact' and lower(email) = lower(auth.jwt() ->> 'email'))
  then raise exception 'الحساب ده مش متسجل كموظف توصيل'; end if;
  return (select coalesce(jsonb_agg(
    case when o.delivered_at is not null
    then jsonb_build_object('id', o.id, 'phone', o.phone, 'delivered', true)
    else jsonb_build_object(
      'id', o.id, 'name', o.customer_name, 'phone', o.phone, 'address', o.address,
      'delivery', o.delivery, 'status', o.status, 'created_at', o.created_at, 'total', o.total,
      'items', (select coalesce(jsonb_agg(i - 'price'), '[]'::jsonb)
                from jsonb_array_elements(case when jsonb_typeof(to_jsonb(o.items)) = 'array' then to_jsonb(o.items) else '[]'::jsonb end) i
                where i ->> 'id' is distinct from 'delivery'))
    end order by (o.delivered_at is not null), o.id desc), '[]'::jsonb)
    from orders o where o.status <> 'ملغي' and o.created_at > now() - interval '24 hours');
end $$;

create or replace function public.contact_delivered(order_id text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff where role = 'contact' and lower(email) = lower(auth.jwt() ->> 'email'))
  then raise exception 'الحساب ده مش متسجل كموظف توصيل'; end if;
  update orders set delivered_at = now() where id::text = order_id and status in ('جاهز','اتسلم') and delivered_at is null;
  return found;
end $$;
revoke execute on function public.contact_delivered(text) from public, anon;
grant execute on function public.contact_delivered(text) to authenticated;

-- الزبون يشوف "جاهز" لحد ما موظف التوصيل يأكد
create or replace function public.my_orders(tracks uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'total', total,
    'status', case when status = 'اتسلم' and delivery and done_at is not null and delivered_at is null then 'جاهز' else status end
  ) order by id desc), '[]'::jsonb)
  from public.orders where track = any(tracks);
$$;
