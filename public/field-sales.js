/* ============================================================================
 * GeoRadar Field Sales & Company Manager Module
 * - Company Manager Dashboard: Create/Manage Sales Reps, Live GPS, Visits, Excel
 * - Sales Rep Mode: Limited Permissions, Shift Start/End, GPS-Verified Check-In
 * ============================================================================ */
(function () {
  'use strict';

  window.__userRoleProfile = {
    username: '',
    role: 'user',
    companyId: '',
    companyName: '',
    displayName: '',
    activeShift: null,
    todayVisitsCount: 0
  };
  window.__visitedPlacesMap = {};
  window.__companyDashboardCache = null;

  const OUTCOME_META = {
    sold: { label: '✅ تم البيع', color: '#10b981', bg: 'rgba(16,185,129,0.18)', border: 'rgba(16,185,129,0.5)' },
    interested: { label: '🟡 مهتم / متابعة', color: '#f59e0b', bg: 'rgba(245,158,11,0.18)', border: 'rgba(245,158,11,0.5)' },
    closed: { label: '🔴 المحل مغلق', color: '#f43f5e', bg: 'rgba(244,63,94,0.18)', border: 'rgba(244,63,94,0.5)' },
    followup: { label: '🟠 زيارة لاحقة', color: '#38bdf8', bg: 'rgba(56,189,248,0.18)', border: 'rgba(56,189,248,0.5)' }
  };

  function getCurrentCleanUsername() {
    try {
      if (typeof getSavedVisitorSession === 'function') {
        const s = getSavedVisitorSession();
        if (s && s.name) return String(s.name).trim().replace(/^@+/, '').toLowerCase();
      }
      const raw = localStorage.getItem('gmaps_visitor_name') || localStorage.getItem('visitorName') || '';
      return String(raw).trim().replace(/^@+/, '').toLowerCase();
    } catch (_) {
      return '';
    }
  }

  function getLiveRepCoords() {
    try {
      if (typeof cachedOptionalGps !== 'undefined' && cachedOptionalGps && Number(cachedOptionalGps.lat) && Number(cachedOptionalGps.lng)) {
        return { lat: Number(cachedOptionalGps.lat), lng: Number(cachedOptionalGps.lng) };
      }
      const saved = JSON.parse(localStorage.getItem('gmaps_last_valid_gps') || 'null');
      if (saved && Number(saved.lat) && Number(saved.lng)) {
        return { lat: Number(saved.lat), lng: Number(saved.lng) };
      }
    } catch (_) {}
    return null;
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function injectFieldSalesStyles() {
    if (document.getElementById('field-sales-css')) return;
    const style = document.createElement('style');
    style.id = 'field-sales-css';
    style.textContent = `
      /* Limited Permissions Enforcement for Sales Reps (protects bulk exports & account deletion) */
      body.role-sales-rep button[onclick*="exportToExcel"],
      body.role-sales-rep button[onclick*="copyAllPhones"],
      body.role-sales-rep button[onclick*="switchAppView('view-export')"],
      body.role-sales-rep button[onclick*="handleUserDeleteAccount"],
      body.role-sales-rep button[onclick*="switchToAnotherAccount"] {
        display: none !important;
      }
      #fieldSalesShiftBar {
        background: rgba(11, 21, 37, 0.86);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(16, 185, 129, 0.30);
        border-radius: 14px;
        padding: 8px 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 4px;
      }
      .fs-checkin-btn {
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.45);
        color: #6ee7b7;
        border-radius: 8px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.15s ease;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .fs-checkin-btn:hover { background: rgba(16, 185, 129, 0.3); color: #fff; }
      .fs-checkin-btn.visited {
        background: rgba(16, 185, 129, 0.28);
        border-color: #34d399;
        color: #ffffff;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModalsExist() {
    if (!document.getElementById('fieldCheckInModal')) {
      const m = document.createElement('div');
      m.id = 'fieldCheckInModal';
      m.className = 'hidden fixed inset-0 z-[100060] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
      m.onclick = () => window.closeFieldCheckInModal();
      m.innerHTML = `
        <div class="w-full max-w-[430px] rounded-2xl bg-[#0c1728]/95 border border-emerald-500/35 shadow-2xl p-5 space-y-4 text-right my-auto" onclick="event.stopPropagation()">
          <div class="flex items-center justify-between pb-2.5 border-b border-slate-700/70">
            <div class="flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-sm">✅</span>
              <div>
                <h3 class="text-sm font-black text-white">تسجيل زيارة ميدانية</h3>
                <p id="fciPlaceTitle" class="text-[11px] text-emerald-300 font-bold truncate max-w-[260px]">—</p>
              </div>
            </div>
            <button type="button" onclick="closeFieldCheckInModal()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer">✕</button>
          </div>

          <div id="fciGpsProofBox" class="p-3 rounded-xl bg-slate-950/80 border border-slate-700 text-xs font-bold text-center text-cyan-300">
            📡 جاري التحقق من المسافة الفعلية بالـ GPS...
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-300">نتيجة الزيارة</label>
            <div class="grid grid-cols-2 gap-2" id="fciOutcomeGrid">
              <button type="button" data-outcome="sold" onclick="selectFieldCheckInOutcome('sold')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-extrabold cursor-pointer">✅ تم البيع</button>
              <button type="button" data-outcome="interested" onclick="selectFieldCheckInOutcome('interested')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🟡 مهتم / متابعة</button>
              <button type="button" data-outcome="closed" onclick="selectFieldCheckInOutcome('closed')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🔴 المحل مغلق</button>
              <button type="button" data-outcome="followup" onclick="selectFieldCheckInOutcome('followup')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🟠 زيارة لاحقة</button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-300">مبلغ الفاتورة / البيع (اختياري)</label>
            <input type="number" id="fciAmountInput" min="0" placeholder="مثال: 25000" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-300">ملاحظة المندوب (اختياري)</label>
            <textarea id="fciNoteInput" rows="2" placeholder="اكتب تفاصيل الزيارة أو طلب العميل..." class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"></textarea>
          </div>

          <button type="button" id="fciSubmitBtn" onclick="submitFieldCheckIn()" class="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-sm cursor-pointer transition">
            ✅ تأكيد وتوثيق الزيارة الآن
          </button>
        </div>
      `;
      document.body.appendChild(m);
    }

    if (!document.getElementById('companyManagerModal')) {
      const cm = document.createElement('div');
      cm.id = 'companyManagerModal';
      cm.className = 'hidden fixed inset-0 z-[100055] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto';
      cm.onclick = () => window.closeCompanyManagerModal();
      cm.innerHTML = `
        <div class="w-full max-w-5xl rounded-2xl bg-[#0c1728]/95 border border-emerald-500/35 shadow-2xl p-4 sm:p-5 space-y-4 text-right my-auto max-h-[92vh] overflow-y-auto" onclick="event.stopPropagation()">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/70">
            <div class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-lg">🏢</span>
              <div>
                <h3 id="cmModalTitle" class="text-sm sm:text-base font-black text-white">لوحة مدير الشركة — المبيعات والنزول الميداني</h3>
                <p id="cmModalSubtitle" class="text-[11px] text-slate-400">إدارة حسابات المندوبين بصلاحيات محدودة ومتابعة زياراتهم الميدانية بالـ GPS</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="refreshCompanyManagerDashboard()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">🔄 تحديث</button>
              <button type="button" onclick="plotCompanyVisitsOnMap()" class="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold cursor-pointer">🗺️ عرض الزيارات على الخريطة</button>
              <button type="button" onclick="exportCompanyVisitsExcel()" class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-extrabold cursor-pointer">📥 تصدير Excel</button>
              <button type="button" onclick="closeCompanyManagerModal()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm cursor-pointer">✕</button>
            </div>
          </div>

          <!-- KPI Summary Row -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <div class="text-[11px] text-slate-400">عدد المندوبين</div>
              <div id="cmStatReps" class="text-lg font-black text-white font-num">0</div>
            </div>
            <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <div class="text-[11px] text-slate-400">في الدوام الميداني الآن</div>
              <div id="cmStatActive" class="text-lg font-black text-emerald-400 font-num">0</div>
            </div>
            <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <div class="text-[11px] text-slate-400">زيارات اليوم / الإجمالي</div>
              <div id="cmStatVisits" class="text-lg font-black text-cyan-300 font-num">0 / 0</div>
            </div>
            <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <div class="text-[11px] text-slate-400">عمليات البيع الموثّقة</div>
              <div id="cmStatSold" class="text-lg font-black text-amber-300 font-num">0</div>
            </div>
          </div>

          <!-- Tabs -->
          <div class="flex items-center gap-2 border-b border-slate-800 pb-2">
            <button type="button" id="cmTabBtnReps" onclick="switchCompanyManagerTab('reps')" class="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-[#022c22] text-xs font-extrabold cursor-pointer">👥 المندوبون وإنشاء الحسابات</button>
            <button type="button" id="cmTabBtnVisits" onclick="switchCompanyManagerTab('visits')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer">📋 سجل الزيارات الميدانية</button>
          </div>

          <!-- Tab 1: Employees -->
          <div id="cmTabPanelReps" class="space-y-3">
            <form onsubmit="handleCreateCompanyEmployee(event)" class="p-3.5 rounded-xl bg-slate-950/70 border border-emerald-500/25 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">اسم المندوب (للعرض)</label>
                <input type="text" id="cmNewEmpName" required placeholder="مثال: أحمد علي" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
              </div>
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">اسم المستخدم (إنجليزي)</label>
                <input type="text" id="cmNewEmpUser" required placeholder="مثال: rep_ahmed" dir="ltr" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
              </div>
              <div>
                <label class="block text-[11px] text-slate-300 mb-1">كلمة المرور</label>
                <input type="text" id="cmNewEmpPass" required placeholder="كلمة مرور المندوب" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
              </div>
              <button type="submit" id="cmCreateEmpBtn" class="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs cursor-pointer transition">➕ إنشاء حساب مندوب</button>
            </form>
            <div id="cmCreateEmpMsg" class="hidden text-xs font-bold px-3 py-2 rounded-xl"></div>

            <div class="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
              <table class="w-full text-right text-xs border-collapse">
                <thead class="bg-[#0f1d33] text-slate-300 border-b border-slate-700/80">
                  <tr>
                    <th class="p-2.5">المندوب</th>
                    <th class="p-2.5">الحالة والدوام</th>
                    <th class="p-2.5">آخر موقع (GPS)</th>
                    <th class="p-2.5">زيارات اليوم / الكل</th>
                    <th class="p-2.5">المبيعات</th>
                    <th class="p-2.5 text-center">إدارة</th>
                  </tr>
                </thead>
                <tbody id="cmEmployeesTableBody" class="divide-y divide-slate-800/70"></tbody>
              </table>
            </div>
          </div>

          <!-- Tab 2: Field Visits -->
          <div id="cmTabPanelVisits" class="hidden">
            <div class="overflow-x-auto max-h-[52vh] rounded-xl border border-slate-800 bg-slate-950/60">
              <table class="w-full text-right text-xs border-collapse">
                <thead class="sticky top-0 bg-[#0f1d33] text-slate-300 border-b border-slate-700/80">
                  <tr>
                    <th class="p-2.5">المندوب</th>
                    <th class="p-2.5">المحل / العميل</th>
                    <th class="p-2.5">الوقت</th>
                    <th class="p-2.5">النتيجة</th>
                    <th class="p-2.5">توثيق GPS</th>
                    <th class="p-2.5">الملاحظة / المبلغ</th>
                    <th class="p-2.5 text-center">خريطة</th>
                  </tr>
                </thead>
                <tbody id="cmVisitsTableBody" class="divide-y divide-slate-800/70"></tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(cm);
    }
  }

  function renderRoleBars() {
    const p = window.__userRoleProfile;
    const isRep = p.role === 'sales_rep';
    const isManager = p.role === 'company_manager' || p.role === 'super_admin';

    document.body.classList.toggle('role-sales-rep', isRep);

    // 1. Company Manager button in top header
    const headerLeft = document.querySelector('#appTopHeader > div:first-child');
    let mgrBtn = document.getElementById('btnOpenCompanyManagerDash');
    if (isManager && headerLeft && !mgrBtn) {
      mgrBtn = document.createElement('button');
      mgrBtn.id = 'btnOpenCompanyManagerDash';
      mgrBtn.type = 'button';
      mgrBtn.onclick = () => window.openCompanyManagerModal();
      mgrBtn.className = 'min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/55 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition';
      mgrBtn.innerHTML = '<span>🏢</span><span>المبيعات والفريق</span>';
      headerLeft.appendChild(mgrBtn);
    } else if (!isManager && mgrBtn) {
      mgrBtn.remove();
    }

    // 2. Sales Rep Shift Bar right under #appTopHeader
    const header = document.getElementById('appTopHeader');
    let shiftBar = document.getElementById('fieldSalesShiftBar');
    if (isRep && header) {
      if (!shiftBar) {
        shiftBar = document.createElement('div');
        shiftBar.id = 'fieldSalesShiftBar';
        header.insertAdjacentElement('afterend', shiftBar);
      }
      const active = Boolean(p.activeShift && p.activeShift.active);
      shiftBar.innerHTML = `
        <div class="flex items-center gap-2 text-xs">
          <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-extrabold">🏢 ${p.companyName || 'فريق المبيعات'}</span>
          <span class="text-slate-200 font-bold">${p.displayName || p.username}</span>
          <span class="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-num font-bold">✅ زياراتي اليوم: ${p.todayVisitsCount || 0}</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-bold ${active ? 'text-emerald-300' : 'text-amber-300'}">${active ? '🟢 في الدوام الميداني (GPS نشط)' : '⚪ خارج الدوام'}</span>
          <button type="button" onclick="toggleFieldSalesShift()" class="px-3 py-1.5 rounded-xl ${active ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'bg-emerald-500 hover:bg-emerald-400 text-[#022c22]'} text-xs font-black cursor-pointer transition">
            ${active ? '🔴 إنهاء الدوام' : '🟢 بدء الدوام الميداني'}
          </button>
        </div>
      `;
    } else if (shiftBar) {
      shiftBar.remove();
    }
  }

  window.toggleFieldSalesShift = async function () {
    const u = getCurrentCleanUsername();
    if (!u) return;
    const isActive = Boolean(window.__userRoleProfile.activeShift && window.__userRoleProfile.activeShift.active);
    const coords = getLiveRepCoords();
    try {
      const res = await fetch('/api/sales/shift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: u,
          action: isActive ? 'end' : 'start',
          lat: coords?.lat || null,
          lng: coords?.lng || null
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.__userRoleProfile.activeShift = isActive ? null : data.shift;
        renderRoleBars();
        if (typeof showSmartToast === 'function') showSmartToast(data.message);
      }
    } catch (_) {}
  };

  // ==================== FIELD CHECK-IN FLOW ====================
  window.__pendingCheckInPlace = null;
  window.__pendingCheckInOutcome = 'sold';

  window.openFieldCheckInModal = function (placeId) {
    ensureModalsExist();
    const list = Array.isArray(window.extractedPlaces) ? window.extractedPlaces : (typeof extractedPlaces !== 'undefined' ? extractedPlaces : []);
    const place = list.find(p => p && String(p.id) === String(placeId));
    if (!place) return;
    window.__pendingCheckInPlace = place;
    window.__pendingCheckInOutcome = 'sold';

    document.getElementById('fciPlaceTitle').innerText = `${place.name || 'محل'} — ${place.district || place.city || ''}`;
    document.getElementById('fciAmountInput').value = '';
    document.getElementById('fciNoteInput').value = '';
    window.selectFieldCheckInOutcome('sold');

    const proofBox = document.getElementById('fciGpsProofBox');
    const repCoords = getLiveRepCoords();
    if (repCoords && Number(place.lat) && Number(place.lng)) {
      const dist = haversineMeters(repCoords.lat, repCoords.lng, Number(place.lat), Number(place.lng));
      if (dist <= 200) {
        proofBox.className = 'p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-xs font-extrabold text-center text-emerald-300';
        proofBox.innerText = `✅ تواجد ميداني موثّق بالـ GPS — بُعدك عن المحل: ${dist} متر`;
      } else {
        proofBox.className = 'p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-extrabold text-center text-amber-300';
        proofBox.innerText = `⚠️ تنبيه GPS: بُعدك الحالي عن المحل ${dist.toLocaleString()} متر (سيُرسل التوثيق للمدير)`;
      }
    } else {
      proofBox.className = 'p-3 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-bold text-center text-cyan-200';
      proofBox.innerText = '📡 سيتم إرفاق إحداثيات موقعك الحالية مع توثيق الزيارة';
    }

    document.getElementById('fieldCheckInModal').classList.remove('hidden');
  };

  window.closeFieldCheckInModal = function () {
    const m = document.getElementById('fieldCheckInModal');
    if (m) m.classList.add('hidden');
  };

  window.selectFieldCheckInOutcome = function (outcome) {
    window.__pendingCheckInOutcome = outcome;
    document.querySelectorAll('#fciOutcomeGrid .fci-out-btn').forEach(btn => {
      const isSel = btn.getAttribute('data-outcome') === outcome;
      btn.className = isSel
        ? 'fci-out-btn py-2 px-2.5 rounded-xl bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-extrabold cursor-pointer'
        : 'fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer';
    });
  };

  window.submitFieldCheckIn = async function () {
    const place = window.__pendingCheckInPlace;
    const u = getCurrentCleanUsername();
    if (!place || !u) return;
    const btn = document.getElementById('fciSubmitBtn');
    if (btn) btn.disabled = true;
    const repCoords = getLiveRepCoords();
    try {
      const res = await fetch('/api/sales/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: u,
          placeId: place.id,
          placeName: place.name,
          placeArea: [place.city, place.district].filter(Boolean).join(' - '),
          placePhone: place.phone || '',
          placeLat: place.lat,
          placeLng: place.lng,
          repLat: repCoords?.lat || null,
          repLng: repCoords?.lng || null,
          outcome: window.__pendingCheckInOutcome || 'sold',
          invoiceAmount: Number(document.getElementById('fciAmountInput')?.value || 0),
          note: String(document.getElementById('fciNoteInput')?.value || '').trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.__visitedPlacesMap[place.id] = {
          outcome: data.visit.outcome,
          repUsername: data.visit.repUsername,
          visitedAtDisplay: data.visit.visitedAtDisplay,
          gpsVerified: data.visit.gpsVerified
        };
        window.__userRoleProfile.todayVisitsCount = (window.__userRoleProfile.todayVisitsCount || 0) + 1;
        renderRoleBars();
        injectCheckInButtonsOnCards();
        window.closeFieldCheckInModal();
        if (typeof showSmartToast === 'function') showSmartToast(data.message);
      }
    } catch (_) {}
    if (btn) btn.disabled = false;
  };

  // Inject "✅ تسجيل زيارة" button onto rendered place cards dynamically
  function injectCheckInButtonsOnCards() {
    const role = window.__userRoleProfile.role;
    if (role !== 'sales_rep' && role !== 'company_manager' && role !== 'super_admin') return;
    const cards = document.querySelectorAll('#bentoCardsWrapper .studio-card[data-place-id], #bentoCardsWrapper .studio-card');
    cards.forEach(card => {
      const pid = card.getAttribute('data-place-id') || card.querySelector('[data-place-id]')?.getAttribute('data-place-id');
      if (!pid) return;
      const visited = window.__visitedPlacesMap[pid];
      let btn = card.querySelector('.fs-checkin-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = (e) => { e.stopPropagation(); window.openFieldCheckInModal(pid); };
        const actionRow = card.querySelector('.grid.grid-cols-3') || card;
        actionRow.insertAdjacentElement('afterend', btn);
        btn.style.marginTop = '6px';
        btn.style.width = '100%';
        btn.style.justifyContent = 'center';
      }
      if (visited) {
        const meta = OUTCOME_META[visited.outcome] || OUTCOME_META.sold;
        btn.className = 'fs-checkin-btn visited';
        btn.innerHTML = `${meta.label} (${visited.repUsername})`;
      } else {
        btn.className = 'fs-checkin-btn';
        btn.innerHTML = '✅ تسجيل زيارة ميدانية';
      }
    });
  }

  // ==================== COMPANY MANAGER DASHBOARD ====================
  window.openCompanyManagerModal = function () {
    ensureModalsExist();
    document.getElementById('companyManagerModal').classList.remove('hidden');
    window.refreshCompanyManagerDashboard();
  };

  window.closeCompanyManagerModal = function () {
    const m = document.getElementById('companyManagerModal');
    if (m) m.classList.add('hidden');
  };

  window.switchCompanyManagerTab = function (tab) {
    const isReps = tab === 'reps';
    document.getElementById('cmTabPanelReps').classList.toggle('hidden', !isReps);
    document.getElementById('cmTabPanelVisits').classList.toggle('hidden', isReps);
    document.getElementById('cmTabBtnReps').className = isReps
      ? 'px-3.5 py-1.5 rounded-xl bg-emerald-500 text-[#022c22] text-xs font-extrabold cursor-pointer'
      : 'px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer';
    document.getElementById('cmTabBtnVisits').className = !isReps
      ? 'px-3.5 py-1.5 rounded-xl bg-emerald-500 text-[#022c22] text-xs font-extrabold cursor-pointer'
      : 'px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer';
  };

  window.refreshCompanyManagerDashboard = async function () {
    const mgrU = getCurrentCleanUsername();
    if (!mgrU) return;
    try {
      const res = await fetch(`/api/company/dashboard?managerUsername=${encodeURIComponent(mgrU)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      window.__companyDashboardCache = data;

      document.getElementById('cmModalTitle').innerText = `🏢 لوحة المبيعات والفريق — ${data.companyName || ''}`;
      document.getElementById('cmStatReps').innerText = (data.stats?.totalEmployees || 0).toLocaleString();
      document.getElementById('cmStatActive').innerText = (data.stats?.inShiftNow || data.stats?.onlineNow || 0).toLocaleString();
      document.getElementById('cmStatVisits').innerText = `${data.stats?.todayVisits || 0} / ${data.stats?.totalVisits || 0}`;
      document.getElementById('cmStatSold').innerText = (data.stats?.soldCount || 0).toLocaleString();

      const empBody = document.getElementById('cmEmployeesTableBody');
      if (empBody) {
        const emps = data.employees || [];
        if (emps.length === 0) {
          empBody.innerHTML = '<tr><td colspan="6" class="p-5 text-center text-slate-400">لا يوجد مندوبون بعد — أنشئ أول حساب مندوب من النموذج أعلاه.</td></tr>';
        } else {
          empBody.innerHTML = emps.map(e => {
            const cleanEmp = String(e.username || '').replace(/^@+/, '');
            const statusHtml = e.isDeleted
              ? '<span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">🗑️ محذوف</span>'
              : e.isBanned
                ? '<span class="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold">🚫 موقوف</span>'
                : e.inShift
                  ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">🟢 في الدوام الميداني</span>'
                  : e.isOnline
                    ? '<span class="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 text-[10px] font-bold">🔵 متصل</span>'
                    : '<span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">⚪ خارج الدوام</span>';
            return `
              <tr class="hover:bg-emerald-500/5">
                <td class="p-2.5"><div class="font-extrabold text-white">${e.displayName}</div><div class="text-[10px] text-cyan-300 font-num" dir="ltr">${e.username}</div></td>
                <td class="p-2.5">${statusHtml}${e.batteryLevel !== null ? ` <span class="text-[10px] text-slate-400 font-num">🔋${e.batteryLevel}%</span>` : ''}</td>
                <td class="p-2.5 text-emerald-200 text-[11px]">📍 ${e.lastLocationName}<div class="text-[10px] text-slate-400 font-num">${e.lastSeen}</div></td>
                <td class="p-2.5 font-num font-bold text-cyan-300">${e.todayVisits} / ${e.totalVisits}</td>
                <td class="p-2.5 font-num font-bold text-amber-300">${e.soldCount}</td>
                <td class="p-2.5 text-center whitespace-nowrap">
                  <div class="inline-flex items-center gap-1">
                    ${e.lat && e.lng ? `<button type="button" onclick="focusRepOrVisitOnMap(${e.lat}, ${e.lng}, '${e.displayName}')" class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-bold cursor-pointer">📍 موقع</button>` : ''}
                    ${!e.isDeleted ? `<button type="button" onclick="manageCompanyEmployee('${cleanEmp}', 'toggle_suspend')" class="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-200 text-[10px] font-bold cursor-pointer">${e.isBanned ? '✅ تفعيل' : '⏸️ إيقاف'}</button>` : ''}
                    ${!e.isDeleted ? `<button type="button" onclick="manageCompanyEmployee('${cleanEmp}', 'delete')" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-200 text-[10px] font-bold cursor-pointer">🗑️</button>` : ''}
                  </div>
                </td>
              </tr>
            `;
          }).join('');
        }
      }

      const visBody = document.getElementById('cmVisitsTableBody');
      if (visBody) {
        const visits = data.visits || [];
        if (visits.length === 0) {
          visBody.innerHTML = '<tr><td colspan="7" class="p-5 text-center text-slate-400">لا توجد زيارات ميدانية مسجّلة حتى الآن.</td></tr>';
        } else {
          visBody.innerHTML = visits.map(v => {
            const meta = OUTCOME_META[v.outcome] || OUTCOME_META.sold;
            const gpsBadge = v.distanceMeters !== null
              ? (v.gpsVerified
                ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">✅ موثّق (${v.distanceMeters}م)</span>`
                : `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">⚠️ بعيد (${v.distanceMeters}م)</span>`)
              : '<span class="text-slate-500 text-[10px]">—</span>';
            return `
              <tr class="hover:bg-emerald-500/5">
                <td class="p-2.5"><div class="font-bold text-white">${v.repDisplayName}</div><div class="text-[10px] text-cyan-300 font-num" dir="ltr">${v.repUsername}</div></td>
                <td class="p-2.5"><div class="font-bold text-emerald-200">${v.placeName}</div><div class="text-[10px] text-slate-400">${v.placeArea || ''}</div></td>
                <td class="p-2.5 font-num text-[10px] text-slate-300 whitespace-nowrap">${v.visitedAtDisplay || ''}</td>
                <td class="p-2.5"><span style="background:${meta.bg};border:1px solid ${meta.border};color:${meta.color};" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap">${meta.label}</span></td>
                <td class="p-2.5 whitespace-nowrap">${gpsBadge}</td>
                <td class="p-2.5 text-[11px] text-slate-300 max-w-[180px] truncate" title="${v.note || ''}">${v.invoiceAmount ? `💰 ${v.invoiceAmount.toLocaleString()} • ` : ''}${v.note || '—'}</td>
                <td class="p-2.5 text-center">
                  ${v.placeLat && v.placeLng ? `<button type="button" onclick="focusRepOrVisitOnMap(${v.placeLat}, ${v.placeLng}, '${String(v.placeName || '').replace(/'/g, '')}')" class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-bold cursor-pointer">📍</button>` : '—'}
                </td>
              </tr>
            `;
          }).join('');
        }
      }
    } catch (_) {}
  };

  window.handleCreateCompanyEmployee = async function (ev) {
    ev.preventDefault();
    const mgrU = getCurrentCleanUsername();
    const displayName = document.getElementById('cmNewEmpName')?.value.trim();
    const employeeUsername = document.getElementById('cmNewEmpUser')?.value.trim();
    const password = document.getElementById('cmNewEmpPass')?.value.trim();
    const msgEl = document.getElementById('cmCreateEmpMsg');
    try {
      const res = await fetch('/api/company/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ managerUsername: mgrU, action: 'create', displayName, employeeUsername, password })
      });
      const data = await res.json();
      if (msgEl) {
        msgEl.classList.remove('hidden');
        msgEl.className = res.ok
          ? 'text-xs font-bold px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200'
          : 'text-xs font-bold px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-200';
        msgEl.innerText = data.message || (res.ok ? 'تم إنشاء الحساب!' : 'تعذر إنشاء الحساب');
      }
      if (res.ok) {
        document.getElementById('cmNewEmpName').value = '';
        document.getElementById('cmNewEmpUser').value = '';
        document.getElementById('cmNewEmpPass').value = '';
        window.refreshCompanyManagerDashboard();
      }
    } catch (_) {}
  };

  window.manageCompanyEmployee = async function (empUsername, action) {
    if (action === 'delete' && !confirm(`هل تريد حذف حساب المندوب @${empUsername}؟ (ستظل زياراته محفوظة في الأرشيف)`)) return;
    const mgrU = getCurrentCleanUsername();
    try {
      await fetch('/api/company/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ managerUsername: mgrU, employeeUsername: empUsername, action })
      });
      window.refreshCompanyManagerDashboard();
    } catch (_) {}
  };

  window.focusRepOrVisitOnMap = function (lat, lng, label) {
    window.closeCompanyManagerModal();
    if (typeof switchAppView === 'function') switchAppView('view-map');
    setTimeout(() => {
      try {
        if (typeof leafletMap !== 'undefined' && leafletMap && typeof L !== 'undefined') {
          window.__programmaticMapMove = true;
          leafletMap.setView([lat, lng], 17);
          setTimeout(() => { window.__programmaticMapMove = false; }, 400);
          L.popup().setLatLng([lat, lng]).setContent(`<div style="font-family:Cairo,sans-serif;text-align:right;font-weight:800;">📍 ${label}</div>`).openOn(leafletMap);
        }
      } catch (_) {}
    }, 250);
  };

  window.plotCompanyVisitsOnMap = function () {
    const visits = (window.__companyDashboardCache?.visits || []).filter(v => v.placeLat && v.placeLng);
    if (visits.length === 0) {
      alert('لا توجد زيارات ميدانية بإحداثيات لعرضها على الخريطة بعد.');
      return;
    }
    window.closeCompanyManagerModal();
    if (typeof switchAppView === 'function') switchAppView('view-map');
    setTimeout(() => {
      try {
        if (typeof leafletMap === 'undefined' || !leafletMap || typeof L === 'undefined') return;
        (window.__companyVisitsMapLayers || []).forEach(l => { try { leafletMap.removeLayer(l); } catch (_) {} });
        window.__companyVisitsMapLayers = [];
        visits.forEach(v => {
          const meta = OUTCOME_META[v.outcome] || OUTCOME_META.sold;
          const mk = L.circleMarker([v.placeLat, v.placeLng], {
            radius: 9,
            fillColor: meta.color,
            color: '#ffffff',
            weight: 2,
            fillOpacity: 0.95
          }).addTo(leafletMap);
          mk.bindPopup(`
            <div style="font-family:Cairo,sans-serif;text-align:right;direction:rtl;min-width:190px;">
              <div style="font-weight:900;color:#0f172a;">${v.placeName}</div>
              <div style="font-size:11px;color:#059669;font-weight:800;margin-top:3px;">${meta.label} — ${v.repDisplayName} (${v.repUsername})</div>
              <div style="font-size:11px;color:#475569;margin-top:2px;">🕒 ${v.visitedAtDisplay}</div>
              ${v.distanceMeters !== null ? `<div style="font-size:11px;color:#0284c7;font-weight:700;">📡 المسافة بالـ GPS: ${v.distanceMeters}م</div>` : ''}
              ${v.note ? `<div style="font-size:11px;color:#334155;margin-top:3px;">📝 ${v.note}</div>` : ''}
            </div>
          `);
          window.__companyVisitsMapLayers.push(mk);
        });
        const bounds = L.latLngBounds(visits.map(v => [v.placeLat, v.placeLng]));
        window.__programmaticMapMove = true;
        leafletMap.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
        setTimeout(() => { window.__programmaticMapMove = false; }, 450);
      } catch (_) {}
    }, 260);
  };

  window.exportCompanyVisitsExcel = function () {
    const visits = window.__companyDashboardCache?.visits || [];
    if (visits.length === 0) {
      alert('لا توجد زيارات لتصديرها بعد.');
      return;
    }
    const headers = ['المندوب', 'اليوزر', 'المحل', 'المنطقة', 'الوقت', 'النتيجة', 'توثيق GPS (متر)', 'المبلغ', 'الملاحظة', 'الإحداثيات'];
    const rows = visits.map(v => [
      v.repDisplayName, v.repUsername, v.placeName, v.placeArea || '', v.visitedAtDisplay || '',
      (OUTCOME_META[v.outcome]?.label || v.outcome), v.distanceMeters !== null ? `${v.distanceMeters}م` : '',
      v.invoiceAmount || 0, v.note || '', (v.placeLat && v.placeLng) ? `${v.placeLat}, ${v.placeLng}` : ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `تقرير_المبيعات_الميدانية_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  // ==================== BOOT & LIVE SYNC ====================
  window.syncFieldSalesRoleProfile = async function () {
    const u = getCurrentCleanUsername();
    if (!u) return;
    try {
      const [r1, r2] = await Promise.all([
        fetch(`/api/user/role-profile?username=${encodeURIComponent(u)}`, { cache: 'no-store' }),
        fetch(`/api/sales/visited-places?username=${encodeURIComponent(u)}`, { cache: 'no-store' })
      ]);
      if (r1.ok) {
        const d1 = await r1.json();
        window.__userRoleProfile = d1;
        renderRoleBars();
      }
      if (r2.ok) {
        const d2 = await r2.json();
        window.__visitedPlacesMap = d2.visitedMap || {};
        injectCheckInButtonsOnCards();
      }
    } catch (_) {}
  };

  function bootFieldSales() {
    injectFieldSalesStyles();
    ensureModalsExist();
    setTimeout(() => window.syncFieldSalesRoleProfile(), 700);
    setInterval(() => {
      if (getCurrentCleanUsername()) {
        if (!window.__userRoleProfile.username) window.syncFieldSalesRoleProfile();
        injectCheckInButtonsOnCards();
      }
    }, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootFieldSales);
  } else {
    bootFieldSales();
  }
})();
