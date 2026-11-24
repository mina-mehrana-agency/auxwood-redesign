# بازطراحی آکس چوب (نسخهٔ لوکال)

طراحی جدید همهٔ صفحات auxwood.com با Astro. فقط برای نمایش روی لوکال است و هیچ چیزی روی سایت اصلی تغییر نمی‌کند.

## اجرا

```bash
pnpm install
pnpm dev        # http://127.0.0.1:4620
```

عکس‌ها با همان مسیر سایت اصلی (`/wp-content/uploads/...`) خوانده می‌شوند: بار اول از auxwood.com گرفته و در `.cache/` نگه داشته می‌شوند.

## محتوا

همهٔ متن‌ها، سرتیترها و عکس‌ها از سایت فعلی گرفته شده‌اند:

```bash
node tools/fetch-data.mjs          # همه
node tools/fetch-data.mjs pages    # فقط برگه‌ها (posts | products | cabinets | projects | chrome)
```

خروجی در `data/*.json` است. `tools/clean.mjs` کدهای WPBakery را به HTML ساده تبدیل می‌کند، بدون تغییر متن.

## چه چیزی کجاست

- `src/components/Header.astro` و `public/js/glass.js`: منوی بالای شیشه‌ای (لیکوئید گلس اپلی)، مگامنو، جستجو، منوی موبایل
- `src/pages/index.astro` و `public/js/home.js`: صفحهٔ اصلی (هیرو سه‌بعدی، گالری حلقه‌ای، سکشن اسکرولی «مسیر ثبت سفارش»)
- `public/js/akx.js` و `public/akx/`: آشپزخانهٔ سه‌بعدی Blender که با اسکرول ساخته می‌شود (از پروژهٔ auxwood-kitchen-scroll، با `tools/patch-akx.mjs`)
- `src/pages/[...slug].astro`: همهٔ آدرس‌های دیگر (برگه‌ها، مقاله‌ها، محصولات، مدل‌های کابینت، پروژه‌ها، دسته‌ها)
- `src/pages/{about,contact-us,price-calc,blog,projects,shop}.astro`: صفحات اختصاصی

## تست

```bash
node tools/smoke.mjs http://127.0.0.1:4620 all   # همهٔ آدرس‌ها: کد ۲۰۰ و یک H1
```

## نکته

- فرمول قیمت در «محاسبه قیمت» روی سرور سایت فعلی (Forminator) اجرا می‌شود؛ اینجا فقط فیلدها و شرط‌های نمایش همان فرم پیاده شده و عدد نهایی نمایش داده نمی‌شود.
- فرم «ارسال پیام» در تماس با ما جایی ارسال نمی‌شود.
