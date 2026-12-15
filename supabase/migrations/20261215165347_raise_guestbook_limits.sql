-- Guests at the venue share one Wi-Fi, so they share one address: allow many more messages from it.
-- Everything else stays as it was: the hidden field, the minimum time, no links, and review before publishing.
insert into private.app_settings (key, value) values
  ('limit_per_ip_10min', '50'),
  ('limit_per_ip_day', '300'),
  ('limit_total_10min', '500')
on conflict (key) do update set value = excluded.value;

-- The same function, with the new numbers as its fallback when a setting is missing.
create or replace function private.guestbook_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invisible constant text := '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]';
  link constant text := '(https?:|//|www\.|[a-z0-9-]+\.(com|net|org|info|biz|io|co|me|dz|fr|ly|xyz|online|site|shop|store|top|link|click|app|dev|ru|cn|tk|gg|tv|cc|uk|de|ma|tn)(?![a-z0-9]))';
  headers json;
  address text;
  hash text;
  per_ip_10min int;
  per_ip_day int;
  total_10min int;
begin
  new.status := 'pending';
  new.created_at := now();
  new.reviewed_at := null;
  new.reviewed_by := null;

  new.name := btrim(regexp_replace(regexp_replace(new.name, invisible, '', 'g'), '[\u0001-\u0020\u007F-\u00A0]+', ' ', 'g'));
  new.message := replace(replace(new.message, E'\r\n', E'\n'), E'\r', E'\n');
  new.message := regexp_replace(new.message, invisible, '', 'g');
  new.message := regexp_replace(new.message, '[\u0001-\u0009\u000B-\u0020\u007F-\u00A0]+', ' ', 'g');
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
