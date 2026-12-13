-- ============================================================================
-- GeoRadar 3-Tier Role-Based Access & Field Operations System
-- PostgreSQL / Supabase Schema with Strict Multi-Tenant Row Level Security
-- Tables: companies, profiles, assigned_places, attendance_logs,
--         field_visits, support_tickets
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. COMPANIES (Provisioned & governed by Level 1: Super Admin)
-- ----------------------------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  manager_name text not null default '',
  manager_email text not null unique,
  phone text default '',
  status text not null default 'active'
    check (status in ('active', 'suspended', 'expired')),
  subscription_plan text not null default 'business',
  subscription_expires_at timestamptz default (now() + interval '30 days'),
  permissions jsonb not null default '{
    "max_reps": 5,
    "can_create_reps": true,
    "can_add_co_managers": false,
    "max_co_managers": 0,
    "can_extract_maps": true,
    "extract_quota": 5000,
    "can_export_excel": true,
    "can_use_field_tracking": true
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_companies_status on public.companies(status);

-- ----------------------------------------------------------------------------
-- 2. PROFILES (Linked to auth.users — 3 Tiers: super_admin, manager, rep)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  username text unique,
  phone text default '',
  role text not null default 'rep'
    check (role in ('super_admin', 'manager', 'rep')),
  status text not null default 'active'
    check (status in ('active', 'suspended')),
  permissions jsonb not null default '{
    "rep_can_search_map": false,
    "rep_require_gps_checkin": true,
    "rep_can_log_visits": true,
    "rep_can_add_places": true,
    "rep_can_upload_photos": true,
    "rep_can_export": false
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_company_role on public.profiles(company_id, role);

-- ----------------------------------------------------------------------------
-- 3. ASSIGNED PLACES (Extracted map leads/routes assigned by Manager to Rep)
-- ----------------------------------------------------------------------------
create table if not exists public.assigned_places (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_by uuid references public.profiles(id) on delete set null,
  place_name text not null,
  category text default '',
  address text default '',
  city text default '',
  phone text default '',
  lat double precision,
  lng double precision,
  status text not null default 'pending'
    check (status in ('pending', 'visited', 'skipped')),
  notes text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_assigned_places_company_rep
  on public.assigned_places(company_id, assigned_to, status);

-- ----------------------------------------------------------------------------
-- 4. ATTENDANCE LOGS (GPS Check-In / Check-Out captured by Field Reps)
-- ----------------------------------------------------------------------------
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  rep_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('check_in', 'check_out')),
  lat double precision,
  lng double precision,
  accuracy_meters numeric(10, 2),
  recorded_at timestamptz not null default now()
);

create index if not exists idx_attendance_company_rep_time
  on public.attendance_logs(company_id, rep_id, recorded_at desc);

-- ----------------------------------------------------------------------------
-- 5. FIELD VISITS (Logged by Field Reps with status, contact, notes & photo)
-- ----------------------------------------------------------------------------
create table if not exists public.field_visits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  rep_id uuid not null references public.profiles(id) on delete cascade,
  place_id uuid references public.assigned_places(id) on delete set null,
  place_name text not null,
  visit_status text not null default 'interested'
    check (visit_status in ('interested', 'order_placed', 'closed', 'followup_needed')),
  contact_name text default '',
  contact_phone text default '',
  notes text default '',
  photo_url text default '',
  lat double precision,
  lng double precision,
  accuracy_meters numeric(10, 2),
  visited_at timestamptz not null default now()
);

create index if not exists idx_field_visits_company_time
  on public.field_visits(company_id, visited_at desc);

-- ----------------------------------------------------------------------------
-- 6. SUPPORT TICKETS (Super Admin Customer Service & Subscription Support Log)
-- ----------------------------------------------------------------------------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  company_name text not null default '',
  subject text not null,
  message text default '',
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved')),
  owner_notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_status
  on public.support_tickets(status, created_at desc);

-- ----------------------------------------------------------------------------
-- 7. HELPER FUNCTIONS (SECURITY DEFINER to prevent recursive RLS evaluation)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$;

create or replace function public.current_user_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid() limit 1;
$$;

-- Enforce strict top-down hierarchy, co-manager blocks, max_reps quotas,
-- AND permission inheritance on INSERT/UPDATE into profiles
create or replace function public.enforce_company_rep_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_perms jsonb;
  v_status text;
  v_caller_role text;
  v_max_reps int;
  v_can_create_reps boolean;
  v_can_add_co_mgrs boolean;
  v_max_co_mgrs int;
  v_current_reps int;
  v_current_mgrs int;
begin
  v_caller_role := public.current_user_role();

  if new.company_id is not null and new.role in ('manager', 'rep') then
    select permissions, status into v_perms, v_status
    from public.companies
    where id = new.company_id;

    if v_status is distinct from 'active' and v_caller_role <> 'super_admin' then
      raise exception 'Company account is not active.';
    end if;

    -- 1) Block a manager from inserting another manager unless can_add_co_managers = true and within max_co_managers
    if tg_op = 'INSERT' and new.role = 'manager' and v_caller_role <> 'super_admin' then
      v_can_add_co_mgrs := coalesce((v_perms->>'can_add_co_managers')::boolean, false);
      if not v_can_add_co_mgrs then
        raise exception 'Managers are not permitted to add co-managers for this company.';
      end if;

      v_max_co_mgrs := greatest(0, coalesce((v_perms->>'max_co_managers')::int, 0));
      select count(*) into v_current_mgrs
      from public.profiles
      where company_id = new.company_id and role = 'manager';

      -- Primary owner counts as 1; additional co-managers cannot exceed max_co_managers
      if v_current_mgrs >= (1 + v_max_co_mgrs) then
        raise exception 'Maximum co-manager quota (%) reached for this company.', v_max_co_mgrs;
      end if;
    end if;

    -- 2) Enforce can_create_reps & max_reps quota on INSERT of rep
    if tg_op = 'INSERT' and new.role = 'rep' and v_caller_role <> 'super_admin' then
      v_can_create_reps := coalesce((v_perms->>'can_create_reps')::boolean, false);
      if not v_can_create_reps then
        raise exception 'Company manager does not have permission to create field reps.';
      end if;

      v_max_reps := greatest(0, coalesce((v_perms->>'max_reps')::int, 0));
      select count(*) into v_current_reps
      from public.profiles
      where company_id = new.company_id and role = 'rep';

      if v_current_reps >= v_max_reps then
        raise exception 'Maximum field representative quota (%) reached for this company.', v_max_reps;
      end if;
    end if;

    -- 3) Enforce strict permission inheritance for reps (cannot exceed company permissions)
    if new.role = 'rep' then
      new.permissions := coalesce(new.permissions, '{}'::jsonb);
      if not coalesce((v_perms->>'can_extract_maps')::boolean, false) then
        new.permissions := jsonb_set(new.permissions, '{rep_can_search_map}', 'false'::jsonb, true);
      end if;
      if not coalesce((v_perms->>'can_export_excel')::boolean, false) then
        new.permissions := jsonb_set(new.permissions, '{rep_can_export}', 'false'::jsonb, true);
      end if;
      if not coalesce((v_perms->>'can_use_field_tracking')::boolean, false) then
        new.permissions := jsonb_set(new.permissions, '{rep_require_gps_checkin}', 'false'::jsonb, true);
        new.permissions := jsonb_set(new.permissions, '{rep_can_log_visits}', 'false'::jsonb, true);
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_company_rep_quota on public.profiles;
create trigger trg_enforce_company_rep_quota
  before insert or update on public.profiles
  for each row execute function public.enforce_company_rep_quota();

-- ----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (Strict Multi-Tenant Isolation)
-- ----------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.assigned_places enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.field_visits enable row level security;
alter table public.support_tickets enable row level security;

-- COMPANIES policies
drop policy if exists "companies_super_admin_all" on public.companies;
create policy "companies_super_admin_all" on public.companies
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "companies_member_read_own" on public.companies;
create policy "companies_member_read_own" on public.companies
  for select using (id = public.current_user_company_id());

-- PROFILES policies
drop policy if exists "profiles_super_admin_all" on public.profiles;
create policy "profiles_super_admin_all" on public.profiles
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles
  for select using (id = auth.uid());

drop policy if exists "profiles_manager_company_read" on public.profiles;
create policy "profiles_manager_company_read" on public.profiles
  for select using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  );

drop policy if exists "profiles_manager_manage_reps" on public.profiles;
create policy "profiles_manager_manage_reps" on public.profiles
  for all using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
    and role = 'rep'
  )
  with check (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
    and role = 'rep'
  );

-- Strictly block managers from inserting another manager unless can_add_co_managers = 'true'
drop policy if exists "profiles_manager_add_co_manager" on public.profiles;
create policy "profiles_manager_add_co_manager" on public.profiles
  for insert with check (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
    and role = 'manager'
    and exists (
      select 1 from public.companies c
      where c.id = public.current_user_company_id()
        and c.status = 'active'
        and coalesce((c.permissions->>'can_add_co_managers')::boolean, false) = true
    )
  );

-- ASSIGNED_PLACES policies
drop policy if exists "places_super_admin_all" on public.assigned_places;
create policy "places_super_admin_all" on public.assigned_places
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "places_manager_company_all" on public.assigned_places;
create policy "places_manager_company_all" on public.assigned_places
  for all using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  )
  with check (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  );

drop policy if exists "places_rep_read_assigned" on public.assigned_places;
create policy "places_rep_read_assigned" on public.assigned_places
  for select using (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and assigned_to = auth.uid()
  );

drop policy if exists "places_rep_insert_if_allowed" on public.assigned_places;
create policy "places_rep_insert_if_allowed" on public.assigned_places
  for insert with check (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and assigned_to = auth.uid()
  );

drop policy if exists "places_rep_update_status" on public.assigned_places;
create policy "places_rep_update_status" on public.assigned_places
  for update using (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and assigned_to = auth.uid()
  );

-- ATTENDANCE_LOGS policies
drop policy if exists "attendance_super_admin_all" on public.attendance_logs;
create policy "attendance_super_admin_all" on public.attendance_logs
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "attendance_manager_company_read" on public.attendance_logs;
create policy "attendance_manager_company_read" on public.attendance_logs
  for select using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  );

drop policy if exists "attendance_rep_own_all" on public.attendance_logs;
create policy "attendance_rep_own_all" on public.attendance_logs
  for all using (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and rep_id = auth.uid()
  )
  with check (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and rep_id = auth.uid()
  );

-- FIELD_VISITS policies
drop policy if exists "visits_super_admin_all" on public.field_visits;
create policy "visits_super_admin_all" on public.field_visits
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "visits_manager_company_read" on public.field_visits;
create policy "visits_manager_company_read" on public.field_visits
  for select using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  );

drop policy if exists "visits_rep_own_all" on public.field_visits;
create policy "visits_rep_own_all" on public.field_visits
  for all using (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and rep_id = auth.uid()
  )
  with check (
    public.current_user_role() = 'rep'
    and company_id = public.current_user_company_id()
    and rep_id = auth.uid()
  );

-- SUPPORT_TICKETS policies
drop policy if exists "tickets_super_admin_all" on public.support_tickets;
create policy "tickets_super_admin_all" on public.support_tickets
  for all using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

drop policy if exists "tickets_manager_own_company" on public.support_tickets;
create policy "tickets_manager_own_company" on public.support_tickets
  for all using (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  )
  with check (
    public.current_user_role() = 'manager'
    and company_id = public.current_user_company_id()
  );
