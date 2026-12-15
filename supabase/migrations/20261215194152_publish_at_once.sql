-- Messages are published at once, numbered by the database, and announced to open pages.
-- The site that is already online keeps working: it sends the same two columns, and reads, hides and deletes as before.
-- Everything that protects the guestbook stays: cleaning, no links, length limits and the rate limit.

alter table public.guestbook_entries alter column status set default 'approved';

-- The same function. What changed: the status, and the time, which is now taken after waiting for the lock,
-- so the order of the times is the order in which the messages were accepted and no number ever moves back.
-- (\x instead of \u in the patterns: the same characters, but some tools decode \u before the file reaches the database.)
create or replace function private.guestbook_before_insert()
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

-- Visitors still send a name and a message and nothing else: no grant exists for the other columns.
alter policy "anyone sends a pending message" on public.guestbook_entries
  with check (status = 'approved' and reviewed_at is null and reviewed_by is null);
alter policy "anyone sends a pending message" on public.guestbook_entries
  rename to "anyone sends a message";

-- Messages that were still waiting are published. Messages that were refused stay hidden.
update public.guestbook_entries set status = 'approved' where status = 'pending';

-- What the page shows: published messages with their place, 1 for the first one sent. The place is computed on every
-- read, so it stays right after a deletion. The view runs with the reader's own rights (row level security applies).
create view public.guestbook_wall with (security_invoker = true) as
  select id, name, message, created_at, row_number() over (order by created_at, id) as place
  from public.guestbook_entries
  where status = 'approved';
revoke all on table public.guestbook_wall from public, anon, authenticated;
grant select on table public.guestbook_wall to anon, authenticated;

-- Supabase Realtime tells open pages about new messages. It checks the same row level security for each listener.
alter publication supabase_realtime add table public.guestbook_entries;
