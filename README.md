# MCA Wedding Invitation

دعوة زفاف إلكترونية: **عبد الله كلكولي** و**«الاسم سرّ من أسرار الدولة»**، يوم الخميس 24 ديسمبر 2026.

يلمس الضيف الشعار فينفجر قلوبًا وفراشات، ثم تنكشف الدعوة: الآية، والتاريخ، والعد التنازلي، والبرنامج، والموقع على الخريطة، وسجل التهاني. تُنشر كل تهنئة فور إرسالها وتحمل رقم ترتيبها، ويستطيع مدير التهاني حذف ما لا يناسب.

![صورة الدعوة](public/og/og-image.jpg)

## التشغيل

```
npm ci
node scripts/setup-kit.mjs
npm run dev
```

ثم افتح <http://localhost:5173/mca-wedding-invitation/>. يحتاج المشروع إلى Node.js 22.18 أو أحدث.

## الأدلة

| الموضوع | الملف |
|---|---|
| البداية والمشكلات الشائعة | [documentation/README_AR.md](documentation/README_AR.md) |
| النشر على GitHub Pages | [documentation/GITHUB_DEPLOYMENT_AR.md](documentation/GITHUB_DEPLOYMENT_AR.md) |
| لوحة التهاني وكلمة المرور | [documentation/OWNER_ACCOUNT_SETUP_AR.md](documentation/OWNER_ACCOUNT_SETUP_AR.md) |
| قاعدة البيانات | [documentation/SUPABASE_SETUP_AR.md](documentation/SUPABASE_SETUP_AR.md) |
| تعديل النصوص والمواعيد | [documentation/UPDATING_AR.md](documentation/UPDATING_AR.md) |

## البنية

| المسار | المحتوى |
|---|---|
| `src/config/wedding.ts` | كل بيانات الدعوة في مكان واحد |
| `src/components/splash` | شاشة البداية ومحرك الانفجار |
| `src/components/sections` | أقسام الدعوة |
| `src/components/illustrations` | الزخارف والرسوم والزينة المتساقطة |
| `src/pages/admin` | لوحة التهاني |
| `src/prerender.tsx` و`scripts/postbuild.mjs` | كتابة شاشة البداية داخل HTML، وملفات المسارات الثابتة |
| `database` و`supabase/migrations` | الجداول والصلاحيات (RLS) |
| `tests` | اختبارات الوحدات، والمتصفح، والصلاحيات الحقيقية |

التقنيات: React 19 وVite 8 وTypeScript وSupabase. لا مكتبة حركة ولا مكتبة واجهات، فحجم JavaScript الأولي نحو 90 كيلوبايت بعد الضغط.

## الأمان

الصلاحيات مطبّقة داخل قاعدة البيانات. لا يحتوي المستودع على أي مفتاح سري، ويتحقق `npm run scan:secrets` من ذلك قبل كل نشر.
