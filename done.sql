alter table public.orders add column if not exists done_at timestamptz;

create or replace function public.staff_set_status(order_id text, new_status text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(abu_is_staff(), false) then raise exception 'الحساب ده مش متسجل كموظف تجهيز'; end if;
  if new_status not in ('بيتجهز','جاهز') then raise exception 'مش مسموح'; end if;
  update orders set
    status = case when new_status = 'جاهز' then 'اتسلم' else new_status end,
    done_at = case when new_status = 'جاهز' then now() else done_at end
  where id::text = order_id and status in ('جديد','بيتجهز','جاهز');
  return found;
end $$;
