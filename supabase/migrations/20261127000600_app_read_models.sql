-- =============================================================================
-- MATFLOW — 0600 Read models for the app (features, dashboard metrics)
-- All values are computed from real records at query time.
-- =============================================================================

-- Plan features visible to any member (the subscription row itself is
-- manager-only). Returns '{}' when the trial expired or the plan lapsed.
create or replace function public.academy_features(p_academy uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.features
    from public.academy_subscriptions s
    join public.saas_plans p on p.id = s.plan_id
    where s.academy_id = p_academy
      and public.is_member(p_academy)
      and (
        s.status in ('active', 'past_due')
        or (s.status = 'trialing' and (s.trial_ends_at is null or s.trial_ends_at > now()))
      )
  ), '{}'::text[]);
$$;

create or replace function public.academy_dashboard(p_academy uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_result jsonb;
begin
  if not public.is_staff(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select timezone into v_tz from public.academies where id = p_academy;
  v_today := (now() at time zone v_tz)::date;

  select jsonb_build_object(
    'students_active', (select count(*) from public.students where academy_id = p_academy and status = 'active'),
    'students_trial', (select count(*) from public.students where academy_id = p_academy and status = 'trial'),
    'students_new_30d', (select count(*) from public.students where academy_id = p_academy and enrolled_at > v_today - 30),
    'students_inactive', (select count(*) from public.students where academy_id = p_academy and status = 'inactive'),
    'sessions_today', (select count(*) from public.class_sessions
                       where academy_id = p_academy and status <> 'cancelled'
                         and (starts_at at time zone v_tz)::date = v_today),
    'checkins_today', (select count(*) from public.attendances a join public.class_sessions cs on cs.id = a.session_id
                       where a.academy_id = p_academy and a.status = 'present'
                         and (cs.starts_at at time zone v_tz)::date = v_today),
    'checkins_7d', (select count(*) from public.attendances a join public.class_sessions cs on cs.id = a.session_id
                    where a.academy_id = p_academy and a.status = 'present'
                      and cs.starts_at >= now() - interval '7 days' and cs.starts_at <= now()),
    'checkins_prev_7d', (select count(*) from public.attendances a join public.class_sessions cs on cs.id = a.session_id
                         where a.academy_id = p_academy and a.status = 'present'
                           and cs.starts_at >= now() - interval '14 days' and cs.starts_at < now() - interval '7 days'),
    'pending_confirmations', (select count(*) from public.attendances where academy_id = p_academy and status = 'pending'),
    'upcoming_events', (select count(*) from public.events where academy_id = p_academy and cancelled_at is null
                        and starts_at between now() and now() + interval '30 days'),
    'promotions_30d', (select count(*) from public.promotions where academy_id = p_academy and not is_initial
                       and promoted_at > v_today - 30),
    'inactive_14d', (
      -- Active students with past attendance but none in the last 14 days (retention alert).
      select count(*) from public.students s
      where s.academy_id = p_academy and s.status = 'active'
        and exists (select 1 from public.attendances a where a.student_id = s.id and a.status = 'present')
        and not exists (select 1 from public.attendances a join public.class_sessions cs on cs.id = a.session_id
                        where a.student_id = s.id and a.status = 'present' and cs.starts_at > now() - interval '14 days')),
    'top_classes_30d', coalesce((
      select jsonb_agg(t order by t.checkins desc) from (
        select c.id, c.name, c.color, count(a.id) as checkins,
               round(count(a.id)::numeric / nullif(count(distinct cs.id), 0), 1) as avg_per_session
        from public.classes c
        join public.class_sessions cs on cs.class_id = c.id and cs.status <> 'cancelled'
             and cs.starts_at > now() - interval '30 days' and cs.starts_at <= now()
        left join public.attendances a on a.session_id = cs.id and a.status = 'present'
        where c.academy_id = p_academy
        group by c.id
        order by checkins desc
        limit 5
      ) t), '[]'::jsonb),
    'checkins_by_day_30d', coalesce((
      select jsonb_agg(d order by d.day) from (
        select (cs.starts_at at time zone v_tz)::date as day, count(*) as checkins
        from public.attendances a join public.class_sessions cs on cs.id = a.session_id
        where a.academy_id = p_academy and a.status = 'present' and cs.starts_at > now() - interval '30 days'
        group by 1
      ) d), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function public.academy_features(uuid), public.academy_dashboard(uuid) from public, anon;
grant execute on function public.academy_features(uuid), public.academy_dashboard(uuid) to authenticated, service_role;
