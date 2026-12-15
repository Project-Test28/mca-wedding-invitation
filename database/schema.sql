-- MCA Wedding Invitation: tables, functions and triggers.
-- The final state after all files of supabase/migrations (checked by: npm run sql:check).
-- Nothing here relies on default privileges: every object starts closed, policies.sql opens the minimum.

create extension if not exists pgcrypto with schema extensions;

-- Private schema: never exposed by the Data API, no role of the API may even look inside.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Who may manage the guestbook. Rows are added only from the SQL Editor (database/owner-setup.sql).
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on table public.admin_users from public, anon, authenticated;

create table public.guestbook_entries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 60),
  message     text not null check (char_length(btrim(message)) between 3 and 500),
  status      text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);
revoke all on table public.guestbook_entries from public, anon, authenticated;
create index guestbook_entries_status_created_idx on public.guestbook_entries (status, created_at desc);
create index guestbook_entries_reviewed_by_idx on public.guestbook_entries (reviewed_by);

-- One row per accepted message, holding a salted hash. The visitor's address itself is never stored.
create table private.guestbook_rate_limits (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
revoke all on table private.guestbook_rate_limits from public, anon, authenticated;
create index guestbook_rate_limits_hash_created_idx on private.guestbook_rate_limits (ip_hash, created_at);
create index guestbook_rate_limits_created_idx on private.guestbook_rate_limits (created_at);

create table private.app_settings (
  key   text primary key,
  value text not null
);
revoke all on table private.app_settings from public, anon, authenticated;

-- The salt is created inside the database and never leaves it. The limits can be changed from the SQL Editor.
insert into private.app_settings (key, value) values
  ('ip_salt', encode(extensions.gen_random_bytes(32), 'hex')),
  ('limit_per_ip_10min', '50'),
  ('limit_per_ip_day', '300'),
  ('limit_total_10min', '500')
on conflict (key) do nothing;

-- Is the signed-in account an administrator? Decided by the signed auth.uid(), never by e-mail.
-- Runs with the caller's own rights: an account can read only its own row of admin_users.
create function public.is_admin()
returns boolean
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  return exists (select 1 from public.admin_users where user_id = auth.uid());
end;
$$;
revoke all on function public.is_admin() from public, anon, authenticated;

-- Every new message: cleaned, checked for links, rate limited, and published at once.
-- The time is taken after waiting for the lock: the order of the times is the order of acceptance, so a place never moves back.
-- (\x instead of \u in the patterns: the same characters, but some tools decode \u before the file reaches the database.)
create function private.guestbook_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invisible constant text := '[\x00AD\x061C\x180E\x200B-\x200F\x202A-\x202E\x2060-\x2064\x2066-\x2069\xFEFF]';
  link constant text := '(https?:|//|www\.|[a-z0-9-]+\.(com|net|org|info|biz|io|co|me|dz|fr|ly|xyz|online|site|shop|store|top|link|click|app|dev|ru|cn|tk|gg|tv|cc|uk|de|ma|tn)(?![a-z0-9]))';
  headers json;
  address text;
  hash text;
  per_ip_10min int;
  per_ip_day int;
  total_10min int;
begin
  new.status := 'approved';
  new.created_at := clock_timestamp();
  new.reviewed_at := null;
  new.reviewed_by := null;

  new.name := btrim(regexp_replace(regexp_replace(new.name, invisible, '', 'g'), '[\x0001-\x0020\x007F-\x00A0]+', ' ', 'g'));
  new.message := replace(replace(new.message, E'\r\n', E'\n'), E'\r', E'\n');
  new.message := regexp_replace(new.message, invisible, '', 'g');
  new.message := regexp_replace(new.message, '[\x0001-\x0009\x000B-\x0020\x007F-\x00A0]+', ' ', 'g');
  new.message := regexp_replace(new.message, ' ?\n ?', E'\n', 'g');
  new.message := btrim(regexp_replace(new.message, '\n{3,}', E'\n\n', 'g'), E' \n');

  if new.name ~* link or new.message ~* link then
    raise exception using errcode = 'PT422', message = 'LINKS_NOT_ALLOWED';
  end if;

  -- Requests from the website always carry headers. Only direct SQL (the owner's SQL Editor) has none.
  headers := nullif(current_setting('request.headers', true), '')::json;
  if headers is null then
    return new;
  end if;
  address := coalesce(
    nullif(btrim(headers ->> 'cf-connecting-ip'), ''),
    nullif(btrim(split_part(headers ->> 'x-forwarded-for', ',', 1)), ''),
    nullif(btrim(headers ->> 'x-real-ip'), ''),
    'unknown'
  );

  -- One at a time, so parallel requests cannot slip past the count.
  perform pg_catalog.pg_advisory_xact_lock(20261224);
  new.created_at := clock_timestamp();

  select encode(extensions.digest(s.value || address, 'sha256'), 'hex') into hash
    from private.app_settings s where s.key = 'ip_salt';
  select max(s.value) filter (where s.key = 'limit_per_ip_10min')::int,
         max(s.value) filter (where s.key = 'limit_per_ip_day')::int,
         max(s.value) filter (where s.key = 'limit_total_10min')::int
    into per_ip_10min, per_ip_day, total_10min
    from private.app_settings s;

  delete from private.guestbook_rate_limits where created_at < now() - interval '2 days';

  if (select count(*) from private.guestbook_rate_limits r
       where r.ip_hash = hash and r.created_at > now() - interval '10 minutes') >= coalesce(per_ip_10min, 50)
    or (select count(*) from private.guestbook_rate_limits r
       where r.ip_hash = hash and r.created_at > now() - interval '1 day') >= coalesce(per_ip_day, 300)
    or (select count(*) from private.guestbook_rate_limits r
       where r.created_at > now() - interval '10 minutes') >= coalesce(total_10min, 500)
  then
    raise exception using errcode = 'PT429', message = 'RATE_LIMIT';
  end if;

  insert into private.guestbook_rate_limits (ip_hash) values (hash);
  return new;
end;
$$;
revoke all on function private.guestbook_before_insert() from public, anon, authenticated;

create trigger guestbook_before_insert
  before insert on public.guestbook_entries
  for each row execute function private.guestbook_before_insert();

-- Reviewing changes the status only: the guest's words are immutable, and the reviewer is recorded.
create function private.guestbook_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
    or new.name is distinct from old.name
    or new.message is distinct from old.message
    or new.created_at is distinct from old.created_at
  then
    raise exception using errcode = 'PT422', message = 'ENTRY_IS_IMMUTABLE';
  end if;
  -- Deleting the owner's account sets reviewed_by to null without touching the status: let that pass as is.
  if new.status is distinct from old.status then
    new.reviewed_at := now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end;
$$;
revoke all on function private.guestbook_before_update() from public, anon, authenticated;

create trigger guestbook_before_update
  before update on public.guestbook_entries
  for each row execute function private.guestbook_before_update();

-- What the page shows: published messages with their place, 1 for the first one sent. The place is computed on every
-- read, so it stays right after a deletion. The view runs with the reader's own rights (row level security applies).
create view public.guestbook_wall with (security_invoker = true) as
  select id, name, message, created_at, row_number() over (order by created_at, id) as place
  from public.guestbook_entries
  where status = 'approved';
revoke all on table public.guestbook_wall from public, anon, authenticated;
