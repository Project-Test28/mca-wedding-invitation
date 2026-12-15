/**
 * الملف المركزي الوحيد لبيانات الدعوة.
 * عدّل القيم هنا فقط، ثم أعد البناء والنشر. التحقق من صحتها يتم آليًا وقت البناء.
 */

/**
 * ساعة بداية الحفل بصيغة 24 ساعة. تُكتب هنا مرة واحدة، ومنها يُؤخذ العد التنازلي وأول موعد في البرنامج ووصف الرابط.
 */
const START_TIME = '13:00';

export type ProgramIllustration = 'welcome' | 'bouquet' | 'feast';

export interface ProgramItem {
  /** الوقت بصيغة 24 ساعة، مثل 15:00. يظهر للضيف كما هو. */
  time: string;
  title: string;
  note: string;
  illustration: ProgramIllustration;
}

export interface WeddingConfig {
  projectName: string;
  groomName: string;
  /** ما يُعرض مكان اسم العروس */
  brideDisplay: string;
  /** وقت البداية مع فارق التوقيت، وهو هدف العد التنازلي */
  startsAt: string;
  timeZone: string;
  splash: { eyebrow: string; welcome: string; hintTouch: string; hintMouse: string; openLabel: string };
  texts: {
    basmala: string;
    verse: string;
    verseSource: string;
    heroLabel: string;
    invitation: string;
    prayer: string;
    countdownTitle: string;
    countdownDone: string;
    closing: string;
  };
  program: ProgramItem[];
  venue: { lat: number; lng: number; mapsUrl: string };
  admin: { passwordRecoveryEmail: boolean; minPasswordLength: number };
  images: { logoDir: string; ogImage: string; paperTexture: boolean };
  seo: { title: string; description: string; indexable: boolean };
  share: { title: string; text: string };
  guestbook: {
    nameMin: number;
    nameMax: number;
    messageMin: number;
    messageMax: number;
    maxLines: number;
    pageSize: number;
    /** أقل زمن بين ظهور النموذج والإرسال (بالملي ثانية) */
    minFillMs: number;
  };
}

export const wedding: WeddingConfig = {
  projectName: 'MCA Wedding Invitation',
  groomName: 'عبد الله كلكولي',
  brideDisplay: 'الاسم سرّ من أسرار الدولة',
  startsAt: `2026-12-24T${START_TIME}:00+01:00`,
  timeZone: 'Africa/Algiers',

  splash: {
    eyebrow: 'دعوة خاصة',
    welcome: 'أهلًا وسهلًا بكم في فرحتنا',
    hintTouch: 'المس الشعار لفتح الدعوة',
    hintMouse: 'انقر على الشعار لفتح الدعوة',
    openLabel: 'افتح الدعوة',
  },

  texts: {
    basmala: 'بسم الله الرحمن الرحيم',
    verse: '﴿ وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا لِّتَسْكُنُوا إِلَيْهَا وَجَعَلَ بَيْنَكُم مَّوَدَّةً وَرَحْمَةً ۚ إِنَّ فِي ذَٰلِكَ لَآيَاتٍ لِّقَوْمٍ يَتَفَكَّرُونَ﴾',
    verseSource: 'الروم: 21',
    heroLabel: 'دعوة زفاف',
    invitation:
      'بقلوبٍ يغمرها الفرح، ونفوسٍ تفيض بالمحبة والامتنان، يسعدنا ويشرّفنا أن ندعوكم، أهلًا وأحبّةً وأصدقاء، لمشاركتنا فرحة العمر بحفل الزفاف المبارك. فحضوركم الكريم أجمل ما يُهدى إلينا، ومشاركتكم تُتمّ بهجتنا وتزيد أفراحنا نورًا.',
    prayer:
      'بارك الله لهما، وبارك عليهما، وجمع بينهما في خير. اللهمّ ألّف بين قلبيهما، واجعل بيتهما عامرًا بالمودة والرحمة والسكينة، وارزقهما الذرية الصالحة، وأدم عليهما نعمة الفرح.',
    countdownTitle: 'حتى نلتقي في يومنا المميز',
    countdownDone: 'حان موعد الفرح — أهلًا بكم',
    closing: 'حضوركم يُتمّ فرحتنا — دامت أفراحكم عامرة',
  },

  program: [
    { time: START_TIME, title: 'وصول المعازيم', note: 'نستقبلكم بالترحاب والمحبة', illustration: 'welcome' },
    { time: '15:00', title: 'وصول العروس', note: 'لحظةٌ تتزيّن بالورود', illustration: 'bouquet' },
    {
      time: '17:00',
      title: 'مأدبة العشاء',
      note: 'نتشارك المائدة في أجواء عائلية دافئة',
      illustration: 'feast',
    },
  ],

  venue: {
    lat: 35.675354,
    lng: 4.038839,
    mapsUrl: 'https://maps.app.goo.gl/ozzwxnNdPbkCnXZH6',
  },

  admin: {
    /** يُفعَّل فقط بعد إعداد البريد كما يشرح دليل المالك */
    passwordRecoveryEmail: false,
    minPasswordLength: 12,
  },

  images: {
    logoDir: 'brand/mca-logo',
    ogImage: 'og/og-image.jpg',
    paperTexture: true,
  },

  seo: {
    title: 'دعوة زفاف عبد الله كلكولي',
    description: `يسعدنا ويشرّفنا حضوركم حفل الزفاف المبارك، الخميس 24 ديسمبر 2026، ابتداءً من الساعة ${START_TIME}.`,
    indexable: false,
  },

  share: {
    title: 'دعوة زفاف عبد الله كلكولي',
    text: 'يسعدنا حضوركم ومشاركتكم فرحتنا، الخميس 24 ديسمبر 2026.',
  },

  guestbook: {
    nameMin: 2,
    nameMax: 60,
    messageMin: 3,
    messageMax: 500,
    maxLines: 6,
    pageSize: 10,
    minFillMs: 3000,
  },
};

/** يعيد قائمة بالأخطاء. القائمة الفارغة تعني أن الإعدادات سليمة. */
export function validateWedding(config: WeddingConfig): string[] {
  const errors: string[] = [];
  const check = (ok: boolean, message: string) => {
    if (!ok) errors.push(message);
  };
  const filled = (value: string) => value.trim().length > 0;

  check(filled(config.groomName), 'اسم العريس فارغ (groomName).');
  check(filled(config.brideDisplay), 'العبارة المعروضة مكان اسم العروس فارغة (brideDisplay).');
  check(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(config.startsAt) &&
      !Number.isNaN(Date.parse(config.startsAt)),
    'تاريخ الحفل غير صحيح (startsAt). مثال صحيح: 2026-12-24T13:00:00+01:00',
  );
  try {
    new Intl.DateTimeFormat('ar', { timeZone: config.timeZone });
  } catch {
    errors.push('المنطقة الزمنية غير معروفة (timeZone).');
  }
  for (const [key, value] of Object.entries({ ...config.texts, ...config.splash })) {
    check(filled(value), `النص «${key}» فارغ.`);
  }
  check(config.program.length > 0, 'برنامج الحفل فارغ (program).');
  config.program.forEach((item, index) => {
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time), `وقت الفقرة ${index + 1} غير صحيح. مثال: 15:00`);
    check(filled(item.title), `عنوان الفقرة ${index + 1} فارغ.`);
  });
  check(Math.abs(config.venue.lat) <= 90 && Math.abs(config.venue.lng) <= 180, 'الإحداثيات خارج المدى (venue).');
  check(config.venue.mapsUrl.startsWith('https://'), 'رابط الخريطة يجب أن يبدأ بـ https:// (venue.mapsUrl).');
  check(config.admin.minPasswordLength >= 12, 'الحد الأدنى لكلمة المرور 12 حرفًا (admin.minPasswordLength).');
  const g = config.guestbook;
  check(
    g.nameMin >= 2 && g.nameMax <= 60 && g.nameMin < g.nameMax,
    'حدود الاسم يجب أن تبقى بين 2 و60 كما في قاعدة البيانات.',
  );
  check(
    g.messageMin >= 3 && g.messageMax <= 500 && g.messageMin < g.messageMax,
    'حدود الرسالة يجب أن تبقى بين 3 و500 كما في قاعدة البيانات.',
  );
  return errors;
}
