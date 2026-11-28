-- =============================================================================
-- MATFLOW — 0200 People, consents, invitations, modalities and graduation
-- =============================================================================

create type public.student_status as enum ('active', 'trial', 'paused', 'inactive');
create type public.consent_type as enum (
  'image', 'ai_processing', 'arena_display', 'community', 'communication', 'event_participation'
);

-- -----------------------------------------------------------------------------
-- Modalities and configurable rank systems
-- -----------------------------------------------------------------------------
create table public.modalities (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null default 'other'
    check (kind in ('bjj', 'judo', 'karate', 'taekwondo', 'mma', 'muay_thai', 'boxing', 'wrestling', 'other')),
  color text not null default '#3355FF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  unique (academy_id, name)
);

create table public.ranks (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  modality_id uuid not null references public.modalities (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  audience text not null default 'all' check (audience in ('adult', 'kids', 'all')),
  color_primary text not null check (color_primary ~ '^#[0-9A-Fa-f]{6}$'),
  color_secondary text check (color_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  bar_color text check (bar_color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer not null,
  max_degrees integer not null default 4 check (max_degrees between 0 and 10),
  min_age integer check (min_age between 0 and 120),
  max_age integer check (max_age between 0 and 120),
  min_months integer check (min_months >= 0),
  min_classes integer check (min_classes >= 0),
  requirements text,
  created_at timestamptz not null default now(),
  unique (modality_id, audience, position)
);
create index ranks_modality_idx on public.ranks (modality_id, position);

-- -----------------------------------------------------------------------------
-- Students (athletes). A student may or may not have a login (children
-- usually do not; guardians act for them).
-- -----------------------------------------------------------------------------
create table public.students (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  display_name text check (char_length(display_name) <= 60),
  birth_date date check (birth_date > date '1900-01-01'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 32),
  address text check (char_length(address) <= 300),
  emergency_contact_name text check (char_length(emergency_contact_name) <= 120),
  emergency_contact_phone text check (char_length(emergency_contact_phone) <= 32),
  photo_path text,
  enrolled_at date not null default current_date,
  status public.student_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, user_id)
);
create index students_academy_idx on public.students (academy_id, status);
create index students_user_idx on public.students (user_id);
create index students_birthday_idx on public.students (academy_id, (extract(month from birth_date)), (extract(day from birth_date)));

create trigger students_updated_at before update on public.students
  for each row execute function public.set_updated_at();

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 32),
  relationship text check (char_length(relationship) <= 40),
  is_legal_guardian boolean not null default true,
  created_at timestamptz not null default now()
);
create index student_guardians_student_idx on public.student_guardians (student_id);
create index student_guardians_user_idx on public.student_guardians (guardian_user_id);
create unique index student_guardians_unique_user on public.student_guardians (student_id, guardian_user_id)
  where guardian_user_id is not null;

-- Staff-only notes (kept apart so a student reading their own row never sees them).
create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  author_user_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index student_notes_student_idx on public.student_notes (student_id, created_at desc);

-- Consent ledger: append-only history; the latest row per (student, type) wins.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  type public.consent_type not null,
  granted boolean not null,
  granted_by_user_id uuid references auth.users (id) on delete set null,
  granted_by_name text not null check (char_length(granted_by_name) between 2 and 120),
  method text not null default 'in_app' check (method in ('in_app', 'paper', 'esign')),
  document_version text,
  created_at timestamptz not null default now()
);
create index consents_lookup_idx on public.consents (student_id, type, created_at desc);

create view public.current_consents
with (security_invoker = true) as
select distinct on (c.student_id, c.type)
  c.academy_id, c.student_id, c.type, c.granted, c.granted_by_name, c.created_at
from public.consents c
order by c.student_id, c.type, c.created_at desc;

create or replace function public.has_consent(p_student uuid, p_type public.consent_type)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select c.granted from public.consents c
    where c.student_id = p_student and c.type = p_type
    order by c.created_at desc limit 1
  ), false);
$$;

-- -----------------------------------------------------------------------------
-- Student access helpers
-- -----------------------------------------------------------------------------
create or replace function public.is_guardian_of(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.student_guardians g
    join public.students s on s.id = g.student_id
    where g.student_id = p_student
      and g.guardian_user_id = auth.uid()
      and public.is_member(s.academy_id)
  );
$$;

-- Staff of the academy, the student themself, or a linked guardian.
create or replace function public.can_view_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student
      and (
        public.is_staff(s.academy_id)
        or (s.user_id = auth.uid() and public.is_member(s.academy_id))
        or public.is_guardian_of(s.id)
      )
  );
$$;

-- Self (adult) or guardian may act on behalf of a student (events, consents).
create or replace function public.can_act_for_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student
      and ((s.user_id = auth.uid() and public.is_member(s.academy_id)) or public.is_guardian_of(s.id))
  );
$$;

-- -----------------------------------------------------------------------------
-- Promotions (graduation history). Only staff record them, explicitly.
-- -----------------------------------------------------------------------------
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  modality_id uuid not null references public.modalities (id) on delete cascade,
  rank_id uuid not null references public.ranks (id) on delete restrict,
  degree integer not null default 0 check (degree between 0 and 10),
  promoted_at date not null default current_date,
  promoted_by uuid references auth.users (id) on delete set null,
  ceremony_id uuid,
  notes text check (char_length(notes) <= 1000),
  is_initial boolean not null default false,
  created_at timestamptz not null default now()
);
create index promotions_student_idx on public.promotions (student_id, modality_id, promoted_at desc, created_at desc);
create index promotions_academy_idx on public.promotions (academy_id, promoted_at desc);

create view public.student_current_ranks
with (security_invoker = true) as
select distinct on (p.student_id, p.modality_id)
  p.academy_id, p.student_id, p.modality_id, p.rank_id, p.degree, p.promoted_at
from public.promotions p
order by p.student_id, p.modality_id, p.promoted_at desc, p.created_at desc;

-- Rank must belong to the same academy/modality as the promotion.
create or replace function public.promotions_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_rank public.ranks%rowtype;
  v_student_academy uuid;
begin
  select * into v_rank from public.ranks where id = new.rank_id;
  select academy_id into v_student_academy from public.students where id = new.student_id;
  if v_rank.academy_id <> new.academy_id or v_rank.modality_id <> new.modality_id
     or v_student_academy <> new.academy_id then
    raise exception 'promotion_scope_mismatch' using errcode = '22023';
  end if;
  if new.degree > v_rank.max_degrees then
    raise exception 'degree_exceeds_rank_max' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and new.promoted_by is null then
    new.promoted_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger promotions_validate before insert or update on public.promotions
  for each row execute function public.promotions_validate();

create or replace function public.promotions_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.audit(old.academy_id, 'promotion.deleted', 'promotion', old.id,
      jsonb_build_object('student_id', old.student_id, 'rank_id', old.rank_id, 'degree', old.degree));
    return old;
  end if;
  perform public.audit(new.academy_id, 'promotion.' || lower(tg_op), 'promotion', new.id,
    jsonb_build_object('student_id', new.student_id, 'rank_id', new.rank_id, 'degree', new.degree));
  return new;
end;
$$;
create trigger promotions_audit after insert or update or delete on public.promotions
  for each row execute function public.promotions_audit();

-- -----------------------------------------------------------------------------
-- Invitations (staff, students, guardians). Token stored as sha256 hash.
-- -----------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  roles public.app_role[] not null check (cardinality(roles) > 0),
  student_id uuid references public.students (id) on delete cascade,
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_academy_idx on public.invitations (academy_id, created_at desc);

create or replace function public.create_invitation(
  p_academy uuid,
  p_email text,
  p_roles public.app_role[],
  p_student uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text;
  v_id uuid;
begin
  if not public.is_manager(p_academy) then
    -- Instructors may invite students/guardians only.
    if not (public.is_staff(p_academy) and p_roles <@ array['student', 'guardian']::public.app_role[]) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  if 'owner' = any (p_roles) and not public.has_role(p_academy, array['owner']::public.app_role[]) then
    raise exception 'only_owner_can_invite_owner' using errcode = '42501';
  end if;
  if p_student is not null and not exists (
    select 1 from public.students where id = p_student and academy_id = p_academy
  ) then
    raise exception 'student_not_found' using errcode = '22023';
  end if;
  if (select count(*) from public.invitations
      where academy_id = p_academy and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.invitations (academy_id, email, roles, student_id, token_hash, invited_by)
  values (p_academy, lower(trim(p_email)), p_roles, p_student,
          encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid())
  returning id into v_id;

  perform public.audit(p_academy, 'invitation.created', 'invitation', v_id,
    jsonb_build_object('roles', p_roles, 'student_id', p_student));
  return v_token;
end;
$$;

-- Lookup used by the public invite page (no secrets exposed).
create or replace function public.get_invitation(p_token text)
returns table (academy_name text, academy_slug text, email text, roles public.app_role[], student_name text, valid boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.name, a.slug, i.email, i.roles, s.full_name,
         (i.accepted_at is null and i.revoked_at is null and i.expires_at > now() and a.status = 'active')
  from public.invitations i
  join public.academies a on a.id = i.academy_id
  left join public.students s on s.id = i.student_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

create or replace function public.accept_invitation(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select * into v_inv from public.invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;

  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.revoked_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'invitation_invalid' using errcode = 'P0001';
  end if;
  if v_inv.email <> v_email then
    raise exception 'invitation_email_mismatch' using errcode = '42501';
  end if;

  insert into public.memberships (academy_id, user_id, roles)
  values (v_inv.academy_id, auth.uid(), v_inv.roles)
  on conflict (academy_id, user_id) do update
    set roles = (select array_agg(distinct r) from unnest(public.memberships.roles || excluded.roles) r),
        status = 'active';

  if v_inv.student_id is not null then
    if 'student' = any (v_inv.roles) then
      update public.students set user_id = auth.uid()
       where id = v_inv.student_id and (user_id is null or user_id = auth.uid());
    end if;
    if 'guardian' = any (v_inv.roles) then
      update public.student_guardians set guardian_user_id = auth.uid()
       where student_id = v_inv.student_id and guardian_user_id is null and lower(email) = v_email;
      if not found and not exists (
        select 1 from public.student_guardians where student_id = v_inv.student_id and guardian_user_id = auth.uid()
      ) then
        insert into public.student_guardians (academy_id, student_id, guardian_user_id, name, email)
        values (v_inv.academy_id, v_inv.student_id, auth.uid(),
                coalesce(nullif((select full_name from public.profiles where id = auth.uid()), ''), v_email),
                v_email);
      end if;
    end if;
  end if;

  update public.invitations set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  perform public.audit(v_inv.academy_id, 'invitation.accepted', 'invitation', v_inv.id, '{}'::jsonb);

  select slug into v_slug from public.academies where id = v_inv.academy_id;
  return v_slug;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.modalities enable row level security;
alter table public.ranks enable row level security;
alter table public.students enable row level security;
alter table public.student_guardians enable row level security;
alter table public.student_notes enable row level security;
alter table public.consents enable row level security;
alter table public.promotions enable row level security;
alter table public.invitations enable row level security;

create policy modalities_select on public.modalities for select to authenticated
  using (public.is_member(academy_id));
create policy modalities_write on public.modalities for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));

create policy ranks_select on public.ranks for select to authenticated
  using (public.is_member(academy_id));
create policy ranks_write on public.ranks for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));

-- Evaluated on the row's own columns (not via can_view_student(id)) so that
-- INSERT ... RETURNING works: a lookup by id cannot see the row being inserted.
create policy students_select on public.students for select to authenticated
  using (
    public.is_staff(academy_id)
    or (user_id = auth.uid() and public.is_member(academy_id))
    or public.is_guardian_of(id)
  );
create policy students_insert on public.students for insert to authenticated
  with check (public.is_staff(academy_id));
create policy students_update on public.students for update to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));
create policy students_delete on public.students for delete to authenticated
  using (public.is_manager(academy_id));

-- Prevent staff from linking a student row to an arbitrary account; linking
-- happens only through accept_invitation().
create or replace function public.students_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.user_id is not null then
    raise exception 'user_link_via_invitation_only' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id and new.user_id is not null then
    raise exception 'user_link_via_invitation_only' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.academy_id <> old.academy_id then
    raise exception 'academy_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger students_guard before insert or update on public.students
  for each row execute function public.students_guard();

create or replace function public.enforce_student_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := public.academy_limit(new.academy_id, 'max_students');
begin
  if v_limit is not null and (
    select count(*) from public.students where academy_id = new.academy_id and status <> 'inactive'
  ) >= v_limit then
    raise exception 'plan_limit_students' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger students_limit before insert on public.students
  for each row execute function public.enforce_student_limit();

create policy guardians_select on public.student_guardians for select to authenticated
  using (public.is_staff(academy_id) or guardian_user_id = auth.uid() or public.can_view_student(student_id));
create policy guardians_write on public.student_guardians for all to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));

create or replace function public.guardians_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if new.guardian_user_id is distinct from (case when tg_op = 'UPDATE' then old.guardian_user_id else null end)
     and new.guardian_user_id is not null then
    raise exception 'guardian_link_via_invitation_only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students s where s.id = new.student_id and s.academy_id = new.academy_id) then
    raise exception 'student_scope_mismatch' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger guardians_guard before insert or update on public.student_guardians
  for each row execute function public.guardians_guard();

create policy notes_staff on public.student_notes for all to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id) and author_user_id = auth.uid());

-- Consents: staff record (e.g. paper form); self/guardian record in-app.
create policy consents_select on public.consents for select to authenticated
  using (public.can_view_student(student_id));
create policy consents_insert on public.consents for insert to authenticated
  with check (
    granted_by_user_id = auth.uid()
    and exists (select 1 from public.students s where s.id = student_id and s.academy_id = consents.academy_id)
    and (public.is_staff(academy_id) or public.can_act_for_student(student_id))
  );
-- No update/delete: the ledger is append-only (revocation = new row granted=false).

-- Notes may hold private observations, so peers never read promotions directly;
-- public celebrations use dedicated RPCs that return safe fields only.
create policy promotions_select on public.promotions for select to authenticated
  using (public.can_view_student(student_id));
create policy promotions_write on public.promotions for insert to authenticated
  with check (public.is_staff(academy_id));
create policy promotions_update on public.promotions for update to authenticated
  using (public.is_staff(academy_id)) with check (public.is_staff(academy_id));
create policy promotions_delete on public.promotions for delete to authenticated
  using (public.is_manager(academy_id));

create policy invitations_select on public.invitations for select to authenticated
  using (public.is_staff(academy_id));
create policy invitations_revoke on public.invitations for update to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));
