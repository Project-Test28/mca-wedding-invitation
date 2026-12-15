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

-- بيانات الاختبار: كل رسالة جديدة تُنشر فورًا، ثم تُخفى واحدة لاختبار التهاني المخفية سابقًا
insert into public.guestbook_entries (name, message) values ('TEST-sql-one', 'الرسالة الأولى');
insert into public.guestbook_entries (name, message) values ('TEST-sql-two', 'الرسالة الثانية');
insert into public.guestbook_entries (name, message) values ('TEST-sql-hidden', 'رسالة مخفية');
select pg_temp.expect('النشر: كل رسالة جديدة منشورة فورًا', (select count(*) from public.guestbook_entries where name like 'TEST-sql-%' and status = 'approved') = 3);
select pg_temp.expect('النشر: لا توجد رسائل معلّقة', not exists (select 1 from public.guestbook_entries where status = 'pending'));
update public.guestbook_entries set status = 'rejected' where name = 'TEST-sql-hidden';
select set_config('test.owner', (select user_id::text from public.admin_users limit 1), true);

-- 1) الترقيم
select pg_temp.expect('الترقيم: من 1 إلى عدد الرسائل المنشورة، بلا فراغ ولا تكرار',
  (select min(place) = 1 and max(place) = count(*) and count(distinct place) = count(*) from public.guestbook_wall)
  and (select count(*) from public.guestbook_wall) = (select count(*) from public.guestbook_entries where status = 'approved'));
select pg_temp.expect('الترقيم: بترتيب وقت الإرسال',
  not exists (select 1 from public.guestbook_wall a join public.guestbook_wall b on b.place = a.place + 1 where b.created_at < a.created_at));
select pg_temp.expect('الترقيم: الرسالة الثانية بعد الأولى مباشرة',
  (select place from public.guestbook_wall where name = 'TEST-sql-two') = (select place + 1 from public.guestbook_wall where name = 'TEST-sql-one'));
select set_config('test.place', (select place::text from public.guestbook_wall where name = 'TEST-sql-one'), true);

-- 2) المدير
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('test.owner'), 'role', 'authenticated')::text, true);
select pg_temp.expect('المدير: is_admin() = true', public.is_admin());
select pg_temp.expect('المدير: يرى المنشورة والمخفية', (select count(*) from public.guestbook_entries where name like 'TEST-sql-%') = 3);
select pg_temp.expect('المدير: المخفية بلا رقم', not exists (select 1 from public.guestbook_wall where name = 'TEST-sql-hidden'));
select pg_temp.refused('المدير: لا يغيّر نص الرسالة', $$ update public.guestbook_entries set message = 'تغيير' where name = 'TEST-sql-two' $$);
select pg_temp.refused('المدير: لا يضيف مديرًا من الـ API', $$ insert into public.admin_users (user_id) values (gen_random_uuid()) $$);
with changed as (update public.guestbook_entries set status = 'rejected' where name = 'TEST-sql-two' returning reviewed_by, reviewed_at)
  select pg_temp.expect('المدير: يخفي رسالة، ويُسجَّل المراجِع', (select reviewed_by::text = current_setting('test.owner') and reviewed_at is not null from changed));
update public.guestbook_entries set status = 'approved' where name = 'TEST-sql-two';
with gone as (delete from public.guestbook_entries where name = 'TEST-sql-one' returning 1)
  select pg_temp.expect('المدير: يحذف رسالة منشورة', (select count(*) from gone) = 1);
select pg_temp.expect('الترقيم: بعد الحذف تأخذ الرسالة التالية رقم المحذوفة',
  (select place::text from public.guestbook_wall where name = 'TEST-sql-two') = current_setting('test.place'));

-- 3) حساب مسجّل ليس مديرًا
select set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
select pg_temp.expect('حساب عادي: is_admin() = false', not public.is_admin());
select pg_temp.expect('حساب عادي: يرى المنشور فقط', not exists (select 1 from public.guestbook_entries where status <> 'approved'));
select pg_temp.expect('حساب عادي: لا يرى جدول المديرين', (select count(*) from public.admin_users) = 0);
select pg_temp.no_effect('حساب عادي: لا يخفي رسالة', $$ update public.guestbook_entries set status = 'rejected' where name = 'TEST-sql-two' $$);
select pg_temp.no_effect('حساب عادي: لا يحذف', $$ delete from public.guestbook_entries where name = 'TEST-sql-two' $$);
select pg_temp.refused('حساب عادي: لا يمنح نفسه الإدارة', $$ insert into public.admin_users (user_id) values (auth.uid()) $$);
select pg_temp.refused('حساب عادي: لا يصل إلى private', $$ select * from private.app_settings $$);

-- 4) زائر
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select pg_temp.expect('زائر: is_admin() = false', not public.is_admin());
with sent as (insert into public.guestbook_entries (name, message) values ('TEST-sql-guest', 'مبارك لكما') returning status, reviewed_at, reviewed_by)
  select pg_temp.expect('زائر: رسالته منشورة فورًا، ويقرؤها بعد الإرسال', (select status = 'approved' and reviewed_at is null and reviewed_by is null from sent));
select pg_temp.expect('زائر: رسالته الجديدة تأخذ آخر رقم',
  (select place from public.guestbook_wall where name = 'TEST-sql-guest') = (select count(*) from public.guestbook_entries));
select pg_temp.expect('زائر: لا يرى المخفية', not exists (select 1 from public.guestbook_entries where status <> 'approved')
  and not exists (select 1 from public.guestbook_wall where name = 'TEST-sql-hidden'));
select pg_temp.refused('زائر: لا يحدد الحالة (منشورة)', $$ insert into public.guestbook_entries (name, message, status) values ('TEST-sql', 'محاولة', 'approved') $$);
select pg_temp.refused('زائر: لا يحدد الحالة (معلّقة)', $$ insert into public.guestbook_entries (name, message, status) values ('TEST-sql', 'محاولة', 'pending') $$);
select pg_temp.refused('زائر: لا يحدد المراجِع', $$ insert into public.guestbook_entries (name, message, reviewed_by) values ('TEST-sql', 'محاولة', gen_random_uuid()) $$);
select pg_temp.refused('زائر: لا يحدد وقت الإرسال', $$ insert into public.guestbook_entries (name, message, created_at) values ('TEST-sql', 'محاولة', '2020-01-01') $$);
select pg_temp.refused('زائر: لا يغيّر الحالة', $$ update public.guestbook_entries set status = 'rejected' where name = 'TEST-sql-two' $$);
select pg_temp.refused('زائر: لا يحذف', $$ delete from public.guestbook_entries where name = 'TEST-sql-two' $$);
select pg_temp.refused('زائر: لا يحذف من قائمة العرض', $$ delete from public.guestbook_wall where name = 'TEST-sql-two' $$);
select pg_temp.refused('زائر: لا يقرأ جدول المديرين', $$ select * from public.admin_users $$);
select pg_temp.refused('زائر: لا يضيف مديرًا', $$ insert into public.admin_users (user_id) values (gen_random_uuid()) $$);
select pg_temp.refused('زائر: لا يصل إلى سجل المعدل', $$ select * from private.guestbook_rate_limits $$);
select pg_temp.refused('زائر: لا يصل إلى الإعدادات الخاصة', $$ select * from private.app_settings $$);
select pg_temp.refused('زائر: الروابط مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', 'زوروا example.com الآن') $$);
select pg_temp.refused('زائر: الرسالة الفارغة مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', '     ') $$);
select pg_temp.refused('زائر: الرسالة الأطول من 500 مرفوضة', $$ insert into public.guestbook_entries (name, message) values ('TEST-sql', repeat('م', 501)) $$);

-- 5) حد المعدل: 50 كل 10 دقائق و300 في اليوم للعنوان الواحد، و500 كل 10 دقائق للجميع
-- العناوين من نطاق التوثيق ولا تخص أحدًا. تفريغ السجل هنا يُلغى مع rollback.
reset role;
delete from private.guestbook_rate_limits;

set local role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.77"}', true);
insert into public.guestbook_entries (name, message) values ('TEST-sql-r1', '  مبارك ' || chr(8203) || '  لكما  ');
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
select pg_temp.expect('حد المعدل: كل رسالة ضمن الحدود قُبلت (52)', (select count(*) from public.guestbook_entries where name like 'TEST-sql-r%') = 52);
select pg_temp.expect('التنظيف: المسافات والمحارف الخفية تُزال', (select message = 'مبارك لكما' and status = 'approved' from public.guestbook_entries where name = 'TEST-sql-r1'));
select pg_temp.expect('الخصوصية: العنوان مجزّأ ولا يُخزَّن', (select bool_and(ip_hash ~ '^[0-9a-f]{64}$') from private.guestbook_rate_limits));

select pg_temp.expect('Realtime: يبث جدول التهاني وحده', (select array_agg(schemaname || '.' || tablename) from pg_publication_tables where pubname = 'supabase_realtime') = array['public.guestbook_entries']);

select n, test, ok from results order by n;

rollback;
