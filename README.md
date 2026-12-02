# Defi newsletter

تطبيق ويب بيجمع أخبار **الاختبار** و**التكنولوجيا** و**شارك تانك** في صفحة واحدة،
مع فلتر **مصر / العالم** لكل قسم، وبحث في كل الأخبار، وواجهة عربي (RTL) وإنجليزي.

A small news desk for testing, tech and Shark Tank news, with an Egypt/World
filter on every section, a global search, and an Arabic-first bilingual UI.

---

## التشغيل | Run it

محتاج Node 18 أو أحدث (عندك 24).

```bash
unzip defi-newsletter.zip
cd news-app
npm install      # مفيش أي dependencies، الخطوة دي بتنتهي فورًا
npm start
```

بعد كده افتح: **http://localhost:3000**

بورط تاني: `PORT=4000 npm start`

مفيش build step ومفيش dependencies خالص: كل حاجة Node بس، فمفيش حاجة تتكسر في
التثبيت.

---

## إيه اللي جوه | What is inside

```
news-app/
├─ server.js              السيرفر: بيجيب الـ feeds ويخدم الصفحة
├─ config/sources.js      كل المصادر (الملف الوحيد اللي تعدله عشان تضيف مصدر)
├─ config/app.js          التوقيت اليومي + إعدادات فيديو اليوتيوب
├─ config/quotes.js       الاقتباسات اللي بتلف في كارت التحفيز
├─ data/                  أرشيف الأيام: ملف JSON لكل يوم (بيتولد لوحده)
├─ lib/feed.js            قراءة RSS و Atom من غير مكتبات
├─ lib/normalize.js       توحيد الشكل: فلترة، تكرار، مصر/العالم، ترتيب
└─ public/
   ├─ index.html          الصفحة
   ├─ app.js              الواجهة (JS عادي، من غير framework)
   ├─ styles.css          التصميم + بلوك الثيم في الأول
   └─ logo.svg            اللوجو المؤقت (N)
```

---

## الأقسام والفلتر | Sections and filters

| القسم | Section | فلتر مصر/العالم |
|---|---|---|
| أخبار الاختبار | Testing news | ✅ |
| أخبار التكنولوجيا | Tech news | ✅ |
| شارك تانك | Shark Tank | ✅ |

- كل قسم ليه شرايط **الكل / مصر / العالم** لوحده، والأرقام جنب كل شرط.
- التصنيف «مصر» بيتم على مستوى الخبر نفسه: أي خبر من مصدر عالمي وفيه «مصر» أو
  «القاهرة» في العنوان أو الملخص بينزل تحت مصر.
- كل كارت فيه زرار **«اقرأ المزيد»** بيفتح المقال الأصلي في تاب جديد. أي خبر من غير
  لينك صالح بيتم استبعاده من السيرفر قبل ما يوصل للصفحة.
- البحث فوق بيفلتر في التلات أقسام في نفس الوقت.
- زر اللغة فوق بيبدل عربي/إنجليزي، واللينك `?lang=en` بيفتح بالإنجليزي على طول.

---

## كارت الاقتباس | The quote card

أول حاجة فوق: مستطيل عريض فيه اقتباس تحفيزي.

- قبل الضغط: «اقتباس اليوم» + «اضغط للاقتباس».
- أول ضغطة: يظهر اقتباس.
- كل ضغطة بعدها: الاقتباس اللي بعده.

الاقتباسات محلية في `config/quotes.js`، كل واحد فيه سطر عربي وسطر إنجليزي واسم
صاحبه، والواجهة بتعرض السطر اللي بلغة الصفحة. مفيش أي API خارجي. زوّد أو امسح
براحتك.

---

## كارت الفيديو | The video card

تحت كارت الاقتباس: مشغّل يوتيوب.

الفيديو بيتظبط من `config/app.js`:

```js
const YOUTUBE = {
  videoId: '',          // فيديو واحد بعينه
  playlistId: '',       // أو بلاي ليست
  channelId: 'UCIJXOvggjKtCagMfxvcCzAA',  // أو قناة: بياخد آخر فيديو نزل عليها
  searchQuery: 'ملخص أخبار اليوم',
};
```

الترتيب: `videoId` → `playlistId` → `channelId` → بحث.

- الافتراضي قناة **سكاي نيوز عربية**، والسيرفر بيقرأ آخر فيديو من خلاصة RSS بتاعة
  القناة (`youtube.com/feeds/videos.xml`) ويعرضه، فالكارت مش بيفضى.
- **ملاحظة مهمة:** يوتيوب وقّف مشغّل البحث المدمج (`listType=search`) ويرجّع
  «Video player configuration error, Error 153». فلو مفيش فيديو ولا قناة متظبطة،
  الكارت بيبقى زرار بيفتح نتيجة البحث على يوتيوب في تاب جديد بدل ما يعرض مربع خطأ.
  لو عايز الفيديو متظبط دايمًا: حط `videoId` أو `channelId`.
- التحميل متأخر (lazy): أول ما الصفحة تفتح مفيش `<iframe>` خالص، ومفيش أي طلب
  ليوتيوب. الـ iframe بيتعمل بس لما تضغط play، فالتحميل الأول خفيف.

---

## أرشيف الأيام | Daily archive and calendar

- السيرفر بيكتب ملف `data/YYYY-MM-DD.json` أول ما يجيب أخبار اليوم، وبيحدّثه طول
  ما اليوم لسه هو النهاردة. الأيام اللي عدت بتتقفل ومابتتغيرش.
- التقسيم بيوم كامل بيتحسب بتوقيت `Africa/Cairo` (تقدر تغيّره:
  `APP_TIMEZONE=Europe/London npm start`).
- التقويم في الصفحة: شهر كامل، الأيام اللي عندها نسخة محفوظة معلّمة وبلون،
  والنهاردة ليه إطار. اضغط على أي يوم معلّم تشوف عناوينه.
- يوم الأرشيف **للقراءة فقط**: مفيش تحديث من الـ feeds، والفلتر والبحث شغالين
  عادي على العناوين المحفوظة، وفيه زرار «رجوع لآخر الأخبار».
- عايز تمسح الأرشيف؟ امسح مجلد `data/` وخلاص.

---

## إضافة مصدر | Add a source

افتح `config/sources.js` وزوّد عنصر في `allSources`:

```js
{
  id: 'my-blog',                                        // اسم مختصر فريد
  name: { en: 'My Blog', ar: 'مدونتي' },                // الاسم اللي يظهر على الكارت
  url: 'https://example.com/feed.xml',                  // RSS أو Atom
  section: 'testing',                                   // testing | tech | sharktank
  region: 'world',                                      // eg | world
  lang: 'en',                                           // en | ar
}
```

حقول اختيارية:

| الحقل | الفايدة |
|---|---|
| `perSourceCap` | أقصى عدد أخبار المصدر ده في القسم (الافتراضي 5) |
| `maxAgeDays` | استبعد أي خبر أقدم من كذا يوم (الافتراضي 90) |
| `hideSummary` | متعرضش ملخص، العنوان بس |
| `requireKeywords` | الخبر لازم يحتوي على واحدة من الكلمات دي |
| `requireAll` | مجموعة شروط: كل مجموعة لازم تتحقق، وجوه المجموعة أي كلمة تكفي |
| `fallback` | المصدر ده بيستخدم بس لو القسم فاضي/قليل |
| `throttle` | مصادر بنفس الاسم بتتجاب واحدة ورا التانية (مهم لجوجل نيوز) |

**قبل ما تضيف مصدر:** افتح اللينك في المتصفح وتأكد إنه بيرجّع أخبار مش صفحة HTML.
المصادر اللي بترجع 403 أو 404 أو HTML اتشالت من القايمة أصلًا.

---

## قسم شارك تانك | Swapping the Shark Tank section

القسم ده مبني على إن «شارك تانك» = برنامج Shark Tank Egypt والشركات اللي عرضت فيه،
مصر الأول وبعدين الخليج. في أول `config/sources.js`:

```js
const SHARK_TANK_SCOPE = 'show';   // 'show' | 'funding' | 'both'
```

- `'show'` (الافتراضي): البرنامج والشركات اللي عرضت فيه.
- `'funding'`: جولات تمويل الشركات الناشئة بدل البرنامج.
- `'both'`: الاتنين مع بعض.

مصادر جولات التمويل موجودة جاهزة بس متعلمة `fallback: true`، يعني بتظهر
تلقائيًا لو تغطية البرنامج أقل من `FALLBACK_THRESHOLD` خبر. لو عايز تغيّر
المعنى، بدّل المصادر اللي في `group: 'show'` أو غيّر القيمة لفوق.

---

## الثيم واللوجو | Theme and logo

- كل الألوان في **بلوك واحد** في أول `public/styles.css` تحت `:root`
  (التركواز `--brand: #00676c`، الغامق `--brand-strong`، الخلفية `--page`،
  الكروت `--surface`، والـ radius `--radius`). غيّر القيم وخلاص.
- اللوجو: حطّ الصورة في `public/` وغيّر `src="/logo.svg"` في `public/index.html`.
  مكان اللوجو في الهيدر جاهز ومقاسه ثابت (40×40 موبايل، 44×44 كبير).

---

## الكاش والأعطال | Cache and failures

- كل مصدر بيتجاب مرة كل **10 دقايق** (`CACHE_TTL_MINUTES=5 npm start` يغيّرها).
- كل مصدر ليه كاش لوحده: لو feed وقع، آخر أخباره بتفضل ظاهرة ومتعلمة `stale`،
  وباقي الصفحة مابتتأثرش. المصادر اللي واقعة بتظهر في قسم «المصادر» تحت.
- مهلة كل مصدر 12 ثانية.
- الصفحة بتحدّث نفسها كل 5 دقايق، وفي زرار «تحديث» بيجبر جلب جديد.

---

## API

```
GET /api/news                        كل الأخبار
GET /api/news?section=tech           قسم واحد: testing | tech | sharktank
GET /api/news?region=eg              مصر بس: eg | world
GET /api/news?q=playwright           بحث
GET /api/news?limit=10               أقصى عدد في كل قسم
GET /api/news?refresh=1              يجبر تحديث الـ feeds
GET /api/quotes                      الاقتباسات
GET /api/archive                     الأيام المحفوظة + إحصائيات كل يوم
GET /api/archive/2026-12-02          أخبار يوم معيّن من النسخة المحفوظة
GET /api/health                      حالة الكاش والتوقيت
```

---

## المصادر الحالية | Current sources

**اختبار (10):** Test Guild · Google Testing Blog · Applitools · BrowserStack ·
Cypress Blog · Katalon · DEV (testing) · DEV (QA) · Medium (software testing) ·
Lobsters (testing)

**تكنولوجيا (7):** TechCrunch · The Verge · Ars Technica · Hacker News ·
Google News (Egypt tech) · Egyptian Streets · Daily News Egypt

**شارك تانك (6):** Google News «شارك تانك» مصر (عربي) · Google News Shark Tank
Egypt · Google News Shark Tank Gulf · Google News Egypt funding · Google News
MENA funding · Wamda

كل اللينكات دي اتجربت وبترجّع أخبار فعلًا. اللي كان واقف اتشال: Ministry of
Testing و StickyMinds (حماية Cloudflare)، Playwright و Sauce Labs (مفيش RSS)،
Enterprise.press و Zawya (بيرجّعوا HTML)، JetBrains QA و Software Testing Help
(آخر بوست 2025).

---

## ملاحظات | Known limits

- أخبار جوجل نيوز بتفتح عن طريق لينك جوجل وبعدها بتحوّل للموقع الأصلي.
- الأرشيف بيبدأ من أول يوم تشغّل فيه التطبيق؛ مفيش أخبار قديمة قبل كده.
- فيديو الكارت مش «ملخص» مخصوص لأخبار اليوم: هو آخر فيديو من القناة اللي تختارها.
  لو عايز ملخص يومي بعينه، حط `videoId` بتاعه في `config/app.js`.
- قسم الاختبار مفيهوش مصادر مصرية لأن مفيش موقع مصري متخصص في الاختبار عنده feed
  شغال؛ فلتر «مصر» في القسم ده بيطلع صفر وده مقصود ومش خطأ.
- مفيش ترجمة للأخبار: العناوين بتظهر بلغتها الأصلية، والواجهة بس هي المترجمة.
