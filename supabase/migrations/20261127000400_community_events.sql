-- =============================================================================
-- MATFLOW — 0400 Private community, events and birthdays
-- =============================================================================

create type public.post_visibility as enum ('academy', 'staff');
create type public.event_type as enum (
  'seminar', 'competition', 'graduation', 'special_class', 'open_mat', 'camp', 'workshop', 'party', 'other'
);
create type public.registration_status as enum ('registered', 'waitlisted', 'cancelled', 'attended');

-- -----------------------------------------------------------------------------
-- Community
-- -----------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  author_user_id uuid not null references auth.users (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  visibility public.post_visibility not null default 'academy',
  pinned boolean not null default false,
  arena_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index posts_feed_idx on public.posts (academy_id, pinned desc, created_at desc) where deleted_at is null;

create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  storage_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index post_media_post_idx on public.post_media (post_id, position);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  author_user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index post_comments_post_idx on public.post_comments (post_id, created_at);

create table public.post_reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create or replace function public.can_read_post(p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post and p.deleted_at is null and public.is_member(p.academy_id)
      and (p.visibility = 'academy' or public.is_staff(p.academy_id))
  );
$$;

create or replace function public.posts_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if (new.pinned or new.arena_approved) and not public.is_staff(new.academy_id) then
      raise exception 'staff_only_fields' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.academy_id <> old.academy_id or new.author_user_id <> old.author_user_id then
    raise exception 'immutable_fields' using errcode = '42501';
  end if;
  if (new.pinned <> old.pinned or new.arena_approved <> old.arena_approved or new.visibility <> old.visibility)
     and not public.is_staff(new.academy_id) then
    raise exception 'staff_only_fields' using errcode = '42501';
  end if;
  -- Staff moderating someone else's post may only pin/approve/hide it.
  if old.author_user_id <> auth.uid() and new.body <> old.body then
    raise exception 'cannot_edit_others_post' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger posts_guard before insert or update on public.posts
  for each row execute function public.posts_guard();

-- -----------------------------------------------------------------------------
-- Events
-- -----------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  type public.event_type not null default 'other',
  title text not null check (char_length(title) between 2 and 140),
  description text check (char_length(description) <= 5000),
  location text check (char_length(location) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz,
  capacity integer check (capacity > 0 and capacity <= 10000),
  price_cents integer check (price_cents >= 0),
  registration_open boolean not null default true,
  registration_deadline timestamptz,
  cover_path text,
  created_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_academy_idx on public.events (academy_id, starts_at);

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status public.registration_status not null,
  registered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, student_id)
);
create index event_registrations_event_idx on public.event_registrations (event_id, status, created_at);

create trigger event_registrations_updated_at before update on public.event_registrations
  for each row execute function public.set_updated_at();

-- Notify the student's account and linked guardians.
create or replace function public.notify_student(
  p_student uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academy uuid;
  v_user uuid;
begin
  select academy_id into v_academy from public.students where id = p_student;
  for v_user in
    select s.user_id from public.students s where s.id = p_student and s.user_id is not null
    union
    select g.guardian_user_id from public.student_guardians g where g.student_id = p_student and g.guardian_user_id is not null
  loop
    perform public.notify(v_user, v_academy, p_kind, p_title, p_body, p_link, p_dedupe || ':' || v_user::text);
  end loop;
end;
$$;

create or replace function public.register_for_event(p_event uuid, p_student uuid)
returns public.registration_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.events%rowtype;
  v_taken integer;
  v_status public.registration_status;
  v_existing public.event_registrations%rowtype;
begin
  -- Lock the event row so concurrent registrations cannot exceed capacity.
  select * into v_e from public.events where id = p_event for update;
  if v_e.id is null or not public.is_member(v_e.academy_id) then
    raise exception 'event_not_found' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.students where id = p_student and academy_id = v_e.academy_id) then
    raise exception 'forbidden_student' using errcode = '42501';
  end if;
  if not (public.is_staff(v_e.academy_id) or public.can_act_for_student(p_student)) then
    raise exception 'forbidden_student' using errcode = '42501';
  end if;
  if v_e.cancelled_at is not null or not v_e.registration_open
     or (v_e.registration_deadline is not null and v_e.registration_deadline < now())
     or coalesce(v_e.ends_at, v_e.starts_at) < now() then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;

  select * into v_existing from public.event_registrations where event_id = p_event and student_id = p_student;
  if v_existing.id is not null and v_existing.status <> 'cancelled' then
    return v_existing.status;
  end if;

  select count(*) into v_taken from public.event_registrations
   where event_id = p_event and status in ('registered', 'attended');
  v_status := case when v_e.capacity is not null and v_taken >= v_e.capacity then 'waitlisted' else 'registered' end;

  insert into public.event_registrations (academy_id, event_id, student_id, status, registered_by)
  values (v_e.academy_id, p_event, p_student, v_status, auth.uid())
  on conflict (event_id, student_id) do update
    set status = excluded.status, registered_by = excluded.registered_by, created_at = now();

  return v_status;
end;
$$;

create or replace function public.cancel_event_registration(p_event uuid, p_student uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.events%rowtype;
  v_reg public.event_registrations%rowtype;
  v_next public.event_registrations%rowtype;
begin
  select * into v_e from public.events where id = p_event for update;
  if v_e.id is null or not (public.is_staff(v_e.academy_id) or public.can_act_for_student(p_student)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_reg from public.event_registrations where event_id = p_event and student_id = p_student for update;
  if v_reg.id is null or v_reg.status = 'cancelled' then
    return;
  end if;
  update public.event_registrations set status = 'cancelled' where id = v_reg.id;

  -- A confirmed seat freed up: promote the oldest waitlisted registration.
  if v_reg.status = 'registered' then
    select * into v_next from public.event_registrations
     where event_id = p_event and status = 'waitlisted'
     order by created_at asc limit 1 for update skip locked;
    if v_next.id is not null then
      update public.event_registrations set status = 'registered' where id = v_next.id;
      perform public.notify_student(v_next.student_id, 'event.waitlist_promoted',
        'Vaga confirmada: ' || v_e.title,
        'Abriu uma vaga e a inscrição foi confirmada.',
        null, 'event-promoted:' || v_next.id::text);
    end if;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Birthdays (Feb 29 is celebrated on Feb 28 in non-leap years)
-- -----------------------------------------------------------------------------
create or replace function public.birthday_in_year(p_birth date, p_year integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_birth) = 2 and extract(day from p_birth) = 29
         and not ((p_year % 4 = 0 and p_year % 100 <> 0) or p_year % 400 = 0)
      then make_date(p_year, 2, 28)
    else make_date(p_year, extract(month from p_birth)::integer, extract(day from p_birth)::integer)
  end;
$$;

-- Staff see every active student; other members only see students who
-- consented to appear in the community.
create or replace function public.academy_birthdays(p_academy uuid, p_days integer default 30)
returns table (
  student_id uuid, full_name text, display_name text, photo_path text,
  next_birthday date, turning integer, days_until integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_staff boolean := public.is_staff(p_academy);
begin
  if not public.is_member(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select (now() at time zone timezone)::date into v_today from public.academies where id = p_academy;

  return query
  with base as (
    select s.id, s.full_name, s.display_name, s.photo_path, s.birth_date,
           public.birthday_in_year(s.birth_date, extract(year from v_today)::integer) as this_year
    from public.students s
    where s.academy_id = p_academy and s.birth_date is not null and s.status in ('active', 'trial')
      and (v_staff or public.has_consent(s.id, 'community'))
  ), nb as (
    select b.*, case when b.this_year >= v_today then b.this_year
                     else public.birthday_in_year(b.birth_date, extract(year from v_today)::integer + 1) end as nxt
    from base b
  )
  select nb.id, nb.full_name, nb.display_name,
         case when v_staff or public.has_consent(nb.id, 'image') then nb.photo_path else null end,
         nb.nxt,
         case when v_staff then (extract(year from nb.nxt) - extract(year from nb.birth_date))::integer else null end,
         (nb.nxt - v_today)::integer
  from nb
  where nb.nxt - v_today <= greatest(0, least(p_days, 366))
  order by nb.nxt, nb.full_name;
end;
$$;

-- Recent graduations safe for the community feed (no private notes).
create or replace function public.academy_recent_promotions(p_academy uuid, p_days integer default 30)
returns table (
  promotion_id uuid, student_id uuid, student_name text, rank_name text, color_primary text,
  color_secondary text, bar_color text, degree integer, promoted_at date, modality_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, s.id, coalesce(s.display_name, s.full_name), r.name, r.color_primary, r.color_secondary,
         r.bar_color, p.degree, p.promoted_at, m.name
  from public.promotions p
  join public.students s on s.id = p.student_id
  join public.ranks r on r.id = p.rank_id
  join public.modalities m on m.id = p.modality_id
  where p.academy_id = p_academy
    and public.is_member(p_academy)
    and not p.is_initial
    and p.promoted_at >= current_date - greatest(1, least(p_days, 365))
    and (public.is_staff(p_academy) or public.has_consent(s.id, 'community'))
  order by p.promoted_at desc, p.created_at desc
  limit 50;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_reactions enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;

create policy posts_select on public.posts for select to authenticated
  using (deleted_at is null and public.is_member(academy_id)
         and (visibility = 'academy' or public.is_staff(academy_id)));
create policy posts_insert on public.posts for insert to authenticated
  with check (
    author_user_id = auth.uid()
    and public.is_member(academy_id)
    and (public.is_staff(academy_id)
         or (visibility = 'academy' and public.setting_bool(academy_id, 'community_members_can_post', true)))
  );
create policy posts_update on public.posts for update to authenticated
  using (public.is_member(academy_id) and (author_user_id = auth.uid() or public.is_staff(academy_id)))
  with check (public.is_member(academy_id) and (author_user_id = auth.uid() or public.is_staff(academy_id)));

create policy post_media_select on public.post_media for select to authenticated
  using (public.can_read_post(post_id));
create policy post_media_insert on public.post_media for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_user_id = auth.uid()
                      and p.academy_id = post_media.academy_id));
create policy post_media_delete on public.post_media for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id
                 and (p.author_user_id = auth.uid() or public.is_staff(p.academy_id))));

create policy post_comments_select on public.post_comments for select to authenticated
  using (deleted_at is null and public.can_read_post(post_id));
create policy post_comments_insert on public.post_comments for insert to authenticated
  with check (author_user_id = auth.uid() and public.can_read_post(post_id)
              and exists (select 1 from public.posts p where p.id = post_id and p.academy_id = post_comments.academy_id));
create policy post_comments_update on public.post_comments for update to authenticated
  using (author_user_id = auth.uid() or public.is_staff(academy_id))
  with check (author_user_id = auth.uid() or public.is_staff(academy_id));

create policy post_reactions_select on public.post_reactions for select to authenticated
  using (public.can_read_post(post_id));
create policy post_reactions_insert on public.post_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_post(post_id)
              and exists (select 1 from public.posts p where p.id = post_id and p.academy_id = post_reactions.academy_id));
create policy post_reactions_delete on public.post_reactions for delete to authenticated
  using (user_id = auth.uid());

create policy events_select on public.events for select to authenticated
  using (public.is_member(academy_id));
create policy events_write on public.events for all to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));

-- Registrations: staff see all; families see their own. Writes via RPCs; staff
-- may also mark attendance directly.
create policy event_registrations_select on public.event_registrations for select to authenticated
  using (public.is_staff(academy_id) or public.can_view_student(student_id));
create policy event_registrations_staff_update on public.event_registrations for update to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));
