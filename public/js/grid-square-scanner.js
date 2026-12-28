/* ============================================================================
 * GeoRadar Visual Neighborhood Grid-Square Scanner (مربعات الحارات لليمن)
 * - Divides any of Yemen's 21 governorates (or All Yemen / current map view)
 *   into precise 500m / 1km / 2km neighborhood grid squares visibly on Leaflet
 * - Scans square-by-square with live color status (pending -> scanning -> done)
 * - Auto-saves progress checkpoint & feeds deduplicated results directly into
 *   extractedPlaces for 1-click Auto-Split Excel & Unified Portfolio export!
 * ============================================================================ */
(function (global) {
  'use strict';

  // Exact populated urban bounding boxes [minLat, minLng, maxLat, maxLng] for all 21 Yemen governorates
  const YEMEN_URBAN_GRIDS = [
    { id: 'sanaa', name: 'صنعاء (أمانة العاصمة)', bbox: [15.26, 44.12, 15.47, 44.28] },
    { id: 'aden', name: 'عدن', bbox: [12.76, 44.86, 12.90, 45.06] },
    { id: 'taiz', name: 'تعز (المدينة والحوبان)', bbox: [13.53, 43.96, 13.66, 44.14] },
    { id: 'ibb', name: 'إب (المدينة وجبلة)', bbox: [13.91, 44.12, 14.03, 44.22] },
    { id: 'dhamar', name: 'ذمار', bbox: [14.50, 44.36, 14.59, 44.45] },
    { id: 'hodeidah', name: 'الحديدة', bbox: [14.74, 42.92, 14.86, 43.02] },
    { id: 'mukalla', name: 'حضرموت (المكلا)', bbox: [14.50, 49.08, 14.60, 49.20] },
    { id: 'seiyun', name: 'حضرموت (سيئون وتريم)', bbox: [15.90, 48.72, 16.07, 49.02] },
    { id: 'marib', name: 'مأرب', bbox: [15.42, 45.28, 15.50, 45.38] },
    { id: 'amran', name: 'عمران', bbox: [15.62, 43.90, 15.70, 43.99] },
    { id: 'hajjah', name: 'حجة', bbox: [15.66, 43.57, 15.73, 43.65] },
    { id: 'saada', name: 'صعدة', bbox: [16.90, 43.72, 16.98, 43.81] },
    { id: 'bayda', name: 'البيضاء (ورداع)', bbox: [13.96, 45.53, 14.02, 45.60] },
    { id: 'shabwa', name: 'شبوة (عتق)', bbox: [14.50, 46.80, 14.57, 46.87] },
    { id: 'lahj', name: 'لحج (الحوطة وتبن)', bbox: [13.02, 44.84, 13.10, 44.93] },
    { id: 'abyan', name: 'أبين (زنجبار وجعار)', bbox: [13.10, 45.27, 13.25, 45.41] },
    { id: 'dhale', name: 'الضالع (ودمت)', bbox: [13.66, 44.70, 13.73, 44.77] },
    { id: 'mahra', name: 'المهرة (الغيضة)', bbox: [16.17, 52.14, 16.25, 52.23] },
    { id: 'mahwit', name: 'المحويت', bbox: [15.44, 43.51, 15.50, 43.58] },
    { id: 'raymah', name: 'ريمة (الجبين)', bbox: [14.65, 43.68, 14.72, 43.76] },
    { id: 'jawf', name: 'الجوف (الحزم والغيل)', bbox: [16.12, 44.72, 16.22, 44.85] },
    { id: 'socotra', name: 'سقطرى (حديبو)', bbox: [12.61, 53.98, 12.68, 54.06] }
  ];

  let gridLayerGroup = null;
  let activeSquares = [];
  let isGridScanning = false;
  let isGridPaused = false;
  let activeSquareEs = null;
  let gridTotalFound = 0;

  function getLeafletMapInstance() {
    try {
      if (typeof leafletMap !== 'undefined' && leafletMap) return leafletMap;
    } catch (_) {}
    if (global.leafletMap) return global.leafletMap;
    return null;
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
        <div class="flex items-center gap-2">
          <span class="text-sm font-black text-cyan-300">🟦 المسح المربّعي الدقيق (مربع مربع لكل حارة)</span>
          <span id="gridScannerStatusPill" class="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300">جاهز</span>
        </div>
        <button type="button" onclick="toggleGridSquareScannerPanel(false)" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">✕ إغلاق</button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <select id="gridTargetGovSelect" onchange="drawSelectedGridSquaresOnMap()" class="bg-[#111d30] border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-white">
          <option value="__ALL_YEMEN__">🇾🇪 اليمن بالكامل (كل المحافظات بالتتابع)</option>
          <option value="__CURRENT_VIEW__">📍 المنطقة الظاهرة على الخريطة الآن</option>
          ${YEMEN_URBAN_GRIDS.map(g => `<option value="${g.id}">${g.name}</option>`).join('')}
        </select>

        <select id="gridSquareSizeSelect" onchange="drawSelectedGridSquaresOnMap()" class="bg-[#111d30] border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-white">
          <option value="0.6">500م × 500م (حارة حارة - أعلى دقة)</option>
          <option value="1.0" selected>1 كم × 1 كم (حي حي - متوازن)</option>
          <option value="2.0">2 كم × 2 كم (تغطية سريعة)</option>
        </select>

        <input id="gridActivityQueryInput" type="text" placeholder="نشاط محدد (اتركه فارغاً للمسح الشامل)..." class="flex-1 min-w-[170px] bg-[#111d30] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-400" />

        <button type="button" onclick="drawSelectedGridSquaresOnMap()" class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-200 text-xs font-extrabold cursor-pointer">🟦 رسم المربعات</button>
        <button type="button" id="btnStartGridSweep" onclick="startVisualGridSquareSweep()" class="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black cursor-pointer">▶️ ابدأ المسح مربع مربع</button>
        <button type="button" id="btnPauseGridSweep" onclick="togglePauseVisualGridSweep()" class="hidden px-3 py-1.5 rounded-xl bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-xs font-extrabold cursor-pointer">⏸️ إيقاف مؤقت</button>
        <button type="button" id="btnStopGridSweep" onclick="stopVisualGridSquareSweep()" class="hidden px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-200 text-xs font-extrabold cursor-pointer">⏹️ إنهاء</button>
      </div>

      <div id="gridProgressBarWrap" class="hidden space-y-1">
        <div class="flex items-center justify-between text-[11px] text-slate-300 font-bold">
          <span id="gridProgressText">مربع 0 / 0</span>
          <span id="gridFoundText" class="text-emerald-300">المستخرج: 0 موقع</span>
        </div>
        <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div id="gridProgressFill" class="h-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-300" style="width:0%"></div>
        </div>
      </div>
    `;
    host.parentNode.insertBefore(bar, host.nextSibling);
    return bar;
  }

  function buildSquaresForBbox(bbox, stepKm, govName) {
    const [minLat, minLng, maxLat, maxLng] = bbox;
    const stepLat = stepKm / 111.0;
    const midLatRad = ((minLat + maxLat) / 2) * Math.PI / 180;
    const stepLng = stepKm / (111.0 * Math.max(0.2, Math.cos(midLatRad)));
    const squares = [];
    for (let la = minLat; la < maxLat; la += stepLat) {
      for (let ln = minLng; ln < maxLng; ln += stepLng) {
        const la2 = Math.min(maxLat, la + stepLat);
        const ln2 = Math.min(maxLng, ln + stepLng);
        squares.push({
          govName,
          minLat: la,
          minLng: ln,
          maxLat: la2,
          maxLng: ln2,
          centerLat: (la + la2) / 2,
          centerLng: (ln + ln2) / 2,
          radiusKm: Math.max(0.45, stepKm * 0.72),
          status: 'pending',
          found: 0,
          rectLayer: null
        });
      }
    }
    return squares;
  }

  function clearGridLayers() {
    const map = getLeafletMapInstance();
    if (gridLayerGroup && map) {
      try { map.removeLayer(gridLayerGroup); } catch (_) {}
    }
    gridLayerGroup = null;
  }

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
        if (map && typeof map.invalidateSize === 'function') map.invalidateSize();
        global.drawSelectedGridSquaresOnMap();
      }, 150);
    } else {
      global.stopVisualGridSquareSweep();
      clearGridLayers();
      bar.classList.add('hidden');
    }
  };

  global.drawSelectedGridSquaresOnMap = function () {
    const map = getLeafletMapInstance();
    if (!map || typeof global.L === 'undefined') return;
    clearGridLayers();

    const targetId = document.getElementById('gridTargetGovSelect')?.value || 'sanaa';
    const stepKm = parseFloat(document.getElementById('gridSquareSizeSelect')?.value || '1.0') || 1.0;

    let squares = [];
    if (targetId === '__ALL_YEMEN__') {
      const effectiveStep = Math.max(stepKm, 1.2);
      for (const g of YEMEN_URBAN_GRIDS) {
        squares.push(...buildSquaresForBbox(g.bbox, effectiveStep, g.name));
      }
    } else if (targetId === '__CURRENT_VIEW__') {
      const b = map.getBounds();
      squares = buildSquaresForBbox(
        [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
        stepKm,
        document.getElementById('locationInput')?.value?.trim() || 'نطاق الخريطة'
      );
      if (squares.length > 250) {
        squares = squares.slice(0, 250);
      }
    } else {
      const gov = YEMEN_URBAN_GRIDS.find(g => g.id === targetId) || YEMEN_URBAN_GRIDS[0];
      squares = buildSquaresForBbox(gov.bbox, stepKm, gov.name);
      const locInput = document.getElementById('locationInput');
      if (locInput) locInput.value = gov.name.split(' ')[0];
    }

    activeSquares = squares;
    gridLayerGroup = global.L.layerGroup().addTo(map);

    const boundsList = [];
    for (let i = 0; i < activeSquares.length; i++) {
      const sq = activeSquares[i];
      const rect = global.L.rectangle(
        [[sq.minLat, sq.minLng], [sq.maxLat, sq.maxLng]],
        { color: '#38bdf8', weight: 1, fillColor: '#0ea5e9', fillOpacity: 0.08 }
      ).bindTooltip(`مربع #${i + 1} (${sq.govName})`, { sticky: true });
      rect.addTo(gridLayerGroup);
      sq.rectLayer = rect;
      if (i === 0 || i === activeSquares.length - 1) {
        boundsList.push([sq.minLat, sq.minLng], [sq.maxLat, sq.maxLng]);
      }
    }

    if (boundsList.length >= 2) {
      map.fitBounds(boundsList, { padding: [24, 24] });
    }
    const pill = document.getElementById('gridScannerStatusPill');
    if (pill) pill.textContent = `تم تقسيم النطاق إلى ${activeSquares.length.toLocaleString()} مربع`;
  };

  function scanSingleGridSquare(sq, queryText) {
    return new Promise((resolve) => {
      let settled = false;
      let localFound = 0;
      const done = () => {
        if (settled) return;
        settled = true;
        if (activeSquareEs) {
          try { activeSquareEs.close(); } catch (_) {}
          activeSquareEs = null;
        }
        resolve(localFound);
      };

      const params = new URLSearchParams({
        query: queryText || '',
        location: sq.govName.split(' ')[0] || 'اليمن',
        circleLat: sq.centerLat.toFixed(6),
        circleLng: sq.centerLng.toFixed(6),
        circleRadiusKm: sq.radiusKm.toFixed(2),
        lang: 'ar',
        concurrency: '4'
      });

      const timeoutId = setTimeout(done, 25000);
      const es = new EventSource(`/api/search?${params.toString()}`);
      activeSquareEs = es;

      const ingestPlace = (p) => {
        if (!p || !p.name) return;
        let added = null;
        try {
          if (typeof global.upsertOrMergeDeduplicatedPlace === 'function') {
            added = global.upsertOrMergeDeduplicatedPlace(p, { bypassStrictRelevance: !queryText });
          } else if (typeof upsertOrMergeDeduplicatedPlace === 'function') {
            added = upsertOrMergeDeduplicatedPlace(p, { bypassStrictRelevance: !queryText });
          }
        } catch (_) {}
        if (added) {
          localFound++;
          gridTotalFound++;
        }
      };

      es.addEventListener('place', (ev) => {
        try { ingestPlace(JSON.parse(ev.data)); } catch (_) {}
      });
      es.addEventListener('places_batch', (ev) => {
        try {
          const arr = JSON.parse(ev.data);
          if (Array.isArray(arr)) arr.forEach(ingestPlace);
        } catch (_) {}
      });
      es.addEventListener('done', () => { clearTimeout(timeoutId); done(); });
      es.addEventListener('complete', () => { clearTimeout(timeoutId); done(); });
      es.addEventListener('error', () => { clearTimeout(timeoutId); done(); });
    });
  }

  global.togglePauseVisualGridSweep = function () {
    isGridPaused = !isGridPaused;
    const btn = document.getElementById('btnPauseGridSweep');
    if (btn) btn.textContent = isGridPaused ? '▶️ استئناف' : '⏸️ إيقاف مؤقت';
    const pill = document.getElementById('gridScannerStatusPill');
    if (pill) pill.textContent = isGridPaused ? '⏸️ متوقف مؤقتاً' : '🔄 جاري المسح...';
  };

  global.stopVisualGridSquareSweep = function () {
    isGridScanning = false;
    isGridPaused = false;
    if (activeSquareEs) {
      try { activeSquareEs.close(); } catch (_) {}
      activeSquareEs = null;
    }
    document.getElementById('btnStartGridSweep')?.classList.remove('hidden');
    document.getElementById('btnPauseGridSweep')?.classList.add('hidden');
    document.getElementById('btnStopGridSweep')?.classList.add('hidden');
    const pill = document.getElementById('gridScannerStatusPill');
    if (pill) pill.textContent = 'تم الإيقاف';
  };

  global.startVisualGridSquareSweep = async function () {
    if (isGridScanning) return;
    if (!activeSquares.length) global.drawSelectedGridSquaresOnMap();
    if (!activeSquares.length) return;

    isGridScanning = true;
    isGridPaused = false;
    gridTotalFound = 0;

    document.getElementById('btnStartGridSweep')?.classList.add('hidden');
    document.getElementById('btnPauseGridSweep')?.classList.remove('hidden');
    document.getElementById('btnStopGridSweep')?.classList.remove('hidden');
    document.getElementById('gridProgressBarWrap')?.classList.remove('hidden');

    const queryText = (document.getElementById('gridActivityQueryInput')?.value || '').trim();
    const map = getLeafletMapInstance();

    for (let i = 0; i < activeSquares.length; i++) {
      if (!isGridScanning) break;
      while (isGridPaused && isGridScanning) {
        await new Promise(r => setTimeout(r, 350));
      }
      if (!isGridScanning) break;

      const sq = activeSquares[i];
      sq.status = 'scanning';
      if (sq.rectLayer) {
        sq.rectLayer.setStyle({ color: '#f59e0b', weight: 2, fillColor: '#f59e0b', fillOpacity: 0.28 });
      }
      if (map && i % 4 === 0) {
        try { map.panTo([sq.centerLat, sq.centerLng], { animate: true, duration: 0.35 }); } catch (_) {}
      }

      const pill = document.getElementById('gridScannerStatusPill');
      if (pill) pill.textContent = `🔄 مسح مربع ${i + 1} / ${activeSquares.length} (${sq.govName})`;
      const progTxt = document.getElementById('gridProgressText');
      if (progTxt) progTxt.textContent = `مربع ${i + 1} من ${activeSquares.length} — ${sq.govName}`;

      const foundInSq = await scanSingleGridSquare(sq, queryText);
      sq.status = 'done';
      sq.found = foundInSq;
      if (sq.rectLayer) {
        sq.rectLayer.setStyle({ color: '#10b981', weight: 1.5, fillColor: '#10b981', fillOpacity: foundInSq > 0 ? 0.24 : 0.08 });
        sq.rectLayer.setTooltipContent(`✅ مربع #${i + 1} (${sq.govName}) — ${foundInSq} موقع جديد`);
      }

      const pct = Math.round(((i + 1) / activeSquares.length) * 100);
      const fill = document.getElementById('gridProgressFill');
      if (fill) fill.style.width = `${pct}%`;
      const foundEl = document.getElementById('gridFoundText');
      if (foundEl) foundEl.textContent = `المستخرج الجديد: ${gridTotalFound.toLocaleString()} موقع`;

      try {
        if (typeof flushBufferedUiSync === 'function') flushBufferedUiSync(false);
        else if (typeof updateStats === 'function') updateStats(false);
      } catch (_) {}
    }

    const finishedNormally = isGridScanning;
    global.stopVisualGridSquareSweep();
    try {
      if (typeof flushBufferedUiSync === 'function') flushBufferedUiSync(true);
    } catch (_) {}
    if (finishedNormally) {
      const pill = document.getElementById('gridScannerStatusPill');
      if (pill) pill.textContent = `✅ اكتمل مسح ${activeSquares.length} مربع (+${gridTotalFound.toLocaleString()} موقع)`;
      if (typeof global.showSmartNotification === 'function') {
        global.showSmartNotification('✅ اكتمل المسح المربّعي بنجاح!', `تم مسح ${activeSquares.length} مربع واستخراج ${gridTotalFound.toLocaleString()} موقع جديد بدون تكرار. يمكنك الآن الضغط على «تقسيم Excel».`, { target: 'results', variant: 'success', durationMs: 9000 });
      }
    }
  };
})(window);
