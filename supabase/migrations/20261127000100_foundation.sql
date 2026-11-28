-- =============================================================================
-- MATFLOW — 0100 Foundation
-- Multi-tenant core: profiles, platform admins, SaaS plans, academies, units,
-- memberships (multi-role), subscriptions, audit log, notifications and the
-- RLS helper functions every other table relies on.
--
-- Tenant isolation rule: every tenant-owned row carries academy_id and every
-- policy checks membership through the helpers below. Nothing relies on
-- client-side filtering.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('owner', 'admin', 'instructor', 'student', 'guardian');
create type public.academy_status as enum ('active', 'suspended', 'cancelled');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');
create type public.membership_status as enum ('active', 'disabled');

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Safe uuid cast (used by storage policies where the path segment is untrusted).
create or replace function public.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- True when the *request* was made with the service role key (server jobs,
-- webhooks) or by a direct superuser connection (migrations, seeds).
-- Based on the JWT/session, NOT current_user: inside SECURITY DEFINER
-- functions current_user is the owner, which must not grant service rights.
create or replace function public.is_service()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin');
$$;

-- True when the current statement runs in trusted code: a SECURITY DEFINER
-- function (current_user = owner) or the service role. Used by column guards
-- so RPCs can write fields that end users must not touch directly.
create or replace function public.is_trusted_context()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user not in ('authenticated', 'anon');
$$;

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users). Deliberately minimal: contact data for
-- students and guardians lives on tenant tables with stricter policies.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  display_name text check (char_length(display_name) <= 60),
  avatar_path text,
  locale text not null default 'pt-BR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Platform (MATFLOW) super-administrators
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- SaaS plans (configurable from the super-admin panel)
-- -----------------------------------------------------------------------------
create table public.saas_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,32}$'),
  name text not null,
  description text not null default '',
  price_monthly_cents integer not null default 0 check (price_monthly_cents >= 0),
  price_yearly_cents integer not null default 0 check (price_yearly_cents >= 0),
  currency char(3) not null default 'EUR',
  features text[] not null default '{}',
  limits jsonb not null default '{}'::jsonb,
  trial_days integer not null default 14 check (trial_days between 0 and 90),
  is_public boolean not null default true,
  sort_order integer not null default 0,
  stripe_price_monthly_id text,
  stripe_price_yearly_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger saas_plans_updated_at before update on public.saas_plans
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Academies (tenants)
-- -----------------------------------------------------------------------------
create table public.academies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  name text not null check (char_length(name) between 2 and 120),
  legal_name text,
  country char(2) not null default 'PT',
  currency char(3) not null default 'EUR',
  timezone text not null default 'Europe/Lisbon',
  locale text not null default 'pt-PT',
  logo_path text,
  cover_path text,
  brand_primary text not null default '#3355FF' check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  brand_accent text not null default '#F2B33D' check (brand_accent ~ '^#[0-9A-Fa-f]{6}$'),
  welcome_message text check (char_length(welcome_message) <= 500),
  settings jsonb not null default '{}'::jsonb,
  status public.academy_status not null default 'active',
  onboarding_completed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger academies_updated_at before update on public.academies
  for each row execute function public.set_updated_at();

-- Secret material per academy (QR check-in signing key). RLS is enabled with
-- no policies: only SECURITY DEFINER functions and the service role can read it.
create table public.academy_secrets (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  checkin_key bytea not null default extensions.gen_random_bytes(32),
  rotated_at timestamptz not null default now()
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address text,
  city text,
  timezone text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index units_academy_idx on public.units (academy_id);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  roles public.app_role[] not null check (cardinality(roles) > 0),
  status public.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create trigger memberships_updated_at before update on public.memberships
  for each row execute function public.set_updated_at();

create table public.academy_subscriptions (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  plan_id uuid not null references public.saas_plans (id),
  status public.subscription_status not null default 'trialing',
  billing_interval text check (billing_interval in ('month', 'year')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text,
  provider_customer_id text,
  provider_subscription_id text unique,
  updated_at timestamptz not null default now()
);

create trigger academy_subscriptions_updated_at before update on public.academy_subscriptions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS helper functions (SECURITY DEFINER so they can read memberships without
-- recursing into memberships' own policies).
-- A suspended academy is invisible to everyone except its owners, who keep
-- access so they can resolve billing.
-- -----------------------------------------------------------------------------
create or replace function public.current_roles(p_academy uuid)
returns public.app_role[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select m.roles
    from public.memberships m
    join public.academies a on a.id = m.academy_id
    where m.academy_id = p_academy
      and m.user_id = auth.uid()
      and m.status = 'active'
      and (a.status = 'active' or 'owner' = any (m.roles))
  ), '{}'::public.app_role[]);
$$;

create or replace function public.is_member(p_academy uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select cardinality(public.current_roles(p_academy)) > 0;
$$;

create or replace function public.has_role(p_academy uuid, p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_roles(p_academy) && p_roles;
$$;

create or replace function public.is_staff(p_academy uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(p_academy, array['owner', 'admin', 'instructor']::public.app_role[]);
$$;

create or replace function public.is_manager(p_academy uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(p_academy, array['owner', 'admin']::public.app_role[]);
$$;

create or replace function public.shares_academy(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships me
    join public.memberships other on other.academy_id = me.academy_id
    where me.user_id = auth.uid() and me.status = 'active'
      and other.user_id = p_user and other.status = 'active'
  );
$$;

-- Feature gating from the SaaS plan. Trials grant the plan's features until
-- trial_ends_at; past_due keeps access (grace period handled by billing).
create or replace function public.academy_has_feature(p_academy uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.academy_subscriptions s
    join public.saas_plans p on p.id = s.plan_id
    where s.academy_id = p_academy
      and p_feature = any (p.features)
      and (
        s.status in ('active', 'past_due')
        or (s.status = 'trialing' and (s.trial_ends_at is null or s.trial_ends_at > now()))
      )
  );
$$;

create or replace function public.academy_limit(p_academy uuid, p_key text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (p.limits ->> p_key)::integer
  from public.academy_subscriptions s
  join public.saas_plans p on p.id = s.plan_id
  where s.academy_id = p_academy;
$$;

-- -----------------------------------------------------------------------------
-- Audit log (append-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  academy_id uuid references public.academies (id) on delete cascade,
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_academy_idx on public.audit_logs (academy_id, created_at desc);

create or replace function public.audit(
  p_academy uuid,
  p_action text,
  p_entity text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (academy_id, actor_user_id, action, entity, entity_id, metadata)
  values (p_academy, auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

-- -----------------------------------------------------------------------------
-- In-app notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid references public.academies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function public.notify(
  p_user uuid,
  p_academy uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text default null,
  p_dedupe_key text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, academy_id, kind, title, body, link, dedupe_key)
  values (p_user, p_academy, p_kind, p_title, coalesce(p_body, ''), p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.saas_plans enable row level security;
alter table public.academies enable row level security;
alter table public.academy_secrets enable row level security;
alter table public.units enable row level security;
alter table public.memberships enable row level security;
alter table public.academy_subscriptions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_academy(id) or public.is_platform_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- platform_admins: readable by admins only; managed via SQL / service role.
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (public.is_platform_admin());

-- saas_plans: public catalog is readable by anyone (pricing page).
create policy saas_plans_select on public.saas_plans for select to anon, authenticated
  using (is_public or public.is_platform_admin());
create policy saas_plans_admin_write on public.saas_plans for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- academies
create policy academies_select on public.academies for select to authenticated
  using (public.is_member(id) or public.is_platform_admin());
create policy academies_update on public.academies for update to authenticated
  using (public.is_manager(id)) with check (public.is_manager(id));
-- Inserts go through create_academy(); status changes through admin RPCs.

-- units
create policy units_select on public.units for select to authenticated
  using (public.is_member(academy_id));
create policy units_write on public.units for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));

-- memberships: own rows + staff see the team. Writes only through RPCs.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_staff(academy_id));

-- subscriptions: visible to managers; written by billing (service role).
create policy subscriptions_select on public.academy_subscriptions for select to authenticated
  using (public.is_manager(academy_id) or public.is_platform_admin());

-- audit logs: managers read their academy; platform admins read all.
create policy audit_select on public.audit_logs for select to authenticated
  using ((academy_id is not null and public.is_manager(academy_id)) or public.is_platform_admin());

-- notifications: own only; users may mark as read.
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Prevent users from tampering with anything but read_at on notifications.
create or replace function public.notifications_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if new.user_id <> old.user_id or new.title <> old.title or new.body <> old.body
     or new.kind <> old.kind or coalesce(new.link, '') <> coalesce(old.link, '') then
    raise exception 'only read_at can be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger notifications_guard before update on public.notifications
  for each row execute function public.notifications_guard();

-- Academy column guard: managers can edit branding/settings but not status.
create or replace function public.academies_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if new.status <> old.status or new.slug <> old.slug or new.created_by is distinct from old.created_by then
    raise exception 'not allowed to change status or slug' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger academies_guard before update on public.academies
  for each row execute function public.academies_guard();

-- -----------------------------------------------------------------------------
-- Tenant bootstrap RPC
-- -----------------------------------------------------------------------------
create or replace function public.create_academy(
  p_name text,
  p_slug text,
  p_country text default 'PT',
  p_timezone text default 'Europe/Lisbon',
  p_currency text default 'EUR',
  p_locale text default 'pt-PT'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_academy uuid;
  v_plan public.saas_plans%rowtype;
  v_recent integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  -- Abuse protection: at most 3 academies per user per 24h.
  select count(*) into v_recent from public.academies
   where created_by = v_user and created_at > now() - interval '24 hours';
  if v_recent >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;

  insert into public.academies (slug, name, country, timezone, currency, locale, created_by)
  values (lower(trim(p_slug)), trim(p_name), upper(p_country), p_timezone, upper(p_currency), p_locale, v_user)
  returning id into v_academy;

  insert into public.academy_secrets (academy_id) values (v_academy);
  insert into public.memberships (academy_id, user_id, roles) values (v_academy, v_user, array['owner']::public.app_role[]);
  insert into public.units (academy_id, name, is_primary) values (v_academy, 'Unidade principal', true);

  -- New academies start a trial of the highest public plan.
  select * into v_plan from public.saas_plans
   where is_public order by sort_order desc limit 1;
  if v_plan.id is not null then
    insert into public.academy_subscriptions (academy_id, plan_id, status, trial_ends_at)
    values (v_academy, v_plan.id, 'trialing', now() + make_interval(days => v_plan.trial_days));
  end if;

  perform public.audit(v_academy, 'academy.created', 'academy', v_academy, jsonb_build_object('slug', p_slug));
  return v_academy;
exception
  when unique_violation then
    raise exception 'slug_taken' using errcode = '23505';
end;
$$;

-- Role management with owner protection.
create or replace function public.set_member_roles(p_membership uuid, p_roles public.app_role[], p_status public.membership_status default 'active')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
  v_owner_count integer;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if v_m.id is null or not public.is_manager(v_m.academy_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if cardinality(p_roles) = 0 then
    raise exception 'roles_required' using errcode = '22023';
  end if;
  -- Only owners can grant or revoke the owner role.
  if (('owner' = any (p_roles)) <> ('owner' = any (v_m.roles)))
     and not public.has_role(v_m.academy_id, array['owner']::public.app_role[]) then
    raise exception 'only_owner_can_change_owner' using errcode = '42501';
  end if;
  -- Never leave an academy without an active owner.
  if 'owner' = any (v_m.roles) and (not 'owner' = any (p_roles) or p_status <> 'active') then
    select count(*) into v_owner_count from public.memberships
     where academy_id = v_m.academy_id and status = 'active' and 'owner' = any (roles) and id <> v_m.id;
    if v_owner_count = 0 then
      raise exception 'last_owner' using errcode = 'P0001';
    end if;
  end if;

  update public.memberships set roles = p_roles, status = p_status where id = p_membership;
  perform public.audit(v_m.academy_id, 'membership.updated', 'membership', p_membership,
    jsonb_build_object('from', v_m.roles, 'to', p_roles, 'status', p_status));
end;
$$;
