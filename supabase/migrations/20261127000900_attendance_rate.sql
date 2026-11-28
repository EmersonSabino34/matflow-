-- =============================================================================
-- MATFLOW — 0900 Attendance rate counts every past, non-cancelled class
-- Previously only sessions explicitly closed by the instructor counted, so most
-- students showed "no data". Now: eligible = enrolled + already started +
-- not cancelled; excused absences are excluded from the denominator.
-- =============================================================================

create or replace function public.student_stats(p_student uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_result jsonb;
begin
  if not public.can_view_student(p_student) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select a.timezone into v_tz from public.students s join public.academies a on a.id = s.academy_id where s.id = p_student;

  with present as (
    select cs.starts_at, cs.ends_at, (cs.starts_at at time zone v_tz) as local_start
    from public.attendances at
    join public.class_sessions cs on cs.id = at.session_id
    where at.student_id = p_student and at.status = 'present' and cs.status <> 'cancelled'
  ),
  weeks as (
    select distinct date_trunc('week', local_start)::date as wk from present
  ),
  islands as (
    select wk, wk - (row_number() over (order by wk) * 7)::integer as grp from weeks
  ),
  streaks as (
    select grp, count(*) as len, max(wk) as last_wk from islands group by grp
  ),
  eligible_90 as (
    select distinct cs.id
    from public.class_enrollments e
    join public.class_sessions cs on cs.class_id = e.class_id
    where e.student_id = p_student
      and cs.status <> 'cancelled'
      and cs.starts_at <= now()
      and cs.starts_at > now() - interval '90 days'
      and (cs.starts_at at time zone v_tz)::date >= e.enrolled_at
      and (e.ended_at is null or (cs.starts_at at time zone v_tz)::date <= e.ended_at)
  ),
  attended_90 as (
    select count(*) as n from public.attendances at
    where at.student_id = p_student and at.status = 'present' and at.session_id in (select id from eligible_90)
  ),
  excused_90 as (
    select count(*) as n from public.attendances at
    where at.student_id = p_student and at.status = 'excused' and at.session_id in (select id from eligible_90)
  )
  select jsonb_build_object(
    'total_classes', (select count(*) from present),
    'classes_this_month', (select count(*) from present
                           where date_trunc('month', local_start) = date_trunc('month', now() at time zone v_tz)),
    'classes_this_year', (select count(*) from present
                          where date_trunc('year', local_start) = date_trunc('year', now() at time zone v_tz)),
    'training_hours', round(coalesce((select sum(extract(epoch from ends_at - starts_at)) / 3600 from present), 0)::numeric, 1),
    'first_class_at', (select min(starts_at) from present),
    'last_class_at', (select max(starts_at) from present),
    'current_week_streak', coalesce((
      select len from streaks
      where last_wk >= date_trunc('week', now() at time zone v_tz)::date - 7
      order by last_wk desc limit 1), 0),
    'longest_week_streak', coalesce((select max(len) from streaks), 0),
    'attendance_rate_90d', case
      when (select count(*) from eligible_90) - (select n from excused_90) > 0
      then least(100, round((select n from attended_90)::numeric * 100
                 / ((select count(*) from eligible_90) - (select n from excused_90)), 0))
      else null end
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.student_stats(uuid) from public, anon;
grant execute on function public.student_stats(uuid) to authenticated, service_role;
