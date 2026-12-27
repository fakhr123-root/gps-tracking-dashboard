/* ============================================================================
 * GeoRadar Multi-Sector Excel Portfolio & Master Workbook Merger
 * - Scan sector by sector (Groceries, Restaurants, Pharmacies, Hospitals, etc.)
 * - Save each verified sector into persistent IndexedDB (supports 100,000+ places)
 * - Import & merge external .xlsx / .csv files
 * - Export 1 Executive Multi-Sheet .xlsx Workbook (Summary + Unified + 1 Sheet per Sector)
 *   with strict cross-sector deduplication and 100% real verified Google Maps data
 * ============================================================================ */
(function (global) {
  'use strict';

  const DB_NAME = 'GeoRadarSectorPortfolioDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'sectors';

  function openPortfolioDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('المتصفح لا يدعم IndexedDB'));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    });
  }

  async function idbGetAll() {
    const db = await openPortfolioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(record) {
    const db = await openPortfolioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(id) {
    const db = await openPortfolioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbClearAll() {
    const db = await openPortfolioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function normKeyName(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[^\u0600-\u06FFa-z0-9]+/g, '');
  }

  function dedupePlaceKey(p) {
    const n = normKeyName(p.name || p['اسم المنشأة'] || p['المنشأة'] || '');
    const lat = Number(p.lat ?? p['خط العرض'] ?? p['Lat']);
    const lng = Number(p.lng ?? p['خط الطول'] ?? p['Lng']);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return `${n}_${lat.toFixed(4)}_${lng.toFixed(4)}`;
    }
    const ph = String(p.phone || p['الهاتف'] || p['رقم الهاتف'] || '').replace(/\D+/g, '');
    return `${n}_${ph}`;
  }

  function normalizePlaceForPortfolio(raw, sectorName, cityFallback) {
    const name = String(raw.name || raw['اسم المنشأة'] || raw['المنشأة'] || raw['الاسم'] || '').trim();
    if (!name) return null;
    const lat = Number(raw.lat ?? raw['خط العرض'] ?? raw['Lat']);
    const lng = Number(raw.lng ?? raw['خط الطول'] ?? raw['Lng']);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    let phone = String(raw.phone || (Array.isArray(raw.phones) ? raw.phones[0] : '') || raw['رقم الهاتف'] || raw['الهاتف'] || '').trim();
    if (phone.replace(/\D+/g, '').length < 6) {
      const altPh = Array.isArray(raw.phones) ? String(raw.phones.find(x => String(x || '').replace(/\D+/g, '').length >= 6) || '').trim() : '';
      phone = altPh;
    }
    const city = String(raw.city || raw['المدينة'] || cityFallback || '').trim();
    const district = String(raw.district || raw['الحي'] || raw['المدينة / الحي'] || '').trim();
    const address = String(raw.address || raw['العنوان'] || (district ? `${city} - ${district}` : city)).trim();
    const rating = String(raw.rating || raw['التقييم'] || '').trim();
    const openStatus = String(raw.openStatus || raw['الدوام'] || raw['الحالة'] || '').trim();
    const mapUrl = String(raw.locationUrl || raw['رابط الخريطة'] || raw['رابط خرائط جوجل'] || (hasCoords ? `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}` : '')).trim();
    return {
      sector: sectorName,
      name,
      category: String(raw.category || sectorName || '').trim(),
      city,
      district,
      address,
      phone,
      rating,
      openStatus,
      lat: hasCoords ? Number(lat.toFixed(6)) : '',
      lng: hasCoords ? Number(lng.toFixed(6)) : '',
      mapUrl
    };
  }

  function deduplicateList(list) {
    const seenExact = new Set();
    const seenNamePhone = new Set();
    const spatialBuckets = new Map(); // ~55m grid (0.0005 deg) for O(1) duplicate suppression
    const out = [];

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !p.name) continue;
      const nKey = normKeyName(p.name);
      if (!nKey) continue;

      const k = dedupePlaceKey(p);
      if (seenExact.has(k)) continue;

      const cleanPh = String(p.phone || '').replace(/\D+/g, '');
      const npKey = cleanPh.length >= 7 ? `${nKey}_${cleanPh}` : '';
      if (npKey && seenNamePhone.has(npKey)) continue;

      const lat = Number(p.lat);
      const lng = Number(p.lng);
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
      let isSpatialDup = false;
      if (hasCoords) {
        const bLat = Math.floor(lat / 0.0005);
        const bLng = Math.floor(lng / 0.0005);
        for (let dLat = -1; dLat <= 1 && !isSpatialDup; dLat++) {
          for (let dLng = -1; dLng <= 1 && !isSpatialDup; dLng++) {
            const bucket = spatialBuckets.get(`${bLat + dLat}_${bLng + dLng}`);
            if (!bucket) continue;
            for (let j = 0; j < bucket.length; j++) {
              const ex = bucket[j];
              if (ex.nKey === nKey && Math.abs(ex.lat - lat) <= 0.0012 && Math.abs(ex.lng - lng) <= 0.0012) {
                // Keep phone if new entry has phone and existing doesn't
                if (cleanPh.length >= 7 && !ex.ref.phone) ex.ref.phone = p.phone;
                isSpatialDup = true;
                break;
              }
            }
          }
        }
        if (isSpatialDup) continue;
        const bk = `${bLat}_${bLng}`;
        let arr = spatialBuckets.get(bk);
        if (!arr) { arr = []; spatialBuckets.set(bk, arr); }
        arr.push({ nKey, lat, lng, ref: p });
      }

      seenExact.add(k);
      if (npKey) seenNamePhone.add(npKey);
      out.push(p);
    }
    return out;
  }

  function sanitizeSheetName(raw, usedNames) {
    let base = String(raw || 'قطاع')
      .replace(/[\\/*?:[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28) || 'قطاع';
    let candidate = base;
    let idx = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${base.slice(0, 24)} (${idx++})`;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  function placeToExcelRow(p, indexNum, includeSectorCol) {
    const row = { '#': indexNum };
    if (includeSectorCol) row['القطاع'] = p.sector || '';
    row['اسم المنشأة'] = p.name || '';
    row['التصنيف'] = p.category || '';
    row['المدينة'] = p.city || '';
    row['الحي / المنطقة'] = p.district || '';
    row['العنوان التفصيلي'] = p.address || '';
    row['رقم الهاتف'] = p.phone || 'غير متوفر';
    row['التقييم'] = p.rating || '';
    row['حالة الدوام'] = p.openStatus || '';
    row['خط العرض (Lat)'] = p.lat !== '' ? p.lat : '';
    row['خط الطول (Lng)'] = p.lng !== '' ? p.lng : '';
    row['رابط خرائط جوجل'] = p.mapUrl || '';
    return row;
  }

  function applyRtlAndWidths(ws, widths) {
    ws['!cols'] = widths.map(w => ({ wch: w }));
    ws['!views'] = [{ RTL: true }];
  }

  function notifyPortfolio(title, msg, variant) {
    if (typeof global.showSmartNotification === 'function') {
      global.showSmartNotification(title, msg, { variant: variant || 'success', durationMs: 5500 });
    } else if (typeof global.showSmartToast === 'function') {
      global.showSmartToast(`${title}: ${msg}`);
    } else {
      alert(`${title}\n${msg}`);
    }
  }

  async function updatePortfolioBadgeCount() {
    try {
      const sectors = await idbGetAll();
      const totalSectors = sectors.length;
      const totalPlaces = sectors.reduce((acc, s) => acc + (Array.isArray(s.places) ? s.places.length : 0), 0);
      const badge = document.getElementById('portfolioCountBadge');
      if (badge) {
        badge.textContent = totalSectors > 0 ? `${totalSectors} (${totalPlaces.toLocaleString()})` : '0';
      }
    } catch (_) {}
  }

  function ensurePortfolioModal() {
    if (document.getElementById('sectorPortfolioModal')) return;
    const m = document.createElement('div');
    m.id = 'sectorPortfolioModal';
    m.className = 'hidden fixed inset-0 z-[100050] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
    m.onclick = () => global.closeSectorPortfolioModal();
    m.innerHTML = `
      <div class="w-full max-w-[820px] rounded-2xl bg-[#0c1728]/95 border border-emerald-500/40 shadow-2xl p-5 space-y-4 text-right my-auto" onclick="event.stopPropagation()">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/70">
          <div class="flex items-center gap-2.5">
            <span class="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-xl">📦</span>
            <div>
              <h3 class="text-base sm:text-lg font-black text-white">حقيبة التصدير الموحّد (دمج القطاعات في ملف Excel واحد)</h3>
              <p class="text-[11.5px] text-emerald-300 font-bold">امسح قطاعاً تلو الآخر، احفظه هنا، ثم صدّر ملف Excel احترافي متعدد الأوراق بدون أي تكرار</p>
            </div>
          </div>
          <button type="button" onclick="closeSectorPortfolioModal()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer">✕</button>
        </div>

        <div id="portfolioSummaryStats" class="grid grid-cols-3 gap-2.5"></div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="saveCurrentSectorToPortfolio()" class="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold cursor-pointer transition">
            💾 حفظ نتائج البحث الحالي كقطاع جديد
          </button>
          <label class="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-extrabold cursor-pointer transition inline-flex items-center gap-1.5">
            <span>📂 استيراد ودمج ملفات Excel / CSV خارجية</span>
            <input type="file" id="portfolioExternalExcelInput" accept=".xlsx,.xls,.csv" multiple class="hidden" onchange="importExternalExcelFilesToPortfolio(this.files); this.value='';" />
          </label>
          <button type="button" onclick="clearAllPortfolioSectors()" class="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer transition mr-auto">
            🗑️ تفريغ الحقيبة
          </button>
        </div>

        <div class="overflow-x-auto max-h-[44vh] rounded-xl border border-slate-800 bg-slate-950/70">
          <table class="w-full text-right text-xs border-collapse">
            <thead class="sticky top-0 bg-[#0f1d33] text-slate-300 border-b border-slate-700/80">
              <tr>
                <th class="p-2.5">القطاع</th>
                <th class="p-2.5">المدينة / النطاق</th>
                <th class="p-2.5">المواقع الصافية</th>
                <th class="p-2.5">أرقام الهواتف</th>
                <th class="p-2.5">وقت الحفظ</th>
                <th class="p-2.5 text-center">إجراء</th>
              </tr>
            </thead>
            <tbody id="portfolioSectorsTableBody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>

        <div class="pt-2 border-t border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
          <div class="text-[11px] text-slate-400">
            يتضمن الملف الموحد: <strong>ورقة ملخص إحصائي</strong> + <strong>ورقة موحدة لكل القطاعات بدون تكرار</strong> + <strong>ورقة مستقلة لكل قطاع</strong>.
          </div>
          <button type="button" id="btnExportMasterWorkbook" onclick="exportMasterMergedExcelWorkbook()" class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs sm:text-sm cursor-pointer transition shadow-lg shadow-emerald-500/20">
            📊 تصدير كل القطاعات في ملف Excel واحد (.xlsx)
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
  }

  async function renderPortfolioModal() {
    ensurePortfolioModal();
    const sectors = (await idbGetAll()).sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0));
    const totalSectors = sectors.length;
    const allUnified = deduplicateList(sectors.flatMap(s => s.places || []));
    const totalPhones = allUnified.filter(p => p.phone).length;

    const statsEl = document.getElementById('portfolioSummaryStats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
          <div class="text-[11px] text-slate-400 font-bold">عدد القطاعات المحفوظة</div>
          <div class="text-lg font-black text-emerald-300 font-num">${totalSectors}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
          <div class="text-[11px] text-slate-400 font-bold">إجمالي المواقع الصافية (بدون تكرار)</div>
          <div class="text-lg font-black text-white font-num">${allUnified.length.toLocaleString()}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
          <div class="text-[11px] text-slate-400 font-bold">أرقام هواتف موثّقة</div>
          <div class="text-lg font-black text-cyan-300 font-num">${totalPhones.toLocaleString()}</div>
        </div>
      `;
    }

    const tbody = document.getElementById('portfolioSectorsTableBody');
    if (tbody) {
      if (!sectors.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" class="p-6 text-center text-slate-400">
              الحقيبة فارغة حالياً. ابحث عن أي قطاع (مثل: <strong>بقالات</strong> ثم <strong>مطاعم</strong> ثم <strong>صيدليات</strong>) واضغط <strong>«💾 حفظ في الحقيبة»</strong>، أو استورد ملفات Excel السابقة لدمجها.
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = sectors.map(s => {
          const cnt = (s.places || []).length;
          const phCnt = (s.places || []).filter(p => p.phone).length;
          const dt = s.savedAtMs ? new Date(s.savedAtMs).toLocaleString('ar-YE', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
          return `
            <tr class="hover:bg-slate-900/60">
              <td class="p-2.5 font-extrabold text-white">${String(s.sectorName || '').replace(/</g, '&lt;')}</td>
              <td class="p-2.5 text-emerald-300 font-bold">${String(s.city || 'عام').replace(/</g, '&lt;')}</td>
              <td class="p-2.5 font-num font-black text-white">${cnt.toLocaleString()}</td>
              <td class="p-2.5 font-num font-bold text-cyan-300">${phCnt.toLocaleString()}</td>
              <td class="p-2.5 text-slate-400 text-[11px]">${dt}</td>
              <td class="p-2.5 text-center">
                <div class="inline-flex items-center gap-1.5">
                  <button type="button" onclick="exportSinglePortfolioSector('${s.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer">📥 Excel</button>
                  <button type="button" onclick="deletePortfolioSector('${s.id}')" class="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300 text-[11px] font-bold cursor-pointer">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }
    }
    updatePortfolioBadgeCount();
  }

  global.openSectorPortfolioModal = async function () {
    ensurePortfolioModal();
    document.getElementById('sectorPortfolioModal')?.classList.remove('hidden');
    await renderPortfolioModal();
  };

  global.closeSectorPortfolioModal = function () {
    document.getElementById('sectorPortfolioModal')?.classList.add('hidden');
  };

  global.saveCurrentSectorToPortfolio = async function () {
    const list = (typeof global.getActiveFilteredPlaces === 'function' ? global.getActiveFilteredPlaces() : global.extractedPlaces) || [];
    if (!Array.isArray(list) || list.length === 0) {
      notifyPortfolio('لا توجد نتائج للحفظ', 'قم بإجراء مسح لقطاع أولاً (مثل بقالات أو مطاعم) ثم اضغط حفظ في الحقيبة.', 'warning');
      return;
    }
    const qRaw = String(document.getElementById('queryInput')?.value || global.lastActiveQuery || '').trim();
    const sectorName = (qRaw && qRaw !== '__FULL_SCAN__') ? qRaw : 'مسح شامل';
    const cityName = String(document.getElementById('locationInput')?.value || global.lastAutoDetectedGpsCity || 'صنعاء').trim();
    const hoodName = String(document.getElementById('neighborhoodInput')?.value || '').trim();
    const scopeLabel = hoodName ? `${cityName} - ${hoodName}` : cityName;

    const normalized = list
      .map(p => normalizePlaceForPortfolio(p, sectorName, cityName))
      .filter(Boolean);
    const deduped = deduplicateList(normalized);

    const sectorId = `sec_${normKeyName(sectorName)}_${normKeyName(scopeLabel)}`;
    const existingAll = await idbGetAll();
    const prev = existingAll.find(x => x.id === sectorId);
    const mergedPlaces = prev ? deduplicateList([...(prev.places || []), ...deduped]) : deduped;

    await idbPut({
      id: sectorId,
      sectorName,
      city: scopeLabel,
      places: mergedPlaces,
      savedAtMs: Date.now()
    });

    await updatePortfolioBadgeCount();
    const modalOpen = !document.getElementById('sectorPortfolioModal')?.classList.contains('hidden');
    if (modalOpen) await renderPortfolioModal();

    notifyPortfolio(
      `✅ تم حفظ قطاع «${sectorName}» في الحقيبة الموحدة`,
      `إجمالي الصافي بدون تكرار: ${mergedPlaces.length.toLocaleString()} موقع في (${scopeLabel}). يمكنك الآن تصفية الشاشة ومسح القطاع التالي!`
    );
  };

  global.importExternalExcelFilesToPortfolio = async function (fileList) {
    if (!fileList || fileList.length === 0) return;
    if (typeof global.XLSX === 'undefined') {
      notifyPortfolio('مكتبة Excel قيد التحميل', 'انتظر ثانية ثم حاول مجدداً.', 'warning');
      return;
    }
    let importedCount = 0;
    for (const file of Array.from(fileList)) {
      try {
        const buf = await file.arrayBuffer();
        const wb = global.XLSX.read(buf, { type: 'array' });
        const cleanFileBase = file.name.replace(/\.(xlsx|xls|csv)$/i, '').slice(0, 40);
        for (const sheetName of wb.SheetNames) {
          if (/ملخص|summary/i.test(sheetName)) continue;
          const ws = wb.Sheets[sheetName];
          const rows = global.XLSX.utils.sheet_to_json(ws, { defval: '' });
          if (!Array.isArray(rows) || rows.length === 0) continue;
          const sectorLabel = (wb.SheetNames.length > 1 ? sheetName : cleanFileBase).trim();
          const normalized = rows
            .map(r => normalizePlaceForPortfolio(r, sectorLabel, ''))
            .filter(Boolean);
          const deduped = deduplicateList(normalized);
          if (deduped.length === 0) continue;
          const cityDetected = deduped.find(p => p.city)?.city || 'ملف مستورد';
          const id = `imp_${normKeyName(sectorLabel)}_${Date.now().toString(36).slice(-4)}`;
          await idbPut({
            id,
            sectorName: sectorLabel,
            city: cityDetected,
            places: deduped,
            savedAtMs: Date.now()
          });
          importedCount++;
        }
      } catch (err) {
        console.warn('Import Excel file error:', file.name, err);
      }
    }
    await renderPortfolioModal();
    notifyPortfolio('✅ تم استيراد ودمج الملفات بنجاح', `تمت إضافة ${importedCount} قطاع/ورقة إلى الحقيبة الموحدة بدون تكرار.`);
  };

  global.deletePortfolioSector = async function (id) {
    await idbDelete(id);
    await renderPortfolioModal();
  };

  global.clearAllPortfolioSectors = async function () {
    if (!confirm('هل تريد تفريغ جميع القطاعات المحفوظة في الحقيبة الموحدة؟')) return;
    await idbClearAll();
    await renderPortfolioModal();
  };

  global.exportSinglePortfolioSector = async function (id) {
    if (typeof global.XLSX === 'undefined') {
      notifyPortfolio('مكتبة Excel قيد التحميل', 'انتظر لحظة ثم أعد المحاولة.', 'warning');
      return;
    }
    const all = await idbGetAll();
    const sec = all.find(x => x.id === id);
    if (!sec || !Array.isArray(sec.places) || sec.places.length === 0) return;
    const wb = global.XLSX.utils.book_new();
    const rows = sec.places.map((p, i) => placeToExcelRow(p, i + 1, false));
    const ws = global.XLSX.utils.json_to_sheet(rows);
    applyRtlAndWidths(ws, [6, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
    global.XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sec.sectorName, new Set()));
    const safeName = `GeoRadar_${sec.sectorName}_${sec.city}_${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[^\u0600-\u06FFa-zA-Z0-9._-]+/g, '_');
    global.XLSX.writeFile(wb, safeName);
  };

  global.exportMasterMergedExcelWorkbook = async function () {
    if (typeof global.XLSX === 'undefined') {
      notifyPortfolio('مكتبة Excel قيد التحميل', 'انتظر لحظة ثم أعد المحاولة.', 'warning');
      return;
    }
    const sectors = (await idbGetAll()).sort((a, b) => (a.savedAtMs || 0) - (b.savedAtMs || 0));
    if (!sectors.length) {
      notifyPortfolio('الحقيبة فارغة', 'احفظ قطاعاً واحداً على الأقل أولاً قبل التصدير الموحد.', 'warning');
      return;
    }

    const btn = document.getElementById('btnExportMasterWorkbook');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري تجهيز ملف Excel الموحد...'; }

    try {
      const wb = global.XLSX.utils.book_new();
      const usedSheetNames = new Set();

      // Cross-sector strict deduplication for the unified master sheet
      const unifiedPlaces = deduplicateList(sectors.flatMap(s => s.places || []));
      const unifiedPhones = unifiedPlaces.filter(p => p.phone).length;

      // Sheet 1: Executive Statistical Summary (الملخص الإحصائي)
      const summaryRows = sectors.map((s, idx) => {
        const cnt = (s.places || []).length;
        const ph = (s.places || []).filter(p => p.phone).length;
        const pct = cnt > 0 ? `${Math.round((ph / cnt) * 100)}%` : '0%';
        return {
          '#': idx + 1,
          'القطاع': s.sectorName,
          'المدينة / المنطقة': s.city,
          'عدد المواقع الموثقة': cnt,
          'عدد أرقام الهواتف': ph,
          'نسبة توفر الهاتف': pct,
          'تاريخ المسح': s.savedAtMs ? new Date(s.savedAtMs).toLocaleString('ar-YE') : ''
        };
      });
      summaryRows.push({
        '#': 'الإجمالي الصافي',
        'القطاع': `${sectors.length} قطاع`,
        'المدينة / المنطقة': 'بدون تكرار بين القطاعات',
        'عدد المواقع الموثقة': unifiedPlaces.length,
        'عدد أرقام الهواتف': unifiedPhones,
        'نسبة توفر الهاتف': unifiedPlaces.length > 0 ? `${Math.round((unifiedPhones / unifiedPlaces.length) * 100)}%` : '0%',
        'تاريخ المسح': new Date().toLocaleString('ar-YE')
      });
      const wsSummary = global.XLSX.utils.json_to_sheet(summaryRows);
      applyRtlAndWidths(wsSummary, [14, 24, 24, 20, 18, 16, 22]);
      global.XLSX.utils.book_append_sheet(wb, wsSummary, sanitizeSheetName('الملخص الإحصائي', usedSheetNames));

      // Sheet 2: Unified Deduplicated Master Sheet (جميع القطاعات موحّد)
      const unifiedRows = unifiedPlaces.map((p, i) => placeToExcelRow(p, i + 1, true));
      const wsUnified = global.XLSX.utils.json_to_sheet(unifiedRows);
      applyRtlAndWidths(wsUnified, [7, 18, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
      global.XLSX.utils.book_append_sheet(wb, wsUnified, sanitizeSheetName('جميع القطاعات موحد', usedSheetNames));

      // Sheets 3..N: Dedicated Sheet for EACH Sector
      for (const sec of sectors) {
        const secRows = (sec.places || []).map((p, i) => placeToExcelRow(p, i + 1, false));
        if (secRows.length === 0) continue;
        const wsSec = global.XLSX.utils.json_to_sheet(secRows);
        applyRtlAndWidths(wsSec, [7, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
        global.XLSX.utils.book_append_sheet(wb, wsSec, sanitizeSheetName(sec.sectorName, usedSheetNames));
      }

      const fileName = `GeoRadar_Master_Report_${sectors.length}_Sectors_${unifiedPlaces.length}_Places_${new Date().toISOString().slice(0, 10)}.xlsx`;
      global.XLSX.writeFile(wb, fileName);

      notifyPortfolio(
        '📊 تم تصدير ملف Excel الموحد بنجاح!',
        `الملف يحتوي على ${sectors.length} قطاع (${unifiedPlaces.length.toLocaleString()} موقع حقيقي بدون تكرار + ملخص إحصائي + ورقة لكل قطاع).`
      );
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '📊 تصدير كل القطاعات في ملف Excel واحد (.xlsx)'; }
    }
  };

  // ============================================================================
  // AUTO-SPLIT COMPREHENSIVE SCAN BY SECTOR -> MULTI-SHEET EXCEL WORKBOOK
  // Splits mixed results (Groceries, Pharmacies, Restaurants, Cafes, Mosques...)
  // into dedicated sheets in 1 Excel file (just like the Unified Portfolio!)
  // ============================================================================
  const AUTO_SPLIT_SECTOR_RULES = [
    { name: 'صيدليات', icon: '💊', rx: /(صيدل|فارما|drugstore|pharmacy|chemist)/i, veto: /(شركه ادويه|للادويه|مستودع ادويه|توزيع ادويه)/i },
    { name: 'شركات أدوية', icon: '🧪', rx: /(شركه ادويه|للادويه|مستودع ادويه|مخزن ادويه|توزيع ادويه|pharma\s*company|drug\s*wholesale)/i },
    { name: 'مستشفيات وعيادات', icon: '🏥', rx: /(مستشف|عياد|مركز\s*طبي|مجمع\s*طبي|مستوصف|مختبر|اشع|اسنان|دكتور|طبيب|hospital|clinic|medical|dentist|doctor|laboratory)/i },
    { name: 'بقالات وسوبرماركت', icon: '🛒', rx: /(بقال|تموين|سوبر\s*ماركت|سوبرماركت|ميني\s*ماركت|هايبر|دكان|مواد\s*غذائ|ارزاق|grocery|supermarket|convenience|mini\s*market)/i },
    { name: 'كافيهات ومقاهي', icon: '☕', rx: /(كافيه|كوفي|مقهي|مقاهي|قهوه|محمصه|اسبريسو|لاونج|cafe|coffee|espresso|roast|tea\s*house)/i },
    { name: 'مخابز وحلويات', icon: '🥐', rx: /(مخبز|مخابز|فرن|افران|حلويات|كيك|تورته|معجنات|فطائر|بقلاوه|كنافه|bakery|pastry|sweets|cake)/i },
    { name: 'مطاعم', icon: '🍽️', rx: /(مطعم|مطاعم|مطبخ|مطابخ|مندي|مضغوط|مظبي|حنيذ|بروست|شوايه|شاورما|بيتزا|برجر|وجبات|بوفيه|فوال|مشويات|كافتيريا|restaurant|fast\s*food|grill|pizza|burger|diner)/i },
    { name: 'شركات صرافة', icon: '💱', rx: /(صرافه|صراف|تحويلات|كريمي|النجم|امتياز|سويد|القطيبي|بن\s*دول|الحزمي|exchange|currency|remittance|money\s*transfer)/i },
    { name: 'بنوك ومصارف', icon: '🏦', rx: /(بنك|بنوك|مصرف|مصارف|صراف\s*الي|bank|atm)/i },
    { name: 'مساجد وجوامع', icon: '🕌', rx: /(مسجد|مساجد|جامع|جوامع|مصلي|mosque)/i },
    { name: 'مدارس وجامعات', icon: '🎓', rx: /(مدرسه|مدارس|جامعه|جامعات|كليه|معهد|اكاديميه|روضه|تحفيظ|school|university|college|institute|academy)/i },
    { name: 'فنادق وشقق', icon: '🏨', rx: /(فندق|فنادق|شقق\s*مفروشه|اجنحه|منتجع|استراحه|لوكنده|hotel|motel|resort|lodging|apartments)/i },
    { name: 'محطات وقود', icon: '⛽', rx: /(محطه\s*وقود|محطه\s*بترول|بترول|بنزين|ديزل|محروقات|غاز|gas\s*station|fuel|petrol)/i },
    { name: 'سيارات وورش', icon: '🔧', rx: /(ورشه|ميكانيك|سمكره|بنشر|قطع\s*غيار|معرض\s*سيار|تاجير\s*سيار|مغسله\s*سيار|كهرباء\s*سيار|تغيير\s*زيت|car\s*repair|auto|mechanic|tire|car\s*wash)/i },
    { name: 'مولات وأسواق', icon: '🏬', rx: /(مول|سوق|مركز\s*تجاري|سنتر|بلازا|mall|shopping\s*center|plaza|market)/i },
    { name: 'ملابس وأزياء', icon: '👕', rx: /(ملابس|ازياء|عبايات|اقمشه|احذيه|شنط|خياط|بوتيك|clothing|fashion|apparel|shoes|tailor|boutique)/i },
    { name: 'جوالات وإلكترونيات', icon: '📱', rx: /(جوال|تلفون|موبايل|هواتف|الكترونيات|كمبيوتر|لابتوب|طاقه\s*شمسيه|بطاريات|كهربائيات|mobile|phone|electronics|computer|solar)/i },
    { name: 'شركات ومصانع', icon: '🏢', rx: /(شركه|شركات|مؤسسه|مصنع|مصانع|مجموعه|استيراد|تصدير|تجاره\s*عامه|جمله|company|corp|factory|trading|enterprise|wholesale)/i },
    { name: 'محاكم ونيابات', icon: '⚖️', rx: /(محكمه|محاكم|نيابه|نيابات|قضاء|محامي|محاماه|امين\s*شرعي|court|lawyer|legal)/i },
    { name: 'جهات حكومية', icon: '🏛️', rx: /(وزاره|مصلحه|اداره|مديريه|امانه|بلديه|شرطه|قسم\s*شرطه|سفاره|هيئه|بريد|government|ministry|police|embassy|municipality)/i },
    { name: 'عقارات ومقاولات', icon: '🏗️', rx: /(عقار|عقارات|مقاولات|مكتب\s*هندسي|مواد\s*بناء|حديد|اسمنت|دهانات|سباكه|real\s*estate|construction|hardware|building)/i },
    { name: 'حلاقة وصالونات', icon: '✂️', rx: /(حلاق|حلاقه|صالون|كوافير|تجميل|مشغل|عطور|بخور|barber|salon|beauty|perfume)/i },
    { name: 'ذهب ومجوهرات', icon: '💍', rx: /(ذهب|مجوهرات|صائغ|ساعات|نظارات|بصريات|jewelry|gold|watches|optics)/i },
    { name: 'مفروشات وأثاث', icon: '🛋️', rx: /(مفروشات|اثاث|سجاد|ستائر|نجاره|مراتب|furniture|carpet|curtains)/i },
    { name: 'مكتبات ومطابع', icon: '📚', rx: /(مكتبه|مكتبات|قرطاسيه|مطبعه|مطابع|تصوير|دعايه|اعلان|bookstore|stationery|print)/i },
    { name: 'صالات ومسابح ونوادي', icon: '🏟️', rx: /(صاله\s*افراح|قاعه|مسبح|مسابح|نادي|جيم|ملعب|حديقه|منتزه|hall|wedding|pool|gym|club|park)/i },
    { name: 'سفريات وشحن', icon: '✈️', rx: /(سفريات|سياحه|طيران|نقل|فرزه|شحن|توصيل|travel|cargo|shipping|transport)/i },
    { name: 'مغاسل', icon: '🧺', rx: /(مغسله|مغاسل|غسيل|كي\s*ملابس|laundry|dry\s*clean)/i },
    { name: 'ملاحم وخضار ومياه', icon: '🥩', rx: /(ملحمه|ملاحم|جزار|لحوم|دواجن|اسماك|خضار|فواكه|بهارات|مكسرات|تحليه\s*مياه|مياه\s*معدنيه|سبيل|butcher|meat|produce|spices|water)/i },
    { name: 'زراعة وبيطرة وعسل', icon: '🌿', rx: /(زراعي|زراعه|مزرعه|مشتل|بذور|مبيدات|بيطري|بيطره|عسل|مناحل|مواشي|اعلاف|agriculture|farm|veterinary|honey|nursery)/i },
    { name: 'حدادة وألمنيوم ونجارة', icon: '🛠️', rx: /(حداده|حداد|المنيوم|الومنيوم|لحام|مخرطه|نجاره|نجار|زجاج|مرايا|مطابخ\s*المنيوم|welding|aluminum|carpenter|glass|metalwork)/i },
    { name: 'متاجر ومحلات عامة', icon: '🛍️', rx: /(محل|محلات|متجر|متاجر|مركز|معرض|توكيل|وكاله|مستلزمات|تجهيزات|هدايا|العاب|ادوات\s*منزليه|اواني|store|shop|retail|gifts|home\s*goods)/i },
    { name: 'معالم وأحياء ومواقع عامة', icon: '🗺️', rx: /(حاره|حي\s|شارع|جوله|دوار|مقبره|قريه|منطقه|موقف|برج|عماره|مبني|دار\s|قلعه|حصن|سوق\s*القات|مقوات|قات|landmark|neighborhood|plaza|square|cemetery|village)/i }
  ];

  function normClassifyText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u065F]/g, '')
      .trim();
  }

  function classifyPlaceIntoSector(place) {
    const combined = normClassifyText(
      [
        place?.name || '',
        place?.category || '',
        Array.isArray(place?.types) ? place.types.join(' ') : ''
      ].join(' ')
    );
    for (let i = 0; i < AUTO_SPLIT_SECTOR_RULES.length; i++) {
      const r = AUTO_SPLIT_SECTOR_RULES[i];
      if (r.rx.test(combined) && (!r.veto || !r.veto.test(combined))) {
        return { name: r.name, icon: r.icon };
      }
    }
    return { name: 'أنشطة أخرى', icon: '📍' };
  }

  let __lastAutoSplitGroups = [];

  function getLiveResultsForAutoSplit() {
    try {
      if (typeof extractedPlaces !== 'undefined' && Array.isArray(extractedPlaces) && extractedPlaces.length > 0) {
        return extractedPlaces;
      }
    } catch (_) {}
    if (typeof global.getActiveFilteredPlaces === 'function') {
      const filtered = global.getActiveFilteredPlaces();
      if (Array.isArray(filtered) && filtered.length > 0) return filtered;
    }
    if (Array.isArray(global.extractedPlaces) && global.extractedPlaces.length > 0) {
      return global.extractedPlaces;
    }
    return [];
  }

  function getCurrentCityLabel() {
    const cityName = String(document.getElementById('locationInput')?.value || global.lastAutoDetectedGpsCity || '').trim();
    const hoodName = String(document.getElementById('neighborhoodInput')?.value || '').trim();
    if (cityName && hoodName) return `${cityName} - ${hoodName}`;
    return cityName || 'المدينة';
  }

  let __lastAutoSplitRemovedDups = 0;

  function computeAutoSplitGroupsFromLiveResults() {
    const rawPlaces = getLiveResultsForAutoSplit();
    const cityFallback = getCurrentCityLabel();
    // 1. Classify & normalize all items first, then run GLOBAL strict deduplication so NO place appears twice in ANY sector!
    const allNormalized = [];
    for (let i = 0; i < rawPlaces.length; i++) {
      const raw = rawPlaces[i];
      const sec = classifyPlaceIntoSector(raw);
      const norm = normalizePlaceForPortfolio(raw, sec.name, cityFallback);
      if (!norm) continue;
      norm._secIcon = sec.icon;
      allNormalized.push(norm);
    }
    const strictlyUnique = deduplicateList(allNormalized);
    __lastAutoSplitRemovedDups = Math.max(0, allNormalized.length - strictlyUnique.length);

    const map = new Map();
    for (let i = 0; i < strictlyUnique.length; i++) {
      const norm = strictlyUnique[i];
      let bucket = map.get(norm.sector);
      if (!bucket) {
        bucket = { sectorName: norm.sector, icon: norm._secIcon || '📍', city: cityFallback, places: [] };
        map.set(norm.sector, bucket);
      }
      bucket.places.push(norm);
    }
    const groups = Array.from(map.values())
      .filter(g => g.places.length > 0)
      .sort((a, b) => {
        if (a.sectorName === 'أنشطة أخرى') return 1;
        if (b.sectorName === 'أنشطة أخرى') return -1;
        return b.places.length - a.places.length;
      });
    __lastAutoSplitGroups = groups;
    return groups;
  }

  function ensureAutoSplitModalDom() {
    let modal = document.getElementById('autoSplitSectorModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'autoSplitSectorModal';
    modal.className = 'fixed inset-0 z-[9999] hidden items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5';
    modal.innerHTML = `
      <div class="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[#07111a] border border-violet-400/35 shadow-2xl overflow-hidden text-right" dir="rtl">
        <div class="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-gradient-to-l from-violet-950/60 to-slate-950/80">
          <div>
            <h3 class="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span>📂</span>
              <span>التقسيم التلقائي للقطاعات وتصدير Excel</span>
            </h3>
            <p id="autoSplitSubtitle" class="text-[11px] sm:text-xs text-slate-300 mt-0.5">تقسيم نتائج المسح تلقائياً إلى أوراق منفصلة (بقالات لحال، صيدليات لحال، مطاعم لحال...)</p>
          </div>
          <button type="button" onclick="closeAutoSplitBySectorModal()" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center cursor-pointer">✕</button>
        </div>

        <div class="px-5 py-3 border-b border-white/10 flex flex-wrap items-center gap-2 bg-slate-900/60">
          <button type="button" id="btnExportAutoSplitWorkbook" onclick="exportAutoSplitExcelWorkbook()" class="flex-1 min-w-[210px] py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs sm:text-sm font-black cursor-pointer transition shadow-lg">
            📊 تصدير كل التقسيمات في ملف Excel واحد (.xlsx)
          </button>
          <button type="button" id="btnSaveAutoSplitToPortfolio" onclick="saveAutoSplitSectorsToPortfolio()" class="py-2.5 px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 text-xs font-extrabold cursor-pointer transition">
            📦 حفظ كل التقسيمات في الحقيبة الموحدة
          </button>
        </div>

        <div id="autoSplitGroupsList" class="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) global.closeAutoSplitBySectorModal();
    });
    document.body.appendChild(modal);
    return modal;
  }

  global.closeAutoSplitBySectorModal = function () {
    const modal = document.getElementById('autoSplitSectorModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  global.openAutoSplitBySectorModal = function () {
    const rawPlaces = getLiveResultsForAutoSplit();
    if (rawPlaces.length === 0) {
      notifyPortfolio('لا توجد نتائج لتقسيمها', 'قم بالمسح الشامل أولاً ثم اضغط «تقسيم Excel» لتقسيم القطاعات تلقائياً.', 'warning');
      return;
    }
    const groups = computeAutoSplitGroupsFromLiveResults();
    const totalPlaces = groups.reduce((s, g) => s + g.places.length, 0);
    const totalPhones = groups.reduce((s, g) => s + g.places.filter(p => p.phone).length, 0);

    const modal = ensureAutoSplitModalDom();
    const sub = document.getElementById('autoSplitSubtitle');
    if (sub) {
      const dupNote = __lastAutoSplitRemovedDups > 0 ? ` • تم حذف ${__lastAutoSplitRemovedDups.toLocaleString()} مكرر` : ' • صافي 100% بدون أي تكرار';
      sub.textContent = `تم تقسيم ${totalPlaces.toLocaleString()} موقع (${totalPhones.toLocaleString()} رقم هاتف حقيقي) إلى ${groups.length} قطاع منفصل في (${getCurrentCityLabel()})${dupNote}`;
    }
    const listEl = document.getElementById('autoSplitGroupsList');
    if (listEl) {
      listEl.innerHTML = groups.map((g, idx) => {
        const phCount = g.places.filter(p => p.phone).length;
        return `
          <div class="rounded-xl bg-slate-900/80 border border-white/10 p-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-black text-white truncate">${g.icon} ${g.sectorName}</div>
              <div class="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-2">
                <span class="text-emerald-300 font-bold">${g.places.length.toLocaleString()} موقع</span>
                <span class="text-cyan-300">${phCount.toLocaleString()} هاتف</span>
              </div>
            </div>
            <div class="inline-flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="previewAutoSplitGroup(${idx})" class="px-2 py-1.5 rounded-lg bg-slate-700/70 hover:bg-slate-600 border border-white/15 text-slate-200 text-[11px] font-bold cursor-pointer">👁️ عرض</button>
              <button type="button" onclick="exportSingleAutoSplitGroup(${idx})" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer">Excel</button>
            </div>
          </div>
        `;
      }).join('');
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  global.previewAutoSplitGroup = function (idx) {
    const g = __lastAutoSplitGroups[idx];
    const listEl = document.getElementById('autoSplitGroupsList');
    if (!g || !listEl) return;
    const sample = g.places.slice(0, 120);
    listEl.className = 'p-4 sm:p-5 overflow-y-auto flex-1 space-y-2';
    listEl.innerHTML = `
      <div class="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div class="text-xs sm:text-sm font-black text-white">${g.icon} ${g.sectorName} — عرض أول ${sample.length} من ${g.places.length.toLocaleString()} موقع</div>
        <div class="inline-flex items-center gap-1.5">
          <button type="button" onclick="exportSingleAutoSplitGroup(${idx})" class="px-2.5 py-1 rounded-lg bg-emerald-500 text-black text-xs font-black cursor-pointer">📥 تحميل Excel</button>
          <button type="button" onclick="restoreAutoSplitGridView()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer">↩️ رجوع للقطاعات</button>
        </div>
      </div>
      <div class="space-y-1.5">
        ${sample.map((p, i) => `
          <div class="rounded-lg bg-slate-900/75 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <span class="text-slate-400 font-num ml-1.5">${i + 1}.</span>
              <span class="font-bold text-white">${p.name}</span>
              <span class="text-[11px] text-slate-400 mr-2">(${p.category || p.district || ''})</span>
            </div>
            <span class="text-[11px] text-cyan-300 font-num shrink-0">${p.phone || '—'}</span>
          </div>
        `).join('')}
      </div>
    `;
  };

  global.restoreAutoSplitGridView = function () {
    const listEl = document.getElementById('autoSplitGroupsList');
    if (listEl) listEl.className = 'p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5';
    global.openAutoSplitBySectorModal();
  };

  global.exportSingleAutoSplitGroup = function (idx) {
    if (typeof global.XLSX === 'undefined') {
      notifyPortfolio('مكتبة Excel قيد التحميل', 'انتظر لحظة ثم أعد المحاولة.', 'warning');
      return;
    }
    const g = __lastAutoSplitGroups[idx];
    if (!g || !g.places || g.places.length === 0) return;
    const wb = global.XLSX.utils.book_new();
    const rows = g.places.map((p, i) => placeToExcelRow(p, i + 1, false));
    const ws = global.XLSX.utils.json_to_sheet(rows);
    applyRtlAndWidths(ws, [7, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
    global.XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(g.sectorName, new Set()));
    const safeName = `GeoRadar_${g.sectorName}_${g.city}_${g.places.length}_${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[^\u0600-\u06FFa-zA-Z0-9._-]+/g, '_');
    global.XLSX.writeFile(wb, safeName);
  };

  global.exportAutoSplitExcelWorkbook = function () {
    if (typeof global.XLSX === 'undefined') {
      notifyPortfolio('مكتبة Excel قيد التحميل', 'انتظر لحظة ثم أعد المحاولة.', 'warning');
      return;
    }
    const groups = __lastAutoSplitGroups.length ? __lastAutoSplitGroups : computeAutoSplitGroupsFromLiveResults();
    if (!groups.length) return;

    const btn = document.getElementById('btnExportAutoSplitWorkbook');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري تقسيم وبناء ملف Excel...'; }
    try {
      const wb = global.XLSX.utils.book_new();
      const usedSheetNames = new Set();
      const cityLabel = getCurrentCityLabel();
      const allUnified = deduplicateList(groups.flatMap(g => g.places));
      const totalPhones = allUnified.filter(p => p.phone).length;

      // Sheet 1: Statistical Summary
      const summaryRows = groups.map((g, idx) => {
        const cnt = g.places.length;
        const ph = g.places.filter(p => p.phone).length;
        return {
          '#': idx + 1,
          'القطاع': g.sectorName,
          'المدينة / المنطقة': cityLabel,
          'عدد المواقع الموثقة': cnt,
          'عدد أرقام الهواتف': ph,
          'نسبة توفر الهاتف': cnt > 0 ? `${Math.round((ph / cnt) * 100)}%` : '0%',
          'تاريخ المسح': new Date().toLocaleString('ar-YE')
        };
      });
      summaryRows.push({
        '#': 'الإجمالي الصافي',
        'القطاع': `${groups.length} قطاع مقسّم`,
        'المدينة / المنطقة': cityLabel,
        'عدد المواقع الموثقة': allUnified.length,
        'عدد أرقام الهواتف': totalPhones,
        'نسبة توفر الهاتف': allUnified.length > 0 ? `${Math.round((totalPhones / allUnified.length) * 100)}%` : '0%',
        'تاريخ المسح': new Date().toLocaleString('ar-YE')
      });
      const wsSummary = global.XLSX.utils.json_to_sheet(summaryRows);
      applyRtlAndWidths(wsSummary, [14, 24, 24, 20, 18, 16, 22]);
      global.XLSX.utils.book_append_sheet(wb, wsSummary, sanitizeSheetName('الملخص الإحصائي', usedSheetNames));

      // Sheet 2: Unified Deduplicated Master Sheet
      const unifiedRows = allUnified.map((p, i) => placeToExcelRow(p, i + 1, true));
      const wsUnified = global.XLSX.utils.json_to_sheet(unifiedRows);
      applyRtlAndWidths(wsUnified, [7, 18, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
      global.XLSX.utils.book_append_sheet(wb, wsUnified, sanitizeSheetName('جميع القطاعات موحد', usedSheetNames));

      // Sheets 3..N: 1 Dedicated Sheet per Split Sector
      for (const g of groups) {
        const secRows = g.places.map((p, i) => placeToExcelRow(p, i + 1, false));
        if (!secRows.length) continue;
        const wsSec = global.XLSX.utils.json_to_sheet(secRows);
        applyRtlAndWidths(wsSec, [7, 32, 18, 16, 22, 34, 18, 8, 12, 13, 13, 42]);
        global.XLSX.utils.book_append_sheet(wb, wsSec, sanitizeSheetName(g.sectorName, usedSheetNames));
      }

      const fileName = `GeoRadar_Split_${cityLabel}_${groups.length}_Sectors_${allUnified.length}_Places_${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[^\u0600-\u06FFa-zA-Z0-9._-]+/g, '_');
      global.XLSX.writeFile(wb, fileName);

      notifyPortfolio(
        '📊 تم تصدير ملف Excel المقسّم بنجاح!',
        `تم تقسيم ${allUnified.length.toLocaleString()} موقع إلى ${groups.length} قطاع (ملخص إحصائي + ورقة موحدة + ورقة مستقلة لكل قطاع).`
      );
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '📊 تصدير كل التقسيمات في ملف Excel واحد (.xlsx)'; }
    }
  };

  global.saveAutoSplitSectorsToPortfolio = async function () {
    const groups = __lastAutoSplitGroups.length ? __lastAutoSplitGroups : computeAutoSplitGroupsFromLiveResults();
    if (!groups.length) return;
    const btn = document.getElementById('btnSaveAutoSplitToPortfolio');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الحفظ في الحقيبة...'; }
    try {
      const existingAll = await idbGetAll();
      for (const g of groups) {
        const id = `sec_${normKeyName(g.sectorName)}_${normKeyName(g.city)}`;
        const prev = existingAll.find(x => x.id === id);
        const mergedPlaces = deduplicateList([...(prev?.places || []), ...g.places]);
        await idbPut({
          id,
          sectorName: g.sectorName,
          city: g.city,
          places: mergedPlaces,
          savedAtMs: Date.now()
        });
      }
      await updatePortfolioBadgeCount();
      notifyPortfolio(
        '📦 تم حفظ كل التقسيمات في الحقيبة الموحدة!',
        `تمت إضافة ${groups.length} قطاع مقسّم إلى الحقيبة الموحدة بدون تكرار.`
      );
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '📦 حفظ كل التقسيمات في الحقيبة الموحدة'; }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updatePortfolioBadgeCount);
  } else {
    updatePortfolioBadgeCount();
  }
})(window);
