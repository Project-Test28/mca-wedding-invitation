-- MCA Wedding Invitation: row level security and explicit grants.
-- Same content as supabase/migrations/*_policies.sql (checked by: npm run sql:check).
-- Run after schema.sql.

alter table public.admin_users enable row level security;
alter table public.guestbook_entries enable row level security;
alter table private.guestbook_rate_limits enable row level security;
alter table private.app_settings enable row level security;

grant execute on function public.is_admin() to anon, authenticated;

-- admin_users: an account may see its own row, and nobody can write through the API.
grant select on table public.admin_users to authenticated;
create policy "admin reads own row" on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()));

-- guestbook_entries: visitors send a name and a message, and read approved messages only.
grant select on table public.guestbook_entries to anon, authenticated;
grant insert (name, message) on table public.guestbook_entries to anon, authenticated;
grant update (status) on table public.guestbook_entries to authenticated;
grant delete on table public.guestbook_entries to authenticated;

create policy "read approved, admin reads all" on public.guestbook_entries
  for select to anon, authenticated
  using (status = 'approved' or (select public.is_admin()));

create policy "anyone sends a pending message" on public.guestbook_entries
  for insert to anon, authenticated
  with check (status = 'pending' and reviewed_at is null and reviewed_by is null);

create policy "admin reviews" on public.guestbook_entries
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "admin deletes" on public.guestbook_entries
  for delete to authenticated
  using ((select public.is_admin()));

-- private.*: closed to the API at schema level; the explicit policies state the intent.
create policy "no api access" on private.guestbook_rate_limits for all to anon, authenticated using (false) with check (false);
create policy "no api access" on private.app_settings for all to anon, authenticated using (false) with check (false);
