alter table public.products add column if not exists old_price numeric;
alter table public.orders add column if not exists track uuid;

create table if not exists public.settings (
  id int primary key,
  delivery_fee numeric not null default 0 check (delivery_fee >= 0),
  min_order numeric not null default 0 check (min_order >= 0)
);
insert into public.settings (id) values (1) on conflict do nothing;

create or replace function public.abu_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.owners o, jsonb_each_text(to_jsonb(o)) e
    where e.value in (auth.uid()::text, auth.jwt() ->> 'email')
  );
$$;

alter table public.settings enable row level security;
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);
drop policy if exists settings_write on public.settings;
create policy settings_write on public.settings for update to authenticated
  using (public.abu_is_owner()) with check (public.abu_is_owner());
grant select on public.settings to anon, authenticated;
grant update on public.settings to authenticated;

create or replace function public.my_orders(tracks uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'total', total) order by id desc), '[]'::jsonb)
  from public.orders where track = any(tracks);
$$;
grant execute on function public.my_orders(uuid[]) to anon, authenticated;
