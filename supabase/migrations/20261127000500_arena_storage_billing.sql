-- =============================================================================
-- MATFLOW — 0500 Arena (TV display), storage buckets, billing, super-admin,
-- SaaS plan catalogue and function privileges.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- MATFLOW Arena
-- Displays never hold a user session: they authenticate with a random device
-- token (stored here only as a sha256 hash) obtained through pairing.
-- Device-facing functions are callable by the service role only; the Next.js
-- route handlers in front of them apply rate limiting.
-- -----------------------------------------------------------------------------
create table public.arena_playlists (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index arena_playlists_one_default on public.arena_playlists (academy_id) where is_default;

create table public.arena_playlist_items (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  playlist_id uuid not null references public.arena_playlists (id) on delete cascade,
  position integer not null default 0,
  kind text not null check (kind in (
    'welcome', 'birthdays', 'schedule_today', 'announcement', 'events', 'recent_graduations',
    'community_photos', 'checkin_qr'
  )),
  duration_seconds integer not null default 12 check (duration_seconds between 5 and 300),
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create index arena_playlist_items_idx on public.arena_playlist_items (playlist_id, position);

create table public.arena_displays (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  playlist_id uuid references public.arena_playlists (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  token_hash text not null unique,
  effects_enabled boolean not null default true,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  command jsonb,
  command_seq bigint not null default 0,
  command_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index arena_displays_academy_idx on public.arena_displays (academy_id);

create table public.arena_pairings (
  code text primary key,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  display_id uuid references public.arena_displays (id) on delete cascade,
  claimed_at timestamptz
);

create or replace function public.arena_displays_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_trusted_context() then
    return new;
  end if;
  if new.token_hash <> old.token_hash or new.academy_id <> old.academy_id or new.command_seq <> old.command_seq then
    raise exception 'immutable_fields' using errcode = '42501';
  end if;
  if new.playlist_id is not null and not exists (
    select 1 from public.arena_playlists p where p.id = new.playlist_id and p.academy_id = new.academy_id
  ) then
    raise exception 'academy_scope_mismatch' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger arena_displays_guard before update on public.arena_displays
  for each row execute function public.arena_displays_guard();

create or replace function public.arena_items_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.arena_playlists p where p.id = new.playlist_id and p.academy_id = new.academy_id) then
    raise exception 'academy_scope_mismatch' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger arena_items_scope before insert or update on public.arena_playlist_items
  for each row execute function public.arena_items_scope();

-- Device: start pairing. Returns a short human code and a one-time secret
-- that becomes the device token once a manager claims the code.
create or replace function public.arena_start_pairing()
returns table (code text, secret text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_secret text := encode(extensions.gen_random_bytes(32), 'hex');
  v_bytes bytea;
  v_expires timestamptz := now() + interval '10 minutes';
  i integer;
begin
  delete from public.arena_pairings p where p.expires_at < now() - interval '1 hour';
  loop
    v_bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
    end loop;
    begin
      insert into public.arena_pairings (code, secret_hash, expires_at)
      values (v_code, encode(extensions.digest(v_secret, 'sha256'), 'hex'), v_expires);
      exit;
    exception when unique_violation then
      -- extremely unlikely collision; try another code
    end;
  end loop;
  return query select v_code, v_secret, v_expires;
end;
$$;

-- Device: poll until claimed.
create or replace function public.arena_pairing_status(p_code text, p_secret text)
returns table (status text, display_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.arena_pairings%rowtype;
begin
  select * into v_p from public.arena_pairings
   where code = upper(p_code) and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex');
  if v_p.code is null then
    return query select 'invalid'::text, null::uuid;
  elsif v_p.display_id is not null then
    return query select 'paired'::text, v_p.display_id;
  elsif v_p.expires_at < now() then
    return query select 'expired'::text, null::uuid;
  else
    return query select 'pending'::text, null::uuid;
  end if;
end;
$$;

-- Manager: claim a code shown on the TV.
create or replace function public.arena_claim_pairing(p_code text, p_academy uuid, p_name text, p_unit uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.arena_pairings%rowtype;
  v_display uuid;
  v_playlist uuid;
begin
  if not public.is_manager(p_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.academy_has_feature(p_academy, 'arena') then
    raise exception 'feature_not_in_plan' using errcode = 'P0001';
  end if;
  select * into v_p from public.arena_pairings where code = upper(trim(p_code)) for update;
  if v_p.code is null or v_p.display_id is not null or v_p.expires_at < now() then
    raise exception 'pairing_code_invalid' using errcode = 'P0001';
  end if;

  select id into v_playlist from public.arena_playlists where academy_id = p_academy and is_default;

  insert into public.arena_displays (academy_id, unit_id, playlist_id, name, token_hash, created_by)
  values (p_academy, p_unit, v_playlist, coalesce(nullif(trim(p_name), ''), 'Telão'), v_p.secret_hash, auth.uid())
  returning id into v_display;

  update public.arena_pairings set display_id = v_display, claimed_at = now() where code = v_p.code;
  perform public.audit(p_academy, 'arena.display_paired', 'arena_display', v_display, '{}'::jsonb);
  return v_display;
end;
$$;

-- Device: authenticate every request with its token.
create or replace function public.arena_display_auth(p_token text)
returns table (display_id uuid, academy_id uuid, playlist_id uuid, command jsonb, command_seq bigint,
               effects_enabled boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.arena_displays d set last_seen_at = now()
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and d.revoked_at is null
     and exists (select 1 from public.academies a where a.id = d.academy_id and a.status = 'active')
  returning d.id, d.academy_id, d.playlist_id, d.command, d.command_seq, d.effects_enabled;
end;
$$;

create or replace function public.arena_send_command(p_display uuid, p_command jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academy uuid;
  v_seq bigint;
begin
  select academy_id into v_academy from public.arena_displays where id = p_display;
  if v_academy is null or not public.is_manager(v_academy) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_command ->> 'type', '') not in ('next', 'previous', 'pause', 'resume', 'reload', 'goto', 'identify') then
    raise exception 'invalid_command' using errcode = '22023';
  end if;
  update public.arena_displays
     set command = p_command, command_seq = command_seq + 1, command_at = now()
   where id = p_display
  returning command_seq into v_seq;
  return v_seq;
end;
$$;

create or replace function public.arena_checkin_token(p_display uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.checkin_sign(d.academy_id, 'a', d.academy_id, public.checkin_current_window())
  from public.arena_displays d
  where d.id = p_display and d.revoked_at is null;
$$;

-- Default playlist for every academy.
create or replace function public.ensure_default_playlist(p_academy uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.arena_playlists where academy_id = p_academy and is_default;
  if v_id is not null then
    return v_id;
  end if;
  insert into public.arena_playlists (academy_id, name, is_default) values (p_academy, 'Playlist principal', true)
  returning id into v_id;
  insert into public.arena_playlist_items (academy_id, playlist_id, position, kind, duration_seconds) values
    (p_academy, v_id, 0, 'welcome', 10),
    (p_academy, v_id, 1, 'schedule_today', 15),
    (p_academy, v_id, 2, 'birthdays', 12),
    (p_academy, v_id, 3, 'recent_graduations', 12),
    (p_academy, v_id, 4, 'events', 12),
    (p_academy, v_id, 5, 'checkin_qr', 20);
  return v_id;
end;
$$;

create or replace function public.academies_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ensure_default_playlist(new.id);
  return new;
end;
$$;
create trigger academies_default_playlist after insert on public.academies
  for each row execute function public.academies_after_insert();

alter table public.arena_playlists enable row level security;
alter table public.arena_playlist_items enable row level security;
alter table public.arena_displays enable row level security;
alter table public.arena_pairings enable row level security;

create policy arena_playlists_manage on public.arena_playlists for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));
create policy arena_items_manage on public.arena_playlist_items for all to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));
create policy arena_displays_select on public.arena_displays for select to authenticated
  using (public.is_manager(academy_id));
create policy arena_displays_update on public.arena_displays for update to authenticated
  using (public.is_manager(academy_id)) with check (public.is_manager(academy_id));
create policy arena_displays_delete on public.arena_displays for delete to authenticated
  using (public.is_manager(academy_id));
-- arena_pairings: no policies (definer functions only).

-- -----------------------------------------------------------------------------
-- Storage buckets and policies
-- Paths are tenant-scoped; the first folder is always the academy (or user) id.
--   branding/<academy>/...                 public read, managers write
--   student-photos/<academy>/<student>/... private, staff write, viewers read
--   community/<academy>/<user>/...         private, members read, author writes
--   avatars/<user>/...                     private, owner writes, peers read
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('branding', 'branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('student-photos', 'student-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('community', 'community', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy branding_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'branding');
create policy branding_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_manager(public.try_uuid((storage.foldername(name))[1])));
create policy branding_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_manager(public.try_uuid((storage.foldername(name))[1])));
create policy branding_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_manager(public.try_uuid((storage.foldername(name))[1])));

create or replace function public.student_in_academy(p_student uuid, p_academy uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.students where id = p_student and academy_id = p_academy);
$$;

create policy student_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'student-photos'
         and public.student_in_academy(public.try_uuid((storage.foldername(name))[2]), public.try_uuid((storage.foldername(name))[1]))
         and public.can_view_student(public.try_uuid((storage.foldername(name))[2])));
create policy student_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos'
              and public.is_staff(public.try_uuid((storage.foldername(name))[1]))
              and public.student_in_academy(public.try_uuid((storage.foldername(name))[2]), public.try_uuid((storage.foldername(name))[1])));
create policy student_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'student-photos' and public.is_staff(public.try_uuid((storage.foldername(name))[1])));
create policy student_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos' and public.is_staff(public.try_uuid((storage.foldername(name))[1])));

create policy community_read on storage.objects for select to authenticated
  using (bucket_id = 'community' and public.is_member(public.try_uuid((storage.foldername(name))[1])));
create policy community_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'community'
              and public.is_member(public.try_uuid((storage.foldername(name))[1]))
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy community_delete on storage.objects for delete to authenticated
  using (bucket_id = 'community'
         and ((storage.foldername(name))[2] = auth.uid()::text
              or public.is_staff(public.try_uuid((storage.foldername(name))[1]))));

create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or public.shares_academy(public.try_uuid((storage.foldername(name))[1]))));
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- -----------------------------------------------------------------------------
-- Billing: webhook idempotency ledger (service role only)
-- -----------------------------------------------------------------------------
create table public.billing_events (
  id text primary key,
  provider text not null,
  type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);
alter table public.billing_events enable row level security;

-- -----------------------------------------------------------------------------
-- Super-admin RPCs (aggregate data only; no tenant personal data)
-- -----------------------------------------------------------------------------
create or replace function public.admin_academies()
returns table (
  id uuid, name text, slug text, country char(2), status public.academy_status, created_at timestamptz,
  plan_code text, plan_name text, subscription_status public.subscription_status, trial_ends_at timestamptz,
  members bigint, students bigint, last_activity timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select a.id, a.name, a.slug, a.country, a.status, a.created_at,
         p.code, p.name, s.status, s.trial_ends_at,
         (select count(*) from public.memberships m where m.academy_id = a.id and m.status = 'active'),
         (select count(*) from public.students st where st.academy_id = a.id and st.status in ('active', 'trial')),
         (select max(at.checked_in_at) from public.attendances at where at.academy_id = a.id)
  from public.academies a
  left join public.academy_subscriptions s on s.academy_id = a.id
  left join public.saas_plans p on p.id = s.plan_id
  order by a.created_at desc;
end;
$$;

create or replace function public.admin_set_academy_status(p_academy uuid, p_status public.academy_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update public.academies set status = p_status where id = p_academy;
  perform public.audit(p_academy, 'academy.status_changed', 'academy', p_academy,
    jsonb_build_object('status', p_status, 'reason', p_reason, 'platform_admin', true));
end;
$$;

create or replace function public.admin_platform_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'academies_total', (select count(*) from public.academies),
    'academies_active', (select count(*) from public.academies where status = 'active'),
    'academies_suspended', (select count(*) from public.academies where status = 'suspended'),
    'subscriptions_trialing', (select count(*) from public.academy_subscriptions where status = 'trialing'),
    'subscriptions_active', (select count(*) from public.academy_subscriptions where status = 'active'),
    'subscriptions_past_due', (select count(*) from public.academy_subscriptions where status = 'past_due'),
    'mrr_cents', coalesce((
      select sum(case when s.billing_interval = 'year' then p.price_yearly_cents / 12 else p.price_monthly_cents end)
      from public.academy_subscriptions s join public.saas_plans p on p.id = s.plan_id
      where s.status in ('active', 'past_due')), 0),
    'students_total', (select count(*) from public.students where status in ('active', 'trial')),
    'users_total', (select count(*) from auth.users),
    'storage_bytes', coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects), 0),
    'checkins_30d', (select count(*) from public.attendances where checked_in_at > now() - interval '30 days')
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- SaaS plan catalogue (reference data, editable in /admin).
-- Prices are initial values for commercial validation — adjust before launch.
-- -----------------------------------------------------------------------------
insert into public.saas_plans (code, name, description, price_monthly_cents, price_yearly_cents, currency, features, limits, trial_days, sort_order)
values
  ('social', 'MATFLOW Social', 'Comunidade, perfis digitais, eventos e aniversários.',
   2900, 29000, 'EUR',
   array['students', 'community', 'events', 'birthdays', 'passport'],
   '{"max_students": 60, "max_units": 1, "max_displays": 0}', 14, 10),
  ('academy', 'MATFLOW Academy', 'Tudo do Social + turmas, presença, graduação, portal e relatórios.',
   5900, 59000, 'EUR',
   array['students', 'community', 'events', 'birthdays', 'passport', 'classes', 'attendance', 'graduation', 'portal', 'reports', 'finance'],
   '{"max_students": 250, "max_units": 1, "max_displays": 1}', 14, 20),
  ('pro', 'MATFLOW Pro', 'Tudo do Academy + Arena, Graduation Show, Heroes, automações e multiunidade.',
   9900, 99000, 'EUR',
   array['students', 'community', 'events', 'birthdays', 'passport', 'classes', 'attendance', 'graduation', 'portal', 'reports', 'finance',
         'arena', 'graduation_show', 'heroes', 'automations', 'multi_unit', 'advanced_reports'],
   '{"max_units": 10, "max_displays": 10, "heroes_credits": 100}', 14, 30)
on conflict (code) do nothing;

-- -----------------------------------------------------------------------------
-- Function privileges
-- Supabase grants EXECUTE on new functions to anon/authenticated by default.
-- Start from zero and grant explicitly.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

-- Needed by RLS policies / guards evaluated as the calling role.
grant execute on function
  public.try_uuid(text),
  public.is_service(),
  public.is_trusted_context(),
  public.is_platform_admin(),
  public.current_roles(uuid),
  public.is_member(uuid),
  public.has_role(uuid, public.app_role[]),
  public.is_staff(uuid),
  public.is_manager(uuid),
  public.shares_academy(uuid),
  public.is_guardian_of(uuid),
  public.can_view_student(uuid),
  public.can_act_for_student(uuid),
  public.can_read_post(uuid),
  public.student_in_academy(uuid, uuid),
  public.setting_bool(uuid, text, boolean)
to authenticated;
grant execute on function public.is_platform_admin(), public.try_uuid(text) to anon;

-- User-facing RPCs (each validates authorization internally).
grant execute on function
  public.academy_has_feature(uuid, text),
  public.academy_limit(uuid, text),
  public.create_academy(text, text, text, text, text, text),
  public.set_member_roles(uuid, public.app_role[], public.membership_status),
  public.create_invitation(uuid, text, public.app_role[], uuid),
  public.accept_invitation(text),
  public.generate_class_sessions(uuid, date, date),
  public.close_session(uuid, boolean),
  public.issue_checkin_token(text, uuid, boolean),
  public.checkin_with_token(text, uuid, uuid),
  public.checkin_from_app(uuid, uuid),
  public.student_stats(uuid),
  public.register_for_event(uuid, uuid),
  public.cancel_event_registration(uuid, uuid),
  public.academy_birthdays(uuid, integer),
  public.academy_recent_promotions(uuid, integer),
  public.arena_claim_pairing(text, uuid, text, uuid),
  public.arena_send_command(uuid, jsonb),
  public.admin_academies(),
  public.admin_set_academy_status(uuid, public.academy_status, text),
  public.admin_platform_metrics(),
  public.birthday_in_year(date, integer)
to authenticated;

grant execute on function public.get_invitation(text) to anon, authenticated;

-- Service role keeps everything (device endpoints, jobs, webhooks).
grant execute on all functions in schema public to service_role;
