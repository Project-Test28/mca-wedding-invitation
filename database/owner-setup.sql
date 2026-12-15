-- إضافة صلاحية الإدارة لمدير التهاني.
-- متى تشغّله: بعد إنشاء حساب المدير في Authentication > Users مع Auto Confirm، وبعد كل إعادة إنشاء له.
-- أين: لوحة Supabase > SQL Editor > New query، ثم الصق الملف كاملًا.
-- قبل الضغط على Run: ضع بريد المدير مكان MANAGER_EMAIL_HERE في السطر المشار إليه أدناه، واترك علامتي التنصيص.
--   مثال: owner_email constant text := 'name@example.com';
-- استبدله في SQL Editor فقط. لا تحفظ البريد في هذا الملف، لأن المستودع عام. وللاحتفاظ بنسخة مملوءة على جهازك
-- سمّها owner-setup.local.sql، فهذا الاسم مستبعد من Git.
-- الملف آمن لإعادة التشغيل أي عدد من المرات.
-- البريد يُستخدم هنا مرة واحدة للعثور على الحساب. الصلاحية نفسها مرتبطة بمعرّف الحساب، لا بالبريد.

do $$
declare
  owner_email constant text := 'MANAGER_EMAIL_HERE'; -- <<< ضع بريد المدير هنا
  owner_id uuid;
begin
  if position('@' in owner_email) = 0 then
    raise exception 'ضع بريد المدير مكان العنصر النائب في السطر owner_email، ثم أعد التشغيل.';
  end if;

  -- تنظيف أي صلاحية قديمة لم يعد لها حساب
  delete from public.admin_users a where not exists (select 1 from auth.users u where u.id = a.user_id);

  select id into owner_id
    from auth.users
   where lower(email) = lower(owner_email) and email_confirmed_at is not null;

  if owner_id is null then
    raise exception 'لم يُعثر على حساب مؤكَّد بالبريد %. أنشئه أولًا من Authentication > Users > Add user > Create new user مع تفعيل Auto Confirm User، ثم أعد تشغيل هذا الملف.', owner_email;
  end if;

  insert into public.admin_users (user_id) values (owner_id) on conflict (user_id) do nothing;
end;
$$;

-- التحقق: يجب أن يظهر سطر واحد فيه بريد المدير وكلمة true.
select u.email as "بريد المدير", u.email_confirmed_at is not null as "الحساب مؤكَّد", a.created_at as "تاريخ منح الصلاحية"
  from public.admin_users a
  join auth.users u on u.id = a.user_id;
