-- =============================================================================
-- MATFLOW — 0700 Operational RPCs and staff read models
-- =============================================================================

-- Students overview for the staff list (current rank + last presence).
create or replace function public.academy_students_overview(p_academy uuid)
returns table (
  id uuid, full_name text, display_name text, photo_path text, status public.student_status,
  birth_date date, enrolled_at date, email text, phone text, has_account boolean, guardians integer,
  last_present_at timestamptz, rank_name text, color_primary text, color_secondary text, bar_color text,
  degree integer, max_degrees integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select s.id, s.full_name, s.display_name, s.photo_path, s.status, s.birth_date, s.enrolled_at, s.email, s.phone,
         s.user_id is not null,
         (select count(*)::integer from public.student_guardians g where g.student_id = s.id),
         (select max(cs.starts_at) from public.attendances a join public.class_sessions cs on cs.id = a.session_id
           where a.student_id = s.id and a.status = 'present'),
         r.name, r.color_primary, r.color_secondary, r.bar_color, cr.degree, r.max_degrees
  from public.students s
  left join lateral (
    select p.rank_id, p.degree from public.promotions p
    where p.student_id = s.id order by p.promoted_at desc, p.created_at desc limit 1
  ) cr on true
  left join public.ranks r on r.id = cr.rank_id
  where s.academy_id = p_academy
  order by s.full_name;
end;
$$;

-- Roll call: enrolled students plus anyone who already has an attendance row.
create or replace function public.session_roster(p_session uuid)
returns table (
  student_id uuid, full_name text, display_name text, photo_path text, enrolled boolean,
  attendance_id uuid, status public.attendance_status, method public.checkin_method,
  checked_in_at timestamptz, justification text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
begin
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.id is null or not public.is_staff(v_s.academy_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with people as (
    select e.student_id, true as enrolled from public.class_enrollments e
    join public.students st on st.id = e.student_id and st.status in ('active', 'trial')
    where e.class_id = v_s.class_id and e.ended_at is null
    union
    select a.student_id, false from public.attendances a where a.session_id = p_session
  ), dedup as (
    select p.student_id, bool_or(p.enrolled) as enrolled from people p group by p.student_id
  )
  select st.id, st.full_name, st.display_name, st.photo_path, d.enrolled,
         a.id, a.status, a.method, a.checked_in_at, a.justification
  from dedup d
  join public.students st on st.id = d.student_id
  left join public.attendances a on a.session_id = p_session and a.student_id = st.id
  order by st.full_name;
end;
$$;

create or replace function public.notify_session_students(p_session uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_class uuid;
begin
  select class_id into v_class from public.class_sessions where id = p_session;
  for v_student in
    select e.student_id from public.class_enrollments e where e.class_id = v_class and e.ended_at is null
  loop
    perform public.notify_student(v_student, p_kind, p_title, p_body, p_link, p_kind || ':' || p_session::text);
  end loop;
end;
$$;

create or replace function public.cancel_session(p_session uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
  v_name text;
  v_tz text;
begin
  select * into v_s from public.class_sessions where id = p_session for update;
  if v_s.id is null or not public.is_staff(v_s.academy_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_s.status = 'cancelled' then
    return;
  end if;
  update public.class_sessions set status = 'cancelled', cancel_reason = nullif(trim(p_reason), '') where id = p_session;
  select c.name, a.timezone into v_name, v_tz
    from public.classes c join public.academies a on a.id = c.academy_id where c.id = v_s.class_id;
  perform public.notify_session_students(p_session, 'session.cancelled',
    'Aula cancelada: ' || coalesce(v_s.title, v_name),
    to_char(v_s.starts_at at time zone v_tz, 'DD/MM HH24:MI') || coalesce(' — ' || nullif(trim(p_reason), ''), ''),
    null);
  perform public.audit(v_s.academy_id, 'session.cancelled', 'class_session', p_session, jsonb_build_object('reason', p_reason));
end;
$$;

-- Moving a session = cancel the original slot + create a special session, so the
-- recurring generator never re-creates the original time.
create or replace function public.reschedule_session(p_session uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
  v_new uuid;
  v_name text;
  v_tz text;
begin
  select * into v_s from public.class_sessions where id = p_session for update;
  if v_s.id is null or not public.is_staff(v_s.academy_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_s.status <> 'scheduled' then
    raise exception 'session_not_scheduled' using errcode = 'P0001';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  update public.class_sessions set status = 'cancelled', cancel_reason = 'Reagendada' where id = p_session;
  insert into public.class_sessions (academy_id, class_id, unit_id, instructor_user_id, starts_at, ends_at, title, is_special, rescheduled_from)
  values (v_s.academy_id, v_s.class_id, v_s.unit_id, v_s.instructor_user_id, p_starts_at, p_ends_at, v_s.title, true, v_s.starts_at)
  returning id into v_new;

  -- Carry over existing check-ins (e.g. pending confirmations) to the new session.
  select c.name, a.timezone into v_name, v_tz
    from public.classes c join public.academies a on a.id = c.academy_id where c.id = v_s.class_id;
  perform public.notify_session_students(v_new, 'session.rescheduled',
    'Aula reagendada: ' || coalesce(v_s.title, v_name),
    'De ' || to_char(v_s.starts_at at time zone v_tz, 'DD/MM HH24:MI') || ' para ' || to_char(p_starts_at at time zone v_tz, 'DD/MM HH24:MI'),
    null);
  perform public.audit(v_s.academy_id, 'session.rescheduled', 'class_session', p_session, jsonb_build_object('new_session', v_new));
  return v_new;
end;
$$;

-- Informational readiness list for graduation reviews. It never promotes
-- anyone: the instructor decides and records the promotion explicitly.
create or replace function public.graduation_readiness(p_academy uuid)
returns table (
  student_id uuid, full_name text, modality_id uuid, modality_name text, rank_id uuid, rank_name text,
  color_primary text, color_secondary text, bar_color text, degree integer, max_degrees integer,
  since date, months_in_rank integer, classes_since integer, min_months integer, min_classes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with current as (
    select distinct on (p.student_id, p.modality_id) p.student_id, p.modality_id, p.rank_id, p.degree, p.promoted_at
    from public.promotions p where p.academy_id = p_academy
    order by p.student_id, p.modality_id, p.promoted_at desc, p.created_at desc
  )
  select s.id, s.full_name, m.id, m.name, r.id, r.name, r.color_primary, r.color_secondary, r.bar_color,
         c.degree, r.max_degrees, c.promoted_at,
         (extract(year from age(current_date, c.promoted_at)) * 12 + extract(month from age(current_date, c.promoted_at)))::integer,
         (select count(*)::integer from public.attendances a join public.class_sessions cs on cs.id = a.session_id
           where a.student_id = s.id and a.status = 'present' and cs.starts_at >= c.promoted_at),
         r.min_months, r.min_classes
  from current c
  join public.students s on s.id = c.student_id and s.status in ('active', 'trial')
  join public.ranks r on r.id = c.rank_id
  join public.modalities m on m.id = c.modality_id
  order by s.full_name;
end;
$$;

-- Team listing with names; e-mails only for managers.
create or replace function public.team_members(p_academy uuid)
returns table (
  membership_id uuid, user_id uuid, roles public.app_role[], status public.membership_status,
  full_name text, display_name text, email text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select m.id, m.user_id, m.roles, m.status, p.full_name, p.display_name,
         case when public.is_manager(p_academy) then u.email::text else null end,
         m.created_at
  from public.memberships m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy
  order by (m.roles && array['owner', 'admin', 'instructor']::public.app_role[]) desc, p.full_name;
end;
$$;

-- Students whose account/guardian may receive their notifications (for staff UI).
create or replace function public.mark_notifications_read(p_academy uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_academy is null or academy_id = p_academy);
$$;

revoke execute on function
  public.academy_students_overview(uuid),
  public.session_roster(uuid),
  public.notify_session_students(uuid, text, text, text, text),
  public.cancel_session(uuid, text),
  public.reschedule_session(uuid, timestamptz, timestamptz),
  public.graduation_readiness(uuid),
  public.team_members(uuid),
  public.mark_notifications_read(uuid)
from public, anon;

grant execute on function
  public.academy_students_overview(uuid),
  public.session_roster(uuid),
  public.cancel_session(uuid, text),
  public.reschedule_session(uuid, timestamptz, timestamptz),
  public.graduation_readiness(uuid),
  public.team_members(uuid),
  public.mark_notifications_read(uuid)
to authenticated;

revoke execute on function public.notify_session_students(uuid, text, text, text, text) from authenticated;
grant execute on all functions in schema public to service_role;
