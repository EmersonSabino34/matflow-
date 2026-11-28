-- =============================================================================
-- MATFLOW — 0300 Classes, schedules, sessions, enrollments, attendance, check-in
-- =============================================================================

create type public.session_status as enum ('scheduled', 'completed', 'cancelled');
create type public.attendance_status as enum ('present', 'absent', 'excused', 'cancelled', 'pending');
create type public.checkin_method as enum ('qr_academy', 'qr_session', 'app', 'instructor', 'manual');

-- -----------------------------------------------------------------------------
-- Classes (turmas) and their weekly recurring slots
-- -----------------------------------------------------------------------------
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  modality_id uuid references public.modalities (id) on delete set null,
  instructor_user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 1000),
  age_group text not null default 'adults' check (age_group in ('kids', 'juniors', 'adults', 'all')),
  min_age integer check (min_age between 0 and 120),
  max_age integer check (max_age between 0 and 120),
  level text not null default 'all' check (level in ('beginner', 'intermediate', 'advanced', 'all')),
  capacity integer check (capacity > 0 and capacity <= 500),
  color text not null default '#3355FF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index classes_academy_idx on public.classes (academy_id, active);

create trigger classes_updated_at before update on public.classes
  for each row execute function public.set_updated_at();

create table public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  valid_from date not null default current_date,
  valid_until date,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check (valid_until is null or valid_until >= valid_from)
);
create index class_schedules_class_idx on public.class_schedules (class_id);

-- Concrete occurrences. Generated from schedules (idempotent) or created ad hoc
-- (special classes, schedule_id null).
create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  schedule_id uuid references public.class_schedules (id) on delete set null,
  unit_id uuid references public.units (id) on delete set null,
  instructor_user_id uuid references auth.users (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.session_status not null default 'scheduled',
  title text check (char_length(title) <= 120),
  cancel_reason text check (char_length(cancel_reason) <= 300),
  is_special boolean not null default false,
  rescheduled_from timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (schedule_id, starts_at)
);
create index class_sessions_academy_time_idx on public.class_sessions (academy_id, starts_at);
create index class_sessions_class_idx on public.class_sessions (class_id, starts_at);

create table public.class_enrollments (
  academy_id uuid not null references public.academies (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  enrolled_at date not null default current_date,
  ended_at date,
  primary key (class_id, student_id)
);
create index class_enrollments_student_idx on public.class_enrollments (student_id);

create table public.attendances (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status public.attendance_status not null,
  method public.checkin_method not null,
  justification text check (char_length(justification) <= 300),
  recorded_by uuid references auth.users (id) on delete set null,
  checked_in_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create index attendances_student_idx on public.attendances (student_id, checked_in_at desc);
create index attendances_academy_idx on public.attendances (academy_id, checked_in_at desc);

create table public.attendance_changes (
  id bigint generated always as identity primary key,
  academy_id uuid not null references public.academies (id) on delete cascade,
  attendance_id uuid not null references public.attendances (id) on delete cascade,
  changed_by uuid references auth.users (id) on delete set null,
  old_status public.attendance_status,
  new_status public.attendance_status not null,
  reason text,
  changed_at timestamptz not null default now()
);
create index attendance_changes_attendance_idx on public.attendance_changes (attendance_id, changed_at desc);

-- -----------------------------------------------------------------------------
-- Integrity triggers
-- -----------------------------------------------------------------------------

-- Children must belong to the same academy as their parent rows.
create or replace function public.assert_same_academy()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ok boolean := true;
begin
  if tg_table_name = 'class_schedules' then
    v_ok := exists (select 1 from public.classes where id = new.class_id and academy_id = new.academy_id);
  elsif tg_table_name = 'class_sessions' then
    v_ok := exists (select 1 from public.classes where id = new.class_id and academy_id = new.academy_id);
  elsif tg_table_name = 'class_enrollments' then
    v_ok := exists (select 1 from public.classes where id = new.class_id and academy_id = new.academy_id)
        and exists (select 1 from public.students where id = new.student_id and academy_id = new.academy_id);
  elsif tg_table_name = 'attendances' then
    v_ok := exists (select 1 from public.class_sessions where id = new.session_id and academy_id = new.academy_id)
        and exists (select 1 from public.students where id = new.student_id and academy_id = new.academy_id);
  end if;
  if not v_ok then
    raise exception 'academy_scope_mismatch' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger class_schedules_scope before insert or update on public.class_schedules
  for each row execute function public.assert_same_academy();
create trigger class_sessions_scope before insert or update on public.class_sessions
  for each row execute function public.assert_same_academy();
create trigger class_enrollments_scope before insert or update on public.class_enrollments
  for each row execute function public.assert_same_academy();
create trigger attendances_scope before insert or update on public.attendances
  for each row execute function public.assert_same_academy();

-- When a recurring slot changes or is removed, drop its future untouched
-- sessions so they can be regenerated with the new times.
create or replace function public.schedules_cleanup_future()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.class_sessions cs
   where cs.schedule_id = old.id
     and cs.starts_at > now()
     and cs.status = 'scheduled'
     and not exists (select 1 from public.attendances a where a.session_id = cs.id);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
create trigger class_schedules_cleanup
  before delete or update of weekday, start_time, end_time, valid_from, valid_until on public.class_schedules
  for each row execute function public.schedules_cleanup_future();

-- Propagate instructor/unit changes to future sessions.
create or replace function public.classes_propagate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.class_sessions
     set instructor_user_id = new.instructor_user_id, unit_id = new.unit_id
   where class_id = new.id and starts_at > now() and status = 'scheduled'
     and (instructor_user_id is distinct from new.instructor_user_id or unit_id is distinct from new.unit_id);
  return new;
end;
$$;
create trigger classes_propagate after update of instructor_user_id, unit_id on public.classes
  for each row execute function public.classes_propagate();

-- Cancelling a session neutralises its attendance rows (never counts as absence).
create or replace function public.sessions_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.attendances set status = 'cancelled', updated_at = now()
     where session_id = new.id and status <> 'cancelled';
  end if;
  return new;
end;
$$;
create trigger class_sessions_cancel after update of status on public.class_sessions
  for each row execute function public.sessions_on_cancel();

-- Attendance history: every status change is recorded.
create or replace function public.attendances_track()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.attendance_changes (academy_id, attendance_id, changed_by, old_status, new_status, reason)
    values (new.academy_id, new.id, auth.uid(), null, new.status, new.method::text);
  elsif new.status is distinct from old.status then
    insert into public.attendance_changes (academy_id, attendance_id, changed_by, old_status, new_status, reason)
    values (new.academy_id, new.id, auth.uid(), old.status, new.status, new.justification);
  end if;
  return new;
end;
$$;
create trigger attendances_track after insert or update on public.attendances
  for each row execute function public.attendances_track();

create trigger attendances_updated_at before update on public.attendances
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Session generation (idempotent thanks to unique (schedule_id, starts_at)).
-- Local wall-clock times are converted with the unit/academy time zone, so DST
-- transitions are handled by Postgres.
-- -----------------------------------------------------------------------------
create or replace function public.generate_class_sessions(p_academy uuid, p_from date, p_to date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not (public.is_staff(p_academy) or public.is_service()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 92 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  insert into public.class_sessions (academy_id, class_id, schedule_id, unit_id, instructor_user_id, starts_at, ends_at)
  select c.academy_id, c.id, s.id, c.unit_id, c.instructor_user_id,
         (d.day + s.start_time) at time zone coalesce(u.timezone, a.timezone),
         (d.day + s.end_time) at time zone coalesce(u.timezone, a.timezone)
  from public.class_schedules s
  join public.classes c on c.id = s.class_id
  join public.academies a on a.id = c.academy_id
  left join public.units u on u.id = c.unit_id
  cross join lateral (
    select g::date as day from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  ) d
  where c.academy_id = p_academy
    and c.active
    and extract(dow from d.day) = s.weekday
    and d.day >= s.valid_from
    and (s.valid_until is null or d.day <= s.valid_until)
  on conflict (schedule_id, starts_at) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Closing a session marks it completed and (optionally) records explicit
-- absences for enrolled students without any attendance row.
create or replace function public.close_session(p_session uuid, p_mark_absent boolean default true)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
  v_count integer := 0;
  v_day date;
begin
  select * into v_s from public.class_sessions where id = p_session for update;
  if v_s.id is null or not public.is_staff(v_s.academy_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_s.status = 'cancelled' then
    raise exception 'session_cancelled' using errcode = 'P0001';
  end if;

  select (v_s.starts_at at time zone a.timezone)::date into v_day
    from public.academies a where a.id = v_s.academy_id;

  if p_mark_absent then
    insert into public.attendances (academy_id, session_id, student_id, status, method, recorded_by)
    select v_s.academy_id, v_s.id, e.student_id, 'absent', 'instructor', auth.uid()
    from public.class_enrollments e
    join public.students st on st.id = e.student_id and st.status in ('active', 'trial')
    where e.class_id = v_s.class_id
      and e.enrolled_at <= v_day
      and (e.ended_at is null or e.ended_at >= v_day)
    on conflict (session_id, student_id) do nothing;
    get diagnostics v_count = row_count;
  end if;

  update public.class_sessions set status = 'completed', closed_at = now() where id = p_session;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- QR check-in tokens: v1.<kind>.<ref>.<window>.<sig>
--   kind  a = academy-wide, s = specific session
--   window = floor(epoch / 30) for rotating codes, 0 for static posters
--   sig   = first 32 hex chars of HMAC-SHA256(key, "kind.ref.window")
-- -----------------------------------------------------------------------------
create or replace function public.checkin_sign(p_academy uuid, p_kind text, p_ref uuid, p_window bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select 'v1.' || p_kind || '.' || p_ref::text || '.' || p_window::text || '.' ||
         left(encode(extensions.hmac(convert_to(p_kind || '.' || p_ref::text || '.' || p_window::text, 'UTF8'),
                                     s.checkin_key, 'sha256'), 'hex'), 32)
  from public.academy_secrets s
  where s.academy_id = p_academy;
$$;

create or replace function public.checkin_current_window()
returns bigint
language sql
stable
set search_path = ''
as $$
  select floor(extract(epoch from now()) / 30)::bigint;
$$;

create or replace function public.issue_checkin_token(p_kind text, p_ref uuid, p_static boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academy uuid;
begin
  if p_kind = 'a' then
    v_academy := p_ref;
  elsif p_kind = 's' then
    select academy_id into v_academy from public.class_sessions where id = p_ref;
  else
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_academy is null or not public.is_staff(v_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_static and p_kind <> 'a' then
    raise exception 'static_only_for_academy' using errcode = '22023';
  end if;
  return public.checkin_sign(v_academy, p_kind, p_ref,
    case when p_static then 0 else public.checkin_current_window() end);
end;
$$;

create or replace function public.setting_int(p_academy uuid, p_key text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (settings ->> p_key)::integer from public.academies where id = p_academy), p_default);
$$;

create or replace function public.setting_bool(p_academy uuid, p_key text, p_default boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (settings ->> p_key)::boolean from public.academies where id = p_academy), p_default);
$$;

-- Resolve which student the caller is checking in (self, or a child).
create or replace function public.resolve_checkin_student(p_academy uuid, p_student uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  if p_student is not null then
    if exists (select 1 from public.students s where s.id = p_student and s.academy_id = p_academy
               and s.status in ('active', 'trial'))
       and (public.can_act_for_student(p_student) or public.is_staff(p_academy)) then
      return p_student;
    end if;
    raise exception 'forbidden_student' using errcode = '42501';
  end if;
  select s.id into v_student from public.students s
   where s.academy_id = p_academy and s.user_id = auth.uid() and s.status in ('active', 'trial');
  if v_student is null then
    raise exception 'no_student_profile' using errcode = 'P0001';
  end if;
  return v_student;
end;
$$;

create or replace function public.record_checkin(p_session uuid, p_student uuid, p_method public.checkin_method)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
  v_status public.attendance_status;
  v_existing public.attendances%rowtype;
  v_id uuid;
begin
  select * into v_s from public.class_sessions where id = p_session;
  v_status := case when public.setting_bool(v_s.academy_id, 'checkin_requires_confirmation', false)
                   then 'pending' else 'present' end;

  select * into v_existing from public.attendances where session_id = p_session and student_id = p_student;
  if v_existing.id is not null then
    -- A previously recorded absence can be turned into a check-in; anything else stays.
    if v_existing.status = 'absent' then
      update public.attendances set status = v_status, method = p_method, recorded_by = auth.uid(), checked_in_at = now()
       where id = v_existing.id;
      return jsonb_build_object('result', 'ok', 'attendance_status', v_status, 'session_id', p_session);
    end if;
    return jsonb_build_object('result', 'already', 'attendance_status', v_existing.status, 'session_id', p_session);
  end if;

  insert into public.attendances (academy_id, session_id, student_id, status, method, recorded_by)
  values (v_s.academy_id, p_session, p_student, v_status, p_method, auth.uid())
  on conflict (session_id, student_id) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('result', 'already', 'session_id', p_session);
  end if;
  return jsonb_build_object('result', 'ok', 'attendance_status', v_status, 'session_id', p_session);
end;
$$;

create or replace function public.eligible_checkin_sessions(p_academy uuid, p_student uuid)
returns table (session_id uuid, class_name text, starts_at timestamptz, ends_at timestamptz, enrolled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select cs.id, coalesce(cs.title, c.name), cs.starts_at, cs.ends_at,
         exists (select 1 from public.class_enrollments e
                 where e.class_id = cs.class_id and e.student_id = p_student and e.ended_at is null)
  from public.class_sessions cs
  join public.classes c on c.id = cs.class_id
  where cs.academy_id = p_academy
    and cs.status <> 'cancelled'
    and now() between cs.starts_at - make_interval(mins => public.setting_int(p_academy, 'checkin_minutes_before', 30))
                  and cs.ends_at + make_interval(mins => public.setting_int(p_academy, 'checkin_minutes_after', 15))
  order by 5 desc, cs.starts_at;
$$;

create or replace function public.checkin_with_token(p_token text, p_student uuid default null, p_session uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_kind text;
  v_ref uuid;
  v_window bigint;
  v_academy uuid;
  v_student uuid;
  v_now_window bigint := public.checkin_current_window();
  v_candidates jsonb;
  v_target uuid;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  v_parts := string_to_array(coalesce(p_token, ''), '.');
  if cardinality(v_parts) <> 5 or v_parts[1] <> 'v1' or v_parts[2] not in ('a', 's') then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;
  v_kind := v_parts[2];
  v_ref := public.try_uuid(v_parts[3]);
  if v_ref is null or v_parts[4] !~ '^[0-9]{1,12}$' then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;
  v_window := v_parts[4]::bigint;

  if v_kind = 'a' then
    v_academy := v_ref;
  else
    select academy_id into v_academy from public.class_sessions where id = v_ref;
  end if;
  if v_academy is null or public.checkin_sign(v_academy, v_kind, v_ref, v_window) is distinct from p_token then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;

  -- Freshness: rotating codes live ~2.5 minutes; static codes need the setting.
  if v_window = 0 then
    if v_kind <> 'a' or not public.setting_bool(v_academy, 'static_qr_enabled', true) then
      raise exception 'expired_token' using errcode = 'P0001';
    end if;
  elsif v_window < v_now_window - 4 or v_window > v_now_window + 1 then
    raise exception 'expired_token' using errcode = 'P0001';
  end if;

  if not public.is_member(v_academy) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  v_student := public.resolve_checkin_student(v_academy, p_student);

  if v_kind = 's' then
    if not exists (select 1 from public.eligible_checkin_sessions(v_academy, v_student) e where e.session_id = v_ref) then
      raise exception 'session_not_open' using errcode = 'P0001';
    end if;
    return public.record_checkin(v_ref, v_student, 'qr_session');
  end if;

  -- Academy-wide code: pick the session.
  if p_session is not null then
    if not exists (select 1 from public.eligible_checkin_sessions(v_academy, v_student) e where e.session_id = p_session) then
      raise exception 'session_not_open' using errcode = 'P0001';
    end if;
    return public.record_checkin(p_session, v_student, 'qr_academy');
  end if;

  select count(*), jsonb_agg(jsonb_build_object('session_id', e.session_id, 'class_name', e.class_name,
                                                'starts_at', e.starts_at, 'ends_at', e.ends_at, 'enrolled', e.enrolled))
    into v_count, v_candidates
  from public.eligible_checkin_sessions(v_academy, v_student) e;

  if v_count = 0 then
    return jsonb_build_object('result', 'no_session');
  end if;

  -- Exactly one session the student is enrolled in, or only one session at all.
  select e.session_id into v_target from public.eligible_checkin_sessions(v_academy, v_student) e where e.enrolled;
  if (select count(*) from public.eligible_checkin_sessions(v_academy, v_student) e where e.enrolled) = 1 then
    return public.record_checkin(v_target, v_student, 'qr_academy');
  end if;
  if v_count = 1 then
    return public.record_checkin((v_candidates -> 0 ->> 'session_id')::uuid, v_student, 'qr_academy');
  end if;
  return jsonb_build_object('result', 'choose_session', 'sessions', v_candidates);
end;
$$;

-- In-app check-in (no QR). Disabled unless the academy enables it.
create or replace function public.checkin_from_app(p_session uuid, p_student uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academy uuid;
  v_student uuid;
begin
  select academy_id into v_academy from public.class_sessions where id = p_session;
  if v_academy is null or not public.is_member(v_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.setting_bool(v_academy, 'app_checkin_enabled', false) then
    raise exception 'app_checkin_disabled' using errcode = 'P0001';
  end if;
  v_student := public.resolve_checkin_student(v_academy, p_student);
  if not exists (select 1 from public.eligible_checkin_sessions(v_academy, v_student) e where e.session_id = p_session) then
    raise exception 'session_not_open' using errcode = 'P0001';
  end if;
  return public.record_checkin(p_session, v_student, 'app');
end;
$$;

-- -----------------------------------------------------------------------------
-- Statistics (read-only, computed from real records only)
-- -----------------------------------------------------------------------------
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
    select cs.id
    from public.class_enrollments e
    join public.class_sessions cs on cs.class_id = e.class_id
    where e.student_id = p_student
      and cs.status = 'completed'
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
      then round((select n from attended_90)::numeric * 100
                 / ((select count(*) from eligible_90) - (select n from excused_90)), 0)
      else null end
  ) into v_result;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.classes enable row level security;
alter table public.class_schedules enable row level security;
alter table public.class_sessions enable row level security;
alter table public.class_enrollments enable row level security;
alter table public.attendances enable row level security;
alter table public.attendance_changes enable row level security;

create policy classes_select on public.classes for select to authenticated
  using (public.is_member(academy_id));
create policy classes_write on public.classes for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));

create policy class_schedules_select on public.class_schedules for select to authenticated
  using (public.is_member(academy_id));
create policy class_schedules_write on public.class_schedules for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));

create policy class_sessions_select on public.class_sessions for select to authenticated
  using (public.is_member(academy_id));
create policy class_sessions_insert on public.class_sessions for insert to authenticated
  with check (public.is_staff(academy_id));
create policy class_sessions_update on public.class_sessions for update to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));
create policy class_sessions_delete on public.class_sessions for delete to authenticated
  using (public.is_manager(academy_id));

create policy class_enrollments_select on public.class_enrollments for select to authenticated
  using (public.is_staff(academy_id) or public.can_view_student(student_id));
create policy class_enrollments_write on public.class_enrollments for all to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));

-- Attendance: students/guardians read their own; only staff write directly.
-- Self check-in goes through the token-verifying RPCs above.
create policy attendances_select on public.attendances for select to authenticated
  using (public.is_staff(academy_id) or public.can_view_student(student_id));
create policy attendances_insert on public.attendances for insert to authenticated
  with check (public.is_staff(academy_id) and recorded_by = auth.uid());
create policy attendances_update on public.attendances for update to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));
-- No delete policy: corrections are status changes, preserving history.

create policy attendance_changes_select on public.attendance_changes for select to authenticated
  using (public.is_staff(academy_id));
