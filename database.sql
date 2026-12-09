-- =====================================================================
-- JARIN Fitness Studio — complete database (fresh install) · v3
-- Run this whole file once in Supabase: SQL Editor -> New query -> Run.
-- Safe to re-run: it only creates what is missing and replaces rules.
--
-- Roles: owner (Owner/Admin), manager, trainer, receptionist, member, pending
-- Includes: members & IDs, payments (incl. registration fee), visits,
-- member history, owner approvals for member edits/exports, renewal
-- offers per member, staff with Employee IDs, attendance, leave-based
-- payroll, targets & incentives, expenses, income vs expense, offers,
-- website enquiries, invitations with access periods.
-- =====================================================================

create extension if not exists pgcrypto;

-- =========================== LOGINS ===================================
create table if not exists public.profiles (
  id                      uuid primary key references auth.users(id) on delete cascade,
  email                   text,
  full_name               text,
  role                    text not null default 'pending'
                          check (role in ('owner','manager','trainer','receptionist','member','pending')),
  portal                  text,                  -- 'staff' or 'member' (where they signed up)
  member_id               uuid,                  -- set for member logins
  access_until            date,                  -- null = no end date
  extension_requested_at  timestamptz,
  extension_note          text,
  owner_code              text unique,           -- JFS-O-0001 for the owner
  created_at              timestamptz not null default now()
);

-- Effective role: an expired access period behaves as 'expired'.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when access_until is not null and access_until < current_date then 'expired' else role end
    from public.profiles where id = auth.uid()), 'none')
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() in ('owner','manager','trainer','receptionist') $$;
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = 'owner' $$;
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() in ('owner','manager') $$;
create or replace function public.my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select member_id from public.profiles where id = auth.uid() and public.my_role() = 'member' $$;

-- New sign-ups: the very first account becomes the owner; everyone else waits for approval.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role, portal)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles where role = 'owner') then 'pending' else 'owner' end,
    case when new.raw_user_meta_data->>'portal' = 'member' then 'member' else 'staff' end
  ) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================== SETTINGS =================================
create table if not exists public.settings (
  id                          int primary key default 1 check (id = 1),
  gym_name                    text not null default 'JARIN Fitness Studio',
  currency                    text not null default '₹',
  member_prefix               text not null default 'JFS-M',
  employee_prefix             text not null default 'JFS-E',
  owner_prefix                text not null default 'JFS-O',
  registration_fee            numeric(12,2) not null default 500,
  paid_leaves_per_month       numeric(4,1) not null default 2,
  renewal_offer_window_days   int not null default 30,
  reminder                    text not null default 'Hi {name}, your {plan} membership at {gym} {when} on {date}. Renew at the front desk to keep training without a break!'
);
insert into public.settings (id) values (1) on conflict do nothing;

-- =========================== STAFF ====================================
create sequence if not exists public.employee_code_seq;
create table if not exists public.staff (
  id             uuid primary key default gen_random_uuid(),
  employee_code  text unique,
  name           text not null,
  role           text not null default 'Trainer',          -- job title shown on payslips
  phone          text,
  email          text,
  join_date      date,
  shift          text,
  weekly_off     text check (weekly_off is null or weekly_off in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  active         boolean not null default true,
  notes          text,
  profile_id     uuid unique references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create or replace function public.assign_employee_code() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  -- the owner has a separate profile and is never an employee
  if new.profile_id is not null and exists (select 1 from public.profiles where id = new.profile_id and role = 'owner') then
    if current_setting('jfs.restoring', true) = 'on' then new.profile_id := null;
    else raise exception 'OWNER_NOT_EMPLOYEE: the owner has a separate profile and cannot be linked to an employee record';
    end if;
  end if;
  if tg_op = 'INSERT' then
    if new.employee_code is null or trim(new.employee_code) = '' then
      select coalesce(nullif(trim(employee_prefix), ''), 'JFS-E') into p from public.settings where id = 1;
      new.employee_code := coalesce(p, 'JFS-E') || '-' || lpad(nextval('public.employee_code_seq')::text, 4, '0');
    end if;
  else
    new.employee_code := old.employee_code;
  end if;
  return new;
end $$;
drop trigger if exists staff_assign_code on public.staff;
create trigger staff_assign_code before insert or update on public.staff
  for each row execute function public.assign_employee_code();

create or replace function public.my_staff_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.staff where profile_id = auth.uid() and public.is_staff() limit 1 $$;

-- Salaries live apart from staff details so managers can see the team but not their pay.
create table if not exists public.staff_pay (
  staff_id        uuid primary key references public.staff(id) on delete cascade,
  monthly_salary  numeric(12,2) not null default 0,
  updated_at      timestamptz not null default now()
);

create table if not exists public.staff_attendance (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references public.staff(id) on delete cascade,
  work_date  date not null,
  clock_in   time,
  clock_out  time,
  status     text not null default 'present' check (status in ('present','half','leave')),
  note       text,
  created_at timestamptz not null default now(),
  unique (staff_id, work_date)
);

create table if not exists public.staff_targets (
  id                uuid primary key default gen_random_uuid(),
  staff_id          uuid not null references public.staff(id) on delete cascade,
  month             text not null check (month ~ '^\d{4}-\d{2}$'),
  new_members       int,
  renewals          int,
  revenue           numeric(12,2),
  incentive_amount  numeric(12,2),        -- paid when every target set for the month is met
  note              text,
  unique (staff_id, month)
);

-- Approved payslips (a snapshot of the calculation the owner approved)
create table if not exists public.payroll (
  id               uuid primary key default gen_random_uuid(),
  staff_id         uuid not null references public.staff(id) on delete cascade,
  month            text not null check (month ~ '^\d{4}-\d{2}$'),
  base_salary      numeric(12,2) not null default 0,
  working_days     numeric(5,1) not null default 0,
  present_days     numeric(5,1) not null default 0,
  absent_days      numeric(5,1) not null default 0,
  paid_leave_used  numeric(5,1) not null default 0,
  lop_days         numeric(5,1) not null default 0,
  lop_amount       numeric(12,2) not null default 0,
  incentive        numeric(12,2) not null default 0,
  adjustment       numeric(12,2) not null default 0,
  adjustment_note  text,
  net_pay          numeric(12,2) not null default 0,
  paid_on          date,
  mode             text,
  approved_by      uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (staff_id, month)
);

-- =========================== MEMBERS ==================================
create sequence if not exists public.member_code_seq;
create table if not exists public.members (
  id           uuid primary key default gen_random_uuid(),
  member_code  text unique,
  name         text not null,
  phone        text,
  email        text,
  height_cm    numeric(5,1),
  weight_kg    numeric(5,1),
  goal         text,
  source       text,
  referred_by  text,
  offer        text,
  plan         text not null default 'Monthly',
  fee          numeric(12,2) not null default 0,
  join_date    date not null default current_date,
  expiry_date  date,
  trainer_id   uuid references public.staff(id) on delete set null,
  brought_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  frozen       boolean not null default false,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_member_id_fkey') then
    alter table public.profiles add constraint profiles_member_id_fkey foreign key (member_id) references public.members(id) on delete set null;
  end if;
end $$;
create unique index if not exists profiles_member_id_key on public.profiles (member_id) where member_id is not null;

create or replace function public.assign_member_code() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if tg_op = 'INSERT' then
    if current_setting('jfs.restoring', true) = 'on' then return new; end if;
    -- only the owner may credit a registration to someone else
    if auth.uid() is not null and not public.is_owner() then new.brought_by := auth.uid(); end if;
    if new.member_code is null or trim(new.member_code) = '' then
      select coalesce(nullif(trim(member_prefix), ''), 'JFS-M') into p from public.settings where id = 1;
      new.member_code := coalesce(p, 'JFS-M') || '-' || lpad(nextval('public.member_code_seq')::text, 4, '0');
    end if;
  else
    new.member_code := old.member_code;
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists members_assign_code on public.members;
create trigger members_assign_code before insert or update on public.members
  for each row execute function public.assign_member_code();

-- Personal details can only change with the owner's approval.
create or replace function public.protect_member_details() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() then return new; end if;
  if (new.name, new.phone, new.email, new.height_cm, new.goal, new.source, new.referred_by, new.join_date, new.notes, new.brought_by)
     is distinct from
     (old.name, old.phone, old.email, old.height_cm, old.goal, old.source, old.referred_by, old.join_date, old.notes, old.brought_by) then
    if current_setting('jfs.restoring', true) = 'on' then return new; end if;
    raise exception 'OWNER_APPROVAL_REQUIRED: member personal details can only be changed with the owner''s approval';
  end if;
  return new;
end $$;
drop trigger if exists members_protect on public.members;
create trigger members_protect before update on public.members
  for each row execute function public.protect_member_details();

create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  member_id       uuid not null references public.members(id) on delete cascade,
  paid_on         date not null default current_date,
  amount          numeric(12,2) not null default 0,
  type            text not null check (type in ('registration','new','renewal')),
  plan            text,
  offer           text,
  member_offer_id uuid,
  mode            text,
  invoice_no      text,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now()
);
create index if not exists payments_paid_on_idx on public.payments (paid_on);
create or replace function public.stamp_payment_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('jfs.restoring', true) = 'on' then return new; end if;
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists payments_author on public.payments;
create trigger payments_author before insert on public.payments
  for each row execute function public.stamp_payment_author();
create index if not exists payments_member_idx on public.payments (member_id);

create table if not exists public.attendance (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members(id) on delete cascade,
  visit_date  date not null default current_date,
  visit_time  time not null default localtime,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists attendance_date_idx on public.attendance (visit_date);

create table if not exists public.member_history (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members(id) on delete cascade,
  changed_at       timestamptz not null default now(),
  changed_by       uuid,
  changed_by_name  text,
  event            text not null check (event in ('created','updated')),
  changes          jsonb not null default '{}'::jsonb
);
create index if not exists member_history_member_idx on public.member_history (member_id, changed_at);

create or replace function public.log_member_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tracked text[] := array['name','phone','email','height_cm','weight_kg','goal','source','referred_by','offer',
                          'plan','fee','join_date','expiry_date','trainer_id','frozen','notes'];
  k text; o jsonb; n jsonb; diff jsonb := '{}'::jsonb; who text;
begin
  if current_setting('jfs.restoring', true) = 'on' then return null; end if;
  select full_name into who from public.profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    foreach k in array tracked loop
      n := to_jsonb(new) -> k;
      if n is not null and n <> 'null'::jsonb and n <> '""'::jsonb then diff := diff || jsonb_build_object(k, jsonb_build_array(null, n)); end if;
    end loop;
    insert into public.member_history (member_id, changed_by, changed_by_name, event, changes) values (new.id, auth.uid(), who, 'created', diff);
  else
    foreach k in array tracked loop
      o := to_jsonb(old) -> k; n := to_jsonb(new) -> k;
      if o is distinct from n then diff := diff || jsonb_build_object(k, jsonb_build_array(o, n)); end if;
    end loop;
    if diff <> '{}'::jsonb then
      insert into public.member_history (member_id, changed_by, changed_by_name, event, changes) values (new.id, auth.uid(), who, 'updated', diff);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists members_log_change on public.members;
create trigger members_log_change after insert or update on public.members
  for each row execute function public.log_member_change();

-- Personal renewal offers for members close to their renewal date
create table if not exists public.member_offers (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members(id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 120),
  details          text,
  valid_until      date,
  status           text not null default 'active' check (status in ('active','used','withdrawn')),
  created_by       uuid default auth.uid(),
  created_by_name  text,
  created_at       timestamptz not null default now()
);
create or replace function public.stamp_offer_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('jfs.restoring', true) = 'on' then return new; end if;
  new.created_by := auth.uid();
  select full_name into new.created_by_name from public.profiles where id = auth.uid();
  return new;
end $$;
drop trigger if exists member_offers_author on public.member_offers;
create trigger member_offers_author before insert on public.member_offers
  for each row execute function public.stamp_offer_author();

-- =========================== OWNER APPROVALS ==========================
create table if not exists public.change_requests (
  id                 uuid primary key default gen_random_uuid(),
  kind               text not null check (kind in ('edit_member','export_members')),
  member_id          uuid references public.members(id) on delete cascade,
  payload            jsonb not null default '{}'::jsonb,
  reason             text,
  requested_by       uuid default auth.uid(),
  requested_by_name  text,
  status             text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by         uuid,
  decided_at         timestamptz,
  decision_note      text,
  used_at            timestamptz,
  created_at         timestamptz not null default now()
);
create or replace function public.stamp_request_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.requested_by := auth.uid();
  select full_name into new.requested_by_name from public.profiles where id = auth.uid();
  new.status := 'pending'; new.decided_by := null; new.decided_at := null; new.used_at := null;
  return new;
end $$;
drop trigger if exists change_requests_author on public.change_requests;
create trigger change_requests_author before insert on public.change_requests
  for each row execute function public.stamp_request_author();

create or replace function public.decide_change_request(p_id uuid, p_approve boolean, p_note text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r record; j jsonb;
begin
  if not public.is_owner() then return json_build_object('ok', false, 'reason', 'not_owner'); end if;
  select * into r from public.change_requests where id = p_id for update;
  if not found or r.status <> 'pending' then return json_build_object('ok', false, 'reason', 'not_pending'); end if;
  if p_approve and r.kind = 'edit_member' then
    j := r.payload;
    update public.members m set
      name        = case when j ? 'name'        then j->>'name'                    else m.name end,
      phone       = case when j ? 'phone'       then j->>'phone'                   else m.phone end,
      email       = case when j ? 'email'       then j->>'email'                   else m.email end,
      height_cm   = case when j ? 'height_cm'   then (j->>'height_cm')::numeric    else m.height_cm end,
      goal        = case when j ? 'goal'        then j->>'goal'                    else m.goal end,
      source      = case when j ? 'source'      then j->>'source'                  else m.source end,
      referred_by = case when j ? 'referred_by' then j->>'referred_by'             else m.referred_by end,
      join_date   = case when j ? 'join_date'   then (j->>'join_date')::date       else m.join_date end,
      notes       = case when j ? 'notes'       then j->>'notes'                   else m.notes end,
      brought_by  = case when j ? 'brought_by'  then (j->>'brought_by')::uuid      else m.brought_by end
    where m.id = r.member_id;
  end if;
  update public.change_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), decision_note = p_note
   where id = p_id;
  return json_build_object('ok', true);
end $$;

-- A one-time download after the owner approves an export request (valid 48 hours).
create or replace function public.use_export_approval(p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.change_requests where id = p_id for update;
  if not found or r.kind <> 'export_members' or r.requested_by <> auth.uid() or r.status <> 'approved'
     or r.used_at is not null or r.decided_at < now() - interval '48 hours' or not public.is_staff() then
    return json_build_object('ok', false);
  end if;
  update public.change_requests set used_at = now() where id = p_id;
  return json_build_object('ok', true);
end $$;

-- =========================== INVITATIONS & ACCESS =====================
create table if not exists public.invitations (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  full_name     text,
  role          text not null check (role in ('owner','manager','trainer','receptionist','member')),
  staff_id      uuid references public.staff(id) on delete set null,
  member_id     uuid references public.members(id) on delete cascade,
  access_until  date,
  status        text not null default 'pending' check (status in ('pending','accepted','cancelled')),
  invited_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz
);
create index if not exists invitations_email_idx on public.invitations (lower(email));

-- Called after sign-in: applies a pending invitation for this (confirmed) email.
create or replace function public.claim_invitation() returns json
language plpgsql security definer set search_path = public as $$
declare u record; inv record;
begin
  select email, email_confirmed_at into u from auth.users where id = auth.uid();
  if not found then return json_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  if u.email_confirmed_at is null then return json_build_object('ok', false, 'reason', 'email_not_confirmed'); end if;
  select * into inv from public.invitations where lower(email) = lower(u.email) and status = 'pending' order by created_at desc limit 1;
  if not found then return json_build_object('ok', false, 'reason', 'no_invitation'); end if;
  if inv.role = 'member' and exists (select 1 from public.profiles where member_id = inv.member_id and id <> auth.uid()) then
    return json_build_object('ok', false, 'reason', 'already_linked');
  end if;
  if public.my_role() = 'owner' then
    update public.invitations set status = 'accepted', accepted_at = now() where id = inv.id;
    return json_build_object('ok', true, 'role', 'owner', 'note', 'owner_kept');
  end if;
  update public.profiles set
    role = inv.role,
    access_until = inv.access_until,
    portal = case when inv.role = 'member' then 'member' else 'staff' end,
    member_id = case when inv.role = 'member' then inv.member_id else null end,
    full_name = coalesce(nullif(full_name, ''), inv.full_name),
    extension_requested_at = null
  where id = auth.uid();
  if inv.staff_id is not null and inv.role <> 'owner' then
    update public.staff set profile_id = null where profile_id = auth.uid() and id <> inv.staff_id;
    update public.staff set profile_id = auth.uid() where id = inv.staff_id;
  end if;
  update public.invitations set status = 'accepted', accepted_at = now() where id = inv.id;
  return json_build_object('ok', true, 'role', inv.role);
end $$;

-- A member who signed up themselves links with their Membership ID (emails must match).
create or replace function public.link_my_membership(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare u record; m record; r text;
begin
  select email, email_confirmed_at into u from auth.users where id = auth.uid();
  if not found then return json_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  select role into r from public.profiles where id = auth.uid();
  if r in ('owner','manager','trainer','receptionist') then return json_build_object('ok', false, 'reason', 'staff_account'); end if;
  if u.email_confirmed_at is null then return json_build_object('ok', false, 'reason', 'email_not_confirmed'); end if;
  select id, email into m from public.members where upper(member_code) = upper(trim(p_code));
  if not found or lower(coalesce(m.email, '')) <> lower(u.email) then return json_build_object('ok', false, 'reason', 'no_match'); end if;
  if exists (select 1 from public.profiles where member_id = m.id and id <> auth.uid()) then
    return json_build_object('ok', false, 'reason', 'already_linked');
  end if;
  update public.profiles set role = 'member', member_id = m.id, portal = 'member' where id = auth.uid();
  return json_build_object('ok', true);
end $$;

-- Someone whose access period has ended asks the owner for more time.
create or replace function public.request_access_extension(p_note text default null) returns json
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set extension_requested_at = now(), extension_note = left(p_note, 300) where id = auth.uid();
  return json_build_object('ok', true);
end $$;

revoke all on function public.claim_invitation() from public, anon;
revoke all on function public.link_my_membership(text) from public, anon;
revoke all on function public.request_access_extension(text) from public, anon;
revoke all on function public.decide_change_request(uuid, boolean, text) from public, anon;
revoke all on function public.use_export_approval(uuid) from public, anon;
grant execute on function public.claim_invitation() to authenticated;
grant execute on function public.link_my_membership(text) to authenticated;
grant execute on function public.request_access_extension(text) to authenticated;
grant execute on function public.decide_change_request(uuid, boolean, text) to authenticated;
grant execute on function public.use_export_approval(uuid) to authenticated;

-- =========================== OPERATIONS ===============================
create table if not exists public.targets (
  month        text primary key check (month ~ '^\d{4}-\d{2}$'),
  revenue      numeric(12,2),
  new_members  int,
  renewals     int,
  checkins     int
);

create table if not exists public.equipment (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  category       text,
  brand          text,
  purchase_date  date,
  vendor         text,
  last_service   date,
  interval_days  int not null default 90,
  status         text not null default 'Working' check (status in ('Working','Under repair','Out of order')),
  notes          text,
  created_at     timestamptz not null default now()
);
create table if not exists public.service_logs (
  id            uuid primary key default gen_random_uuid(),
  equipment_id  uuid not null references public.equipment(id) on delete cascade,
  serviced_on   date not null default current_date,
  cost          numeric(12,2) not null default 0,
  technician    text,
  work          text not null,
  created_at    timestamptz not null default now()
);

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  spent_on     date not null default current_date,
  category     text not null,
  description  text,
  vendor       text,
  amount       numeric(12,2) not null check (amount >= 0),
  mode         text,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists expenses_spent_on_idx on public.expenses (spent_on);

create table if not exists public.offers (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  details      text,
  tag          text,
  audience     text not null default 'both' check (audience in ('public','members','both')),
  valid_until  date,
  active       boolean not null default true,
  kind         text not null default 'seasonal' check (kind in ('seasonal','student','special','referral')),
  starts_on    date,
  price_rows   jsonb not null default '[]'::jsonb,   -- [{label, was, now}]
  highlight    text,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists public.enquiries (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 100),
  phone           text not null check (char_length(phone) between 6 and 30),
  email           text check (email is null or char_length(email) <= 200),
  interest        text check (interest is null or char_length(interest) <= 100),
  preferred_time  text check (preferred_time is null or char_length(preferred_time) <= 100),
  message         text check (message is null or char_length(message) <= 1000),
  status          text not null default 'New' check (status in ('New','Contacted','Trial booked','Joined','Not interested')),
  notes           text,
  source          text not null default 'Website form' check (source in ('Website form','Chatbot','Walk-in','Phone','WhatsApp','Other')),
  transcript      text check (transcript is null or char_length(transcript) <= 12000),
  created_at      timestamptz not null default now()
);
create index if not exists enquiries_created_idx on public.enquiries (created_at desc);

-- =========================== BACKUP RESTORE ===========================
-- Owner-only. Loads a backup (JSON built from the Excel backup file). Rows whose id already
-- exists are skipped, so uploading the same backup twice is harmless. Links to logins that
-- don't exist in this database are cleared (people are invited again).
create or replace function public.restore_backup(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  t text; n int; cols text; counts jsonb := '{}'::jsonb;
  tables text[] := array['staff','staff_pay','staff_attendance','staff_targets','payroll','members','workout_plans','payments','attendance','workout_logs',
                         'member_history','member_offers','targets','equipment','equipment_costs','service_logs','service_costs','expenses','offers','enquiries','site_content','build_settings','build_expenses'];
begin
  if not public.is_owner() then return json_build_object('ok', false, 'reason', 'not_owner'); end if;
  perform set_config('jfs.restoring', 'on', true);
  if jsonb_typeof(p->'settings') = 'array' and jsonb_array_length(p->'settings') > 0 then
    update public.settings s set
      gym_name = coalesce(x.gym_name, s.gym_name), currency = coalesce(x.currency, s.currency),
      member_prefix = coalesce(x.member_prefix, s.member_prefix), employee_prefix = coalesce(x.employee_prefix, s.employee_prefix),
      registration_fee = coalesce(x.registration_fee, s.registration_fee), paid_leaves_per_month = coalesce(x.paid_leaves_per_month, s.paid_leaves_per_month),
      renewal_offer_window_days = coalesce(x.renewal_offer_window_days, s.renewal_offer_window_days), reminder = coalesce(x.reminder, s.reminder)
    from jsonb_populate_recordset(null::public.settings, p->'settings') x where s.id = 1;
  end if;
  foreach t in array tables loop
    if jsonb_typeof(p->t) <> 'array' then continue; end if;
    execute format('create temp table _r on commit drop as select * from jsonb_populate_recordset(null::public.%I, $1)', t) using p->t;
    if t = 'staff' then update _r set profile_id = null where profile_id is not null and not exists (select 1 from public.profiles x where x.id = _r.profile_id); end if;
    if t = 'members' then
      update _r set brought_by = null where brought_by is not null and not exists (select 1 from public.profiles x where x.id = _r.brought_by);
      update _r set trainer_id = null where trainer_id is not null and not exists (select 1 from public.staff x where x.id = _r.trainer_id);
    end if;
    if t = 'workout_plans' then
      update _r set author_id = null where author_id is not null and not exists (select 1 from public.profiles x where x.id = _r.author_id);
      update _r set approved_by = null where approved_by is not null and not exists (select 1 from public.profiles x where x.id = _r.approved_by);
    end if;
    if t = 'payments' then
      update _r set workout_plan_id = null where workout_plan_id is not null and not exists (select 1 from public.workout_plans x where x.id = _r.workout_plan_id);
    end if;
    if t = 'service_logs' then update _r set logged_by = null where logged_by is not null and not exists (select 1 from public.profiles x where x.id = _r.logged_by); end if;
    if t = 'service_costs' then delete from _r where not exists (select 1 from public.service_logs x where x.id = _r.log_id); end if;
    if t = 'equipment_costs' then delete from _r where not exists (select 1 from public.equipment x where x.id = _r.equipment_id); end if;
    if t = 'workout_logs' then
      delete from _r where not exists (select 1 from public.workout_plans x where x.id = _r.plan_id) or not exists (select 1 from public.members x where x.id = _r.member_id);
    end if;
    -- columns missing from older backups get their default value
    select string_agg(case when c.column_default is not null then format('coalesce(%I, %s)', c.column_name, c.column_default) else quote_ident(c.column_name) end, ', ' order by c.ordinal_position)
      into cols from information_schema.columns c where c.table_schema = 'public' and c.table_name = t;
    if t in ('site_content','build_settings') then
      execute format('insert into public.%I select %s from _r on conflict (key) do update set value = excluded.value', t, cols);
    else
      execute format('insert into public.%I select %s from _r on conflict do nothing', t, cols);
    end if;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object(t, n);
    drop table _r;
  end loop;
  perform setval('public.member_code_seq', greatest(1, coalesce((select max(nullif(regexp_replace(member_code, '\D', '', 'g'), '')::bigint) from public.members), 0)), true)
    where exists (select 1 from public.members);
  perform setval('public.employee_code_seq', greatest(1, coalesce((select max(nullif(regexp_replace(employee_code, '^.*?(\d+)$', '\1'), '')::bigint) from public.staff), 0)), true)
    where exists (select 1 from public.staff);
  perform set_config('jfs.restoring', 'off', true);
  return json_build_object('ok', true, 'inserted', counts);
end $$;
revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

-- =========================== ACCESS RULES =============================
alter table public.profiles          enable row level security;
alter table public.settings          enable row level security;
alter table public.staff             enable row level security;
alter table public.staff_pay         enable row level security;
alter table public.staff_attendance  enable row level security;
alter table public.staff_targets     enable row level security;
alter table public.payroll           enable row level security;
alter table public.members           enable row level security;
alter table public.payments          enable row level security;
alter table public.attendance        enable row level security;
alter table public.member_history    enable row level security;
alter table public.member_offers     enable row level security;
alter table public.change_requests   enable row level security;
alter table public.invitations       enable row level security;
alter table public.targets           enable row level security;
alter table public.equipment         enable row level security;
alter table public.service_logs      enable row level security;
alter table public.expenses          enable row level security;
alter table public.offers            enable row level security;
alter table public.enquiries         enable row level security;

-- helper to (re)create a policy
create or replace function public._jfs_pol(t text, n text, body text) returns void language plpgsql as $$
begin
  execute format('drop policy if exists %I on public.%I', n, t);
  execute format('create policy %I on public.%I %s', n, t, body);
end $$;

-- profiles: own row; the owner sees and manages everyone
select public._jfs_pol('profiles', 'profiles_select', 'for select using (id = (select auth.uid()) or public.is_owner())');
select public._jfs_pol('profiles', 'profiles_owner_update', 'for update using (public.is_owner()) with check (public.is_owner())');
select public._jfs_pol('profiles', 'profiles_owner_delete', 'for delete using (public.is_owner() and id <> (select auth.uid()))');

-- settings: staff and members read; owner changes
select public._jfs_pol('settings', 'settings_read', 'for select using (public.is_staff() or public.my_member_id() is not null)');
select public._jfs_pol('settings', 'settings_write', 'for update using (public.is_owner()) with check (public.is_owner())');

-- staff records: whole team can see names/roles; only the owner edits
select public._jfs_pol('staff', 'staff_read', 'for select using (public.is_staff())');
select public._jfs_pol('staff', 'staff_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
-- salaries: owner, and each employee their own
select public._jfs_pol('staff_pay', 'staff_pay_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
select public._jfs_pol('staff_pay', 'staff_pay_self', 'for select using (staff_id = public.my_staff_id())');
-- staff attendance: owner/manager manage; employees clock in/out for themselves (yesterday..tomorrow only)
select public._jfs_pol('staff_attendance', 'satt_manage', 'for all using (public.is_manager()) with check (public.is_manager())');
select public._jfs_pol('staff_attendance', 'satt_self_read', 'for select using (staff_id = public.my_staff_id())');
select public._jfs_pol('staff_attendance', 'satt_self_insert', $p$for insert with check (staff_id = public.my_staff_id() and status = 'present' and work_date between current_date - 1 and current_date + 1)$p$);
select public._jfs_pol('staff_attendance', 'satt_self_update', $p$for update using (staff_id = public.my_staff_id() and work_date between current_date - 1 and current_date + 1) with check (staff_id = public.my_staff_id() and status = 'present' and work_date between current_date - 1 and current_date + 1)$p$);
-- targets & incentives: owner sets; managers see the team's; employees see their own
select public._jfs_pol('staff_targets', 'stg_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
select public._jfs_pol('staff_targets', 'stg_read', 'for select using (public.is_manager() or staff_id = public.my_staff_id())');
-- payroll: owner; employees see their own payslips
select public._jfs_pol('payroll', 'payroll_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
select public._jfs_pol('payroll', 'payroll_self', 'for select using (staff_id = public.my_staff_id())');

-- members: staff read/add/update (personal fields guarded by trigger); only owner deletes; members see themselves
select public._jfs_pol('members', 'members_read', 'for select using (public.is_staff() or id = public.my_member_id())');
select public._jfs_pol('members', 'members_insert', 'for insert with check (public.is_staff())');
select public._jfs_pol('members', 'members_update', 'for update using (public.is_staff()) with check (public.is_staff())');
select public._jfs_pol('members', 'members_delete', 'for delete using (public.is_owner())');
-- payments: staff record; only owner corrects or deletes
select public._jfs_pol('payments', 'payments_read', 'for select using (public.is_staff() or member_id = public.my_member_id())');
select public._jfs_pol('payments', 'payments_insert', 'for insert with check (public.is_staff())');
select public._jfs_pol('payments', 'payments_owner_update', 'for update using (public.is_owner()) with check (public.is_owner())');
select public._jfs_pol('payments', 'payments_owner_delete', 'for delete using (public.is_owner())');
-- member visits
select public._jfs_pol('attendance', 'attendance_read', 'for select using (public.is_staff() or member_id = public.my_member_id())');
select public._jfs_pol('attendance', 'attendance_insert', 'for insert with check (public.is_staff())');
select public._jfs_pol('attendance', 'attendance_delete', 'for delete using (public.is_staff())');
-- history: read only
select public._jfs_pol('member_history', 'history_read', 'for select using (public.is_staff() or member_id = public.my_member_id())');
-- renewal offers: owner/manager/trainer add them only inside the renewal window; staff can mark used/withdrawn
select public._jfs_pol('member_offers', 'moffer_read', 'for select using (public.is_staff() or member_id = public.my_member_id())');
select public._jfs_pol('member_offers', 'moffer_insert', $p$for insert with check (
  public.my_role() in ('owner','manager','trainer') and status = 'active'
  and exists (select 1 from public.members m, public.settings s where m.id = member_id and s.id = 1
              and m.expiry_date is not null and m.expiry_date <= current_date + s.renewal_offer_window_days))$p$);
select public._jfs_pol('member_offers', 'moffer_update', 'for update using (public.is_staff()) with check (public.is_staff())');
select public._jfs_pol('member_offers', 'moffer_delete', 'for delete using (public.is_owner())');
-- approvals: any staff may ask; the owner sees all and decides (through decide_change_request)
select public._jfs_pol('change_requests', 'cr_insert', $p$for insert with check (public.is_staff() and status = 'pending')$p$);
select public._jfs_pol('change_requests', 'cr_read', 'for select using (public.is_owner() or requested_by = (select auth.uid()))');
select public._jfs_pol('change_requests', 'cr_owner_delete', 'for delete using (public.is_owner())');
-- invitations: owner only
select public._jfs_pol('invitations', 'inv_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
-- gym targets
select public._jfs_pol('targets', 'targets_read', 'for select using (public.is_staff())');
select public._jfs_pol('targets', 'targets_write', 'for all using (public.is_manager()) with check (public.is_manager())');
-- equipment
select public._jfs_pol('equipment', 'equipment_read', 'for select using (public.is_staff())');
select public._jfs_pol('equipment', 'equipment_insert', 'for insert with check (public.is_staff())');
select public._jfs_pol('equipment', 'equipment_update', 'for update using (public.is_staff()) with check (public.is_staff())');
select public._jfs_pol('equipment', 'equipment_delete', 'for delete using (public.is_manager())');
select public._jfs_pol('service_logs', 'slogs_read', 'for select using (public.is_staff())');
select public._jfs_pol('service_logs', 'slogs_insert', 'for insert with check (public.is_staff())');
select public._jfs_pol('service_logs', 'slogs_delete', 'for delete using (public.is_manager())');
-- expenses: owner only
select public._jfs_pol('expenses', 'expenses_owner', 'for all using (public.is_owner()) with check (public.is_owner())');
-- public offers
select public._jfs_pol('offers', 'offers_public_read', $p$for select to anon, authenticated using (active and audience in ('public','both') and (valid_until is null or valid_until >= current_date))$p$);
select public._jfs_pol('offers', 'offers_member_read', $p$for select using (public.my_member_id() is not null and active and audience in ('members','both') and (valid_until is null or valid_until >= current_date))$p$);
select public._jfs_pol('offers', 'offers_staff_read', 'for select using (public.is_staff())');
select public._jfs_pol('offers', 'offers_manage', 'for all using (public.is_manager()) with check (public.is_manager())');
-- website enquiries: anyone can send; staff read/update; managers delete
select public._jfs_pol('enquiries', 'enq_public_insert', $p$for insert to anon, authenticated with check (status = 'New' and notes is null and source in ('Website form','Chatbot'))$p$);
select public._jfs_pol('enquiries', 'enq_staff_read', 'for select using (public.is_staff())');
select public._jfs_pol('enquiries', 'enq_staff_update', 'for update using (public.is_staff()) with check (public.is_staff())');
select public._jfs_pol('enquiries', 'enq_manager_delete', 'for delete using (public.is_manager())');

drop function if exists public._jfs_pol(text, text, text);

-- =========================== INDEXES ON LINKS ===========================
-- Speeds up lookups and deletes that follow a link from one table to another.
create index if not exists attendance_member_idx on public.attendance (member_id);
create index if not exists change_requests_member_idx on public.change_requests (member_id);
create index if not exists invitations_member_idx on public.invitations (member_id);
create index if not exists invitations_staff_idx on public.invitations (staff_id);
create index if not exists member_offers_member_idx on public.member_offers (member_id);
create index if not exists members_brought_by_idx on public.members (brought_by);
create index if not exists members_trainer_idx on public.members (trainer_id);
create index if not exists service_logs_equipment_idx on public.service_logs (equipment_id);

-- =========================== LIVE UPDATES =============================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['members','payments','attendance','member_history','member_offers','change_requests','staff','staff_pay',
                             'staff_attendance','staff_targets','payroll','targets','equipment','service_logs','expenses','offers','enquiries','settings','invitations','profiles'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Trigger functions run automatically; nobody needs to call them through the API.
do $$ declare f text; begin
  foreach f in array array['assign_employee_code()','assign_member_code()','handle_new_user()','log_member_change()','protect_member_details()','stamp_offer_author()','stamp_payment_author()','stamp_request_author()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
-- =========================== UPDATE STAMPS ===========================
-- Stamps updated_at (and updated_by) on editable website tables.
-- The old "workout mixes" theme tables were removed in December 2026; the drops keep
-- re-runs of this file in step with the live database.
drop table if exists public.site_theme_config;
drop table if exists public.site_themes;
create or replace function public.stamp_theme() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
-- =========================== WEBSITE CONTENT ===========================
-- Website content the owner and manager can edit from the Employee Dashboard → Website content.
create table if not exists public.site_content (
  key        text primary key check (key in ('facts','fees','plans','benefits','services','terms','hours','logo_reel','photo_reel')),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.site_content enable row level security;
drop policy if exists content_public_read on public.site_content;
create policy content_public_read on public.site_content for select to anon, authenticated using (true);
drop policy if exists content_manager_write on public.site_content;
create policy content_manager_write on public.site_content for all to authenticated using (public.is_manager()) with check (public.is_manager());
grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;
drop trigger if exists stamp_site_content on public.site_content;
create trigger stamp_site_content before insert or update on public.site_content for each row execute function public.stamp_theme();

insert into public.site_content (key, value) values
('facts', '[{"value":"3,000 sq ft","label":"Fully air-conditioned training floor"},{"value":"6 AM – 10:30 PM","label":"Open every day, 16.5 hours"},{"value":"Cult International","label":"Endurance equipment partner"},{"value":"3 trainers","label":"On the floor, including a female trainer"}]'),
('fees', '{"registration":500,"ptMonthly":6000,"trialPass":300,"locker":300,"gstNote":"Prices in Indian Rupees, exclusive of GST as applicable.","banner":"Grand opening · December 2026"}'),
('plans', '[{"id":"monthly","name":"Monthly","price":2000,"months":1,"cult":false,"popular":false,"enabled":true},{"id":"quarterly","name":"Quarterly","price":6000,"months":3,"cult":false,"popular":false,"enabled":true},{"id":"half-yearly","name":"Half-yearly","price":12000,"months":6,"cult":false,"popular":false,"enabled":true},{"id":"annual","name":"Annual","price":24000,"months":12,"cult":true,"popular":true,"enabled":true}]'),
('benefits', '[{"text":"Floor guidance from our trainers","who":"all"},{"text":"Locker room and changing rooms","who":"all"},{"text":"Clean bathrooms","who":"all"},{"text":"Refreshment stall","who":"all"},{"text":"Bodybuilding gallery and magazines","who":"all"},{"text":"Cult app access","who":"annual"}]'),
('services', '[{"title":"Diet & supplements","note":"Plans built around your goal and routine.","items":[["First consultation",1000],["Monthly diet plan + follow-ups",1500],["Supplement guidance",500]]},{"title":"Physiotherapy","note":"Injury recovery and mobility care.","items":[["Assessment",800],["Single session",700],["6-session pack",3900]]},{"title":"Workout stall","note":"Items subject to availability.","items":[["Protein shake",180],["Gym towel",250],["Shaker bottle",350],["Resistance band",400],["Lifting gloves",500],["Jarin branded tee",600]]}]'),
('terms', '["Memberships are personal and non-transferable; fees are paid in advance.","Offers cannot be combined. Special packages are approved by the studio manager."]'),
('hours', '{"open":"06:00","close":"22:30","closed":[],"note":""}'),
('logo_reel', '{"enabled":true,"dashboard":true,"videos":[{"id":"ember-aura","name":"Ember Aura","enabled":true},{"id":"iron-lock","name":"Iron Lock","enabled":true},{"id":"rep-pulse","name":"Rep Pulse","enabled":true}]}')
on conflict (key) do nothing;

do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['site_content'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
-- =========================== IDS, OWNER PROFILE, RECOVERY PIN, INVOICES ===========================
-- IDs: members JFS-M-0001, employees JFS-E-0001, owner JFS-O-0001 (prefixes in Gym settings).
create sequence if not exists public.owner_code_seq;

-- Owner profile: own ID, access never ends, never linked to an employee record.
create or replace function public.owner_profile_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if new.role = 'owner' then
    new.access_until := null;
    new.extension_requested_at := null;
    new.portal := 'staff';
    new.member_id := null;
    if new.owner_code is null then
      select coalesce(nullif(trim(owner_prefix), ''), 'JFS-O') into p from public.settings where id = 1;
      new.owner_code := coalesce(p, 'JFS-O') || '-' || lpad(nextval('public.owner_code_seq')::text, 4, '0');
    end if;
    update public.staff set profile_id = null where profile_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.owner_profile_rules() from public, anon, authenticated;
drop trigger if exists profiles_owner_rules on public.profiles;
create trigger profiles_owner_rules before insert or update on public.profiles for each row execute function public.owner_profile_rules();

-- Invitations no longer link an owner to an employee record.

-- Website sign-ups get their Membership ID automatically: link by email, or create one.
create or replace function public.ensure_my_membership() returns json
language plpgsql security definer set search_path = public as $$
declare u record; pr record; mid uuid; mcode text; p text; nm text;
begin
  select id, email, email_confirmed_at, raw_user_meta_data into u from auth.users where id = auth.uid();
  if not found then return json_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  select * into pr from public.profiles where id = u.id;
  if pr.role in ('owner','manager','trainer','receptionist') then return json_build_object('ok', false, 'reason', 'staff_account'); end if;
  if pr.role = 'member' and pr.member_id is not null then
    return json_build_object('ok', true, 'created', false, 'code', (select member_code from public.members where id = pr.member_id));
  end if;
  if coalesce(pr.portal, 'member') <> 'member' then return json_build_object('ok', false, 'reason', 'staff_signup'); end if;
  if u.email_confirmed_at is null then return json_build_object('ok', false, 'reason', 'email_not_confirmed'); end if;
  -- a membership the gym already made with this email, not yet linked to another login
  select mm.id, mm.member_code into mid, mcode from public.members mm
   where lower(coalesce(mm.email, '')) = lower(u.email)
     and not exists (select 1 from public.profiles x where x.member_id = mm.id and x.id <> u.id)
   order by mm.created_at limit 1;
  if mid is not null then
    update public.profiles set role = 'member', portal = 'member', member_id = mid where id = u.id;
    return json_build_object('ok', true, 'created', false, 'code', mcode);
  end if;
  select coalesce(nullif(trim(member_prefix), ''), 'JFS-M') into p from public.settings where id = 1;
  mcode := coalesce(p, 'JFS-M') || '-' || lpad(nextval('public.member_code_seq')::text, 4, '0');
  nm := left(coalesce(nullif(trim(pr.full_name), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)), 100);
  perform set_config('jfs.restoring', 'on', true);     -- keep brought_by empty: nobody on the team signed them up
  insert into public.members (member_code, name, email, phone, source, plan, fee, join_date, expiry_date, brought_by, notes)
  values (mcode, nm, u.email, nullif(left(coalesce(u.raw_user_meta_data->>'phone', ''), 30), ''), 'Website', 'Monthly', 0, current_date, null, null, 'Signed up on the website. No plan paid yet.')
  returning id into mid;
  perform set_config('jfs.restoring', 'off', true);
  insert into public.member_history (member_id, changed_by, changed_by_name, event, changes)
  values (mid, u.id, 'Website sign-up', 'created', jsonb_build_object('name', jsonb_build_array(null, nm), 'email', jsonb_build_array(null, u.email), 'source', jsonb_build_array(null, 'Website')));
  update public.profiles set role = 'member', portal = 'member', member_id = mid where id = u.id;
  return json_build_object('ok', true, 'created', true, 'code', mcode);
end $$;
revoke all on function public.ensure_my_membership() from public, anon;
grant execute on function public.ensure_my_membership() to authenticated;

-- Invoice numbers: one per payment batch (registration + plan paid together share a number).
create sequence if not exists public.invoice_seq;
create or replace function public.assign_invoice_no() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint; cand text;
begin
  if new.invoice_no is not null and trim(new.invoice_no) <> '' then return new; end if;
  select invoice_no into new.invoice_no from public.payments
   where member_id = new.member_id and created_at = new.created_at and invoice_no is not null limit 1;
  if new.invoice_no is not null then return new; end if;
  loop
    n := nextval('public.invoice_seq');
    cand := 'INV-' || to_char(coalesce(new.paid_on, current_date), 'YYYY') || '-' || lpad(n::text, 5, '0');
    exit when not exists (select 1 from public.payments where invoice_no = cand);
  end loop;
  new.invoice_no := cand;
  return new;
end $$;
revoke execute on function public.assign_invoice_no() from public, anon, authenticated;
drop trigger if exists payments_invoice_no on public.payments;
create trigger payments_invoice_no before insert on public.payments for each row execute function public.assign_invoice_no();
create index if not exists payments_invoice_idx on public.payments (invoice_no);

-- Owner recovery PIN: the owner sets it; a manager who knows it can restore the owner's login.
create table if not exists public.owner_recovery (
  id            int primary key default 1 check (id = 1),
  pin_hash      text,
  set_at        timestamptz,
  failed        int not null default 0,
  locked_until  timestamptz
);
alter table public.owner_recovery enable row level security;       -- no policies: functions only
create table if not exists public.recovery_log (
  id            uuid primary key default gen_random_uuid(),
  at            timestamptz not null default now(),
  manager_id    uuid,
  manager_name  text,
  action        text not null,
  ok            boolean not null,
  detail        text
);
alter table public.recovery_log enable row level security;
drop policy if exists recovery_log_owner_read on public.recovery_log;
create policy recovery_log_owner_read on public.recovery_log for select to authenticated using (public.is_owner());
grant select on public.recovery_log to authenticated;

create or replace function public.set_recovery_pin(p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_owner() then return json_build_object('ok', false, 'reason', 'not_owner'); end if;
  if p_pin !~ '^[0-9]{6,8}$' then return json_build_object('ok', false, 'reason', 'pin_format'); end if;
  insert into public.owner_recovery (id, pin_hash, set_at, failed, locked_until) values (1, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), now(), 0, null)
  on conflict (id) do update set pin_hash = excluded.pin_hash, set_at = now(), failed = 0, locked_until = null;
  insert into public.recovery_log (manager_id, manager_name, action, ok, detail) values (auth.uid(), (select full_name from public.profiles where id = auth.uid()), 'pin_set', true, 'Recovery PIN set by the owner');
  return json_build_object('ok', true);
end $$;
create or replace function public.recovery_status() returns json
language sql security definer set search_path = public as $$
  select json_build_object('set', coalesce((select pin_hash is not null from public.owner_recovery where id = 1), false),
                           'set_at', (select set_at from public.owner_recovery where id = 1),
                           'locked_until', (select locked_until from public.owner_recovery where id = 1))
  where public.is_staff();
$$;
-- Called by the owner-recovery function with the manager's own login.
create or replace function public.use_recovery_pin(p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r record; o record; who text;
begin
  if public.my_role() <> 'manager' then return json_build_object('ok', false, 'reason', 'not_manager'); end if;
  select full_name into who from public.profiles where id = auth.uid();
  select * into r from public.owner_recovery where id = 1 for update;
  if not found or r.pin_hash is null then return json_build_object('ok', false, 'reason', 'no_pin'); end if;
  if r.locked_until is not null and r.locked_until > now() then return json_build_object('ok', false, 'reason', 'locked', 'until', r.locked_until); end if;
  if extensions.crypt(coalesce(p_pin, ''), r.pin_hash) <> r.pin_hash then
    update public.owner_recovery set failed = failed + 1, locked_until = case when failed + 1 >= 5 then now() + interval '30 minutes' else null end where id = 1;
    insert into public.recovery_log (manager_id, manager_name, action, ok, detail) values (auth.uid(), who, 'pin_check', false, 'Wrong PIN');
    return json_build_object('ok', false, 'reason', case when r.failed + 1 >= 5 then 'locked' else 'wrong_pin' end, 'tries_left', greatest(0, 4 - r.failed));
  end if;
  update public.owner_recovery set failed = 0, locked_until = null where id = 1;
  select p.id, u.email into o from public.profiles p join auth.users u on u.id = p.id where p.role = 'owner' order by p.created_at limit 1;
  if not found then return json_build_object('ok', false, 'reason', 'no_owner'); end if;
  return json_build_object('ok', true, 'owner_id', o.id, 'owner_email', o.email, 'manager_name', who);
end $$;
revoke all on function public.set_recovery_pin(text) from public, anon;
revoke all on function public.recovery_status() from public, anon;
revoke all on function public.use_recovery_pin(text) from public, anon;
grant execute on function public.set_recovery_pin(text), public.recovery_status(), public.use_recovery_pin(text) to authenticated;
-- Data migrated by v7 on the live project: codes renumbered to JFS-M-/JFS-E-, owner unlinked from employee records,
-- invoice numbers given to past payments. (On a fresh install there is no old data, so nothing to migrate.)

-- =====================================================================
-- BUILDING LOAN TRACKER (owner only)
-- Mirrors the owner's "Loan vs Expense Tracker" workbook: loan summary,
-- account allocations, monthly commitments and income (build_settings),
-- and the expense log (build_expenses). Only the owner can see or change it.
-- =====================================================================
create table if not exists public.build_settings (
  key        text primary key check (key in ('loan','accounts','commitments','income')),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.build_expenses (
  id         uuid primary key default gen_random_uuid(),
  sort       integer not null default 0,
  name       text not null check (length(name) between 1 and 200),
  amount     numeric(14,2) not null default 0 check (amount >= 0),
  paid_to    text,
  account    text,
  paid_on    date,
  work_start date,
  work_end   date,
  status     text not null default 'Yet to Start' check (status in ('Yet to Start','Material Booked','Material in Transit','Material Delivered','In Progress','Completed','On Hold')),
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists build_expenses_sort on public.build_expenses (sort, created_at);
alter table public.build_settings enable row level security;
alter table public.build_expenses enable row level security;
drop policy if exists build_settings_owner on public.build_settings;
create policy build_settings_owner on public.build_settings for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists build_expenses_owner on public.build_expenses;
create policy build_expenses_owner on public.build_expenses for all to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.build_settings, public.build_expenses from anon;
grant select, insert, update, delete on public.build_settings, public.build_expenses to authenticated;

-- =====================================================================
-- HIRING (ATS): job posts, applicants, pipeline, notes and a talent database
-- Jobs marked Open are public on the website. Everything else is for the owner and
-- managers only. Applicants apply through apply_for_job() and check their status with
-- candidate_portal(), using an access code a manager creates for them.
-- =====================================================================
create table if not exists public.jobs (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 2 and 120),
  department       text check (department is null or char_length(department) <= 80),
  employment_type  text not null default 'Full-time' check (employment_type in ('Full-time','Part-time','Contract','Freelance','Internship')),
  openings         integer not null default 1 check (openings between 0 and 50),
  location         text not null default 'JARIN Fitness Studio, Thuckalay' check (char_length(location) <= 160),
  shift            text check (shift is null or char_length(shift) <= 160),
  salary           text check (salary is null or char_length(salary) <= 120),
  summary          text check (summary is null or char_length(summary) <= 1200),
  responsibilities text[] not null default '{}',
  requirements     text[] not null default '{}',
  perks            text[] not null default '{}',
  status           text not null default 'Open' check (status in ('Open','Paused','Closed')),
  sort             integer not null default 0,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists jobs_sort_idx on public.jobs (status, sort, created_at);

create table if not exists public.job_comments (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  author      uuid default auth.uid(),
  author_name text,
  created_at  timestamptz not null default now()
);
create index if not exists job_comments_job_idx on public.job_comments (job_id, created_at);

create sequence if not exists public.candidate_code_seq;
create sequence if not exists public.application_code_seq;

create table if not exists public.candidates (
  id                 uuid primary key default gen_random_uuid(),
  code               text unique,
  name               text not null check (char_length(name) between 1 and 100),
  phone              text not null check (char_length(phone) between 6 and 30),
  phone_key          text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 10)) stored,
  email              text check (email is null or char_length(email) <= 200),
  city               text check (city is null or char_length(city) <= 100),
  experience_years   numeric(4,1) check (experience_years is null or experience_years between 0 and 60),
  present_role       text check (present_role is null or char_length(present_role) <= 120),
  qualifications     text check (qualifications is null or char_length(qualifications) <= 1000),
  links              text check (links is null or char_length(links) <= 500),
  about              text check (about is null or char_length(about) <= 2000),
  resume_path        text check (resume_path is null or char_length(resume_path) <= 300),
  keep_on_file       boolean not null default true,
  source             text not null default 'Website' check (source in ('Website','Walk-in','Referral','Phone','WhatsApp','Social media','Other')),
  rating             integer check (rating is null or rating between 0 and 5),
  tags               text[] not null default '{}',
  notes              text check (notes is null or char_length(notes) <= 4000),
  portal_pin_hash    text,
  portal_pin_set_at  timestamptz,
  portal_fails       integer not null default 0,
  portal_locked_until timestamptz,
  portal_last_login  timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create unique index if not exists candidates_phone_key on public.candidates (phone_key);
create index if not exists candidates_created_idx on public.candidates (created_at desc);

create table if not exists public.applications (
  id              uuid primary key default gen_random_uuid(),
  code            text unique,
  job_id          uuid references public.jobs(id) on delete set null,
  job_title       text not null default 'Talent pool',
  candidate_id    uuid not null references public.candidates(id) on delete cascade,
  status          text not null default 'New' check (status in ('New','Screening','Interview','Offer','Hired','On hold','Rejected','Withdrawn')),
  cover_note      text check (cover_note is null or char_length(cover_note) <= 2000),
  interview_at    timestamptz,
  interview_place text check (interview_place is null or char_length(interview_place) <= 200),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists applications_job_idx on public.applications (job_id, status);
create index if not exists applications_candidate_idx on public.applications (candidate_id);
create index if not exists applications_created_idx on public.applications (created_at desc);

create table if not exists public.application_events (
  id                   uuid primary key default gen_random_uuid(),
  application_id       uuid references public.applications(id) on delete cascade,
  candidate_id         uuid not null references public.candidates(id) on delete cascade,
  kind                 text not null check (kind in ('applied','note','status','message','invite','credentials')),
  body                 text check (body is null or char_length(body) <= 4000),
  visible_to_candidate boolean not null default false,
  author               uuid default auth.uid(),
  author_name          text,
  created_at           timestamptz not null default now()
);
create index if not exists application_events_cand_idx on public.application_events (candidate_id, created_at desc);
create index if not exists application_events_app_idx on public.application_events (application_id);

-- codes, timestamps and who wrote what
create or replace function public.hire_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  if tg_table_name = 'candidates' then
    if tg_op = 'INSERT' and (new.code is null or trim(new.code) = '') then new.code := 'JFS-C-' || lpad(nextval('public.candidate_code_seq')::text, 4, '0'); end if;
    if tg_op = 'UPDATE' then new.code := old.code; end if;
  elsif tg_table_name = 'applications' then
    if tg_op = 'INSERT' and (new.code is null or trim(new.code) = '') then new.code := 'JFS-A-' || lpad(nextval('public.application_code_seq')::text, 4, '0'); end if;
    if tg_op = 'UPDATE' then new.code := old.code; end if;
  end if;
  return new;
end $$;
create or replace function public.hire_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(current_setting('jfs.restoring', true), '') <> 'on' then
    new.author := auth.uid();
    new.author_name := coalesce((select nullif(full_name, '') from public.profiles where id = auth.uid()), 'Staff');
  end if;
  return new;
end $$;
-- a status change by staff is written to the timeline automatically
create or replace function public.hire_status_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.application_events (application_id, candidate_id, kind, body)
    values (new.id, new.candidate_id, 'status', old.status || ' → ' || new.status);
  end if;
  return new;
end $$;
drop trigger if exists jobs_stamp on public.jobs;
create trigger jobs_stamp before update on public.jobs for each row execute function public.hire_stamp();
drop trigger if exists candidates_stamp on public.candidates;
create trigger candidates_stamp before insert or update on public.candidates for each row execute function public.hire_stamp();
drop trigger if exists applications_stamp on public.applications;
create trigger applications_stamp before insert or update on public.applications for each row execute function public.hire_stamp();
drop trigger if exists applications_status_log on public.applications;
create trigger applications_status_log after update of status on public.applications for each row execute function public.hire_status_log();
drop trigger if exists job_comments_author on public.job_comments;
create trigger job_comments_author before insert on public.job_comments for each row execute function public.hire_author();
drop trigger if exists application_events_author on public.application_events;
create trigger application_events_author before insert on public.application_events for each row execute function public.hire_author();
-- trigger helpers are never called directly
revoke all on function public.hire_stamp(), public.hire_author(), public.hire_status_log() from public, anon, authenticated;

alter table public.jobs enable row level security;
alter table public.job_comments enable row level security;
alter table public.candidates enable row level security;
alter table public.applications enable row level security;
alter table public.application_events enable row level security;
drop policy if exists jobs_public_read on public.jobs;
create policy jobs_public_read on public.jobs for select to anon, authenticated using (status = 'Open' or public.is_manager());
drop policy if exists jobs_manager_write on public.jobs;
create policy jobs_manager_write on public.jobs for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists job_comments_manager on public.job_comments;
create policy job_comments_manager on public.job_comments for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists candidates_manager on public.candidates;
create policy candidates_manager on public.candidates for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists applications_manager on public.applications;
create policy applications_manager on public.applications for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists application_events_manager on public.application_events;
create policy application_events_manager on public.application_events for all to authenticated using (public.is_manager()) with check (public.is_manager());
revoke all on public.jobs, public.job_comments, public.candidates, public.applications, public.application_events from anon;
grant select on public.jobs to anon;
grant select, insert, update, delete on public.jobs, public.job_comments, public.candidates, public.applications, public.application_events to authenticated;
-- the access-code hash never leaves the database, even for managers: they can read every other column
revoke select on public.candidates from authenticated;
grant select (id, code, name, phone, phone_key, email, city, experience_years, present_role, qualifications, links, about, resume_path, keep_on_file,
              source, rating, tags, notes, portal_pin_set_at, portal_fails, portal_locked_until, portal_last_login, created_at, updated_at) on public.candidates to authenticated;

-- Public: apply for a job (or join the talent pool when p_job is null). The same phone number
-- always maps to one candidate, so repeat applicants build one history.
create or replace function public.apply_for_job(
  p_job uuid, p_name text, p_phone text, p_email text default null, p_city text default null,
  p_experience numeric default null, p_current_role text default null, p_qualifications text default null,
  p_links text default null, p_about text default null, p_resume_path text default null, p_keep boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare j public.jobs; c public.candidates; a public.applications; k text;
begin
  p_name := nullif(trim(p_name), ''); p_phone := nullif(trim(p_phone), '');
  if p_name is null or char_length(p_name) > 100 then return json_build_object('ok', false, 'reason', 'name'); end if;
  if p_phone is null or char_length(regexp_replace(p_phone, '\D', '', 'g')) < 8 or char_length(p_phone) > 30 then return json_build_object('ok', false, 'reason', 'phone'); end if;
  if p_resume_path is not null and p_resume_path !~ '^incoming/[0-9a-f-]{36}\.(pdf|doc|docx|jpg|jpeg|png)$' then p_resume_path := null; end if;
  if p_job is not null then
    select * into j from public.jobs where id = p_job and status = 'Open';
    if not found then return json_build_object('ok', false, 'reason', 'closed'); end if;
  end if;
  -- simple flood guard
  if (select count(*) from public.applications where created_at > now() - interval '1 hour') > 120 then return json_build_object('ok', false, 'reason', 'busy'); end if;
  k := right(regexp_replace(p_phone, '\D', '', 'g'), 10);
  select * into c from public.candidates where phone_key = k;
  if found then
    if (select count(*) from public.applications where candidate_id = c.id and created_at > now() - interval '1 day') >= 6 then return json_build_object('ok', false, 'reason', 'busy'); end if;
    update public.candidates set
      name = left(p_name, 100), email = coalesce(nullif(trim(p_email), ''), email), city = coalesce(nullif(trim(p_city), ''), city),
      experience_years = coalesce(p_experience, experience_years), present_role = coalesce(nullif(trim(p_current_role), ''), present_role),
      qualifications = coalesce(nullif(left(trim(p_qualifications), 1000), ''), qualifications), links = coalesce(nullif(left(trim(p_links), 500), ''), links),
      about = coalesce(nullif(left(trim(p_about), 2000), ''), about), resume_path = coalesce(p_resume_path, resume_path), keep_on_file = coalesce(p_keep, keep_on_file)
    where id = c.id returning * into c;
  else
    insert into public.candidates (name, phone, email, city, experience_years, present_role, qualifications, links, about, resume_path, keep_on_file)
    values (left(p_name, 100), left(p_phone, 30), nullif(left(trim(p_email), 200), ''), nullif(left(trim(p_city), 100), ''),
            case when p_experience between 0 and 60 then p_experience end, nullif(left(trim(p_current_role), 120), ''),
            nullif(left(trim(p_qualifications), 1000), ''), nullif(left(trim(p_links), 500), ''), nullif(left(trim(p_about), 2000), ''),
            p_resume_path, coalesce(p_keep, true))
    returning * into c;
  end if;
  -- one open application per job: applying again updates it instead of duplicating
  select * into a from public.applications where candidate_id = c.id and job_id is not distinct from p_job and status not in ('Hired','Rejected','Withdrawn') limit 1;
  if not found then
    insert into public.applications (job_id, job_title, candidate_id, cover_note)
    values (p_job, coalesce(j.title, 'Talent pool'), c.id, nullif(left(trim(p_about), 2000), '')) returning * into a;
    insert into public.application_events (application_id, candidate_id, kind, body) values (a.id, c.id, 'applied', 'Applied on the website' || case when p_resume_path is not null then ' with a CV' else '' end);
  else
    insert into public.application_events (application_id, candidate_id, kind, body) values (a.id, c.id, 'applied', 'Sent an updated application on the website');
  end if;
  return json_build_object('ok', true, 'application', a.code, 'candidate', c.code, 'job', a.job_title);
end $$;
revoke all on function public.apply_for_job(uuid, text, text, text, text, numeric, text, text, text, text, text, boolean) from public;
grant execute on function public.apply_for_job(uuid, text, text, text, text, numeric, text, text, text, text, text, boolean) to anon, authenticated;

-- Managers: create (or replace) an applicant's access code. Returned once; only a hash is stored.
create or replace function public.candidate_issue_code(p_candidate uuid) returns json
language plpgsql security definer set search_path = public as $$
declare pin text; c public.candidates;
begin
  if not public.is_manager() then return json_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select * into c from public.candidates where id = p_candidate;
  if not found then return json_build_object('ok', false, 'reason', 'not_found'); end if;
  pin := lpad((floor(random() * 1000000))::int::text, 6, '0');
  update public.candidates set portal_pin_hash = extensions.crypt(pin, extensions.gen_salt('bf', 10)), portal_pin_set_at = now(), portal_fails = 0, portal_locked_until = null where id = c.id;
  insert into public.application_events (candidate_id, kind, body) values (c.id, 'credentials', 'Status-page access code created');
  return json_build_object('ok', true, 'code', c.code, 'pin', pin);
end $$;
revoke all on function public.candidate_issue_code(uuid) from public, anon;
grant execute on function public.candidate_issue_code(uuid) to authenticated;

-- Public: an applicant checks their status with their candidate or application ID and access code.
create or replace function public.candidate_portal(p_id text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare c public.candidates; v text := upper(trim(coalesce(p_id, '')));
begin
  if v like 'JFS-A-%' then select cd.* into c from public.candidates cd join public.applications ap on ap.candidate_id = cd.id where upper(ap.code) = v;
  else select * into c from public.candidates where upper(code) = v; end if;
  if not found or c.portal_pin_hash is null then perform pg_sleep(0.4); return json_build_object('ok', false, 'reason', 'wrong'); end if;
  if c.portal_locked_until is not null and c.portal_locked_until > now() then return json_build_object('ok', false, 'reason', 'locked'); end if;
  if extensions.crypt(coalesce(p_pin, ''), c.portal_pin_hash) <> c.portal_pin_hash then
    update public.candidates set portal_fails = case when portal_fails + 1 >= 5 then 0 else portal_fails + 1 end,
      portal_locked_until = case when portal_fails + 1 >= 5 then now() + interval '15 minutes' end where id = c.id;
    return json_build_object('ok', false, 'reason', 'wrong');
  end if;
  update public.candidates set portal_fails = 0, portal_locked_until = null, portal_last_login = now() where id = c.id;
  return json_build_object('ok', true, 'name', c.name, 'code', c.code,
    'applications', coalesce((select json_agg(json_build_object('code', a.code, 'job', a.job_title, 'status', a.status, 'applied', a.created_at, 'updated', a.updated_at,
                    'interview_at', case when a.status = 'Interview' then a.interview_at end, 'interview_place', case when a.status = 'Interview' then a.interview_place end) order by a.created_at desc)
                  from public.applications a where a.candidate_id = c.id), '[]'::json),
    'messages', coalesce((select json_agg(json_build_object('at', e.created_at, 'body', e.body) order by e.created_at desc)
                  from (select * from public.application_events where candidate_id = c.id and visible_to_candidate order by created_at desc limit 20) e), '[]'::json));
end $$;
revoke all on function public.candidate_portal(text, text) from public;
grant execute on function public.candidate_portal(text, text) to anon, authenticated;

-- CV files: a private bucket. Anyone may upload a new file into incoming/; only managers can read.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('resumes', 'resumes', false, 5242880, array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    execute 'drop policy if exists resumes_public_upload on storage.objects';
    execute $p$create policy resumes_public_upload on storage.objects for insert to anon, authenticated with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = 'incoming')$p$;
    execute 'drop policy if exists resumes_manager_read on storage.objects';
    execute $p$create policy resumes_manager_read on storage.objects for select to authenticated using (bucket_id = 'resumes' and public.is_manager())$p$;
    execute 'drop policy if exists resumes_manager_delete on storage.objects';
    execute $p$create policy resumes_manager_delete on storage.objects for delete to authenticated using (bucket_id = 'resumes' and public.is_manager())$p$;
  end if;
end $$;

-- live updates for the dashboard
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['jobs','job_comments','candidates','applications','application_events'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- the openings at launch (edit them any time in the dashboard → Hiring → Jobs)
insert into public.jobs (title, department, employment_type, openings, shift, salary, summary, responsibilities, requirements, perks, sort)
select * from (values
  ('Fitness Trainer', 'Coaching', 'Full-time', 2, 'Morning (6 AM – 2 PM) or evening (2:30 – 10:30 PM)', 'Discussed at interview',
   'Coach members on the floor, plan their training and keep them coming back. One of these two roles is for a female trainer.',
   array['Guide members on the floor and correct their form','Write and update workout plans for the members you coach','Run small-group HIIT and circuit sessions','Take measurements and record progress in the JARIN app','Offer personal training to interested members','Keep the floor tidy and report equipment that needs service'],
   array['A recognised fitness certification (for example ACE, ACSM, K11 or REPs) or a degree in physical education','At least 1 year of gym coaching; freshers with a strong certification are welcome to apply','Good knowledge of strength training, cardio and basic nutrition','Speaks Tamil and English; Malayalam is a plus','First-aid or CPR certificate preferred'],
   array['Personal training incentives','Free membership','Training on Cult equipment and the JARIN app'], 1),
  ('Front Desk Receptionist', 'Front desk', 'Full-time', 1, 'Morning or evening shift', 'Discussed at interview',
   'Be the first face members see: welcome visitors, handle check-ins and enquiries, and keep the front desk running smoothly.',
   array['Welcome members and visitors and handle check-ins','Answer calls, WhatsApp messages and website enquiries','Book trial days and follow up on renewals','Register new members, collect fees and issue invoices in the JARIN dashboard','Keep the reception area and refreshment stall in order'],
   array['Plus Two or a degree','Comfortable with computers and phone apps','Speaks Tamil and English','Friendly, organised and good with people','Front-desk, sales or customer-service experience is a plus'],
   array['Free membership','Incentives on new joinings and renewals'], 2),
  ('Dietitian / Nutritionist', 'Health', 'Part-time', 1, 'Fixed consultation hours, agreed together', 'Discussed at interview',
   'Run diet consultations for members and build meal plans around their goals and the food they already eat.',
   array['Hold one-to-one diet consultations','Build meal plans for weight loss, muscle gain and health conditions','Follow up with members and adjust their plans','Read body composition results with the trainers','Advise on supplements only where they are needed','Run short nutrition talks for members'],
   array['A degree in nutrition or dietetics (B.Sc or M.Sc); registered dietitian preferred','At least 1 year of consultation experience','Knowledge of South Indian and Kerala food habits','Speaks Tamil and English'],
   array['Consultation fee share','Free membership'], 3),
  ('Social Media & Marketing Creator', 'Marketing', 'Full-time', 1, 'Flexible, with shoots at the studio', 'Discussed at interview',
   'Tell the JARIN story online: plan, shoot and post content, grow our community and bring in new members. Freelance creators and influencers are welcome to apply.',
   array['Plan, shoot and edit reels, stories and posts at the studio','Run our Instagram, Facebook, YouTube Shorts and Google Business profile','Work with local creators and influencers on collaborations','Plan campaigns for offers, events and the grand opening','Reply to messages and pass new leads to the front desk','Track followers, reach and the enquiries that come from social media'],
   array['A portfolio or social profile that shows your content (share the link when you apply)','Confident shooting and editing on a phone (CapCut, VN, Premiere or similar)','Writes good captions in Tamil and English','Interested in fitness and local culture','An existing following is a plus'],
   array['Free membership','Creative freedom with studio access for shoots'], 4)
) as v(title, department, employment_type, openings, shift, salary, summary, responsibilities, requirements, perks, sort)
where not exists (select 1 from public.jobs);

-- ---------------------------------------------------------------------------
-- Website "When it's quiet" chart: how busy each weekday hour is, from the last
-- 60 days of check-ins. Returns only relative levels (0-100, busiest hour = 100),
-- never counts, names or member details. Returns nothing until there are at least
-- 30 check-ins, so the chart stays hidden for a new gym.
-- ---------------------------------------------------------------------------
create or replace function public.busy_hours()
returns table(dow int, hour int, level int)
language sql stable security definer set search_path = public as $$
  with c as (
    select extract(isodow from visit_date)::int as dow, extract(hour from visit_time)::int as hour, count(*) as n
    from public.attendance where visit_date >= current_date - 60
    group by 1, 2
  ), m as (select max(n) as mx, sum(n) as tot from c)
  select c.dow, c.hour, round(100.0 * c.n / m.mx)::int from c, m where m.tot >= 30;
$$;
revoke all on function public.busy_hours() from public;
grant execute on function public.busy_hours() to anon, authenticated;
-- ============ Workout plans ============
-- Trainers write plans (draft -> sent for approval); Owner or Manager publishes them.
-- Members see published plans in the Member portal. Day 1 of every plan is a free preview;
-- the rest unlocks when the gym records a payment for that plan (type 'workout_plan').
-- Beginner plans are free for members on an active Annual plan.
create table if not exists public.workout_plans (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  level         text not null check (level in ('beginner','intermediate','intense')),
  price         numeric not null default 0 check (price >= 0),
  summary       text,
  weeks         int,
  days_per_week int,
  days          jsonb not null default '[]'::jsonb,   -- [{t: title, f: focus, x: [{n, m, s, r, rest, h}], c: note}]
  status        text not null default 'draft' check (status in ('draft','pending','published','archived')),
  author_id     uuid references public.profiles(id) on delete set null default auth.uid(),
  author_name   text,
  approved_by   uuid references public.profiles(id) on delete set null,
  sort          int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.workout_plans enable row level security;
drop policy if exists wplans_read on public.workout_plans;
create policy wplans_read on public.workout_plans for select using (is_staff());
drop policy if exists wplans_insert on public.workout_plans;
create policy wplans_insert on public.workout_plans for insert with check (is_staff() and (is_manager() or status in ('draft','pending')));
drop policy if exists wplans_update on public.workout_plans;
create policy wplans_update on public.workout_plans for update
  using (is_manager() or (author_id = auth.uid() and status in ('draft','pending')))
  with check (is_manager() or (author_id = auth.uid() and status in ('draft','pending')));
drop policy if exists wplans_delete on public.workout_plans;
create policy wplans_delete on public.workout_plans for delete using (is_manager() or (author_id = auth.uid() and status in ('draft','pending')));

create table if not exists public.workout_logs (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references public.members(id) on delete cascade,
  plan_id    uuid not null references public.workout_plans(id) on delete cascade,
  day_no     int not null,
  done_on    date not null default current_date,
  items      int[] not null default '{}',
  total      int not null default 0,
  updated_at timestamptz not null default now(),
  unique (member_id, plan_id, day_no, done_on)
);
alter table public.workout_logs enable row level security;
drop policy if exists wlogs_read on public.workout_logs;
create policy wlogs_read on public.workout_logs for select using (is_staff() or member_id = my_member_id());
drop policy if exists wlogs_write on public.workout_logs;
create policy wlogs_write on public.workout_logs for insert with check (member_id = my_member_id());
drop policy if exists wlogs_update on public.workout_logs;
create policy wlogs_update on public.workout_logs for update using (member_id = my_member_id()) with check (member_id = my_member_id());
drop policy if exists wlogs_delete on public.workout_logs;
create policy wlogs_delete on public.workout_logs for delete using (member_id = my_member_id());

-- Plan purchases are ordinary payments, kept under the member.
alter table public.payments add column if not exists workout_plan_id uuid references public.workout_plans(id) on delete set null;
alter table public.payments drop constraint if exists payments_type_check;
alter table public.payments add constraint payments_type_check check (type in ('registration','new','renewal','workout_plan'));

-- What the signed-in member may see. Locked plans return only Day 1 plus the names of the other days.
create or replace function public.member_workouts() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select m.id, m.plan, m.expiry_date from members m where m.id = my_member_id()),
  p as (
    select w.*,
      exists (select 1 from payments x, me where x.member_id = me.id and x.workout_plan_id = w.id) as bought,
      (w.level = 'beginner' and exists (select 1 from me where me.plan = 'Annual' and me.expiry_date >= current_date)) as annual
    from workout_plans w where w.status = 'published' and exists (select 1 from me)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'title', title, 'level', level, 'price', price, 'summary', summary, 'weeks', weeks,
    'days_per_week', days_per_week, 'author', author_name,
    'unlocked', bought or annual or price = 0, 'reason', case when bought then 'bought' when annual then 'annual' when price = 0 then 'free' else null end,
    'total_days', jsonb_array_length(days),
    'day_titles', (select coalesce(jsonb_agg(d->>'t' order by i), '[]'::jsonb) from jsonb_array_elements(days) with ordinality as e(d, i)),
    'days', case when bought or annual or price = 0 then days else coalesce((select jsonb_agg(d) from (select days->0 as d) z where d is not null), '[]'::jsonb) end
  ) order by case level when 'beginner' then 1 when 'intermediate' then 2 else 3 end, sort, title), '[]'::jsonb) from p;
$$;
revoke all on function public.member_workouts() from public, anon;
grant execute on function public.member_workouts() to authenticated;

-- Equipment: richer details for everyone on staff; prices and service costs for the owner only; service bills for managers.
alter table public.equipment add column if not exists model text;
alter table public.equipment add column if not exists qty numeric(10,2) not null default 1;
alter table public.equipment add column if not exists unit text not null default 'pcs';
alter table public.equipment add column if not exists specs text;
alter table public.equipment add column if not exists workouts text;
alter table public.equipment add column if not exists muscles text;
alter table public.equipment add column if not exists warranty_until date;
alter table public.equipment add column if not exists quote_no text;
alter table public.equipment alter column interval_days drop not null;

-- Owner-only purchase price per item (unit price x qty, plus GST).
create table if not exists public.equipment_costs (
  equipment_id uuid primary key references public.equipment(id) on delete cascade,
  unit_price   numeric(12,2) not null default 0,
  gst_pct      numeric(5,2) not null default 18,
  quote_date   date,
  notes        text,
  updated_at   timestamptz not null default now()
);
alter table public.equipment_costs enable row level security;
drop policy if exists eqcost_owner on public.equipment_costs;
create policy eqcost_owner on public.equipment_costs for all using (public.is_owner()) with check (public.is_owner());

-- Service costs move out of service_logs so managers never receive them.
create table if not exists public.service_costs (
  log_id     uuid primary key references public.service_logs(id) on delete cascade,
  cost       numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
alter table public.service_costs enable row level security;
drop policy if exists scost_owner on public.service_costs;
create policy scost_owner on public.service_costs for all using (public.is_owner()) with check (public.is_owner());
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'service_logs' and column_name = 'cost') then
    insert into public.service_costs (log_id, cost) select id, cost from public.service_logs where cost > 0 on conflict do nothing;
    alter table public.service_logs drop column cost;
  end if;
end $$;
alter table public.service_logs add column if not exists bill_path text;
alter table public.service_logs add column if not exists logged_by uuid default auth.uid() references public.profiles(id) on delete set null;

-- Only the owner and managers change equipment or log services; trainers read.
drop policy if exists equipment_insert on public.equipment;
create policy equipment_insert on public.equipment for insert with check (public.is_manager());
drop policy if exists equipment_update on public.equipment;
create policy equipment_update on public.equipment for update using (public.is_manager()) with check (public.is_manager());
drop policy if exists slogs_insert on public.service_logs;
create policy slogs_insert on public.service_logs for insert with check (public.is_manager());
drop policy if exists slogs_update on public.service_logs;
create policy slogs_update on public.service_logs for update using (public.is_manager()) with check (public.is_manager());

-- Service bills: a private bucket that only the owner and managers can read or add to.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('equipment-bills', 'equipment-bills', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','image/heic'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    execute 'drop policy if exists eqbills_read on storage.objects';
    execute $p$create policy eqbills_read on storage.objects for select to authenticated using (bucket_id = 'equipment-bills' and public.is_manager())$p$;
    execute 'drop policy if exists eqbills_insert on storage.objects';
    execute $p$create policy eqbills_insert on storage.objects for insert to authenticated with check (bucket_id = 'equipment-bills' and public.is_manager())$p$;
    execute 'drop policy if exists eqbills_delete on storage.objects';
    execute $p$create policy eqbills_delete on storage.objects for delete to authenticated using (bucket_id = 'equipment-bills' and public.is_manager())$p$;
  end if;
end $$;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['equipment_costs','service_costs'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Member portal: health profile, food log, daily log (water, steps, sleep, body) and studio community counts.
create table if not exists public.member_health (
  member_id uuid primary key references public.members(id) on delete cascade,
  sex text check (sex in ('male','female')),
  birth_year int check (birth_year between 1920 and 2020),
  height_cm numeric(5,1) check (height_cm between 100 and 230),
  activity text not null default 'light' check (activity in ('sedentary','light','moderate','active')),
  goal_kind text not null default 'maintain' check (goal_kind in ('lose','maintain','gain')),
  target_kg numeric(5,1) check (target_kg between 25 and 250),
  water_goal_ml int not null default 2500 check (water_goal_ml between 500 and 8000),
  step_goal int not null default 8000 check (step_goal between 1000 and 50000),
  sleep_goal_min int not null default 480 check (sleep_goal_min between 240 and 720),
  kcal_override int check (kcal_override between 1000 and 6000),
  accent text check (accent ~ '^[a-z]{2,12}$'),
  updated_at timestamptz not null default now()
);
create table if not exists public.food_logs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default public.my_member_id() references public.members(id) on delete cascade,
  eaten_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  meal text not null check (meal in ('breakfast','lunch','snack','dinner')),
  food text not null check (length(food) between 1 and 80),
  qty numeric(6,2) not null default 1 check (qty > 0 and qty <= 50),
  unit text check (length(unit) <= 30),
  kcal numeric(7,1) not null check (kcal between 0 and 5000),
  protein numeric(6,1) not null default 0 check (protein between 0 and 500),
  carbs numeric(6,1) not null default 0 check (carbs between 0 and 800),
  fat numeric(6,1) not null default 0 check (fat between 0 and 400),
  eaten_at time,
  created_at timestamptz not null default now()
);
create index if not exists food_logs_member_day on public.food_logs (member_id, eaten_on);
create table if not exists public.daily_logs (
  member_id uuid not null default public.my_member_id() references public.members(id) on delete cascade,
  day date not null check (day >= date '2024-01-01'),
  water_ml int check (water_ml between 0 and 10000),
  steps int check (steps between 0 and 100000),
  sleep_min int check (sleep_min between 0 and 1440),
  bed_time time, wake_time time,
  sleep_quality smallint check (sleep_quality between 1 and 5),
  weight_kg numeric(5,1) check (weight_kg between 20 and 300),
  waist_cm numeric(5,1) check (waist_cm between 30 and 250),
  body_fat numeric(4,1) check (body_fat between 2 and 70),
  updated_at timestamptz not null default now(),
  primary key (member_id, day)
);
alter table public.member_health enable row level security;
alter table public.food_logs enable row level security;
alter table public.daily_logs enable row level security;
-- members read and write only their own rows; staff can read for coaching
drop policy if exists mh_read on public.member_health;   create policy mh_read on public.member_health for select using (is_staff() or member_id = my_member_id());
drop policy if exists mh_insert on public.member_health; create policy mh_insert on public.member_health for insert with check (member_id = my_member_id());
drop policy if exists mh_update on public.member_health; create policy mh_update on public.member_health for update using (member_id = my_member_id()) with check (member_id = my_member_id());
drop policy if exists food_read on public.food_logs;     create policy food_read on public.food_logs for select using (is_staff() or member_id = my_member_id());
drop policy if exists food_insert on public.food_logs;   create policy food_insert on public.food_logs for insert with check (member_id = my_member_id());
drop policy if exists food_update on public.food_logs;   create policy food_update on public.food_logs for update using (member_id = my_member_id()) with check (member_id = my_member_id());
drop policy if exists food_delete on public.food_logs;   create policy food_delete on public.food_logs for delete using (member_id = my_member_id());
drop policy if exists dl_read on public.daily_logs;      create policy dl_read on public.daily_logs for select using (is_staff() or member_id = my_member_id());
drop policy if exists dl_insert on public.daily_logs;    create policy dl_insert on public.daily_logs for insert with check (member_id = my_member_id());
drop policy if exists dl_update on public.daily_logs;    create policy dl_update on public.daily_logs for update using (member_id = my_member_id()) with check (member_id = my_member_id());
drop policy if exists dl_delete on public.daily_logs;    create policy dl_delete on public.daily_logs for delete using (member_id = my_member_id());
grant select, insert, update on public.member_health to authenticated;
grant select, insert, update, delete on public.food_logs, public.daily_logs to authenticated;

-- Studio-wide counts for the Community page. Numbers only, never names.
create or replace function public.community_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if my_member_id() is null and not is_staff() then return null; end if;
  return json_build_object(
    'active', (select count(*) from members where expiry_date >= d and not coalesce(frozen,false)),
    'today', (select count(distinct member_id) from attendance where visit_date = d),
    'week', (select count(*) from attendance where visit_date > d - 7),
    'week_prev', (select count(*) from attendance where visit_date > d - 14 and visit_date <= d - 7),
    'workouts', (select count(*) from workout_logs where done_on > d - 7),
    'workouts_prev', (select count(*) from workout_logs where done_on > d - 14 and done_on <= d - 7),
    'days', (select coalesce(json_agg(json_build_object('d', g::date, 'n', (select count(*) from attendance a where a.visit_date = g::date)) order by g), '[]') from generate_series(d - 6, d, interval '1 day') g),
    'plans', (select coalesce(json_agg(json_build_object('id', p.id, 'title', p.title, 'level', p.level, 'n', (select count(distinct l.member_id) from workout_logs l where l.plan_id = p.id and l.done_on > d - 30)) order by p.created_at), '[]') from workout_plans p where p.status = 'published')
  );
end $$;
revoke all on function public.community_stats() from public, anon;
grant execute on function public.community_stats() to authenticated;

-- Levels and the monthly board (member app, Community page).
-- XP: 10 a check-in day, 20 an active week (2+ check-ins Mon-Sun), 25 a finished workout, 2 an exercise ticked,
-- 5 a logged day (3+ meals) and 10 more when that day's calories land within 80-115% of the member's daily target
-- (kcal_override, else Mifflin-St Jeor from the health profile, as in the app's nutrition.js).
-- The same rules run in the app (levels.js) as a fallback. Names show on the board only when a member opts in.
alter table public.member_health add column if not exists show_on_board boolean not null default false;

create or replace function public.member_xp(p_since date)
returns table (member_id uuid, visits int, weeks int, workouts int, exercises int, logged int, balanced int, xp int)
language sql stable security definer set search_path = public as $$
  with
  vis as (select a.member_id, count(distinct a.visit_date)::int n from attendance a where a.visit_date >= p_since group by 1),
  wk as (select q.member_id, count(*)::int n from (select a.member_id, date_trunc('week', a.visit_date) w from attendance a
           where a.visit_date >= p_since group by 1, 2 having count(distinct a.visit_date) >= 2) q group by 1),
  wo as (select l.member_id, count(*) filter (where l.total > 0 and cardinality(l.items) >= l.total)::int done, coalesce(sum(cardinality(l.items)), 0)::int ex
           from workout_logs l where l.done_on >= p_since group by 1),
  tgt as (select h.member_id, coalesce(h.kcal_override::numeric, case when h.sex is not null and h.birth_year is not null and ht.cm is not null and wt.kg is not null then
            greatest(case when h.sex = 'male' then 1500 else 1200 end,
              round((round(round(10 * wt.kg + 6.25 * ht.cm - 5 * (extract(year from now()) - h.birth_year) + case when h.sex = 'male' then 5 else -161 end)
                * case h.activity when 'sedentary' then 1.2 when 'moderate' then 1.55 when 'active' then 1.725 else 1.375 end)
                + case h.goal_kind when 'lose' then -500 when 'gain' then 300 else 0 end) / 10) * 10) end) kcal
          from member_health h join members m on m.id = h.member_id
          cross join lateral (select coalesce(case when m.height_cm between 100 and 250 then m.height_cm end, case when h.height_cm between 100 and 250 then h.height_cm end) cm) ht
          cross join lateral (select coalesce((select dl.weight_kg from daily_logs dl where dl.member_id = h.member_id and dl.weight_kg is not null order by dl.day desc limit 1), m.weight_kg) kg) wt),
  fd as (select f.member_id, f.eaten_on, sum(f.kcal) kcal, count(distinct f.meal) meals from food_logs f where f.eaten_on >= p_since group by 1, 2),
  fx as (select fd.member_id, count(*) filter (where fd.meals >= 3)::int logged,
           count(*) filter (where fd.meals >= 3 and t.kcal is not null and fd.kcal between t.kcal * 0.8 and t.kcal * 1.15)::int balanced
           from fd left join tgt t on t.member_id = fd.member_id group by 1)
  select m.id, coalesce(vis.n, 0), coalesce(wk.n, 0), coalesce(wo.done, 0), coalesce(wo.ex, 0), coalesce(fx.logged, 0), coalesce(fx.balanced, 0),
         (coalesce(vis.n, 0) * 10 + coalesce(wk.n, 0) * 20 + coalesce(wo.done, 0) * 25 + coalesce(wo.ex, 0) * 2 + coalesce(fx.logged, 0) * 5 + coalesce(fx.balanced, 0) * 10)::int
  from members m left join vis on vis.member_id = m.id left join wk on wk.member_id = m.id left join wo on wo.member_id = m.id left join fx on fx.member_id = m.id
$$;
revoke all on function public.member_xp(date) from public, anon, authenticated;

-- Top 10 of the last 30 days, the caller's own rank, XP and breakdown. Other members' names only when they opted in.
create or replace function public.community_board() returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := my_member_id(); d date := (now() at time zone 'Asia/Kolkata')::date; out json;
begin
  if me is null and not is_staff() then return null; end if;
  with mo as (select * from member_xp(d - 29)), al as (select x.member_id, x.xp from member_xp(date '2024-01-01') x),
  r as (select mo.*, coalesce(al.xp, 0) total, rank() over (order by mo.xp desc) rk, m.name, coalesce(h.show_on_board, false) shown
        from mo join members m on m.id = mo.member_id left join al on al.member_id = mo.member_id left join member_health h on h.member_id = mo.member_id where mo.xp > 0)
  select json_build_object(
    'members', (select count(*) from r),
    'top', (select coalesce(json_agg(json_build_object('rank', t.rk, 'xp', t.xp, 'total', t.total, 'me', t.member_id = me,
              'name', case when t.shown or t.member_id = me then trim(split_part(trim(t.name), ' ', 1) || coalesce(' ' || nullif(left(split_part(trim(t.name), ' ', 2), 1), '') || '.', '')) end)
              order by t.rk, t.total desc), '[]') from (select * from r order by rk, total desc limit 10) t),
    'me', (select json_build_object('rank', r.rk, 'xp', r.xp, 'total', r.total, 'shown', r.shown,
              'parts', json_build_object('visits', r.visits, 'weeks', r.weeks, 'workouts', r.workouts, 'exercises', r.exercises, 'logged', r.logged, 'balanced', r.balanced)) from r where r.member_id = me),
    'total', (select al.xp from al where al.member_id = me)) into out;
  return out;
end $$;
revoke all on function public.community_board() from public, anon;
grant execute on function public.community_board() to authenticated;

create or replace function public.restore_backup(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  t text; n int; cols text; counts jsonb := '{}'::jsonb;
  tables text[] := array['staff','staff_pay','staff_attendance','staff_targets','payroll','members','workout_plans','payments','attendance','workout_logs','member_health','food_logs','daily_logs',
                         'member_history','member_offers','targets','equipment','equipment_costs','service_logs','service_costs','expenses','offers','enquiries','site_content','build_settings','build_expenses'];
begin
  if not public.is_owner() then return json_build_object('ok', false, 'reason', 'not_owner'); end if;
  perform set_config('jfs.restoring', 'on', true);
  if jsonb_typeof(p->'settings') = 'array' and jsonb_array_length(p->'settings') > 0 then
    update public.settings s set
      gym_name = coalesce(x.gym_name, s.gym_name), currency = coalesce(x.currency, s.currency),
      member_prefix = coalesce(x.member_prefix, s.member_prefix), employee_prefix = coalesce(x.employee_prefix, s.employee_prefix),
      registration_fee = coalesce(x.registration_fee, s.registration_fee), paid_leaves_per_month = coalesce(x.paid_leaves_per_month, s.paid_leaves_per_month),
      renewal_offer_window_days = coalesce(x.renewal_offer_window_days, s.renewal_offer_window_days), reminder = coalesce(x.reminder, s.reminder)
    from jsonb_populate_recordset(null::public.settings, p->'settings') x where s.id = 1;
  end if;
  foreach t in array tables loop
    if jsonb_typeof(p->t) <> 'array' then continue; end if;
    execute format('create temp table _r on commit drop as select * from jsonb_populate_recordset(null::public.%I, $1)', t) using p->t;
    if t = 'staff' then update _r set profile_id = null where profile_id is not null and not exists (select 1 from public.profiles x where x.id = _r.profile_id); end if;
    if t = 'members' then
      update _r set brought_by = null where brought_by is not null and not exists (select 1 from public.profiles x where x.id = _r.brought_by);
      update _r set trainer_id = null where trainer_id is not null and not exists (select 1 from public.staff x where x.id = _r.trainer_id);
    end if;
    if t = 'workout_plans' then
      update _r set author_id = null where author_id is not null and not exists (select 1 from public.profiles x where x.id = _r.author_id);
      update _r set approved_by = null where approved_by is not null and not exists (select 1 from public.profiles x where x.id = _r.approved_by);
    end if;
    if t = 'payments' then
      update _r set workout_plan_id = null where workout_plan_id is not null and not exists (select 1 from public.workout_plans x where x.id = _r.workout_plan_id);
    end if;
    if t = 'service_logs' then update _r set logged_by = null where logged_by is not null and not exists (select 1 from public.profiles x where x.id = _r.logged_by); end if;
    if t = 'service_costs' then delete from _r where not exists (select 1 from public.service_logs x where x.id = _r.log_id); end if;
    if t = 'equipment_costs' then delete from _r where not exists (select 1 from public.equipment x where x.id = _r.equipment_id); end if;
    if t = 'workout_logs' then
      delete from _r where not exists (select 1 from public.workout_plans x where x.id = _r.plan_id) or not exists (select 1 from public.members x where x.id = _r.member_id);
    end if;
    if t in ('member_health','food_logs','daily_logs') then delete from _r where not exists (select 1 from public.members x where x.id = _r.member_id); end if;
    -- columns missing from older backups get their default value
    select string_agg(case when c.column_default is not null then format('coalesce(%I, %s)', c.column_name, c.column_default) else quote_ident(c.column_name) end, ', ' order by c.ordinal_position)
      into cols from information_schema.columns c where c.table_schema = 'public' and c.table_name = t;
    if t in ('site_content','build_settings') then
      execute format('insert into public.%I select %s from _r on conflict (key) do update set value = excluded.value', t, cols);
    else
      execute format('insert into public.%I select %s from _r on conflict do nothing', t, cols);
    end if;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object(t, n);
    drop table _r;
  end loop;
  perform setval('public.member_code_seq', greatest(1, coalesce((select max(nullif(regexp_replace(member_code, '\D', '', 'g'), '')::bigint) from public.members), 0)), true)
    where exists (select 1 from public.members);
  perform setval('public.employee_code_seq', greatest(1, coalesce((select max(nullif(regexp_replace(employee_code, '^.*?(\d+)$', '\1'), '')::bigint) from public.staff), 0)), true)
    where exists (select 1 from public.staff);
  perform set_config('jfs.restoring', 'off', true);
  return json_build_object('ok', true, 'inserted', counts);
end $$;
revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

revoke all on public.member_health, public.food_logs, public.daily_logs from anon;
