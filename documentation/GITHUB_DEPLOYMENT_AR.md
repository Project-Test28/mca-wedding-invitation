# النشر المجاني على GitHub Pages

بعد أول نشر يكون عنوان الدعوة: `https://USERNAME.github.io/mca-wedding-invitation/`، حيث `USERNAME` اسم حسابك في GitHub.

## قبل أن تبدأ
- **المستودع سيكون عامًا**، لأن GitHub Pages المجاني يتطلب ذلك. أي شخص يستطيع رؤية الملفات المرفوعة.
- الملفان `.env.local` و`.mcp.json` لا يُرفعان، فهما مستبعدان في `.gitignore`.
- لا يحتوي المشروع على أي بريد شخصي. إذا ملأت `database/owner-setup.sql` ببريد المدير، فلا تحفظ التعديل في هذا الملف. سمّ النسخة المملوءة `owner-setup.local.sql`، فهذا الاسم مستبعد من Git.

## الخطوات

### 1. إنشاء المستودع
1. ادخل إلى <https://github.com/new>.
2. الاسم: `mca-wedding-invitation`.
3. اختر **Public**.
4. لا تضف README ولا `.gitignore` ولا License، ثم اضغط **Create repository**.

يمكنك اختيار اسم آخر، فيُحسب العنوان تلقائيًا من الاسم.

### 2. إضافة قيمتي Supabase
في المستودع الجديد افتح **Settings > Secrets and variables > Actions > New repository secret**، وأضف:

| Name | Secret |
|---|---|
| `VITE_SUPABASE_URL` | القيمة نفسها من ملف `.env.local` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | القيمة نفسها من ملف `.env.local` |

لا تضف أي مفتاح آخر. إن نسيت هذه الخطوة، فسيُنشر الموقع وسجل التهاني فيه غير متاح.

### 3. تفعيل Pages
افتح **Settings > Pages**، وتحت **Build and deployment > Source** اختر **GitHub Actions**.

### 4. رفع المشروع
في طرفية VS Code داخل مجلد المشروع، وبعد وضع اسم حسابك مكان `USERNAME`:

```
git remote add origin https://github.com/USERNAME/mca-wedding-invitation.git
git push -u origin main
```

قد تفتح نافذة لتسجيل الدخول إلى GitHub عبر المتصفح، فأكملها هناك.

إذا كنت تعمل من مجلد `source-code` المستخرج من ملف ZIP، فهو لا يحتوي على تاريخ git. ابدأ قبل الأمرين السابقين بهذه الأوامر:

```
git init -b main
git config user.name "MCA Wedding Invitation"
git config user.email "invitation@example.com"
git add .
git commit -m "Wedding invitation"
```

سطرا `git config` ضروريان: دونهما يُسجَّل بريدك الشخصي في تاريخ المستودع العام.

### 5. متابعة النشر
افتح تبويب **Actions** في المستودع. تستغرق العملية بضع دقائق، ثم تظهر علامة خضراء ورابط الموقع. قبل النشر يشغّل GitHub الفحوص والاختبارات، فإذا فشل أحدها بقيت النسخة السابقة تعمل.

### 6. بعد أول نشر
1. افتح الرابط على هاتفك وجرّب الشعار والخريطة وإرسال تهنئة.
2. تأكد أن تهنئتك ظهرت فورًا في أعلى القائمة، ثم افتح صفحة `admin` وادخل بحساب المدير واحذفها.
3. حدّث عناوين الموقع في Supabase كما في `SUPABASE_SETUP_AR.md`.
4. أرسل الرابط إلى نفسك في واتساب لترى صورة المعاينة.

يحفظ واتساب المعاينة مدة طويلة. إذا غيّرت الصورة ولم تتحدث، فأرسل الرابط مع `?v=2` في آخره، وزد الرقم في كل مرة.

## إذا فشل النشر

| ما يظهر في Actions | الحل |
|---|---|
| `Get Pages site failed` | لم تختر **GitHub Actions** في **Settings > Pages**. اخترها ثم اضغط **Re-run all jobs** |
| تحذير `Supabase secrets are missing` | أضف القيمتين من الخطوة 2، ثم **Re-run all jobs** |
| فشل `npm run build` مع رسالة من `wedding.ts` | قيمة خاطئة في ملف الإعدادات، والرسالة تشرحها بالعربية |
| الصفحة بيضاء أو خطأ 404 | انتظر بضع دقائق بعد أول نشر، ثم حدّث الصفحة |

## دومين خاص (اختياري)
1. أضف الدومين من **Settings > Pages > Custom domain**، واتبع تعليمات GitHub عند مزوّد الدومين.
2. من **Settings > Secrets and variables > Actions > Variables** أضف:
   - `SITE_URL` بقيمة مثل `https://wedding.example.com/`
   - `BASE_PATH` بقيمة `/`
3. أعد تشغيل النشر من **Actions > Deploy to GitHub Pages > Run workflow**.
4. حدّث العناوين في Supabase.
