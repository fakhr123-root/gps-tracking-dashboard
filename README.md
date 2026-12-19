---
title: GeoRadar Live
emoji: 📡
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# GeoRadar — مستخرج خرائط جوجل والبحث الجغرافي

**GeoRadar** أداة احترافية للبحث الجغرافي واستخراج بيانات الأماكن والأنشطة التجارية وأرقام الهواتف والإحداثيات الدقيقة من خرائط جوجل وOpenStreetMap، مع إزالة التكرار والتصدير المباشر إلى **Excel** و**CSV** و**VCF**.

**GeoRadar** is a fast Arabic & English geographic search and business place extractor for discovering local businesses, phone numbers, and GPS coordinates with deduplication and instant export to Excel, CSV, and VCF — available as a **Web PWA**, **Android APK**, and **Windows Desktop App**.

---

## 🔗 الروابط المباشرة | Direct Links

- 🌐 **تطبيق الويب المباشر (Web / PWA — لابتوب وجوال)**:  
  https://georadar-app.pages.dev/
- 📱 **تحميل تطبيق أندرويد مباشرة (`GeoRadar.apk`)**:  
  https://github.com/fakhr123-root/gps-tracking-dashboard/releases/latest/download/GeoRadar.apk
- 💻 **تحميل برنامج ويندوز للابتوب مباشرة (`GeoRadar-Windows.exe`)**:  
  https://github.com/fakhr123-root/gps-tracking-dashboard/releases/latest/download/GeoRadar-Windows.exe
- 📦 **صفحة الإصدارات (GitHub Releases)**:  
  https://github.com/fakhr123-root/gps-tracking-dashboard/releases/latest

---

## ✨ أبرز المميزات | Key Features

- **مسح شبكي شامل للمدن (Full-City Grid Extraction)** مع تقسيم تكيّفي للقطاعات الكثيفة وإزالة تكرار ذكية.
- **وضع العمل المستقل (Standalone Mobile & Desktop Fallback)**: يعمل مباشرةً على Android APK وWindows EXE وGitHub Pages عبر OpenStreetMap Overpass وNominatim بدون الحاجة لخادم خارجي.
- **تصميم داكن مريح للعين (Dark Ambient Geo-Grid)** مع قائمة جانبية نحيفة قابلة للطي (`180px` / `56px`)، وشبكة بطاقات **5 أعمدة** على سطح المكتب، وتمرير لانهائي تلقائي (`Infinite Scroll`).
- **تصدير متكامل**: تصدير فوري للنتائج الصافية إلى **Excel (`.xlsx`)** و**CSV** و**JSON** و**جهات اتصال (`.vcf`)**.
- **توافق كامل مع الجوال واللابتوب (PWA + Safe-Area)**: يدعم التثبيت المباشر من Chrome/Edge وSafari مع تكيف ديناميكي للاتجاهين الطولي والعرضي.

---

## 🚀 تفعيل GitHub Pages وأرشفة الموقع في جوجل (Google Search Console)

### 1. تفعيل GitHub Pages (مرة واحدة فقط)
1. افتح إعدادات Pages في المستودع:  
   https://github.com/fakhr123-root/gps-tracking-dashboard/settings/pages
2. من قسم **Build and deployment → Source** اختر **`GitHub Actions`**.
3. افتح تبويب **Actions** وشغّل أو أعد تشغيل سير العمل `Deploy Pages & Build GeoRadar Releases`:  
   https://github.com/fakhr123-root/gps-tracking-dashboard/actions

### 2. إضافة الموقع وخريطة الموقع في Google Search Console
1. افتح [Google Search Console](https://search.google.com/search-console).
2. أضف الموقع عبر **URL prefix**:  
   `https://georadar-app.pages.dev/`
3. بعد التحقق من الملكية، افتح **Sitemaps** وأضف رابط خريطة الموقع:  
   `https://georadar-app.pages.dev/sitemap.xml`

---

## 🛠️ التشغيل المحلي | Local Development

```bash
npm install
npm start
# يفتح التطبيق على http://localhost:3000
```
