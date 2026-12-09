/* ============================================================================
 * GeoRadar Field Sales, Dedicated Rep Workspace & Company Manager Module (v2)
 * - Dedicated Sales Rep UI: Assigned Route, Area Scan, GPS Auto-Arrival Customer Notebook
 * - Company Manager UI: Create/Manage Reps, Assign Routes/Areas, Live Visits & Excel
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
  window.__activeAssignedRoute = null;
  window.__autoPromptedStopIds = new Set();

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

  function formatDistLabel(m) {
    if (m === null || !Number.isFinite(m)) return '';
    return m >= 1000 ? `${(m / 1000).toFixed(1)} كم` : `${m} م`;
  }

  function injectFieldSalesStyles() {
    if (document.getElementById('field-sales-css')) return;
    const style = document.createElement('style');
    style.id = 'field-sales-css';
    style.textContent = `
      /* Dedicated Sales Rep Interface: hide general extractor bulk search/export clutter & account deletion */
      body.role-sales-rep #searchForm,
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
      #salesRepDedicatedWorkspace {
        max-width: 900px;
        margin: 10px auto 0 auto;
        width: 100%;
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
      m.className = 'hidden fixed inset-0 z-[100060] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
      m.onclick = () => window.closeFieldCheckInModal();
      m.innerHTML = `
        <div class="w-full max-w-[460px] rounded-2xl bg-[#0c1728]/95 border border-emerald-500/40 shadow-2xl p-5 space-y-3.5 text-right my-auto" onclick="event.stopPropagation()">
          <div class="flex items-center justify-between pb-2.5 border-b border-slate-700/70">
            <div class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-lg">📓</span>
              <div>
                <h3 class="text-sm sm:text-base font-black text-white">دفتر ملاحظات العميل</h3>
                <p id="fciPlaceTitle" class="text-[11px] text-emerald-300 font-bold truncate max-w-[270px]">توثيق بيانات العميل والزيارة الميدانية</p>
              </div>
            </div>
            <button type="button" onclick="closeFieldCheckInModal()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer">✕</button>
          </div>

          <div id="fciGpsProofBox" class="p-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-xs font-bold text-center text-cyan-300">
            📡 جاري التحقق من المسافة الفعلية بالـ GPS...
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">اسم المحل / البقالة</label>
              <input type="text" id="fciShopNameInput" placeholder="اسم المحل..." class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">اسم العميل / صاحب المحل</label>
              <input type="text" id="fciOwnerNameInput" placeholder="مثال: محمد صالح" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">رقم هاتف العميل</label>
              <input type="tel" id="fciCustomerPhoneInput" dir="ltr" placeholder="77xxxxxxx" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">مبلغ البيع / الفاتورة (اختياري)</label>
              <input type="number" id="fciAmountInput" min="0" placeholder="0" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[11px] font-bold text-slate-300">نتيجة الزيارة</label>
            <div class="grid grid-cols-2 gap-2" id="fciOutcomeGrid">
              <button type="button" data-outcome="sold" onclick="selectFieldCheckInOutcome('sold')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-extrabold cursor-pointer">✅ تم البيع</button>
              <button type="button" data-outcome="interested" onclick="selectFieldCheckInOutcome('interested')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🟡 مهتم / متابعة</button>
              <button type="button" data-outcome="closed" onclick="selectFieldCheckInOutcome('closed')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🔴 المحل مغلق</button>
              <button type="button" data-outcome="followup" onclick="selectFieldCheckInOutcome('followup')" class="fci-out-btn py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer">🟠 زيارة لاحقة</button>
            </div>
          </div>

          <div class="space-y-1">
            <label class="block text-[11px] font-bold text-slate-300">ملاحظات الدفتر (الطلبات، الأصناف، الموعد القادم...)</label>
            <textarea id="fciNoteInput" rows="2" placeholder="اكتب ملاحظاتك عن العميل..." class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"></textarea>
          </div>

          <button type="button" id="fciSubmitBtn" onclick="submitFieldCheckIn()" class="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-sm cursor-pointer transition">
            💾 حفظ في دفتر المبيعات وإرسال للمدير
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
                <p id="cmModalSubtitle" class="text-[11px] text-slate-400">إدارة حسابات المندوبين، إرسال المسارات والمناطق، ومراقبة دفتر الزيارات بالـ GPS</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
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
          <div class="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-2">
            <button type="button" id="cmTabBtnReps" onclick="switchCompanyManagerTab('reps')" class="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-[#022c22] text-xs font-extrabold cursor-pointer">👥 المندوبون والحسابات</button>
            <button type="button" id="cmTabBtnRoutes" onclick="switchCompanyManagerTab('routes')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer">🗺️ إرسال مسار ومنطقة لمندوب</button>
            <button type="button" id="cmTabBtnVisits" onclick="switchCompanyManagerTab('visits')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer">📓 دفتر زيارات المندوبين</button>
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

          <!-- Tab 2: Assign Route / Target Area -->
          <div id="cmTabPanelRoutes" class="hidden space-y-3">
            <form onsubmit="handleAssignRouteToRep(event)" class="p-4 rounded-xl bg-slate-950/75 border border-emerald-500/30 space-y-3">
              <div class="text-xs font-extrabold text-emerald-300">🗺️ تحديد وإرسال مسار نزول ميداني للمندوب</div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">اختر المندوب</label>
                  <select id="cmRouteRepSelect" required class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"></select>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">عنوان المسار</label>
                  <input type="text" id="cmRouteTitleInput" required placeholder="مثال: مسار بقالات حدة اليوم" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">النشاط المستهدف</label>
                  <select id="cmRouteCategorySelect" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none">
                    <option value="بقالة">بقالات وسوبرماركت</option>
                    <option value="صيدلية">صيدليات</option>
                    <option value="مطعم">مطاعم وكافيهات</option>
                    <option value="شركة">شركات ومؤسسات</option>
                    <option value="محلات تلفونات">محلات تلفونات</option>
                    <option value="">الكل (مسح شامل للمنطقة)</option>
                  </select>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">اسم المنطقة / الحي</label>
                  <input type="text" id="cmRouteAreaInput" placeholder="مثال: صنعاء - شارع حدة" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] text-slate-300 mb-1">توجيهات للمندوب (اختياري)</label>
                  <input type="text" id="cmRouteInstructionsInput" placeholder="مثال: التأكد من تسجيل رقم صاحب البقالة وحجم الطلب" class="w-full bg-[#0f1c30] border border-slate-600/70 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none" />
                </div>
              </div>
              <div id="cmRouteMapAttachmentHint" class="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/35 text-[11px] text-cyan-200 font-bold">
                💡 نصيحة: إذا رسمت دائرة على الخريطة أو استخرجت نتائج قبل فتح هذه اللوحة، سيتم إرفاق الدائرة والمحلات تلقائياً مع المسار للمندوب!
              </div>
              <button type="submit" class="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs sm:text-sm cursor-pointer transition">
                🚀 إرسال المسار والمنطقة إلى المندوب الآن
              </button>
              <div id="cmAssignRouteMsg" class="hidden text-xs font-bold px-3 py-2 rounded-xl"></div>
            </form>
          </div>

          <!-- Tab 3: Field Visits Notebook -->
          <div id="cmTabPanelVisits" class="hidden">
            <div class="overflow-x-auto max-h-[52vh] rounded-xl border border-slate-800 bg-slate-950/60">
              <table class="w-full text-right text-xs border-collapse">
                <thead class="sticky top-0 bg-[#0f1d33] text-slate-300 border-b border-slate-700/80">
                  <tr>
                    <th class="p-2.5">المندوب</th>
                    <th class="p-2.5">المحل والعميل</th>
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

    // 3. Self-Service Company Manager Activation Modal (for any company manager who opens/downloads the app)
    if (!document.getElementById('companyActivateModal')) {
      const am = document.createElement('div');
      am.id = 'companyActivateModal';
      am.className = 'hidden fixed inset-0 z-[100065] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4';
      am.onclick = () => window.closeCompanyActivateModal();
      am.innerHTML = `
        <div class="w-full max-w-[440px] rounded-2xl bg-[#0c1728]/95 border border-emerald-500/40 shadow-2xl p-5 space-y-4 text-right" onclick="event.stopPropagation()">
          <div class="flex items-center justify-between pb-3 border-b border-slate-700/70">
            <div class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-lg">🏢</span>
              <div>
                <h3 class="text-sm sm:text-base font-black text-white">تفعيل حساب مدير شركة</h3>
                <p class="text-[11px] text-emerald-300 font-bold">أنشئ حسابات لمندوبيك وأرسل لهم مسارات ميدانية</p>
              </div>
            </div>
            <button type="button" onclick="closeCompanyActivateModal()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer">✕</button>
          </div>
          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs text-slate-200 leading-relaxed">
            سيحصل حسابك فوراً على <strong>لوحة إدارة مستقلة وخاصة بشركتك</strong> يمكنك من خلالها:
            <ul class="mt-1.5 space-y-1 text-[11px] text-emerald-200 font-bold list-disc pr-4">
              <li>إنشاء حسابات متعددة لمندوبيك بصلاحيات محدودة</li>
              <li>إرسال مسارات ومناطق مسح ميداني لكل مندوب</li>
              <li>مراقبة مواقعهم المباشرة وتوثيق الزيارات ودفتر العملاء بالـ GPS</li>
            </ul>
          </div>
          <form onsubmit="handleActivateCompanyWorkspace(event)" class="space-y-3">
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">اسم الشركة أو المؤسسة *</label>
              <input type="text" id="caCompanyNameInput" required placeholder="مثال: شركة النخبة للتوزيع والتجارة" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-300 mb-1">اسم المدير (اختياري)</label>
              <input type="text" id="caManagerNameInput" placeholder="مثال: أ. محمد أحمد" class="w-full bg-[#0f1c30] border border-slate-600/70 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none" />
            </div>
            <div id="caErrorBox" class="hidden p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs font-bold text-center"></div>
            <button type="submit" id="caSubmitBtn" class="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs sm:text-sm cursor-pointer transition">
              🚀 تفعيل لوحة الشركة وإنشاء مندوبين الآن
            </button>
          </form>
        </div>
      `;
      document.body.appendChild(am);
    }
  }

  // ==================== DEDICATED SALES REP WORKSPACE ====================
  function renderDedicatedSalesRepWorkspace() {
    const p = window.__userRoleProfile;
    const isRep = p.role === 'sales_rep';
    const searchPanel = document.getElementById('view-search');
    let ws = document.getElementById('salesRepDedicatedWorkspace');

    if (!isRep) {
      if (ws) ws.remove();
      return;
    }
    if (!searchPanel) return;
    if (!ws) {
      ws = document.createElement('div');
      ws.id = 'salesRepDedicatedWorkspace';
      ws.className = 'space-y-3';
      searchPanel.prepend(ws);
    }

    const route = window.__activeAssignedRoute;
    const repCoords = getLiveRepCoords();

    if (!route) {
      ws.innerHTML = `
        <div class="p-5 rounded-2xl bg-[#0c1728]/90 backdrop-blur-md border border-emerald-500/30 shadow-xl space-y-4 text-right">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-black text-white">🗺️ واجهة المندوب الميداني</h2>
              <p class="text-xs text-slate-300 mt-0.5">بانتظار إرسال مسار أو منطقة من مديرك — يمكنك أيضاً فتح الخريطة أو تسجيل أي عميل جديد في الدفتر فوراً.</p>
            </div>
            <button type="button" onclick="syncFieldSalesRoleProfile()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">🔄 تحديث المسار</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="openNewCustomerNotebookAtCurrentGps()" class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs cursor-pointer transition">📓 فتح دفتر الملاحظات (تسجيل عميل بموقعي الآن)</button>
            <button type="button" onclick="switchAppView('view-map')" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs cursor-pointer transition">🗺️ فتح الخريطة</button>
          </div>
        </div>
      `;
      return;
    }

    const stops = Array.isArray(route.stops) ? route.stops : [];
    const completedStops = stops.filter(s => Boolean(window.__visitedPlacesMap[s.id])).length;
    const pct = stops.length > 0 ? Math.round((completedStops / stops.length) * 100) : 0;

    // Sort stops closest-first to rep's live GPS
    const sortedStops = [...stops].map(s => ({
      ...s,
      distM: (repCoords && s.lat && s.lng) ? haversineMeters(repCoords.lat, repCoords.lng, s.lat, s.lng) : null
    })).sort((a, b) => (a.distM ?? 999999) - (b.distM ?? 999999));

    ws.innerHTML = `
      <div class="p-4 sm:p-5 rounded-2xl bg-[#0c1728]/90 backdrop-blur-md border border-emerald-500/35 shadow-xl space-y-4 text-right">
        <div class="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-700/70">
          <div>
            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[10.5px] font-extrabold mb-1">📌 مهمة ومسار مرسل من المدير</div>
            <h2 class="text-base sm:text-lg font-black text-white">${route.title}</h2>
            <p class="text-xs text-slate-300 mt-0.5">📍 المنطقة: <strong class="text-emerald-300">${route.areaName}</strong> ${route.targetCategory ? `• 🏷️ النشاط: <strong class="text-cyan-300">${route.targetCategory}</strong>` : ''}</p>
            ${route.instructions ? `<div class="mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 font-bold">📝 توجيهات المدير: ${route.instructions}</div>` : ''}
          </div>
          <button type="button" onclick="syncFieldSalesRoleProfile()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">🔄 تحديث</button>
        </div>

        ${stops.length > 0 ? `
          <div class="space-y-1">
            <div class="flex items-center justify-between text-xs font-bold">
              <span class="text-slate-300">نسبة إنجاز المسار</span>
              <span class="text-emerald-300 font-num">${completedStops} / ${stops.length} محل (${pct}%)</span>
            </div>
            <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div style="width:${pct}%;" class="h-full bg-emerald-500 transition-all duration-300"></div>
            </div>
          </div>
        ` : ''}

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="openAssignedRouteOnMap()" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#022c22] font-black text-xs cursor-pointer transition">🗺️ عرض المسار على الخريطة</button>
          <button type="button" onclick="scanAssignedRouteAreaNow()" class="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 font-extrabold text-xs cursor-pointer transition">🔍 مسح المنطقة المحددة</button>
          <button type="button" onclick="openNewCustomerNotebookAtCurrentGps()" class="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-extrabold text-xs cursor-pointer transition">📓 تسجيل عميل جديد في الدفتر</button>
        </div>

        ${sortedStops.length > 0 ? `
          <div class="space-y-2 pt-1">
            <div class="text-xs font-extrabold text-slate-200">📍 محلات ونقاط المسار (مرتّبة من الأقرب لموقعك — يفتح الدفتر تلقائياً عند الوصول ضمن 60م):</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[42vh] overflow-y-auto pr-0.5">
              ${sortedStops.map((s, idx) => {
                const vis = window.__visitedPlacesMap[s.id];
                const meta = vis ? (OUTCOME_META[vis.outcome] || OUTCOME_META.sold) : null;
                return `
                  <div class="p-3 rounded-xl ${vis ? 'bg-emerald-950/35 border-emerald-500/45' : 'bg-slate-950/75 border-slate-800'} border flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-extrabold text-white truncate">#${idx + 1} • ${s.name}</div>
                      <div class="text-[10.5px] text-slate-400 truncate">${s.area || route.areaName}${s.distM !== null ? ` • <span class="text-cyan-300 font-num font-bold">📏 ${formatDistLabel(s.distM)}</span>` : ''}</div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <a href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" target="_blank" rel="noopener" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold">🧭 توجيه</a>
                      <button type="button" onclick="openFieldCheckInForStop('${s.id}')" class="px-2.5 py-1 rounded-lg ${vis ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/50' : 'bg-emerald-500 hover:bg-emerald-400 text-[#022c22]'} text-[10px] font-black cursor-pointer">
                        ${vis ? meta.label : '📓 الدفتر'}
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  window.openAssignedRouteOnMap = function () {
    const route = window.__activeAssignedRoute;
    if (!route) return;
    if (typeof switchAppView === 'function') switchAppView('view-map');
    setTimeout(() => {
      try {
        if (typeof leafletMap === 'undefined' || !leafletMap || typeof L === 'undefined') return;
        if (route.centerLat && route.centerLng && typeof updateDrawnCircleOnMap === 'function') {
          updateDrawnCircleOnMap(route.centerLat, route.centerLng, route.radiusKm || 1.5);
        }
        (window.__assignedRouteMapLayers || []).forEach(l => { try { leafletMap.removeLayer(l); } catch (_) {} });
        window.__assignedRouteMapLayers = [];
        const stops = Array.isArray(route.stops) ? route.stops : [];
        if (stops.length > 1) {
          const poly = L.polyline(stops.map(s => [s.lat, s.lng]), { color: '#10b981', weight: 3, dashArray: '6, 6', opacity: 0.85 }).addTo(leafletMap);
          window.__assignedRouteMapLayers.push(poly);
        }
        stops.forEach((s, i) => {
          const vis = window.__visitedPlacesMap[s.id];
          const color = vis ? '#10b981' : '#f59e0b';
          const icon = L.divIcon({
            className: 'rep-route-stop-pin',
            html: `<div style="background:${color};color:#022c22;font-weight:900;font-size:11px;width:26px;height:26px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.55);">${vis ? '✓' : (i + 1)}</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          const mk = L.marker([s.lat, s.lng], { icon }).addTo(leafletMap);
          mk.bindPopup(`
            <div style="font-family:Cairo,sans-serif;text-align:right;direction:rtl;min-width:190px;">
              <div style="font-weight:900;color:#0f172a;">#${i + 1} • ${s.name}</div>
              <div style="font-size:11px;color:#475569;margin-top:2px;">📍 ${s.area || route.areaName}</div>
              <div style="display:flex;gap:5px;margin-top:6px;">
                <button type="button" onclick="window.openFieldCheckInForStop('${s.id}')" style="font-size:11px;font-weight:800;color:#022c22;background:#34d399;border:none;padding:4px 9px;border-radius:6px;cursor:pointer;">📓 فتح دفتر العميل</button>
                <a href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" target="_blank" style="font-size:11px;font-weight:700;color:#fff;background:#0284c7;padding:4px 9px;border-radius:6px;text-decoration:none;">🧭 توجيه</a>
              </div>
            </div>
          `);
          window.__assignedRouteMapLayers.push(mk);
        });
        if (route.centerLat && route.centerLng) {
          window.__programmaticMapMove = true;
          leafletMap.setView([route.centerLat, route.centerLng], 15);
          setTimeout(() => { window.__programmaticMapMove = false; }, 400);
        }
      } catch (_) {}
    }, 250);
  };

  window.scanAssignedRouteAreaNow = function () {
    const route = window.__activeAssignedRoute;
    if (!route) return;
    window.openAssignedRouteOnMap();
    setTimeout(() => {
      try {
        const mapIn = document.getElementById('mapCustomQueryInput');
        if (mapIn) mapIn.value = route.targetCategory || '';
        const qIn = document.getElementById('queryInput');
        if (qIn) qIn.value = route.targetCategory || '';
        if (typeof window.scanDrawnAreaWithSelectedCategory === 'function') {
          window.scanDrawnAreaWithSelectedCategory();
        }
      } catch (_) {}
    }, 450);
  };

  // GPS Auto-Arrival Proximity Check: pops open the Customer Notebook automatically when rep reaches within 60m of an unvisited stop!
  function checkAutoArrivalCustomerNotebook() {
    const p = window.__userRoleProfile;
    const route = window.__activeAssignedRoute;
    if (!p || p.role !== 'sales_rep' || !route || !Array.isArray(route.stops) || route.stops.length === 0) return;
    const modal = document.getElementById('fieldCheckInModal');
    if (modal && !modal.classList.contains('hidden')) return;
    const repCoords = getLiveRepCoords();
    if (!repCoords) return;

    for (const stop of route.stops) {
      if (!stop || !stop.id || window.__visitedPlacesMap[stop.id] || window.__autoPromptedStopIds.has(stop.id)) continue;
      if (!stop.lat || !stop.lng) continue;
      const dist = haversineMeters(repCoords.lat, repCoords.lng, stop.lat, stop.lng);
      if (dist <= 60) {
        window.__autoPromptedStopIds.add(stop.id);
        window.openFieldCheckInForStop(stop.id, true, dist);
        break;
      }
    }
  }

  window.openCompanyManagerEntry = function () {
    const p = window.__userRoleProfile || {};
    if (p.role === 'sales_rep') return;
    if (p.role === 'company_manager' || p.role === 'super_admin') {
      window.openCompanyManagerModal();
    } else {
      window.openCompanyActivateModal();
    }
  };

  window.openCompanyActivateModal = function () {
    ensureModalsExist();
    const err = document.getElementById('caErrorBox');
    if (err) err.classList.add('hidden');
    document.getElementById('companyActivateModal')?.classList.remove('hidden');
    setTimeout(() => document.getElementById('caCompanyNameInput')?.focus(), 80);
  };

  window.closeCompanyActivateModal = function () {
    document.getElementById('companyActivateModal')?.classList.add('hidden');
  };

  window.handleActivateCompanyWorkspace = async function (e) {
    if (e) e.preventDefault();
    const u = getCurrentCleanUsername();
    const companyName = (document.getElementById('caCompanyNameInput')?.value || '').trim();
    const displayName = (document.getElementById('caManagerNameInput')?.value || '').trim();
    const err = document.getElementById('caErrorBox');
    const btn = document.getElementById('caSubmitBtn');
    if (!companyName || companyName.length < 2) {
      if (err) { err.innerText = 'يرجى كتابة اسم الشركة أو المؤسسة.'; err.classList.remove('hidden'); }
      return;
    }
    if (btn) { btn.disabled = true; btn.innerText = '⏳ جاري تفعيل لوحة الشركة...'; }
    try {
      const res = await fetch('/api/company/activate-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, companyName, displayName })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (err) { err.innerText = data.message || 'تعذر تفعيل لوحة الشركة.'; err.classList.remove('hidden'); }
      } else {
        window.__userRoleProfile.role = data.role || 'company_manager';
        window.__userRoleProfile.companyId = data.companyId || '';
        window.__userRoleProfile.companyName = data.companyName || companyName;
        window.closeCompanyActivateModal();
        renderRoleBars();
        if (typeof showSmartToast === 'function') showSmartToast(data.message);
        window.openCompanyManagerModal();
      }
    } catch (_) {
      if (err) { err.innerText = 'تعذر الاتصال بالسيرفر، حاول مرة أخرى.'; err.classList.remove('hidden'); }
    } finally {
      if (btn) { btn.disabled = false; btn.innerText = '🚀 تفعيل لوحة الشركة وإنشاء مندوبين الآن'; }
    }
  };

  function renderRoleBars() {
    const p = window.__userRoleProfile;
    const isRep = p.role === 'sales_rep';
    const isManager = p.role === 'company_manager' || p.role === 'super_admin';
    const hasLoggedInUser = Boolean(getCurrentCleanUsername());

    document.body.classList.toggle('role-sales-rep', isRep);

    const headerLeft = document.querySelector('#appTopHeader > div:first-child');
    let mgrBtn = document.getElementById('btnOpenCompanyManagerDash');
    if (hasLoggedInUser && !isRep && headerLeft) {
      if (!mgrBtn) {
        mgrBtn = document.createElement('button');
        mgrBtn.id = 'btnOpenCompanyManagerDash';
        mgrBtn.type = 'button';
        mgrBtn.onclick = () => window.openCompanyManagerEntry();
        mgrBtn.className = 'min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/55 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition';
        headerLeft.appendChild(mgrBtn);
      }
      mgrBtn.innerHTML = isManager
        ? '<span>🏢</span><span>المبيعات والفريق</span>'
        : '<span>🏢</span><span>إدارة المندوبين</span>';
    } else if (mgrBtn) {
      mgrBtn.remove();
    }

    // Also place a clear entry inside the Profile Avatar popover menu (visible on desktop & mobile)
    const avatarPop = document.getElementById('userAvatarPopover');
    let popMgrBtn = document.getElementById('btnPopoverCompanyManager');
    if (hasLoggedInUser && !isRep && avatarPop) {
      if (!popMgrBtn) {
        const listWrap = avatarPop.querySelector('.p-2') || avatarPop;
        popMgrBtn = document.createElement('button');
        popMgrBtn.id = 'btnPopoverCompanyManager';
        popMgrBtn.type = 'button';
        popMgrBtn.onclick = () => {
          avatarPop.classList.add('hidden');
          window.openCompanyManagerEntry();
        };
        popMgrBtn.className = 'w-full text-right px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition mb-1';
        listWrap.prepend(popMgrBtn);
      }
      popMgrBtn.innerHTML = isManager
        ? '<span>🏢</span><span>لوحة المبيعات والمندوبين</span>'
        : '<span>🏢</span><span>إدارة المندوبين (مدير شركة)</span>';
    } else if (popMgrBtn) {
      popMgrBtn.remove();
    }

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
        <div class="flex flex-wrap items-center gap-2 text-xs">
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

    renderDedicatedSalesRepWorkspace();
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
        body: JSON.stringify({ username: u, action: isActive ? 'end' : 'start', lat: coords?.lat || null, lng: coords?.lng || null })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.__userRoleProfile.activeShift = isActive ? null : data.shift;
        renderRoleBars();
        if (typeof showSmartToast === 'function') showSmartToast(data.message);
      }
    } catch (_) {}
  };

  // ==================== CUSTOMER NOTEBOOK CHECK-IN FLOW ====================
  window.__pendingCheckInPlace = null;
  window.__pendingCheckInOutcome = 'sold';

  function populateNotebookModal(place, isAutoArrival = false, autoDistM = null) {
    ensureModalsExist();
    window.__pendingCheckInPlace = place;
    window.__pendingCheckInOutcome = 'sold';

    document.getElementById('fciPlaceTitle').innerText = isAutoArrival
      ? `🎉 وصلت إلى الموقع (${autoDistM}م) — سجّل بيانات العميل`
      : (place.name ? `${place.name} — ${place.district || place.area || place.city || ''}` : 'تسجيل عميل جديد بموقعك الحالي');
    document.getElementById('fciShopNameInput').value = place.name || '';
    document.getElementById('fciOwnerNameInput').value = '';
    document.getElementById('fciCustomerPhoneInput').value = (place.phone && place.phone !== 'غير متوفر') ? place.phone : '';
    document.getElementById('fciAmountInput').value = '';
    document.getElementById('fciNoteInput').value = '';
    window.selectFieldCheckInOutcome('sold');

    const proofBox = document.getElementById('fciGpsProofBox');
    const repCoords = getLiveRepCoords();
    if (repCoords && Number(place.lat) && Number(place.lng)) {
      const dist = haversineMeters(repCoords.lat, repCoords.lng, Number(place.lat), Number(place.lng));
      if (dist <= 200) {
        proofBox.className = 'p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-xs font-extrabold text-center text-emerald-300';
        proofBox.innerText = `✅ تواجد ميداني موثّق بالـ GPS — بُعدك عن المحل: ${dist} متر`;
      } else {
        proofBox.className = 'p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-extrabold text-center text-amber-300';
        proofBox.innerText = `⚠️ تنبيه GPS: بُعدك الحالي عن المحل ${dist.toLocaleString()} متر (سيُرسل التوثيق للمدير)`;
      }
    } else {
      proofBox.className = 'p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-bold text-center text-cyan-200';
      proofBox.innerText = '📡 سيتم إرفاق إحداثيات موقعك الحالية مع توثيق الدفتر';
    }

    document.getElementById('fieldCheckInModal').classList.remove('hidden');
  }

  window.openFieldCheckInModal = function (placeId) {
    const list = Array.isArray(window.extractedPlaces) ? window.extractedPlaces : (typeof extractedPlaces !== 'undefined' ? extractedPlaces : []);
    const place = list.find(p => p && String(p.id) === String(placeId));
    if (!place) return;
    populateNotebookModal(place, false, null);
  };

  window.openFieldCheckInForStop = function (stopId, isAutoArrival = false, autoDistM = null) {
    const stops = window.__activeAssignedRoute?.stops || [];
    const stop = stops.find(s => s && String(s.id) === String(stopId));
    if (!stop) return;
    populateNotebookModal(stop, isAutoArrival, autoDistM);
  };

  window.openNewCustomerNotebookAtCurrentGps = function () {
    const coords = getLiveRepCoords();
    populateNotebookModal({
      id: `custom_${Date.now()}`,
      name: '',
      area: window.__activeAssignedRoute?.areaName || window.lastAutoDetectedGpsCity || 'موقعي الحالي',
      lat: coords?.lat || null,
      lng: coords?.lng || null,
      phone: ''
    }, false, null);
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
    const place = window.__pendingCheckInPlace || {};
    const u = getCurrentCleanUsername();
    const shopName = String(document.getElementById('fciShopNameInput')?.value || place.name || '').trim();
    if (!u || !shopName) {
      alert('يرجى كتابة اسم المحل أو العميل.');
      return;
    }
    const btn = document.getElementById('fciSubmitBtn');
    if (btn) btn.disabled = true;
    const repCoords = getLiveRepCoords();
    try {
      const res = await fetch('/api/sales/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: u,
          routeId: window.__activeAssignedRoute?.id || '',
          placeId: place.id || `custom_${Date.now()}`,
          placeName: shopName,
          ownerName: String(document.getElementById('fciOwnerNameInput')?.value || '').trim(),
          customerPhone: String(document.getElementById('fciCustomerPhoneInput')?.value || '').trim(),
          placeArea: [place.city, place.district || place.area].filter(Boolean).join(' - '),
          placeLat: place.lat || repCoords?.lat || null,
          placeLng: place.lng || repCoords?.lng || null,
          repLat: repCoords?.lat || null,
          repLng: repCoords?.lng || null,
          outcome: window.__pendingCheckInOutcome || 'sold',
          invoiceAmount: Number(document.getElementById('fciAmountInput')?.value || 0),
          note: String(document.getElementById('fciNoteInput')?.value || '').trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (place.id) {
          window.__visitedPlacesMap[place.id] = {
            outcome: data.visit.outcome,
            repUsername: data.visit.repUsername,
            visitedAtDisplay: data.visit.visitedAtDisplay,
            gpsVerified: data.visit.gpsVerified
          };
        }
        window.__userRoleProfile.todayVisitsCount = (window.__userRoleProfile.todayVisitsCount || 0) + 1;
        renderRoleBars();
        injectCheckInButtonsOnCards();
        window.closeFieldCheckInModal();
        if (typeof showSmartToast === 'function') showSmartToast('✅ تم حفظ بيانات العميل في الدفتر وإرسالها للمدير!');
      }
    } catch (_) {}
    if (btn) btn.disabled = false;
  };

  function injectCheckInButtonsOnCards() {
    const role = window.__userRoleProfile.role;
    if (role !== 'sales_rep' && role !== 'company_manager' && role !== 'super_admin') return;
    const cards = document.querySelectorAll('#bentoCardsWrapper .studio-card');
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
        btn.innerHTML = '📓 دفتر الزيارة الميدانية';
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
    ['reps', 'routes', 'visits'].forEach(t => {
      const panel = document.getElementById('cmTabPanel' + t.charAt(0).toUpperCase() + t.slice(1));
      const btn = document.getElementById('cmTabBtn' + t.charAt(0).toUpperCase() + t.slice(1));
      const active = t === tab;
      if (panel) panel.classList.toggle('hidden', !active);
      if (btn) {
        btn.className = active
          ? 'px-3.5 py-1.5 rounded-xl bg-emerald-500 text-[#022c22] text-xs font-extrabold cursor-pointer'
          : 'px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 text-xs font-bold cursor-pointer';
      }
    });
    if (tab === 'routes') {
      const hint = document.getElementById('cmRouteMapAttachmentHint');
      const drawn = typeof drawnCircleState !== 'undefined' ? drawnCircleState : null;
      const list = Array.isArray(window.extractedPlaces) ? window.extractedPlaces : (typeof extractedPlaces !== 'undefined' ? extractedPlaces : []);
      if (hint) {
        if (drawn) {
          hint.innerText = `✅ سيتم إرفاق الدائرة المرسومة (${drawn.radiusKm || 1.5} كم) + ${Math.min(list.length, 80)} محل مستخرج كنقاط مسار للمندوب!`;
        } else if (list.length > 0) {
          hint.innerText = `✅ سيتم إرفاق ${Math.min(list.length, 80)} محل من نتائجك الحالية كنقاط مسار للمندوب!`;
        } else {
          hint.innerText = '💡 يمكنك رسم دائرة على الخريطة أو البحث أولاً لإرفاق المحلات تلقائياً، أو إرسال المنطقة مباشرة للمندوب.';
        }
      }
    }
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

      // Populate rep select inside Route Assignment tab
      const repSel = document.getElementById('cmRouteRepSelect');
      if (repSel) {
        const activeEmps = (data.employees || []).filter(e => !e.isDeleted);
        repSel.innerHTML = activeEmps.length > 0
          ? activeEmps.map(e => `<option value="${String(e.username || '').replace(/^@+/, '')}">${e.displayName} (${e.username})</option>`).join('')
          : '<option value="">أنشئ حساب مندوب أولاً من تبويب المندوبون</option>';
      }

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
                    ${!e.isDeleted ? `<button type="button" onclick="quickOpenAssignRouteForRep('${cleanEmp}')" class="px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 text-[10px] font-bold cursor-pointer">🗺️ مسار</button>` : ''}
                    ${e.lat && e.lng ? `<button type="button" onclick="focusRepOrVisitOnMap(${e.lat}, ${e.lng}, '${e.displayName}')" class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-bold cursor-pointer">📍 موقع</button>` : ''}
                    ${!e.isDeleted ? `<button type="button" onclick="manageCompanyEmployee('${cleanEmp}', 'toggle_suspend')" class="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-200 text-[10px] font-bold cursor-pointer">${e.isBanned ? '✅' : '⏸️'}</button>` : ''}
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
                <td class="p-2.5">
                  <div class="font-bold text-emerald-200">${v.placeName}</div>
                  ${v.ownerName ? `<div class="text-[10px] text-white">👤 ${v.ownerName}${v.customerPhone ? ` • <span class="font-num text-cyan-300" dir="ltr">${v.customerPhone}</span>` : ''}</div>` : (v.customerPhone ? `<div class="text-[10px] text-cyan-300 font-num" dir="ltr">📞 ${v.customerPhone}</div>` : '')}
                  <div class="text-[10px] text-slate-400">${v.placeArea || ''}</div>
                </td>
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

  window.quickOpenAssignRouteForRep = function (cleanEmp) {
    window.switchCompanyManagerTab('routes');
    const sel = document.getElementById('cmRouteRepSelect');
    if (sel) sel.value = cleanEmp;
  };

  window.handleAssignRouteToRep = async function (ev) {
    ev.preventDefault();
    const mgrU = getCurrentCleanUsername();
    const repUsername = document.getElementById('cmRouteRepSelect')?.value;
    const title = document.getElementById('cmRouteTitleInput')?.value.trim();
    const targetCategory = document.getElementById('cmRouteCategorySelect')?.value || '';
    const areaName = document.getElementById('cmRouteAreaInput')?.value.trim() || window.lastAutoDetectedGpsCity || 'صنعاء';
    const instructions = document.getElementById('cmRouteInstructionsInput')?.value.trim() || '';
    const msgEl = document.getElementById('cmAssignRouteMsg');

    const drawn = typeof drawnCircleState !== 'undefined' ? drawnCircleState : null;
    const list = Array.isArray(window.extractedPlaces) ? window.extractedPlaces : (typeof extractedPlaces !== 'undefined' ? extractedPlaces : []);
    let stops = list.slice(0, 80).map(p => ({ id: p.id, name: p.name, area: p.district || p.city || areaName, phone: p.phone || '', lat: p.lat, lng: p.lng }));
    if (drawn && drawn.lat && drawn.lng && drawn.radiusKm) {
      stops = list
        .filter(p => p && p.lat && p.lng && haversineMeters(drawn.lat, drawn.lng, p.lat, p.lng) <= drawn.radiusKm * 1050)
        .slice(0, 80)
        .map(p => ({ id: p.id, name: p.name, area: p.district || p.city || areaName, phone: p.phone || '', lat: p.lat, lng: p.lng }));
    }

    try {
      const res = await fetch('/api/company/assign-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          managerUsername: mgrU,
          repUsername,
          title,
          targetCategory,
          areaName,
          instructions,
          centerLat: drawn?.lat || stops[0]?.lat || null,
          centerLng: drawn?.lng || stops[0]?.lng || null,
          radiusKm: drawn?.radiusKm || 1.5,
          stops
        })
      });
      const data = await res.json();
      if (msgEl) {
        msgEl.classList.remove('hidden');
        msgEl.className = res.ok
          ? 'text-xs font-bold px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200'
          : 'text-xs font-bold px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-200';
        msgEl.innerText = data.message || (res.ok ? 'تم إرسال المسار بنجاح!' : 'تعذر إرسال المسار');
      }
      if (res.ok) {
        document.getElementById('cmRouteTitleInput').value = '';
        document.getElementById('cmRouteInstructionsInput').value = '';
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
              ${v.ownerName ? `<div style="font-size:11px;color:#0f172a;font-weight:700;">👤 ${v.ownerName} ${v.customerPhone ? `(${v.customerPhone})` : ''}</div>` : ''}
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
    const headers = ['المندوب', 'اليوزر', 'المحل', 'اسم العميل', 'هاتف العميل', 'المنطقة', 'الوقت', 'النتيجة', 'توثيق GPS (متر)', 'المبلغ', 'الملاحظة', 'الإحداثيات'];
    const rows = visits.map(v => [
      v.repDisplayName, v.repUsername, v.placeName, v.ownerName || '', v.customerPhone || v.placePhone || '',
      v.placeArea || '', v.visitedAtDisplay || '',
      (OUTCOME_META[v.outcome]?.label || v.outcome), v.distanceMeters !== null ? `${v.distanceMeters}م` : '',
      v.invoiceAmount || 0, v.note || '', (v.placeLat && v.placeLng) ? `${v.placeLat}, ${v.placeLng}` : ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `دفتر_المبيعات_الميدانية_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  // ==================== BOOT & LIVE SYNC ====================
  window.syncFieldSalesRoleProfile = async function () {
    const u = getCurrentCleanUsername();
    if (!u) return;
    try {
      const [r1, r2, r3] = await Promise.all([
        fetch(`/api/user/role-profile?username=${encodeURIComponent(u)}`, { cache: 'no-store' }),
        fetch(`/api/sales/visited-places?username=${encodeURIComponent(u)}`, { cache: 'no-store' }),
        fetch(`/api/sales/my-route?username=${encodeURIComponent(u)}`, { cache: 'no-store' })
      ]);
      if (r1.ok) window.__userRoleProfile = await r1.json();
      if (r2.ok) {
        const d2 = await r2.json();
        window.__visitedPlacesMap = d2.visitedMap || {};
      }
      if (r3.ok) {
        const d3 = await r3.json();
        window.__activeAssignedRoute = d3.activeRoute || null;
      }
      renderRoleBars();
      injectCheckInButtonsOnCards();
      checkAutoArrivalCustomerNotebook();
    } catch (_) {}
  };

  function bootFieldSales() {
    injectFieldSalesStyles();
    ensureModalsExist();
    setTimeout(() => {
      renderRoleBars();
      window.syncFieldSalesRoleProfile();
    }, 500);
    setInterval(() => {
      const cur = getCurrentCleanUsername();
      if (cur) {
        const loaded = String(window.__userRoleProfile.username || '').replace(/^@+/, '').toLowerCase();
        if (cur !== loaded) {
          window.syncFieldSalesRoleProfile();
        } else {
          renderRoleBars();
        }
        injectCheckInButtonsOnCards();
        checkAutoArrivalCustomerNotebook();
      }
    }, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootFieldSales);
  } else {
    bootFieldSales();
  }
})();
