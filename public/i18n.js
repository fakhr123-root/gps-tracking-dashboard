/* ============================================================================
 * GeoRadar Native Built-In Multi-Language Engine (Zero Google Translate Widget)
 * Supports: ar, en, fr, tr, es, de, ru, ur, hi, id, zh-CN — Instant 0ms Switch
 * ============================================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'gmaps_manual_lang_override';
  const RTL_LANGS = new Set(['ar', 'ur']);

  const LANG_OPTIONS = [
    { code: 'ar', label: 'العربية (Arabic)' },
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'Français' },
    { code: 'tr', label: 'Türkçe' },
    { code: 'es', label: 'Español' },
    { code: 'de', label: 'Deutsch' },
    { code: 'ru', label: 'Русский' },
    { code: 'ur', label: 'اردو' },
    { code: 'hi', label: 'हिन्दी' },
    { code: 'id', label: 'Bahasa Indonesia' },
    { code: 'zh-CN', label: '中文' }
  ];

  // Core phrase dictionary (Arabic source -> Target languages)
  const DICT = {
    // Navigation & Header
    'رجوع': { en: 'Back', fr: 'Retour', tr: 'Geri', es: 'Volver', de: 'Zurück', ru: 'Назад', ur: 'واپس', hi: 'वापस', id: 'Kembali', 'zh-CN': '返回' },
    'البحث': { en: 'Search', fr: 'Recherche', tr: 'Arama', es: 'Buscar', de: 'Suche', ru: 'Поиск', ur: 'تلاش', hi: 'खोजें', id: 'Cari', 'zh-CN': '搜索' },
    'النتائج': { en: 'Results', fr: 'Résultats', tr: 'Sonuçlar', es: 'Resultados', de: 'Ergebnisse', ru: 'Результаты', ur: 'نتائج', hi: 'परिणाम', id: 'Hasil', 'zh-CN': '结果' },
    'الخريطة': { en: 'Map', fr: 'Carte', tr: 'Harita', es: 'Mapa', de: 'Karte', ru: 'Карта', ur: 'نقشہ', hi: 'मानचित्र', id: 'Peta', 'zh-CN': '地图' },
    'المواقع:': { en: 'Places:', fr: 'Lieux :', tr: 'Yerler:', es: 'Lugares:', de: 'Orte:', ru: 'Места:', ur: 'مقامات:', hi: 'स्थान:', id: 'Lokasi:', 'zh-CN': '地点:' },
    'الأرقام:': { en: 'Phones:', fr: 'Téléphones :', tr: 'Telefonlar:', es: 'Teléfonos:', de: 'Telefone:', ru: 'Телефоны:', ur: 'نمبرز:', hi: 'फ़ोन:', id: 'Nomor:', 'zh-CN': '电话:' },
    'القائمة': { en: 'Menu', fr: 'Menu', tr: 'Menü', es: 'Menú', de: 'Menü', ru: 'Меню', ur: 'مینو', hi: 'मेनू', id: 'Menu', 'zh-CN': '菜单' },
    'أدوات': { en: 'Tools', fr: 'Outils', tr: 'Araçlar', es: 'Herramientas', de: 'Werkzeuge', ru: 'Инструменты', ur: 'ٹولز', hi: 'टूल्स', id: 'Alat', 'zh-CN': '工具' },
    'البحث والمسح': { en: 'Search & Scan', fr: 'Recherche et scan', tr: 'Arama ve Tarama', es: 'Buscar y Escanear', de: 'Suchen & Scannen', ru: 'Поиск и скан', ur: 'تلاش اور اسکین', hi: 'खोज और स्कैन', id: 'Cari & Pindai', 'zh-CN': '搜索与扫描' },
    'الخريطة التفاعلية': { en: 'Interactive Map', fr: 'Carte interactive', tr: 'Etkileşimli Harita', es: 'Mapa interactivo', de: 'Interaktive Karte', ru: 'Интерактивная карта', ur: 'انٹرایکٹو نقشہ', hi: 'इंटरैक्टिव मैप', id: 'Peta Interaktif', 'zh-CN': '交互地图' },
    'النتائج والجدول': { en: 'Results & Table', fr: 'Résultats et tableau', tr: 'Sonuçlar ve Tablo', es: 'Resultados y tabla', de: 'Ergebnisse & Tabelle', ru: 'Результаты и таблица', ur: 'نتائج اور ٹیبل', hi: 'परिणाम और तालिका', id: 'Hasil & Tabel', 'zh-CN': '结果与表格' },
    'التصدير والملفات': { en: 'Export & Files', fr: 'Exportation et fichiers', tr: 'Dışa Aktar ve Dosyalar', es: 'Exportar y archivos', de: 'Export & Dateien', ru: 'Экспорт и файлы', ur: 'ایکسپورٹ اور فائلیں', hi: 'निर्यात और फ़ाइलें', id: 'Ekspor & File', 'zh-CN': '导出与文件' },
    'مشاريعي المحفوظة': { en: 'Saved Projects', fr: 'Projets enregistrés', tr: 'Kayıtlı Projeler', es: 'Proyectos guardados', de: 'Gespeicherte Projekte', ru: 'Сохранённые проекты', ur: 'محفوظ پروجیکٹس', hi: 'सहेजे गए प्रोजेक्ट', id: 'Proyek Tersimpan', 'zh-CN': '已保存项目' },
    'إعدادات الحساب واللغة': { en: 'Account & Language', fr: 'Compte et langue', tr: 'Hesap ve Dil', es: 'Cuenta e idioma', de: 'Konto & Sprache', ru: 'Аккаунт и язык', ur: 'اکاؤنٹ اور زبان', hi: 'खाता और भाषा', id: 'Akun & Bahasa', 'zh-CN': '账户与语言' },
    'الشروط والأحكام': { en: 'Terms & Conditions', fr: 'Conditions', tr: 'Şartlar', es: 'Términos', de: 'AGB', ru: 'Условия', ur: 'شرائط و ضوابط', hi: 'नियम और शर्तें', id: 'Syarat & Ketentuan', 'zh-CN': '条款与条件' },
    'تعليمات الاستخدام': { en: 'User Guide', fr: 'Mode d’emploi', tr: 'Kullanım Kılavuzu', es: 'Guía de uso', de: 'Anleitung', ru: 'Инструкция', ur: 'استعمال کی ہدایات', hi: 'उपयोग गाइड', id: 'Panduan', 'zh-CN': '使用指南' },
    'مستخرج خرائط جوجل': { en: 'Maps Data Extractor', fr: 'Extracteur de cartes', tr: 'Harita Veri Çıkarıcı', es: 'Extractor de mapas', de: 'Karten-Extraktor', ru: 'Экстрактор карт', ur: 'نقشہ ڈیٹا ایکسٹریکٹر', hi: 'मैप डेटा एक्सट्रैक्टर', id: 'Ekstraktor Peta', 'zh-CN': '地图数据提取器' },

    // Search & Categories
    'مسح شامل': { en: 'Full Scan', fr: 'Scan complet', tr: 'Tam Tarama', es: 'Escaneo completo', de: 'Vollscan', ru: 'Полный скан', ur: 'مکمل اسکین', hi: 'पूर्ण स्कैन', id: 'Pindai Penuh', 'zh-CN': '全面扫描' },
    'المسح السريع': { en: 'Quick Scan', fr: 'Scan rapide', tr: 'Hızlı Tarama', es: 'Escaneo rápido', de: 'Schnellscan', ru: 'Быстрый скан', ur: 'فوری اسکین', hi: 'त्वरित स्कैन', id: 'Pindai Cepat', 'zh-CN': '快速扫描' },
    'بقالات': { en: 'Groceries', fr: 'Épiceries', tr: 'Marketler', es: 'Tiendas', de: 'Lebensmittel', ru: 'Продукты', ur: 'کریانہ', hi: 'किराना', id: 'Toko Kelontong', 'zh-CN': '杂货店' },
    'صيدليات': { en: 'Pharmacies', fr: 'Pharmacies', tr: 'Eczaneler', es: 'Farmacias', de: 'Apotheken', ru: 'Аптеки', ur: 'فارمیسی', hi: 'फार्मेसी', id: 'Apotek', 'zh-CN': '药店' },
    'مطاعم': { en: 'Restaurants', fr: 'Restaurants', tr: 'Restoranlar', es: 'Restaurantes', de: 'Restaurants', ru: 'Рестораны', ur: 'ریستوران', hi: 'रेस्तरां', id: 'Restoran', 'zh-CN': '餐厅' },
    'شركات': { en: 'Companies', fr: 'Entreprises', tr: 'Şirketler', es: 'Empresas', de: 'Unternehmen', ru: 'Компании', ur: 'کمپنیاں', hi: 'कंपनियाँ', id: 'Perusahaan', 'zh-CN': '公司' },
    'صرافة': { en: 'Exchange', fr: 'Change', tr: 'Döviz', es: 'Cambio', de: 'Wechselstube', ru: 'Обмен валют', ur: 'منی ایکسچینج', hi: 'मनी एक्सचेंज', id: 'Penukaran Uang', 'zh-CN': '货币兑换' },
    'بنوك': { en: 'Banks', fr: 'Banques', tr: 'Bankalar', es: 'Bancos', de: 'Banken', ru: 'Банки', ur: 'بینک', hi: 'बैंक', id: 'Bank', 'zh-CN': '银行' },
    'فنادق': { en: 'Hotels', fr: 'Hôtels', tr: 'Oteller', es: 'Hoteles', de: 'Hotels', ru: 'Отели', ur: 'ہوٹل', hi: 'होटल', id: 'Hotel', 'zh-CN': '酒店' },
    'مستشفيات': { en: 'Hospitals', fr: 'Hôpitaux', tr: 'Hastaneler', es: 'Hospitales', de: 'Krankenhäuser', ru: 'Больницы', ur: 'ہسپتال', hi: 'अस्पताल', id: 'Rumah Sakit', 'zh-CN': '医院' },
    'مولات': { en: 'Malls', fr: 'Centres comm.', tr: 'AVM', es: 'Centros com.', de: 'Einkaufszentren', ru: 'ТЦ', ur: 'مالز', hi: 'मॉल', id: 'Mal', 'zh-CN': '商场' },
    'تلفونات': { en: 'Phones', fr: 'Téléphones', tr: 'Telefonlar', es: 'Teléfonos', de: 'Handys', ru: 'Телефоны', ur: 'موبائل شاپس', hi: 'मोबाइल', id: 'Toko HP', 'zh-CN': '手机店' },
    'صالات': { en: 'Halls', fr: 'Salles', tr: 'Salonlar', es: 'Salones', de: 'Säle', ru: 'Залы', ur: 'ہالز', hi: 'हॉल', id: 'Aula', 'zh-CN': '大厅' },
    'جهات حكومية': { en: 'Government', fr: 'Gouvernement', tr: 'Devlet', es: 'Gobierno', de: 'Behörden', ru: 'Госорганы', ur: 'سرکاری ادارے', hi: 'सरकारी', id: 'Pemerintah', 'zh-CN': '政府机构' },
    'محاكم': { en: 'Courts', fr: 'Tribunaux', tr: 'Mahkemeler', es: 'Tribunales', de: 'Gerichte', ru: 'Суды', ur: 'عدالتیں', hi: 'अदालतें', id: 'Pengadilan', 'zh-CN': '法院' },
    'منافذ وفرز': { en: 'Stations', fr: 'Gares', tr: 'Terminaller', es: 'Estaciones', de: 'Stationen', ru: 'Станции', ur: 'اسٹیشنز', hi: 'स्टेशन', id: 'Terminal', 'zh-CN': '站点' },
    'مسابح': { en: 'Pools', fr: 'Piscines', tr: 'Havuzlar', es: 'Piscinas', de: 'Schwimmbäder', ru: 'Бассейны', ur: 'سوئمنگ پول', hi: 'स्विमिंग पूल', id: 'Kolam Renang', 'zh-CN': '游泳池' },

    // Filters & Actions
    'الكل': { en: 'All', fr: 'Tout', tr: 'Tümü', es: 'Todo', de: 'Alle', ru: 'Все', ur: 'سب', hi: 'सभी', id: 'Semua', 'zh-CN': '全部' },
    'مع هاتف': { en: 'With Phone', fr: 'Avec tél.', tr: 'Telefonlu', es: 'Con teléfono', de: 'Mit Telefon', ru: 'С телефоном', ur: 'فون کے ساتھ', hi: 'फ़ोन सहित', id: 'Dengan HP', 'zh-CN': '含电话' },
    'مفتوح': { en: 'Open', fr: 'Ouvert', tr: 'Açık', es: 'Abierto', de: 'Geöffnet', ru: 'Открыто', ur: 'کھلا', hi: 'खुला', id: 'Buka', 'zh-CN': '营业中' },
    'المدينة': { en: 'City', fr: 'Ville', tr: 'Şehir', es: 'Ciudad', de: 'Stadt', ru: 'Город', ur: 'شہر', hi: 'शहर', id: 'Kota', 'zh-CN': '城市' },
    'رسم دائرة': { en: 'Draw Circle', fr: 'Tracer cercle', tr: 'Daire Çiz', es: 'Dibujar círculo', de: 'Kreis zeichnen', ru: 'Нарисовать круг', ur: 'دائرہ بنائیں', hi: 'वृत्त बनाएं', id: 'Gambar Lingkaran', 'zh-CN': '画圆' },
    'خيارات': { en: 'Options', fr: 'Options', tr: 'Seçenekler', es: 'Opciones', de: 'Optionen', ru: 'Опции', ur: 'آپشنز', hi: 'विकल्प', id: 'Opsi', 'zh-CN': '选项' },

    // Results & Scan Status
    'بطاقات': { en: 'Cards', fr: 'Cartes', tr: 'Kartlar', es: 'Tarjetas', de: 'Karten', ru: 'Карточки', ur: 'کارڈز', hi: 'कार्ड्स', id: 'Kartu', 'zh-CN': '卡片' },
    'جدول': { en: 'Table', fr: 'Tableau', tr: 'Tablo', es: 'Tabla', de: 'Tabelle', ru: 'Таблица', ur: 'ٹیبل', hi: 'तालिका', id: 'Tabel', 'zh-CN': '表格' },
    'تصدير Excel': { en: 'Export Excel', fr: 'Exporter Excel', tr: 'Excel İndir', es: 'Exportar Excel', de: 'Excel-Export', ru: 'Экспорт Excel', ur: 'ایکسل ایکسپورٹ', hi: 'Excel निर्यात', id: 'Ekspor Excel', 'zh-CN': '导出 Excel' },
    'نسخ الأرقام': { en: 'Copy Phones', fr: 'Copier numéros', tr: 'Numaraları Kopyala', es: 'Copiar teléfonos', de: 'Nummern kopieren', ru: 'Копировать номера', ur: 'نمبرز کاپی کریں', hi: 'नंबर कॉपी करें', id: 'Salin Nomor', 'zh-CN': '复制号码' },
    'التصدير': { en: 'Export', fr: 'Exporter', tr: 'Dışa Aktar', es: 'Exportar', de: 'Exportieren', ru: 'Экспорт', ur: 'ایکسپورٹ', hi: 'निर्यात', id: 'Ekspor', 'zh-CN': '导出' },
    'إيقاف مؤقت': { en: 'Pause', fr: 'Pause', tr: 'Duraklat', es: 'Pausar', de: 'Pause', ru: 'Пауза', ur: 'روکیں', hi: 'रोकें', id: 'Jeda', 'zh-CN': '暂停' },
    'استئناف': { en: 'Resume', fr: 'Reprendre', tr: 'Devam Et', es: 'Reanudar', de: 'Fortsetzen', ru: 'Продолжить', ur: 'جاری رکھیں', hi: 'जारी रखें', id: 'Lanjutkan', 'zh-CN': '继续' },
    'استئناف المسح': { en: 'Resume Scan', fr: 'Reprendre le scan', tr: 'Taramaya Devam', es: 'Reanudar escaneo', de: 'Scan fortsetzen', ru: 'Продолжить скан', ur: 'اسکین جاری رکھیں', hi: 'स्कैन जारी रखें', id: 'Lanjut Pindai', 'zh-CN': '继续扫描' },
    'جارِ استخراج المنطقة كاملة...': { en: 'Scanning full area...', fr: 'Analyse de la zone...', tr: 'Tüm bölge taranıyor...', es: 'Escaneando zona...', de: 'Gebiet wird gescannt...', ru: 'Сканирование области...', ur: 'پورا علاقہ اسکین ہو رہا ہے...', hi: 'पूरा क्षेत्र स्कैन हो रहा है...', id: 'Memindai area...', 'zh-CN': '正在扫描整个区域...' },
    'الترتيب: الأحدث': { en: 'Sort: Newest', fr: 'Tri : Plus récent', tr: 'Sırala: En Yeni', es: 'Orden: Reciente', de: 'Sortieren: Neueste', ru: 'Сорт.: Новые', ur: 'ترتیب: تازہ ترین', hi: 'क्रम: नवीनतम', id: 'Urut: Terbaru', 'zh-CN': '排序: 最新' },
    'واتساب': { en: 'WhatsApp', fr: 'WhatsApp', tr: 'WhatsApp', es: 'WhatsApp', de: 'WhatsApp', ru: 'WhatsApp', ur: 'واٹس ایپ', hi: 'व्हाट्सऐप', id: 'WhatsApp', 'zh-CN': 'WhatsApp' },
    'اتصال': { en: 'Call', fr: 'Appeler', tr: 'Ara', es: 'Llamar', de: 'Anrufen', ru: 'Позвонить', ur: 'کال', hi: 'कॉल', id: 'Telepon', 'zh-CN': '致电' },
    'موقع': { en: 'Location', fr: 'Position', tr: 'Konum', es: 'Ubicación', de: 'Standort', ru: 'Локация', ur: 'مقام', hi: 'स्थान', id: 'Lokasi', 'zh-CN': '位置' },
    'خريطة': { en: 'Map', fr: 'Carte', tr: 'Harita', es: 'Mapa', de: 'Karte', ru: 'Карта', ur: 'نقشہ', hi: 'मैप', id: 'Peta', 'zh-CN': '地图' },
    'موثّق بالخريطة': { en: 'Map Verified', fr: 'Vérifié', tr: 'Doğrulandı', es: 'Verificado', de: 'Verifiziert', ru: 'Подтверждено', ur: 'تصدیق شدہ', hi: 'सत्यापित', id: 'Terverifikasi', 'zh-CN': '已验证' },
    'مفتوح الآن': { en: 'Open Now', fr: 'Ouvert', tr: 'Şimdi Açık', es: 'Abierto', de: 'Geöffnet', ru: 'Открыто', ur: 'ابھی کھلا ہے', hi: 'अभी खुला', id: 'Buka Sekarang', 'zh-CN': '营业中' },
    'مغلق الآن': { en: 'Closed Now', fr: 'Fermé', tr: 'Kapalı', es: 'Cerrado', de: 'Geschlossen', ru: 'Закрыто', ur: 'بند ہے', hi: 'बंद है', id: 'Tutup', 'zh-CN': '已打烊' },

    // Settings & Auth
    'إدارة حسابك، اللغة، وتفضيلات البحث': { en: 'Manage your account, language & search preferences', fr: 'Gérez votre compte, langue et préférences', tr: 'Hesabınızı, dilinizi ve arama ayarlarınızı yönetin', es: 'Gestiona tu cuenta, idioma y preferencias', de: 'Konto, Sprache & Sucheinstellungen verwalten', ru: 'Управление аккаунтом, языком и настройками', ur: 'اپنا اکاؤنٹ، زبان اور ترجیحات منظم کریں', hi: 'अपना खाता, भाषा और सेटिंग्स प्रबंधित करें', id: 'Kelola akun, bahasa & preferensi pencarian', 'zh-CN': '管理账户、语言和搜索偏好' },
    'الحساب المسجل حالياً': { en: 'Signed in as', fr: 'Connecté en tant que', tr: 'Giriş yapılan hesap', es: 'Sesión iniciada como', de: 'Angemeldet als', ru: 'Текущий аккаунт', ur: 'موجودہ اکاؤنٹ', hi: 'वर्तमान खाता', id: 'Masuk sebagai', 'zh-CN': '当前登录账户' },
    'متصل': { en: 'Online', fr: 'En ligne', tr: 'Çevrimiçi', es: 'En línea', de: 'Online', ru: 'В сети', ur: 'آن لائن', hi: 'ऑनलाइन', id: 'Online', 'zh-CN': '在线' },
    'تسجيل الخروج': { en: 'Sign Out', fr: 'Déconnexion', tr: 'Çıkış Yap', es: 'Cerrar sesión', de: 'Abmelden', ru: 'Выйти', ur: 'لاگ آؤٹ', hi: 'लॉग आउट', id: 'Keluar', 'zh-CN': '退出登录' },
    'تغيير الحساب': { en: 'Switch Account', fr: 'Changer de compte', tr: 'Hesap Değiştir', es: 'Cambiar cuenta', de: 'Konto wechseln', ru: 'Сменить аккаунт', ur: 'اکاؤنٹ بدلیں', hi: 'खाता बदलें', id: 'Ganti Akun', 'zh-CN': '切换账户' },
    'حذف الحساب': { en: 'Delete Account', fr: 'Supprimer compte', tr: 'Hesabı Sil', es: 'Eliminar cuenta', de: 'Konto löschen', ru: 'Удалить аккаунт', ur: 'اکاؤنٹ حذف کریں', hi: 'खाता हटाएं', id: 'Hapus Akun', 'zh-CN': '删除账户' },
    'لغة البرنامج / Language': { en: 'App Language', fr: 'Langue de l’application', tr: 'Uygulama Dili', es: 'Idioma de la app', de: 'App-Sprache', ru: 'Язык приложения', ur: 'ایپ کی زبان', hi: 'ऐप की भाषा', id: 'Bahasa Aplikasi', 'zh-CN': '应用语言' },
    'تغيير كلمة المرور': { en: 'Change Password', fr: 'Changer le mot de passe', tr: 'Şifre Değiştir', es: 'Cambiar contraseña', de: 'Passwort ändern', ru: 'Изменить пароль', ur: 'پاس ورڈ تبدیل کریں', hi: 'पासवर्ड बदलें', id: 'Ubah Kata Sandi', 'zh-CN': '修改密码' },
    'حفظ الرمز': { en: 'Save Password', fr: 'Enregistrer', tr: 'Kaydet', es: 'Guardar', de: 'Speichern', ru: 'Сохранить', ur: 'محفوظ کریں', hi: 'सहेजें', id: 'Simpan', 'zh-CN': '保存密码' },
    'إعدادات البحث والخريطة': { en: 'Search & Map Settings', fr: 'Paramètres recherche et carte', tr: 'Arama ve Harita Ayarları', es: 'Ajustes de búsqueda y mapa', de: 'Such- & Karteneinstellungen', ru: 'Настройки поиска и карты', ur: 'تلاش اور نقشہ سیٹنگز', hi: 'खोज और मानचित्र सेटिंग्स', id: 'Pengaturan Pencarian & Peta', 'zh-CN': '搜索与地图设置' },
    'المدينة الافتراضية': { en: 'Default City', fr: 'Ville par défaut', tr: 'Varsayılan Şehir', es: 'Ciudad predeterminada', de: 'Standardstadt', ru: 'Город по умолчанию', ur: 'ڈیفالٹ شہر', hi: 'डिफ़ॉल्ट शहर', id: 'Kota Default', 'zh-CN': '默认城市' },
    'تلقائي حسب موقعي': { en: 'Auto-detect my location', fr: 'Détection automatique', tr: 'Konumuma göre otomatik', es: 'Detectar automáticamente', de: 'Automatisch erkennen', ru: 'Автоопределение', ur: 'خودکار مقام', hi: 'स्वतः स्थान पहचानें', id: 'Deteksi otomatis', 'zh-CN': '自动检测位置' },
    'نمط الخريطة': { en: 'Map Style', fr: 'Style de carte', tr: 'Harita Stili', es: 'Estilo de mapa', de: 'Kartenstil', ru: 'Стиль карты', ur: 'نقشے کا انداز', hi: 'मैप शैली', id: 'Gaya Peta', 'zh-CN': '地图样式' },
    'شوارع (عادي)': { en: 'Streets (Standard)', fr: 'Rues (Standard)', tr: 'Sokaklar (Standart)', es: 'Calles (Estándar)', de: 'Straßen (Standard)', ru: 'Улицы (Обычная)', ur: 'سڑکیں (عام)', hi: 'सड़कें (सामान्य)', id: 'Jalan (Standar)', 'zh-CN': '街道（标准）' },
    'قمر صناعي': { en: 'Satellite', fr: 'Satellite', tr: 'Uydu', es: 'Satélite', de: 'Satellit', ru: 'Спутник', ur: 'سیٹلائٹ', hi: 'सैटेलाइट', id: 'Satelit', 'zh-CN': '卫星图' },
    'طريقة عرض النتائج': { en: 'Results View', fr: 'Affichage des résultats', tr: 'Sonuç Görünümü', es: 'Vista de resultados', de: 'Ergebnisansicht', ru: 'Вид результатов', ur: 'نتائج کا منظر', hi: 'परिणाम दृश्य', id: 'Tampilan Hasil', 'zh-CN': '结果视图' },
    'بطاقات مصغرة': { en: 'Compact Cards', fr: 'Cartes compactes', tr: 'Kompakt Kartlar', es: 'Tarjetas compactas', de: 'Kompakte Karten', ru: 'Компактные карточки', ur: 'مختصر کارڈز', hi: 'कॉम्पैक्ट कार्ड्स', id: 'Kartu Ringkas', 'zh-CN': '紧凑卡片' },
    'جدول بيانات': { en: 'Data Table', fr: 'Tableau de données', tr: 'Veri Tablosu', es: 'Tabla de datos', de: 'Datentabelle', ru: 'Таблица данных', ur: 'ڈیٹا ٹیبل', hi: 'डेटा तालिका', id: 'Tabel Data', 'zh-CN': '数据表' },
    'فلترة الهواتف': { en: 'Phone Filter', fr: 'Filtre téléphone', tr: 'Telefon Filtresi', es: 'Filtro de teléfonos', de: 'Telefonfilter', ru: 'Фильтр телефонов', ur: 'فون فلٹر', hi: 'फ़ोन फ़िल्टर', id: 'Filter Telepon', 'zh-CN': '电话筛选' },
    'عرض كل المواقع': { en: 'Show all places', fr: 'Afficher tous les lieux', tr: 'Tüm yerleri göster', es: 'Mostrar todos', de: 'Alle Orte anzeigen', ru: 'Показать все', ur: 'تمام مقامات دکھائیں', hi: 'सभी स्थान दिखाएं', id: 'Tampilkan semua', 'zh-CN': '显示所有地点' },
    'برقم هاتف فقط': { en: 'With phone only', fr: 'Avec téléphone uniquement', tr: 'Sadece telefonlu', es: 'Solo con teléfono', de: 'Nur mit Telefon', ru: 'Только с телефоном', ur: 'صرف فون نمبر والے', hi: 'केवल फ़ोन वाले', id: 'Hanya dengan HP', 'zh-CN': '仅含电话' },
    'أرقام دولية موثقة فقط': { en: 'Verified international only', fr: 'Internationaux vérifiés', tr: 'Sadece doğrulanmış', es: 'Solo verificados', de: 'Nur verifizierte', ru: 'Только проверенные', ur: 'صرف تصدیق شدہ', hi: 'केवल सत्यापित', id: 'Hanya terverifikasi', 'zh-CN': '仅限已验证号码' },
    'حفظ إعدادات المستخرج': { en: 'Save Settings', fr: 'Enregistrer les paramètres', tr: 'Ayarları Kaydet', es: 'Guardar configuración', de: 'Einstellungen speichern', ru: 'Сохранить настройки', ur: 'سیٹنگز محفوظ کریں', hi: 'सेटिंग्स सहेजें', id: 'Simpan Pengaturan', 'zh-CN': '保存设置' },
    'الشروط والأحكام والخصوصية': { en: 'Terms & Privacy', fr: 'Conditions et confidentialité', tr: 'Şartlar ve Gizlilik', es: 'Términos y privacidad', de: 'AGB & Datenschutz', ru: 'Условия и конфиденциальность', ur: 'شرائط اور رازداری', hi: 'नियम और गोपनीयता', id: 'Syarat & Privasi', 'zh-CN': '条款与隐私' },

    // Login & Location Gatekeeper
    'تسجيل الدخول': { en: 'Sign In', fr: 'Connexion', tr: 'Giriş Yap', es: 'Iniciar sesión', de: 'Anmelden', ru: 'Войти', ur: 'لاگ ان', hi: 'लॉग इन', id: 'Masuk', 'zh-CN': '登录' },
    'إنشاء حساب جديد': { en: 'Create Account', fr: 'Créer un compte', tr: 'Hesap Oluştur', es: 'Crear cuenta', de: 'Konto erstellen', ru: 'Создать аккаунт', ur: 'نیا اکاؤنٹ بنائیں', hi: 'नया खाता बनाएं', id: 'Buat Akun', 'zh-CN': '创建账户' },
    'السماح بالوصول إلى الموقع': { en: 'Allow Location Access', fr: 'Autoriser la localisation', tr: 'Konum İznini Ver', es: 'Permitir ubicación', de: 'Standort erlauben', ru: 'Разрешить геолокацию', ur: 'مقام کی اجازت دیں', hi: 'लोकेशन की अनुमति दें', id: 'Izinkan Lokasi', 'zh-CN': '允许访问位置' },
    'السماح بالموقع والدخول': { en: 'Allow Location & Enter', fr: 'Autoriser et entrer', tr: 'İzin Ver ve Gir', es: 'Permitir y entrar', de: 'Erlauben & Eintreten', ru: 'Разрешить и войти', ur: 'اجازت دیں اور داخل ہوں', hi: 'अनुमति दें और प्रवेश करें', id: 'Izinkan & Masuk', 'zh-CN': '允许并进入' },
    'يرجى السماح بالوصول إلى الموقع للدخول إلى البرنامج.': { en: 'Please allow location access to enter the app.', fr: 'Veuillez autoriser la localisation pour entrer.', tr: 'Uygulamaya girmek için konum izni verin.', es: 'Permite el acceso a la ubicación para entrar.', de: 'Bitte erlauben Sie den Standortzugriff.', ru: 'Разрешите доступ к геолокации для входа.', ur: 'ایپ میں داخل ہونے کے لیے مقام کی اجازت دیں۔', hi: 'ऐप में प्रवेश के लिए लोकेशन की अनुमति दें।', id: 'Izinkan akses lokasi untuk masuk.', 'zh-CN': '请允许访问位置以进入应用。' },

    // Placeholders
    'ابحث عن أي نشاط يدوياً (بقالة، صيدلية، مطعم، شركة...)': { en: 'Search any business (grocery, pharmacy, restaurant, company...)', fr: 'Rechercher une activité (épicerie, pharmacie, restaurant...)', tr: 'Herhangi bir işletme arayın (market, eczane, restoran...)', es: 'Buscar cualquier negocio (tienda, farmacia, restaurante...)', de: 'Beliebiges Geschäft suchen (Apotheke, Restaurant...)', ru: 'Поиск бизнеса (магазин, аптека, ресторан, компания...)', ur: 'کوئی بھی کاروبار تلاش کریں (کریانہ، فارمیسی، ریستوران...)', hi: 'कोई भी व्यवसाय खोजें (किराना, फार्मेसी, रेस्तरां...)', id: 'Cari bisnis apa saja (toko, apotek, restoran...)', 'zh-CN': '搜索任何商家（杂货店、药店、餐厅、公司...）' },
    'ابحث بالاسم، الحي، أو رقم الهاتف...': { en: 'Search by name, neighborhood, or phone...', fr: 'Rechercher par nom, quartier ou téléphone...', tr: 'İsim, mahalle veya telefonla arayın...', es: 'Buscar por nombre, barrio o teléfono...', de: 'Nach Name, Viertel oder Telefon suchen...', ru: 'Поиск по названию, району или телефону...', ur: 'نام، محلے یا فون نمبر سے تلاش کریں...', hi: 'नाम, क्षेत्र या फ़ोन नंबर से खोजें...', id: 'Cari nama, area, atau nomor HP...', 'zh-CN': '按名称、地区或电话搜索...' },
    'أدخل كلمة المرور الجديدة...': { en: 'Enter new password...', fr: 'Nouveau mot de passe...', tr: 'Yeni şifre girin...', es: 'Nueva contraseña...', de: 'Neues Passwort...', ru: 'Введите новый пароль...', ur: 'نیا پاس ورڈ درج کریں...', hi: 'नया पासवर्ड दर्ज करें...', id: 'Masukkan kata sandi baru...', 'zh-CN': '输入新密码...' }
  };

  // Dynamic partial-phrase replacements (for live scan counters like "الخلايا: 0 / 36", "صافي بدون تكرار: 120 موقع")
  const DYNAMIC_REPLACEMENTS = [
    { re: /الخلايا\s*:/g, map: { en: 'Cells:', fr: 'Cellules :', tr: 'Hücre:', es: 'Celdas:', de: 'Zellen:', ru: 'Ячейки:', ur: 'سیلز:', hi: 'सेल्स:', id: 'Sel:', 'zh-CN': '网格:' } },
    { re: /صافي بدون تكرار\s*:/g, map: { en: 'Unique places:', fr: 'Lieux uniques :', tr: 'Benzersiz:', es: 'Únicos:', de: 'Eindeutig:', ru: 'Уникальных:', ur: 'خالص مقامات:', hi: 'अद्वितीय:', id: 'Unik:', 'zh-CN': '去重结果:' } },
    { re: /جارِ البحث السريع عن/g, map: { en: 'Quick searching for', fr: 'Recherche rapide :', tr: 'Hızlı aranıyor:', es: 'Buscando rápido:', de: 'Schnellsuche:', ru: 'Быстрый поиск:', ur: 'فوری تلاش:', hi: 'त्वरित खोज:', id: 'Mencari cepat:', 'zh-CN': '正在快速搜索' } },
    { re: /تقسيم تلقائي للخلايا المزدحمة/g, map: { en: 'Auto-splitting dense cells', fr: 'Découpage auto des zones', tr: 'Yoğun hücreler bölünüyor', es: 'Dividiendo zonas densas', de: 'Dichte Zellen teilen', ru: 'Разбиение плотных ячеек', ur: 'گنجان علاقوں کی تقسیم', hi: 'घने क्षेत्र विभाजित हो रहे हैं', id: 'Membagi sel padat', 'zh-CN': '正在自动细分密集区域' } }
  ];

  let currentLang = 'ar';
  let observer = null;
  let isApplying = false;

  function translateText(raw, lang) {
    if (!raw || lang === 'ar') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (DICT[trimmed] && DICT[trimmed][lang]) {
      return raw.replace(trimmed, DICT[trimmed][lang]);
    }
    let out = raw;
    for (const rule of DYNAMIC_REPLACEMENTS) {
      if (rule.re.test(out) && rule.map[lang]) {
        out = out.replace(rule.re, rule.map[lang]);
      }
    }
    return out;
  }

  function walkAndTranslate(root, lang) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
        if (p.closest('#settingsLanguageSelect, .native-lang-select, [data-i18n-skip="1"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);

    for (const node of nodes) {
      if (node.__i18nOrig === undefined) {
        node.__i18nOrig = node.nodeValue;
      }
      const base = node.__i18nOrig;
      const target = lang === 'ar' ? base : translateText(base, lang);
      if (node.nodeValue !== target) {
        node.nodeValue = target;
      }
    }

    // Translate placeholders & titles
    if (root.querySelectorAll) {
      root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
        if (el.dataset.i18nOrigPh === undefined) {
          el.dataset.i18nOrigPh = el.getAttribute('placeholder') || '';
        }
        const origPh = el.dataset.i18nOrigPh;
        const nextPh = lang === 'ar' ? origPh : translateText(origPh, lang);
        if (el.getAttribute('placeholder') !== nextPh) {
          el.setAttribute('placeholder', nextPh);
        }
      });
    }
  }

  function syncAllLanguageSelects(lang) {
    document.querySelectorAll('#settingsLanguageSelect, .native-lang-select').forEach((sel) => {
      if (sel.value !== lang) sel.value = lang;
    });
  }

  function mountNativeSelectIntoSlot(slotId) {
    const slot = document.getElementById(slotId);
    if (!slot || slot.querySelector('.native-lang-select')) return;
    slot.innerHTML = '';
    const sel = document.createElement('select');
    sel.className = 'native-lang-select w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs font-bold text-white focus:outline-none cursor-pointer';
    sel.setAttribute('aria-label', 'Language / اللغة');
    sel.setAttribute('data-i18n-skip', '1');
    for (const opt of LANG_OPTIONS) {
      const o = document.createElement('option');
      o.value = opt.code;
      o.textContent = opt.label;
      sel.appendChild(o);
    }
    sel.value = currentLang;
    sel.addEventListener('change', () => window.applyNativeAppLanguage(sel.value));
    slot.appendChild(sel);
  }

  window.applyNativeAppLanguage = function (langCode) {
    const code = LANG_OPTIONS.some((l) => l.code === langCode) ? langCode : 'ar';
    currentLang = code;
    try {
      localStorage.setItem(STORAGE_KEY, code);
      // Clear any leftover Google Translate cookie so external GT widget NEVER activates
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; domain=' + window.location.hostname + '; path=/';
    } catch (_) {}

    document.documentElement.lang = code;
    document.documentElement.dir = RTL_LANGS.has(code) ? 'rtl' : 'ltr';
    syncAllLanguageSelects(code);

    isApplying = true;
    try {
      walkAndTranslate(document.body, code);
    } finally {
      isApplying = false;
    }
  };

  window.applySettingsLanguageSelection = function (langCode) {
    window.applyNativeAppLanguage(langCode);
  };

  function startObserver() {
    if (observer || !document.body) return;
    let raf = null;
    observer = new MutationObserver(() => {
      if (isApplying || currentLang === 'ar') return;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        isApplying = true;
        try {
          walkAndTranslate(document.body, currentLang);
        } finally {
          isApplying = false;
        }
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function initNativeI18n() {
    let saved = 'ar';
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s && LANG_OPTIONS.some((l) => l.code === s)) saved = s;
    } catch (_) {}
    mountNativeSelectIntoSlot('sidebarTranslateSlot');
    mountNativeSelectIntoSlot('loginTranslateSlot');
    window.applyNativeAppLanguage(saved);
    startObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNativeI18n);
  } else {
    initNativeI18n();
  }
})();
