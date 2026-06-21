-- Enable pgcrypto for gen_random_uuid()
create extension if not exists "pgcrypto";

-- Enums
create type member_role as enum ('admin', 'member');
create type task_status as enum ('open', 'done');

-- Profiles (mirrors auth.users)
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text not null,
  phone text,
  created_at timestamptz default now()
);

-- Circles
create table circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  recipient_name text not null,
  invite_code text unique not null default '',
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- Auto-generate unique 6-char invite code on insert
create or replace function generate_invite_code() returns trigger as $$
declare
  new_code text;
  done bool := false;
begin
  while not done loop
    new_code := upper(substring(md5(random()::text || clock_timestamp()::text) from 1 for 6));
    done := not exists (select 1 from circles where invite_code = new_code);
  end loop;
  NEW.invite_code := new_code;
  return NEW;
end;
$$ language plpgsql;

create trigger set_invite_code
before insert on circles
for each row execute function generate_invite_code();

-- Circle members
create table circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role member_role not null default 'member',
  joined_at timestamptz default now(),
  unique(circle_id, user_id)
);

-- Tasks
create table tasks (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) on delete cascade,
  title text not null,
  description text,
  assigned_to uuid references profiles(id),
  due_date date,
  status task_status not null default 'open',
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- Appointments
create table appointments (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) on delete cascade,
  title text not null,
  location text,
  appointment_at timestamptz not null,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- Medications
create table medications (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) on delete cascade,
  name text not null,
  dosage text,
  schedule_text text,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

-- Medication logs
create table medication_logs (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid references medications(id) on delete cascade,
  taken_by uuid references profiles(id),
  taken_at timestamptz default now(),
  notes text
);

-- Updates feed
create table updates (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) on delete cascade,
  author_id uuid references profiles(id),
  content text not null,
  created_at timestamptz default now()
);

-- ─── RLS ────────────────────────────────────────────────────────────────────

alter table profiles enable row level security;
alter table circles enable row level security;
alter table circle_members enable row level security;
alter table tasks enable row level security;
alter table appointments enable row level security;
alter table medications enable row level security;
alter table medication_logs enable row level security;
alter table updates enable row level security;

-- Helper function: is the calling user a member of this circle?
create or replace function is_circle_member(cid uuid) returns boolean as $$
  select exists (
    select 1 from circle_members
    where circle_id = cid and user_id = auth.uid()
  );
$$ language sql security definer stable;

-- profiles
create policy "profiles_own_select" on profiles for select using (
  id = auth.uid() or exists (
    select 1 from circle_members cm1
    join circle_members cm2 on cm1.circle_id = cm2.circle_id
    where cm1.user_id = auth.uid() and cm2.user_id = profiles.id
  )
);
create policy "profiles_own_insert" on profiles for insert with check (id = auth.uid());
create policy "profiles_own_update" on profiles for update using (id = auth.uid());

-- circles: allow reading by invite_code (app layer limits fields for non-members)
create policy "circles_select" on circles for select using (true);
create policy "circles_insert" on circles for insert with check (created_by = auth.uid());
create policy "circles_update" on circles for update using (
  exists (select 1 from circle_members where circle_id = circles.id and user_id = auth.uid() and role = 'admin')
);

-- circle_members
create policy "circle_members_select" on circle_members for select using (is_circle_member(circle_id));
create policy "circle_members_insert" on circle_members for insert with check (user_id = auth.uid());
create policy "circle_members_delete" on circle_members for delete using (
  exists (select 1 from circle_members cm where cm.circle_id = circle_members.circle_id and cm.user_id = auth.uid() and cm.role = 'admin')
);

-- tasks
create policy "tasks_all" on tasks for all
  using (is_circle_member(circle_id))
  with check (is_circle_member(circle_id));

-- appointments
create policy "appointments_all" on appointments for all
  using (is_circle_member(circle_id))
  with check (is_circle_member(circle_id));

-- medications
create policy "medications_all" on medications for all
  using (is_circle_member(circle_id))
  with check (is_circle_member(circle_id));

-- medication_logs
create policy "medication_logs_all" on medication_logs for all
  using (
    exists (
      select 1 from medications m
      join circle_members cm on cm.circle_id = m.circle_id
      where m.id = medication_logs.medication_id and cm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from medications m
      join circle_members cm on cm.circle_id = m.circle_id
      where m.id = medication_logs.medication_id and cm.user_id = auth.uid()
    )
  );

-- updates
create policy "updates_all" on updates for all
  using (is_circle_member(circle_id))
  with check (is_circle_member(circle_id));
