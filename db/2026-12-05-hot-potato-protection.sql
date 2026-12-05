-- Hot Potato protection (Dec 5 2026)
-- 1. The public reads a VIEW, never the raw table.
--    Production name, location and notes stay hidden until 2+ different devices
--    report the same production in the same market. Only the last 90 days are served.
-- 2. Reports expire from public view after 90 days (the app itself shows the last 7 / 30).
-- 3. One device can report the same production in the same market at most 3 times.
-- Anonymous visitors can still INSERT reports; the Discord edge function (service role) is unaffected.

begin;

create or replace view public.hot_potato_public as
with recent as (
  select * from public.hot_potato
  where created_at > now() - interval '90 days'
),
confirm as (
  select market, lower(trim(production_name)) as pkey, count(distinct session_id) as devices
  from recent
  where coalesce(trim(production_name), '') <> ''
  group by 1, 2
)
select
  r.id, r.market, r.production_offer, r.quoted_labor, r.quoted_kit, r.quoted_addons,
  r.offered_rate, r.day_type, r.recommended_rate,
  case when c.devices >= 2 then r.production_name end as production_name,
  case when c.devices >= 2 then r.location end        as location,
  r.shoot_date, r.cameras, r.lavs, r.ifbs, r.boom_op, r.a2, r.crew_type,
  r.project_type, r.deal_type,
  case when c.devices >= 2 then r.notes end           as notes,
  coalesce(c.devices, 0)::int                          as confirmations,
  r.created_at
from recent r
left join confirm c
  on c.market = r.market and c.pkey = lower(trim(r.production_name));

grant select on public.hot_potato_public to anon, authenticated;

-- Raw table: visitors may add reports but not read them
revoke select on public.hot_potato from anon, authenticated;

-- Per-device limit: 3 reports per production per market
create or replace function public.hot_potato_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.session_id is not null and coalesce(trim(new.production_name), '') <> '' and (
    select count(*) from public.hot_potato
    where session_id = new.session_id
      and market = new.market
      and lower(trim(production_name)) = lower(trim(new.production_name))
  ) >= 3 then
    raise exception 'report_limit' using errcode = 'P0001',
      hint = 'This device has already reported this production 3 times.';
  end if;
  return new;
end $$;

drop trigger if exists hot_potato_limit on public.hot_potato;
create trigger hot_potato_limit
  before insert on public.hot_potato
  for each row execute function public.hot_potato_limit();

commit;

-- Undo (if ever needed):
--   drop trigger if exists hot_potato_limit on public.hot_potato;
--   drop function if exists public.hot_potato_limit();
--   grant select on public.hot_potato to anon;
--   drop view if exists public.hot_potato_public;
