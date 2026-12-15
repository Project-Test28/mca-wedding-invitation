-- اختبارات الصلاحيات داخل قاعدة البيانات. لا تترك أي أثر: كل شيء داخل begin ... rollback.
-- شغّلها من SQL Editor بعد schema.sql وpolicies.sql وowner-setup.sql.
-- النتيجة المطلوبة: عمود ok يساوي true في كل الأسطر.

begin;

create temp table results (n int generated always as identity, test text, ok boolean) on commit drop;
grant select, insert on results to anon, authenticated;

create function pg_temp.expect(label text, condition boolean) returns void language sql as
$$ insert into results (test, ok) values (label, coalesce(condition, false)) $$;

-- يمر الاختبار إذا رفضت القاعدة الأمر
create function pg_temp.refused(label text, command text) returns void language plpgsql as $$
begin
  execute command;
  insert into results (test, ok) values (label, false);
exception when others then
  insert into results (test, ok) values (label || ' [' || sqlstate || ']', true);
end $$;

-- يمر الاختبار إذا لم يتأثر أي صف
create function pg_temp.no_effect(label text, command text) returns void language plpgsql as $$
declare affected int;
begin
  execute command;
  get diagnostics affected = row_count;
  insert into results (test, ok) values (label, affected = 0);
end $$;

-- بيانات الاختبار
insert into public.guestbook_entries (name, message) values
  ('TEST-sql-pending', 'رسالة معلقة'), ('TEST-sql-approved', 'رسالة منشورة'), ('TEST-sql-rejected', 'رسالة مرفوضة');
update public.guestbook_entries set status = 'approved' where name = 'TEST-sql-approved';
update public.guestbook_entries set status = 'rejected' where name = 'TEST-sql-rejected';
select set_config('test.owner', (select user_id::text from public.admin_users limit 1), true);

-- 1) المدير
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('test.owner'), 'role', 'authenticated')::text, true);
select pg_temp.expect('المدير: is_admin() = true', public.is_admin());
select pg_temp.expect('المدير: يرى كل الحالات', (select count(*) from public.guestbook_entries where name like 'TEST-sql-%') = 3);
select pg_temp.refused('المدير: لا يغيّر نص الرسالة', $$ update public.guestbook_entries set message = 'تغيير' where name = 'TEST-sql-pending' $$);
select pg_temp.refused('المدير: لا يضيف مديرًا من الـ API', $$ insert into public.admin_users (user_id) values (gen_random_uuid()) $$);
with changed as (update public.guestbook_entries set status = 'approved' where name = 'TEST-sql-pending' returning reviewed_by, reviewed_at)
  select pg_temp.expect('المدير: يوافق، ويُسجَّل المراجِع', (select reviewed_by::text = current_setting('test.owner') and reviewed_at is not null from changed));
with gone as (delete from public.guestbook_entries where name = 'TEST-sql-rejected' returning 1)
  select pg_temp.expect('المدير: يحذف', (select count(*) from gone) = 1);

-- 2) حساب مسجّل ليس مديرًا
select set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
select pg_temp.expect('حساب عادي: is_admin() = false', not public.is_admin());
select pg_temp.expect('حساب عادي: يرى المنشور فقط', not exists (select 1 from public.guestbook_entries where status <> 'approved'));
select pg_temp.expect('حساب عادي: لا يرى جدول المديرين', (select count(*) from public.admin_users) = 0);
select pg_temp.no_effect('حساب عادي: لا يغيّر الحالة', $$ update public.guestbook_entries set status = 'rejected' $$);
select pg_temp.no_effect('حساب عادي: لا يحذف', $$ delete from public.guestbook_entries $$);
select pg_temp.refused('حساب عادي: لا يمنح نفسه الإدارة', $$ insert into public.admin_users (user_id) values (auth.uid()) $$);
select pg_temp.refused('حساب عادي: لا يصل إلى private', $$ select * from private.app_settings $$);

-- 3) زائر
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select pg_temp.expect('زائر: is_admin() = false', not public.is_admin());
select pg_temp.expect('زائر: يرى المنشور', exists (select 1 from public.guestbook_entries where name = 'TEST-sql-approved'));
select pg_temp.expect('زائر: لا يرى غير المنشور', not exists (select 1 from public.guestbook_entries where status <> 'approved'));
select pg_temp.refused('زائر: لا يرسل رسالة منشورة مباشرة', $$ insert into public.guestbook_entries (name, message, status) values ('TEST-sql', 'محاولة', 'approved') $$);
select pg_temp.refused('زائر: لا يحدد المراجِع', $$ insert into public.guestbook_entries (name, message, reviewed_by) values ('TEST-sql', 'محاولة', gen_random_uuid()) $$);
select pg_temp.refused('زائر: لا يغيّر الحالة', $$ update public.guestbook_entries set status = 'approved' $$);
select pg_temp.refused('زائر: لا يحذف', $$ delete from public.guestbook_entries $$);
select pg_temp.refused('زائر: لا يقرأ جدول المديرين', $$ select * from public.admin_users $$);
select pg_temp.refused('زائر: لا يضيف مديرًا', $$ insert into public.admin_users (user_id) values (gen_random_uuid()) $$);
select pg_temp.refused('زائر: لا يصل إلى سجل المعدل', $$ select * from private.guestbook_rate_limits $$);
select pg_temp.refused('زائر: لا يصل إلى الإعدادات الخاصة', $$ select * from private.app_settings $$);
select pg_temp.refused('زائر: الروابط مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', 'زوروا example.com الآن') $$);
select pg_temp.refused('زائر: الرسالة الفارغة مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', '     ') $$);
select pg_temp.refused('زائر: الرسالة الأطول من 500 مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', repeat('م', 501)) $$);

-- 4) حد المعدل: 50 كل 10 دقائق و300 في اليوم للعنوان الواحد، و500 كل 10 دقائق للجميع
-- العناوين من نطاق التوثيق ولا تخص أحدًا. تفريغ السجل هنا يُلغى مع rollback.
reset role;
delete from private.guestbook_rate_limits;

set local role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.77"}', true);
insert into public.guestbook_entries (name, message) values ('TEST-sql-r1', E'  مبارك \u200B  لكما  ');
insert into public.guestbook_entries (name, message) select 'TEST-sql-r' || i, 'مبارك لكما' from generate_series(2, 50) i;
select pg_temp.refused('زائر: الرسالة 51 خلال 10 دقائق مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql-r51', 'مبارك لكما') $$);

-- الرسائل الخمسون أصبحت قبل ساعة، ومعها 249 أخرى من العنوان نفسه: المجموع 299 في اليوم
reset role;
update private.guestbook_rate_limits set created_at = now() - interval '1 hour';
insert into private.guestbook_rate_limits (ip_hash, created_at)
  select (select ip_hash from private.guestbook_rate_limits limit 1), now() - interval '1 hour' from generate_series(1, 249);
set local role anon;
insert into public.guestbook_entries (name, message) values ('TEST-sql-r300', 'مبارك لكما');
select pg_temp.refused('زائر: الرسالة 301 في اليوم مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql-r301', 'مبارك لكما') $$);

-- 499 رسالة من الجميع في آخر 10 دقائق، ثم ضيف من عنوان جديد
reset role;
insert into private.guestbook_rate_limits (ip_hash) select repeat('0', 64) from generate_series(1, 498);
set local role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.78"}', true);
insert into public.guestbook_entries (name, message) values ('TEST-sql-r500', 'مبارك لكما');
select pg_temp.refused('زائر: الرسالة 501 من الجميع خلال 10 دقائق مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql-r501', 'مبارك لكما') $$);

reset role;
select pg_temp.expect('حد المعدل: كل رسالة ضمن الحدود قُبلت (52)', (select count(*) from public.guestbook_entries where name like 'TEST-sql-r%' and name <> 'TEST-sql-rejected') = 52);
select pg_temp.expect('التنظيف: المسافات والمحارف الخفية تُزال', (select message = 'مبارك لكما' and status = 'pending' from public.guestbook_entries where name = 'TEST-sql-r1'));
select pg_temp.expect('الخصوصية: العنوان مجزّأ ولا يُخزَّن', (select bool_and(ip_hash ~ '^[0-9a-f]{64}$') from private.guestbook_rate_limits));

select n, test, ok from results order by n;

rollback;
