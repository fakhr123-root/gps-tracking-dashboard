/* ============================================================================
 * GeoRadar Interactive Yemen 500m Neighborhood Grid-Square Scanner
 * - Loads persistent 500m x 500m squares directly from /api/yemen-grid/blueprint
 * - Visualizes every square on Leaflet: Blue = pending, Gold = scanning, Green = done
 * - Click ANY single square OR "🔍 مسح مربع واحد (حارة) للتأكد" to scan 1 neighborhood
 *   and inspect the exact extracted real places before continuing!
 * - Supports "▶️ مسح تلقائي مربع مربع" + "⏸️ إيقاف مؤقت للتأكيد"
 * - Saves every completed square permanently to the database (/api/yemen-grid/mark-square)
 * ============================================================================ */
(function (global) {
  'use strict';

  const YEMEN_GOV_LIST = [
    'صنعاء', 'عدن', 'تعز', 'إب', 'ذمار', 'الحديدة', 'حضرموت',
    'مأرب', 'عمران', 'حجة', 'صعدة', 'البيضاء', 'شبوة', 'لحج',
    'أبين', 'الضالع', 'المهرة', 'المحويت', 'ريمة', 'الجوف', 'سقطرى'
  ];

  let gridLayerGroup = null;
  let gridCanvasRenderer = null;
  let activeSquares = [];
  let isGridScanning = false;
  let isGridPaused = false;
  const activeSquareEsSet = new Set();
  let gridSessionFound = 0;

  function getLeafletMapInstance() {
    try {
      if (typeof leafletMap !== 'undefined' && leafletMap) return leafletMap;
    } catch (_) {}
    return global.leafletMap || null;
  }

  function ensureGridControlBar() {
    let bar = document.getElementById('gridSquareScannerBar');
    if (bar) return bar;
    const host = document.getElementById('mapCategoryFilterBar');
    if (!host || !host.parentNode) return null;

    bar = document.createElement('div');
    bar.id = 'gridSquareScannerBar';
    bar.className = 'hidden bg-[#08121f] border-b border-cyan-500/35 px-3 sm:px-4 py-3 space-y-2.5 text-right';
    bar.dir = 'rtl';
    bar.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs sm:text-sm font-black text-cyan-300">🟦 مربعات المسح (500م)</span>
          <span id="gridDbStatsBadge" class="px-2.5 py-0.5 rounded-full bg-slate-800 border border-cyan-500/35 text-[11px] font-extrabold text-cyan-200">جاري التحميل...</span>
          <span class="hidden sm:inline-flex items-center gap-2 text-[10px] text-slate-400 mr-1">
            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-sky-400 inline-block"></span>لم يُمسح</span>
            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-purple-400 inline-block"></span>محدد</span>
            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-amber-400 inline-block"></span>جاري</span>
            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-emerald-400 inline-block"></span>مكتمل</span>
          </span>
        </div>
        <button type="button" onclick="toggleGridSquareScannerPanel(false)" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">✕</button>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <select id="gridTargetGovSelect" onchange="loadGovernorateSquaresFromDb()" class="bg-[#111d30] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white">
          <option value="__ALL__">🇾🇪 اليمن بالكامل</option>
          ${YEMEN_GOV_LIST.map(g => `<option value="${g}" ${g === 'صنعاء' ? 'selected' : ''}>${g}</option>`).join('')}
        </select>

        <select id="gridTargetZoneSelect" onchange="selectGridZoneBlockFromDropdown()" class="bg-[#111d30] border border-purple-500/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-purple-200 max-w-[185px]" title="اختر منطقة لمسحها">
          <option value="__ALL_ZONES__">كل المناطق</option>
        </select>

        <select id="gridScanDepthMode" class="bg-[#111d30] border border-emerald-500/40 rounded-lg px-2 py-1.5 text-xs font-bold text-emerald-200" title="عمق المسح">
          <option value="ultra">💎 شامل (20 قطاعاً)</option>
          <option value="deep" selected>🎯 عميق</option>
          <option value="fast">⚡ سريع</option>
        </select>

        <input id="gridActivityQueryInput" type="text" placeholder="نشاط (اختياري)..." class="w-32 sm:w-40 bg-[#111d30] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-400" />

        <button type="button" id="btnStartGridSweep" onclick="startVisualGridSquareSweep()" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black cursor-pointer">⚡ بدء المسح</button>
        <button type="button" id="btnScanOneSquare" onclick="scanNextSingleSquareForVerification()" class="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-extrabold cursor-pointer">🔍 مربع واحد</button>
        <button type="button" id="btnClearGridSelection" onclick="clearAllGridSquareSelections()" class="hidden px-2 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold cursor-pointer">✖️ إلغاء</button>
        <button type="button" id="btnPauseGridSweep" onclick="togglePauseVisualGridSweep()" class="hidden px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-xs font-extrabold cursor-pointer">⏸️ إيقاف مؤقت</button>
        <button type="button" id="btnStopGridSweep" onclick="stopVisualGridSquareSweep()" class="hidden px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-200 text-xs font-extrabold cursor-pointer">⏹️ إنهاء</button>
        <button type="button" onclick="downloadSquaresRegistryCsv()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-400/35 text-cyan-200 text-xs font-bold cursor-pointer">📄 CSV</button>
        <button type="button" onclick="exportStructuredGridPoiExcel()" class="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-500/40 border border-emerald-400/45 text-emerald-200 text-xs font-extrabold cursor-pointer">📊 Excel</button>
        <button type="button" onclick="resetCurrentGovGridSquares()" class="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/25 border border-slate-700 hover:border-rose-400/40 text-slate-300 hover:text-rose-200 text-xs font-bold cursor-pointer" title="تصفير مربعات هذه المحافظة للبدء من جديد">🔄 تصفير</button>
      </div>

      <div id="gridSquareVerificationBox" class="hidden rounded-xl bg-[#0c1a2c] border border-emerald-400/40 p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div id="gridVerifyTitle" class="text-xs font-black text-emerald-300">📋 نتائج المربع للتحقق</div>
          <button type="button" onclick="document.getElementById('gridSquareVerificationBox').classList.add('hidden')" class="text-[11px] text-slate-400 hover:text-white cursor-pointer">إخفاء</button>
        </div>
        <div id="gridVerifyList" class="max-h-44 overflow-y-auto space-y-1 text-[11px]"></div>
      </div>
    `;
    host.parentNode.insertBefore(bar, host.nextSibling);
    return bar;
  }

  function updateGovStatsBadge() {
    const total = activeSquares.length;
    const done = activeSquares.filter(s => s.status === 'done').length;
    const pending = total - done;
    const badge = document.getElementById('gridDbStatsBadge');
    if (badge) {
      badge.textContent = `إجمالي المربعات: ${total.toLocaleString()} | ✅ ممسوح: ${done.toLocaleString()} | ⏳ متبقي: ${pending.toLocaleString()}`;
    }
    const fill = document.getElementById('gridProgressFill');
    if (fill && total > 0) {
      fill.style.width = `${Math.round((done / total) * 100)}%`;
    }
  }

  function clearGridLayers() {
    const map = getLeafletMapInstance();
    if (gridLayerGroup && map) {
      try { map.removeLayer(gridLayerGroup); } catch (_) {}
    }
    gridLayerGroup = null;
  }

  function styleSquareRect(sq) {
    if (!sq.rectLayer) return;
    if (sq.status === 'scanning') {
      sq.rectLayer.setStyle({ color: '#f59e0b', weight: 2.2, fillColor: '#f59e0b', fillOpacity: 0.35 });
    } else if (sq.status === 'done') {
      sq.rectLayer.setStyle({ color: '#10b981', weight: 1.4, fillColor: '#10b981', fillOpacity: sq.placesFound > 0 ? 0.28 : 0.12 });
      sq.rectLayer.setTooltipContent(`✅ ${sq.id} (${sq.zone}) — ممسوح (${sq.placesFound || 0} موقع)`);
    } else {
      sq.rectLayer.setStyle({ color: '#38bdf8', weight: 0.9, fillColor: '#0ea5e9', fillOpacity: 0.08 });
      sq.rectLayer.setTooltipContent(`🟦 ${sq.id} (${sq.zone}) — اضغط لمسح هذه الحارة`);
    }
  }

  global.loadGovernorateSquaresFromDb = async function () {
    const map = getLeafletMapInstance();
    if (!map || typeof global.L === 'undefined') return;
    const gov = document.getElementById('gridTargetGovSelect')?.value || 'صنعاء';
    const badge = document.getElementById('gridDbStatsBadge');
    if (badge) badge.textContent = `جاري تحميل مربعات (${gov}) من قاعدة البيانات...`;

    try {
      let data = null;
      for (let att = 0; att < 2; att++) {
        try {
          const res = await fetch(`/api/yemen-grid/blueprint?gov=${encodeURIComponent(gov)}&_t=${Date.now()}`);
          if (res.ok) {
            const j = await res.json();
            if (j && j.ok && Array.isArray(j.squares)) { data = j; break; }
          }
        } catch (_) {}
        if (att === 0) await new Promise(r => setTimeout(r, 700));
      }
      if (!data) {
        if (badge) badge.textContent = 'تعذر تحميل المربعات من القاعدة — اضغط إعادة المحاولة أو F5';
        return;
      }

      clearGridLayers();
      activeSquares = data.squares;
      if (!gridCanvasRenderer && typeof global.L.canvas === 'function') {
        gridCanvasRenderer = global.L.canvas({ padding: 0.5 });
      }
      gridLayerGroup = global.L.layerGroup().addTo(map);
      const locInput = document.getElementById('locationInput');
      if (locInput) locInput.value = gov;

      // Ensure map background tiles are visible & force Leaflet to recalculate viewport size after control bar appears
      try {
        map.invalidateSize(true);
        let hasTileLayer = false;
        map.eachLayer((lyr) => {
          if (lyr instanceof global.L.TileLayer) {
            hasTileLayer = true;
            if (typeof lyr.redraw === 'function') lyr.redraw();
          }
        });
        if (!hasTileLayer) {
          global.L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19
          }).addTo(map);
          global.L.tileLayer('https://{s}.google.com/vt/lyrs=m&hl=ar&x={x}&y={y}&z={z}', {
            subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
            attribution: '&copy; Google Maps',
            maxZoom: 20
          }).addTo(map);
        }
      } catch (_) {}

      let minLat = 90, minLng = 180, maxLat = -90, maxLng = -180;
      for (let i = 0; i < activeSquares.length; i++) {
        const sq = activeSquares[i];
        if (sq.minLat < minLat) minLat = sq.minLat;
        if (sq.minLng < minLng) minLng = sq.minLng;
        if (sq.maxLat > maxLat) maxLat = sq.maxLat;
        if (sq.maxLng > maxLng) maxLng = sq.maxLng;

        const rectOpts = sq.status === 'done'
          ? { renderer: gridCanvasRenderer, color: '#10b981', weight: 1.4, fillColor: '#10b981', fillOpacity: sq.placesFound > 0 ? 0.22 : 0.08 }
          : { renderer: gridCanvasRenderer, color: '#38bdf8', weight: 0.8, fillColor: '#0ea5e9', fillOpacity: 0.05 };
        const rect = global.L.rectangle([[sq.minLat, sq.minLng], [sq.maxLat, sq.maxLng]], rectOpts).bindTooltip(
          sq.status === 'done'
            ? `✅ ${sq.id} (${sq.zone}) — ممسوح (${sq.placesFound || 0} موقع)`
            : `🟦 ${sq.id} (${sq.zone}) — اضغط لمسح هذه الحارة`,
          { sticky: true }
        );
        rect.on('click', () => {
          if (isGridScanning) return;
          // Clicking any square selects/toggles its entire district/zone block cleanly
          const targetZone = sq.zone;
          const zoneSquares = activeSquares.filter(s => s.zone === targetZone && s.status !== 'done');
          const allAlreadySelected = zoneSquares.length > 0 && zoneSquares.every(s => s._selected);
          const nextState = !allAlreadySelected;
          for (let zi = 0; zi < zoneSquares.length; zi++) {
            zoneSquares[zi]._selected = nextState;
            updateSquareSelectionVisual(zoneSquares[zi]);
          }
          refreshSelectionSummaryUi();
        });
        rect.addTo(gridLayerGroup);
        sq.rectLayer = rect;
      }

      // Populate Zone / Big Cluster dropdown for this governorate
      const zoneSel = document.getElementById('gridTargetZoneSelect');
      if (zoneSel) {
        const zCounts = new Map();
        for (let i = 0; i < activeSquares.length; i++) {
          const zName = activeSquares[i].zone || activeSquares[i].gov;
          zCounts.set(zName, (zCounts.get(zName) || 0) + 1);
        }
        const sortedZones = Array.from(zCounts.entries()).sort((a, b) => b[1] - a[1]);
        zoneSel.innerHTML = `<option value="__ALL_ZONES__">📍 كل مناطق ${gov === '__ALL__' ? 'اليمن' : gov} (${activeSquares.length.toLocaleString()})</option>` +
          sortedZones.map(([zn, cnt]) => `<option value="${zn.replace(/"/g, '&quot;')}">📦 ${zn} (${cnt.toLocaleString()} مربع)</option>`).join('');
      }
      refreshSelectionSummaryUi();

      if (activeSquares.length > 0) {
        map.fitBounds([[minLat, minLng], [maxLat, maxLng]], { padding: [20, 20] });
        setTimeout(() => {
          try {
            map.invalidateSize(true);
            map.eachLayer((lyr) => { if (lyr instanceof global.L.TileLayer && lyr.redraw) lyr.redraw(); });
          } catch (_) {}
        }, 300);
      }
      updateGovStatsBadge();
    } catch (err) {
      if (badge) badge.textContent = 'خطأ في الاتصال بقاعدة المربعات';
    }
  };

  global.toggleGridSquareScannerPanel = function (forceOpen) {
    if (typeof global.switchAppView === 'function') {
      global.switchAppView('view-map');
    }
    const bar = ensureGridControlBar();
    if (!bar) return;
    const shouldShow = typeof forceOpen === 'boolean' ? forceOpen : bar.classList.contains('hidden');
    if (shouldShow) {
      bar.classList.remove('hidden');
      setTimeout(() => {
        const map = getLeafletMapInstance();
        if (map && typeof map.invalidateSize === 'function') map.invalidateSize(true);
        global.loadGovernorateSquaresFromDb();
      }, 450);
    } else {
      global.stopVisualGridSquareSweep();
      clearGridLayers();
      bar.classList.add('hidden');
    }
  };

  function showVerificationBoxForSquare(sq, foundPlaces, isFinalSummary = false) {
    const box = document.getElementById('gridSquareVerificationBox');
    const title = document.getElementById('gridVerifyTitle');
    const list = document.getElementById('gridVerifyList');
    if (!box || !title || !list) return;

    // Never flash "تم استخراج 0 موقع" during active multi-square scanning!
    if (!isFinalSummary && (!Array.isArray(foundPlaces) || foundPlaces.length === 0)) {
      return;
    }

    let totalExtractedNow = gridSessionFound;
    try {
      if (typeof extractedPlaces !== 'undefined' && Array.isArray(extractedPlaces) && extractedPlaces.length > totalExtractedNow) {
        totalExtractedNow = extractedPlaces.length;
      }
    } catch (_) {}

    const doneSquaresCount = activeSquares.filter(s => s.status === 'done').length;

    if (isFinalSummary) {
      title.innerHTML = `✅ اكتمل المسح بنجاح! إجمالي المواقع المستخرجة بدون تكرار: <span class="text-white">${totalExtractedNow.toLocaleString()} موقع</span> (من ${doneSquaresCount.toLocaleString()} مربع)
        <button type="button" onclick="switchAppView('view-results')" class="mr-2 px-2.5 py-0.5 rounded-lg bg-emerald-500 text-black text-[11px] font-black cursor-pointer">📋 عرض النتائج</button>`;
      if (totalExtractedNow > 0 && (!foundPlaces || foundPlaces.length === 0)) {
        try {
          if (typeof extractedPlaces !== 'undefined' && Array.isArray(extractedPlaces)) {
            foundPlaces = extractedPlaces.slice(-40).reverse();
          }
        } catch (_) {}
      }
    } else {
      title.innerHTML = `✅ تم الاستخراج: <span class="text-white">${totalExtractedNow.toLocaleString()} موقع</span> بدون تكرار — آخر مربع (${sq.id}): +${foundPlaces.length} موقع
        <button type="button" onclick="switchAppView('view-results')" class="mr-2 px-2.5 py-0.5 rounded-lg bg-emerald-500 text-black text-[11px] font-black cursor-pointer">📋 عرض النتائج</button>`;
    }

    if (Array.isArray(foundPlaces) && foundPlaces.length > 0) {
      list.innerHTML = foundPlaces.slice(0, 60).map((p, i) => `
        <div class="rounded-lg bg-slate-900/80 border border-white/10 px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div class="min-w-0 truncate">
            <span class="text-slate-400 ml-1">${i + 1}.</span>
            <span class="font-bold text-white">${p.name}</span>
            <span class="text-slate-400 mr-1.5">(${p.category || p.district || ''})</span>
          </div>
          <span class="text-cyan-300 font-num shrink-0">${p.phone && /\d/.test(p.phone) ? p.phone : 'موثق GPS'}</span>
        </div>
      `).join('');
      box.classList.remove('hidden');
    } else if (isFinalSummary) {
      list.innerHTML = `<div class="text-emerald-300 py-1 font-bold">✅ اكتمل مسح المربعات المحددة بنجاح.</div>`;
      box.classList.remove('hidden');
    }
  }

  async function scanSingleGridSquare(sq, queryText) {
    const foundList = [];
    const seenLocal = new Set();
    const depthMode = document.getElementById('gridScanDepthMode')?.value || 'deep';
    const params = new URLSearchParams({
      lat: String(sq.centerLat),
      lng: String(sq.centerLng),
      minLat: String(sq.minLat),
      maxLat: String(sq.maxLat),
      minLng: String(sq.minLng),
      maxLng: String(sq.maxLng),
      radiusKm: '0.42',
      gov: sq.gov || 'صنعاء',
      query: queryText || '',
      depth: depthMode
    });
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), depthMode === 'ultra' ? 25000 : (depthMode === 'deep' ? 16000 : 12000));
    try {
      const res = await fetch(`/api/yemen-grid/scan-square?${params.toString()}`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) {
        foundList._connectionError = true;
        return foundList;
      }
      const data = await res.json();
      const arr = Array.isArray(data?.places) ? data.places : [];
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        if (!p || !p.name) continue;
        const k = `${p.name}_${Number(p.lat || 0).toFixed(4)}_${Number(p.lng || 0).toFixed(4)}`;
        if (!seenLocal.has(k)) {
          seenLocal.add(k);
          foundList.push(p);
        }
        let added = null;
        try {
          const mergeOpts = { bypassStrictRelevance: !queryText, skipAutoPhoneFetch: true };
          if (typeof global.upsertOrMergeDeduplicatedPlace === 'function') {
            added = global.upsertOrMergeDeduplicatedPlace(p, mergeOpts);
          } else if (typeof upsertOrMergeDeduplicatedPlace === 'function') {
            added = upsertOrMergeDeduplicatedPlace(p, mergeOpts);
          }
        } catch (_) {}
        if (added) gridSessionFound++;
      }
      return foundList;
    } catch (_) {
      clearTimeout(timeoutId);
      foundList._connectionError = true;
      return foundList;
    }
  }

  async function markSquareDoneInDb(sq, foundPlaces, startTimeIso, endTimeIso) {
    sq.status = 'done';
    sq.placesFound = foundPlaces.length;
    sq.startTime = startTimeIso;
    sq.endTime = endTimeIso;
    styleSquareRect(sq);
    updateGovStatsBadge();
    try {
      await fetch('/api/yemen-grid/mark-square', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: sq.id,
          status: 'done',
          startTime: startTimeIso,
          endTime: endTimeIso,
          placesFound: foundPlaces.length,
          sampleNames: foundPlaces.slice(0, 8).map(p => p.name)
        })
      });
    } catch (_) {}
  }

  global.downloadSquaresRegistryCsv = function () {
    const gov = document.getElementById('gridTargetGovSelect')?.value || '';
    const url = gov ? `/api/yemen-grid/export-csv?gov=${encodeURIComponent(gov)}` : '/api/yemen-grid/export-csv';
    const a = document.createElement('a');
    a.href = url;
    a.download = `سجل_مربعات_${gov || 'اليمن'}.csv`;
    a.click();
  };

  function classifyPrimaryTypeForPoi(name, subType) {
    const txt = String(`${name || ''} ${subType || ''}`).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    if (/(صيدل|فارما|pharmacy|drugstore)/i.test(txt)) return 'الصحة والدواء';
    if (/(مستشف|عياد|طبي|مختبر|اسنان|دكتور|hospital|clinic|medical|dentist)/i.test(txt)) return 'الرعاية الطبية';
    if (/(بقال|تموين|سوبر|ماركت|غذائ|دكان|grocery|supermarket|convenience)/i.test(txt)) return 'التموينات والبقالات';
    if (/(مطعم|مطبخ|مندي|بروست|شاورما|بيتزا|برجر|بوفيه|كافيه|مقهي|قهوه|مخبز|حلويات|restaurant|cafe|coffee|bakery)/i.test(txt)) return 'المطاعم والمقاهي والمخابز';
    if (/(صراف|تحويلات|بنك|مصرف|bank|exchange|atm)/i.test(txt)) return 'البنوك والصرافة';
    if (/(فندق|شقق|منتجع|استراحه|hotel|resort|lodging)/i.test(txt)) return 'الفنادق والضيافة';
    if (/(شركه|مؤسسه|مصنع|تجاره|استيراد|جمله|company|corp|factory|trading)/i.test(txt)) return 'الشركات والمصانع';
    if (/(مسجد|جامع|mosque)/i.test(txt)) return 'المساجد والجوامع';
    if (/(مدرسه|جامعه|كليه|معهد|اكاديميه|school|university|college)/i.test(txt)) return 'التعليم';
    if (/(محكمه|نيابه|محامي|وزاره|اداره|شرطه|حكوم|بلديه|بريد|court|government|police|ministry)/i.test(txt)) return 'الجهات الحكومية والقضائية';
    if (/(محطه وقود|بترول|بنزين|ورشه|سيار|بنشر|قطع غيار|gas|fuel|auto|car|mechanic)/i.test(txt)) return 'السيارات والوقود';
    if (/(جوال|تلفون|موبايل|الكترون|كمبيوتر|طاقه|mobile|phone|electronics)/i.test(txt)) return 'الجوالات والإلكترونيات';
    if (/(مول|سوق|ملابس|عبايات|ذهب|عطور|مفروشات|اثاث|مكتبه|متجر|محل|mall|clothing|jewelry|furniture|shop|store)/i.test(txt)) return 'التجارة والتجزئة';
    if (/(عقار|مقاولات|مواد بناء|حداده|المنيوم|نجاره|real estate|construction|hardware)/i.test(txt)) return 'العقارات والمقاولات';
    if (/(حلاق|صالون|مغسله|سفريات|شحن|صاله|مسبح|نادي|barber|salon|laundry|travel|gym)/i.test(txt)) return 'الخدمات العامة';
    return 'أنشطة ومواقع أخرى';
  }

  global.exportStructuredGridPoiExcel = function () {
    if (typeof global.XLSX === 'undefined') {
      alert('مكتبة Excel قيد التحميل، حاول بعد ثانية.');
      return;
    }
    let list = [];
    try {
      if (typeof extractedPlaces !== 'undefined' && Array.isArray(extractedPlaces)) list = extractedPlaces;
    } catch (_) {}
    if (!list.length && Array.isArray(global.extractedPlaces)) list = global.extractedPlaces;
    if (!list.length) {
      if (typeof global.showSmartNotification === 'function') {
        global.showSmartNotification('لا توجد نقاط مستخرجة بعد', 'امسح مربعاً واحداً على الأقل أولاً ثم صدّر ملف النتائج.', { variant: 'warning' });
      }
      return;
    }
    const govFallback = document.getElementById('gridTargetGovSelect')?.value || '';
    const rows = list.map((p, idx) => {
      let ph = String(p.phone || (Array.isArray(p.phones) ? p.phones[0] : '') || '').trim();
      if (ph.replace(/\D+/g, '').length < 6) ph = 'غير متوفر';
      const lat = Number(p.lat);
      const lng = Number(p.lng);
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
      const subType = String(p.category || (Array.isArray(p.types) ? p.types[0] : '') || 'نشاط تجاري').trim();
      const primaryType = classifyPrimaryTypeForPoi(p.name, subType);
      return {
        '#': idx + 1,
        'رقم المربع (Square ID)': p._squareId || '',
        'المحافظة': p.city || govFallback,
        'المديرية / الحي': p.district || '',
        'اسم المنفذ / نقطة الاهتمام': p.name || '',
        'النوع الرئيسي': primaryType,
        'النوع الفرعي': subType,
        'رقم الهاتف': ph,
        'التقييم': p.rating || '',
        'حالة الدوام': p.openStatus || '',
        'العنوان التفصيلي': p.address || '',
        'خط العرض (Lat)': hasCoords ? Number(lat.toFixed(6)) : '',
        'خط الطول (Lng)': hasCoords ? Number(lng.toFixed(6)) : '',
        'المصدر الموثق': p.source || 'Google Maps',
        'رابط خرائط جوجل': hasCoords ? `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}` : ''
      };
    });
    const wb = global.XLSX.utils.book_new();
    const ws = global.XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [6, 18, 14, 22, 32, 20, 20, 18, 8, 14, 34, 13, 13, 24, 42].map(w => ({ wch: w }));
    ws['!views'] = [{ RTL: true }];
    global.XLSX.utils.book_append_sheet(wb, ws, 'نقاط الاهتمام الموثقة');
    const fname = `GeoRadar_POI_Results_${govFallback || 'Yemen'}_${rows.length}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    global.XLSX.writeFile(wb, fname);
  };

  async function scanSpecificSquareWithVerification(sq) {
    if (!sq) return;
    const map = getLeafletMapInstance();
    const queryText = (document.getElementById('gridActivityQueryInput')?.value || '').trim();
    const startTimeIso = new Date().toISOString();
    sq.status = 'scanning';
    styleSquareRect(sq);
    if (map) {
      try { map.setView([sq.centerLat, sq.centerLng], Math.max(map.getZoom(), 16), { animate: true }); } catch (_) {}
    }
    const badge = document.getElementById('gridDbStatsBadge');
    if (badge) badge.textContent = `🔄 جاري مسح حارة واحدة (${sq.id}) للتحقق...`;

    const foundPlaces = await scanSingleGridSquare(sq, queryText);
    foundPlaces.forEach(p => { p._squareId = sq.id; });
    const endTimeIso = new Date().toISOString();
    await markSquareDoneInDb(sq, foundPlaces, startTimeIso, endTimeIso);
    showVerificationBoxForSquare(sq, foundPlaces);
    try {
      if (typeof flushBufferedUiSync === 'function') flushBufferedUiSync(true);
    } catch (_) {}
  }

  global.scanNextSingleSquareForVerification = async function () {
    if (isGridScanning) return;
    if (!activeSquares.length) await global.loadGovernorateSquaresFromDb();
    const nextPending = activeSquares.find(s => s.status !== 'done') || activeSquares[0];
    if (!nextPending) return;
    await scanSpecificSquareWithVerification(nextPending);
  };

  global.togglePauseVisualGridSweep = function () {
    isGridPaused = !isGridPaused;
    const btn = document.getElementById('btnPauseGridSweep');
    if (btn) btn.textContent = isGridPaused ? '▶️ استئناف المسح' : '⏸️ إيقاف مؤقت للتأكيد';
    const badge = document.getElementById('gridDbStatsBadge');
    if (badge && isGridPaused) badge.textContent = '⏸️ متوقف مؤقتاً — يمكنك مراجعة نتائج آخر مربع بالأسفل قبل الاستئناف';
  };

  global.stopVisualGridSquareSweep = function () {
    isGridScanning = false;
    isGridPaused = false;
    activeSquareEsSet.forEach((es) => {
      try { es.close(); } catch (_) {}
    });
    activeSquareEsSet.clear();
    document.getElementById('btnStartGridSweep')?.classList.remove('hidden');
    document.getElementById('btnScanOneSquare')?.classList.remove('hidden');
    document.getElementById('btnSelectAllGridSquares')?.classList.remove('hidden');
    document.getElementById('btnPauseGridSweep')?.classList.add('hidden');
    document.getElementById('btnStopGridSweep')?.classList.add('hidden');
    updateGovStatsBadge();
  };

  function updateSquareSelectionVisual(sq) {
    if (!sq || !sq.rectLayer) return;
    if (sq.status === 'done') {
      sq.rectLayer.setStyle({ color: '#10b981', weight: 1.4, fillColor: '#10b981', fillOpacity: sq.placesFound > 0 ? 0.22 : 0.08 });
    } else if (sq._selected) {
      sq.rectLayer.setStyle({ color: '#c084fc', weight: 1.8, fillColor: '#a855f7', fillOpacity: 0.28 });
    } else {
      sq.rectLayer.setStyle({ color: '#38bdf8', weight: 0.8, fillColor: '#0ea5e9', fillOpacity: 0.05 });
    }
  }

  function refreshSelectionSummaryUi() {
    const selected = activeSquares.filter(s => s._selected && s.status !== 'done');
    const startBtn = document.getElementById('btnStartGridSweep');
    const clearBtn = document.getElementById('btnClearGridSelection');
    const badge = document.getElementById('gridDbStatsBadge');
    if (selected.length > 0) {
      const uniqueZones = [...new Set(selected.map(s => s.zone))];
      if (startBtn) startBtn.textContent = `⚡ مسح المحدد (${selected.length.toLocaleString()})`;
      if (clearBtn) clearBtn.classList.remove('hidden');
      if (badge) {
        const zLabel = uniqueZones.length <= 2 ? uniqueZones.join(' + ') : `${uniqueZones.length} مناطق`;
        badge.textContent = `محدد: ${selected.length.toLocaleString()} مربع (${zLabel})`;
      }
    } else {
      if (startBtn) startBtn.textContent = '⚡ بدء المسح';
      if (clearBtn) clearBtn.classList.add('hidden');
      updateGovStatsBadge();
    }
  }

  global.resetCurrentGovGridSquares = async function () {
    if (isGridScanning) global.stopVisualGridSquareSweep();
    const gov = document.getElementById('gridTargetGovSelect')?.value || 'صنعاء';
    // 1. Immediately reset local squares & UI cleanly (zero flash, zero "failed to load" error!)
    for (let i = 0; i < activeSquares.length; i++) {
      activeSquares[i].status = 'pending';
      activeSquares[i].placesFound = 0;
      activeSquares[i]._selected = false;
      styleSquareRect(activeSquares[i]);
    }
    const verifyBox = document.getElementById('gridSquareVerificationBox');
    if (verifyBox) verifyBox.classList.add('hidden');
    updateGovStatsBadge();
    try {
      if (typeof global.clearScreenAndFreeMemory === 'function') global.clearScreenAndFreeMemory();
      else if (typeof clearScreenAndFreeMemory === 'function') clearScreenAndFreeMemory();
    } catch (_) {}
    // 2. Persist reset to server DB asynchronously
    try {
      await fetch('/api/yemen-grid/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gov })
      });
    } catch (_) {}
    updateGovStatsBadge();
  };

  global.clearAllGridSquareSelections = function () {
    for (let i = 0; i < activeSquares.length; i++) {
      if (activeSquares[i]._selected) {
        activeSquares[i]._selected = false;
        updateSquareSelectionVisual(activeSquares[i]);
      }
    }
    const zoneSel = document.getElementById('gridTargetZoneSelect');
    if (zoneSel) zoneSel.value = '__ALL_ZONES__';
    refreshSelectionSummaryUi();
  };

  global.selectGridZoneBlockFromDropdown = function () {
    const zoneVal = document.getElementById('gridTargetZoneSelect')?.value || '__ALL_ZONES__';
    const map = getLeafletMapInstance();
    let minLat = 90, minLng = 180, maxLat = -90, maxLng = -180;
    let matched = 0;
    for (let i = 0; i < activeSquares.length; i++) {
      const sq = activeSquares[i];
      const isMatch = zoneVal !== '__ALL_ZONES__' && sq.zone === zoneVal && sq.status !== 'done';
      sq._selected = isMatch;
      updateSquareSelectionVisual(sq);
      if (zoneVal === '__ALL_ZONES__' || sq.zone === zoneVal) {
        matched++;
        if (sq.minLat < minLat) minLat = sq.minLat;
        if (sq.minLng < minLng) minLng = sq.minLng;
        if (sq.maxLat > maxLat) maxLat = sq.maxLat;
        if (sq.maxLng > maxLng) maxLng = sq.maxLng;
      }
    }
    if (map && matched > 0) {
      try { map.fitBounds([[minLat, minLng], [maxLat, maxLng]], { padding: [30, 30] }); } catch (_) {}
    }
    refreshSelectionSummaryUi();
  };

  global.selectAllPendingGridSquares = async function () {
    if (!activeSquares.length) await global.loadGovernorateSquaresFromDb();
    for (let i = 0; i < activeSquares.length; i++) {
      const sq = activeSquares[i];
      if (sq.status !== 'done') {
        sq._selected = true;
        updateSquareSelectionVisual(sq);
      }
    }
    refreshSelectionSummaryUi();
  };

  global.startVisualGridSquareSweep = async function (parallelWorkers = 6) {
    if (isGridScanning) return;
    if (!activeSquares.length) await global.loadGovernorateSquaresFromDb();
    const selectedPending = activeSquares.filter(s => s._selected && s.status !== 'done');
    const pendingList = selectedPending.length > 0
      ? selectedPending
      : activeSquares.filter(s => s.status !== 'done');
    if (!pendingList.length) {
      if (typeof global.showSmartNotification === 'function') {
        global.showSmartNotification('✅ تم مسح جميع مربعات هذه المحافظة بالكامل!', 'اختر محافظة أخرى من القائمة.', { variant: 'success' });
      }
      return;
    }

    // Sort pending squares PER-ZONE CENTER-OUTWARD (largest urban core first, e.g. downtown Taiz & Al-Hawban first, then Mocha, At-Turbah, Ad-Dimnah, etc. — NEVER starting in empty mountains between distant towns!)
    const zoneStats = new Map();
    for (let i = 0; i < activeSquares.length; i++) {
      const s = activeSquares[i];
      const zKey = `${s.gov || ''}__${s.zone || ''}`;
      if (!zoneStats.has(zKey)) zoneStats.set(zKey, { count: 0, sumLat: 0, sumLng: 0 });
      const st = zoneStats.get(zKey);
      st.count++;
      st.sumLat += s.centerLat;
      st.sumLng += s.centerLng;
    }
    for (const st of zoneStats.values()) {
      st.centerLat = st.sumLat / st.count;
      st.centerLng = st.sumLng / st.count;
    }
    pendingList.sort((a, b) => {
      const za = zoneStats.get(`${a.gov || ''}__${a.zone || ''}`);
      const zb = zoneStats.get(`${b.gov || ''}__${b.zone || ''}`);
      if (za && zb && za !== zb && za.count !== zb.count) {
        return zb.count - za.count; // Largest urban zone first
      }
      const da = za ? ((a.centerLat - za.centerLat) ** 2 + (a.centerLng - za.centerLng) ** 2) : 0;
      const db = zb ? ((b.centerLat - zb.centerLat) ** 2 + (b.centerLng - zb.centerLng) ** 2) : 0;
      return da - db; // Center-outward spiral within each zone
    });

    isGridScanning = true;
    isGridPaused = false;
    gridSessionFound = 0;

    document.getElementById('btnStartGridSweep')?.classList.add('hidden');
    document.getElementById('btnScanOneSquare')?.classList.add('hidden');
    document.getElementById('btnSelectAllGridSquares')?.classList.add('hidden');
    document.getElementById('btnPauseGridSweep')?.classList.remove('hidden');
    document.getElementById('btnStopGridSweep')?.classList.remove('hidden');
    document.getElementById('gridProgressBarWrap')?.classList.remove('hidden');

    const queryText = (document.getElementById('gridActivityQueryInput')?.value || '').trim();
    const depthMode = document.getElementById('gridScanDepthMode')?.value || 'deep';
    const BATCH_SIZE = depthMode === 'fast' ? 25 : (depthMode === 'ultra' ? 4 : 10);
    const PARALLEL_BATCHES = depthMode === 'fast' ? 3 : 2;
    const workQueue = pendingList.map(sq => { sq._retryCount = 0; return sq; });
    let completedInSession = 0;

    const runBatchWorker = async () => {
      while (isGridScanning) {
        while (isGridPaused && isGridScanning) {
          await new Promise(r => setTimeout(r, 300));
        }
        if (!isGridScanning) break;
        if (workQueue.length === 0) break;
        const chunk = workQueue.splice(0, BATCH_SIZE);
        if (!chunk.length) break;

        for (let ci = 0; ci < chunk.length; ci++) {
          chunk[ci].status = 'scanning';
          styleSquareRect(chunk[ci]);
        }

        let batchOk = false;
        let batchData = null;
        for (let attempt = 0; attempt < 2 && isGridScanning; attempt++) {
          const controller = new AbortController();
          const tId = setTimeout(() => controller.abort(), depthMode === 'ultra' ? 45000 : (depthMode === 'deep' ? 28000 : 18000));
          try {
            const resp = await fetch('/api/yemen-grid/scan-batch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                query: queryText,
                depth: depthMode,
                squares: chunk.map(s => ({
                  id: s.id, lat: s.centerLat, lng: s.centerLng,
                  minLat: s.minLat, maxLat: s.maxLat, minLng: s.minLng, maxLng: s.maxLng,
                  gov: s.gov, zone: s.zone
                }))
              })
            });
            clearTimeout(tId);
            if (resp.ok) {
              batchData = await resp.json();
              if (batchData && batchData.ok && Array.isArray(batchData.results)) {
                batchOk = true;
                break;
              }
            }
          } catch (_) {
            clearTimeout(tId);
          }
          if (!batchOk && attempt === 0 && isGridScanning) {
            await new Promise(r => setTimeout(r, 1200));
          }
        }

        if (!batchOk) {
          // NEVER silently zero-out unscanned squares! Fall back to instant verified DB (depth='fast') before ever marking done!
          let fallbackOk = false;
          if (depthMode !== 'fast' && isGridScanning) {
            try {
              const fbCtrl = new AbortController();
              const fbTid = setTimeout(() => fbCtrl.abort(), 15000);
              const fbResp = await fetch('/api/yemen-grid/scan-batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: fbCtrl.signal,
                body: JSON.stringify({
                  query: queryText,
                  depth: 'fast',
                  squares: chunk.map(s => ({
                    id: s.id, lat: s.centerLat, lng: s.centerLng,
                    minLat: s.minLat, maxLat: s.maxLat, minLng: s.minLng, maxLng: s.maxLng,
                    gov: s.gov, zone: s.zone
                  }))
                })
              });
              clearTimeout(fbTid);
              if (fbResp.ok) {
                const fbJson = await fbResp.json();
                if (fbJson && fbJson.ok && Array.isArray(fbJson.results)) {
                  batchData = fbJson;
                  batchOk = true;
                  fallbackOk = true;
                }
              }
            } catch (_) {}
          }
          if (!fallbackOk) {
            for (let ci = 0; ci < chunk.length; ci++) {
              const sq = chunk[ci];
              if ((sq._retryCount || 0) < 2) {
                sq._retryCount = (sq._retryCount || 0) + 1;
                sq.status = 'pending';
                updateSquareSelectionVisual(sq);
                workQueue.push(sq);
              } else {
                sq.status = 'pending';
                updateSquareSelectionVisual(sq);
              }
            }
            await new Promise(r => setTimeout(r, 500));
            continue;
          }
        }

        const resById = new Map(batchData.results.map(r => [r.id, r]));
        let lastChunkPlaces = [];
        let lastChunkSq = chunk[chunk.length - 1];
        for (let ci = 0; ci < chunk.length; ci++) {
          const sq = chunk[ci];
          const r = resById.get(sq.id);
          const places = (r && Array.isArray(r.places)) ? r.places : [];
          for (let pi = 0; pi < places.length; pi++) {
            const p = places[pi];
            if (!p || !p.name) continue;
            let added = null;
            try {
              const mergeOpts = { bypassStrictRelevance: !queryText, skipAutoPhoneFetch: true };
              if (typeof global.upsertOrMergeDeduplicatedPlace === 'function') {
                added = global.upsertOrMergeDeduplicatedPlace(p, mergeOpts);
              } else if (typeof upsertOrMergeDeduplicatedPlace === 'function') {
                added = upsertOrMergeDeduplicatedPlace(p, mergeOpts);
              }
            } catch (_) {}
            if (added) gridSessionFound++;
          }
          if (r && r.verifiedComplete === false && (sq._retryCount || 0) < 2) {
            sq._retryCount = (sq._retryCount || 0) + 1;
            sq.status = 'pending';
            updateSquareSelectionVisual(sq);
            workQueue.push(sq);
            continue;
          }
          sq.status = 'done';
          sq.placesFound = places.length;
          sq.startTime = r?.startTime || new Date().toISOString();
          sq.endTime = r?.endTime || new Date().toISOString();
          styleSquareRect(sq);
          completedInSession++;
          if (places.length > 0) {
            lastChunkPlaces = places;
            lastChunkSq = sq;
          }
        }

        updateGovStatsBadge();
        if (lastChunkPlaces.length > 0 || isGridPaused) {
          showVerificationBoxForSquare(lastChunkSq, lastChunkPlaces);
        }

        try {
          if (typeof flushBufferedUiSync === 'function') flushBufferedUiSync(false);
          if (typeof global.scheduleViewportMapMarkersRender === 'function') global.scheduleViewportMapMarkersRender();
        } catch (_) {}
      }
    };

    await Promise.all(Array.from({ length: PARALLEL_BATCHES }, () => runBatchWorker()));

    const wasFinishedNormally = isGridScanning;
    document.getElementById('btnSelectAllGridSquares')?.classList.remove('hidden');
    global.stopVisualGridSquareSweep();
    try {
      if (typeof flushBufferedUiSync === 'function') flushBufferedUiSync(true);
      if (typeof global.renderViewportMapMarkersNow === 'function') global.renderViewportMapMarkersNow();
    } catch (_) {}
    if (wasFinishedNormally || gridSessionFound > 0) {
      showVerificationBoxForSquare(pendingList[pendingList.length - 1] || activeSquares[0], [], true);
    }
  };
})(window);
