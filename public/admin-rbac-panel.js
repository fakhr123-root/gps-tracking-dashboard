/* ============================================================================
 * GeoRadar Level 1 — Super Admin RBAC Hub (Companies, Permissions, Support & Supabase Config)
 * Modular add-on for public/admin.html — zero interference with existing Admin Command Center
 * ============================================================================ */
(function () {
  'use strict';

  function injectScopedStyles() {
    if (document.getElementById('sa-rbac-styles')) return;
    const s = document.createElement('style');
    s.id = 'sa-rbac-styles';
    s.textContent = `
      #saRbacLauncherBtn {
        position: fixed;
        bottom: 18px;
        left: 18px;
        z-index: 99980;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 11px 16px;
        border-radius: 14px;
        border: 1px solid rgba(16, 185, 129, 0.55);
        background: rgba(12, 23, 40, 0.94);
        backdrop-filter: blur(12px);
        color: #6ee7b7;
        font-family: 'Cairo', sans-serif;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5);
        transition: transform 0.15s ease, background 0.15s ease;
      }
      #saRbacLauncherBtn:hover {
        transform: translateY(-2px);
        background: rgba(16, 185, 129, 0.25);
        color: #fff;
      }
      #saRbacModalBackdrop {
        position: fixed;
        inset: 0;
        z-index: 99990;
        background: rgba(3, 8, 18, 0.84);
        backdrop-filter: blur(6px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 14px;
        overflow-y: auto;
        font-family: 'Cairo', sans-serif;
        direction: rtl;
      }
      #saRbacModalBackdrop.open { display: flex; }
      .sa-rbac-box {
        width: 100%;
        max-width: 1080px;
        max-height: 92vh;
        overflow-y: auto;
        background: #0b1526;
        border: 1px solid rgba(16, 185, 129, 0.42);
        border-radius: 18px;
        padding: 20px;
        color: #f1f5f9;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
      }
      .sa-rbac-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-bottom: 14px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.18);
        margin-bottom: 14px;
      }
      .sa-rbac-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
      .sa-rbac-tab {
        padding: 8px 14px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(15, 28, 48, 0.8);
        color: #94a3b8;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .sa-rbac-tab.active {
        background: rgba(16, 185, 129, 0.22);
        border-color: rgba(16, 185, 129, 0.5);
        color: #6ee7b7;
      }
      .sa-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .sa-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
      @media (max-width: 720px) { .sa-grid-2, .sa-grid-3 { grid-template-columns: 1fr; } }
      .sa-input, .sa-select, .sa-textarea {
        width: 100%;
        padding: 9px 11px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: #07101f;
        color: #fff;
        font-family: inherit;
        font-size: 12.5px;
        outline: none;
      }
      .sa-input:focus, .sa-select:focus, .sa-textarea:focus { border-color: #10b981; }
      .sa-label { display: block; font-size: 11.5px; font-weight: 700; color: #cbd5e1; margin-bottom: 4px; }
      .sa-switch {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 8px 11px; border-radius: 9px; background: #07101f;
        border: 1px solid rgba(148, 163, 184, 0.18); font-size: 12px; font-weight: 700;
      }
      .sa-switch input { width: 16px; height: 16px; accent-color: #10b981; cursor: pointer; }
      .sa-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 8px 13px; border-radius: 10px; border: 1px solid rgba(148, 163, 184, 0.26);
        background: #13223a; color: #e2e8f0; font-family: inherit; font-size: 12px;
        font-weight: 800; cursor: pointer; text-decoration: none;
      }
      .sa-btn:hover { background: #1c3152; color: #fff; }
      .sa-btn-emerald { background: #10b981; border-color: #10b981; color: #022c22; }
      .sa-btn-emerald:hover { background: #34d399; color: #022c22; }
      .sa-btn-rose { background: rgba(244,63,94,0.2); border-color: rgba(244,63,94,0.5); color: #fecdd3; }
      .sa-card {
        background: rgba(15, 28, 48, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 12px;
        padding: 14px;
        margin-bottom: 14px;
      }
      .sa-table-wrap { overflow-x: auto; border: 1px solid rgba(148, 163, 184, 0.18); border-radius: 10px; }
      .sa-table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: right; }
      .sa-table th { background: #0f1d34; color: #cbd5e1; padding: 9px 10px; border-bottom: 1px solid rgba(148,163,184,0.2); }
      .sa-table td { padding: 9px 10px; border-bottom: 1px solid rgba(148,163,184,0.1); vertical-align: middle; }
      .sa-badge {
        display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
        font-size: 10.5px; font-weight: 800; border: 1px solid rgba(148,163,184,0.3);
      }
      .sa-badge-ok { background: rgba(16,185,129,0.18); border-color: rgba(16,185,129,0.5); color: #6ee7b7; }
      .sa-badge-warn { background: rgba(245,158,11,0.18); border-color: rgba(245,158,11,0.5); color: #fcd34d; }
      .sa-badge-err { background: rgba(244,63,94,0.18); border-color: rgba(244,63,94,0.5); color: #fda4af; }
      .sa-hidden { display: none !important; }
    `;
    document.head.appendChild(s);
  }

  function buildModalDom() {
    if (document.getElementById('saRbacModalBackdrop')) return;

    const launcher = document.createElement('button');
    launcher.id = 'saRbacLauncherBtn';
    launcher.type = 'button';
    launcher.innerHTML = '<span>👑</span><span>إدارة الشركات والصلاحيات والدعم</span>';
    launcher.onclick = () => window.openSuperAdminRbacHub();
    document.body.appendChild(launcher);

    const modal = document.createElement('div');
    modal.id = 'saRbacModalBackdrop';
    modal.onclick = () => window.closeSuperAdminRbacHub();
    modal.innerHTML = `
      <div class="sa-rbac-box" onclick="event.stopPropagation()">
        <div class="sa-rbac-head">
          <div>
            <h2 style="margin:0;font-size:17px;font-weight:900;color:#fff;">👑 مركز إدارة الشركات والصلاحيات (المستوى 1 — مالك البرنامج)</h2>
            <div id="saRbacModeSubtitle" style="font-size:11.5px;color:#6ee7b7;margin-top:2px;"></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <a href="login.html" class="sa-btn">🔐 بوابة الدخول</a>
            <a href="manager.html" class="sa-btn">🏢 لوحة المدير</a>
            <a href="rep.html" class="sa-btn">📍 واجهة المندوب</a>
            <button type="button" class="sa-btn sa-btn-rose" onclick="closeSuperAdminRbacHub()">✕ إغلاق</button>
          </div>
        </div>

        <div class="sa-rbac-tabs">
          <button type="button" class="sa-rbac-tab active" data-satab="companies" onclick="switchSaRbacTab('companies')">🏢 الشركات ومدراء الحسابات</button>
          <button type="button" class="sa-rbac-tab" data-satab="support" onclick="switchSaRbacTab('support')">🎧 خدمة العملاء وتذاكر الدعم</button>
          <button type="button" class="sa-rbac-tab" data-satab="backend" onclick="switchSaRbacTab('backend')">⚙️ إعدادات قاعدة البيانات (Supabase)</button>
        </div>

        <!-- TAB 1: Companies & Granular Permissions -->
        <div id="saTab-companies">
          <form id="saCompanyForm" class="sa-card">
            <input type="hidden" id="saCompId" />
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <strong id="saCompFormTitle" style="font-size:13.5px;color:#6ee7b7;">➕ إنشاء أو تعديل حساب مدير شركة</strong>
              <button type="button" class="sa-btn" onclick="resetCompanyForm()">🆕 شركة جديدة</button>
            </div>
            <div class="sa-grid-3" style="margin-bottom:10px;">
              <div>
                <label class="sa-label">اسم الشركة *</label>
                <input id="saCompName" type="text" class="sa-input" required placeholder="مثال: شركة الرواد للتوزيع" />
              </div>
              <div>
                <label class="sa-label">اسم المدير *</label>
                <input id="saCompMgrName" type="text" class="sa-input" required placeholder="مثال: أ. طارق الحميري" />
              </div>
              <div>
                <label class="sa-label">بريد المدير للدخول *</label>
                <input id="saCompMgrEmail" type="email" class="sa-input" dir="ltr" required placeholder="manager@company.com" />
              </div>
            </div>
            <div class="sa-grid-3" style="margin-bottom:10px;">
              <div>
                <label class="sa-label">كلمة مرور المدير (تُنشأ تلقائياً إذا تُركت فارغة)</label>
                <input id="saCompMgrPass" type="text" class="sa-input" dir="ltr" placeholder="مثال: Mgr@2026" />
              </div>
              <div>
                <label class="sa-label">الباقة / الاشتراك</label>
                <input id="saCompPlan" type="text" class="sa-input" value="Business Pro" />
              </div>
              <div>
                <label class="sa-label">حالة الشركة</label>
                <select id="saCompStatus" class="sa-select">
                  <option value="active">✅ نشطة</option>
                  <option value="suspended">⛔ موقوفة</option>
                  <option value="expired">⌛ منتهية الاشتراك</option>
                </select>
              </div>
            </div>

            <div style="font-size:12px;font-weight:800;color:#7dd3fc;margin-bottom:8px;">🎛️ الصلاحيات الدقيقة والحدود الخاصة بهذه الشركة:</div>
            <div class="sa-grid-3" style="margin-bottom:10px;">
              <div>
                <label class="sa-label">الحد الأقصى للمندوبين (max_reps)</label>
                <input id="saPermMaxReps" type="number" min="0" max="500" class="sa-input" value="5" />
              </div>
              <div>
                <label class="sa-label">حد المدراء المساعدين (max_co_managers)</label>
                <input id="saPermMaxCoMgrs" type="number" min="0" max="50" class="sa-input" value="0" />
              </div>
              <div>
                <label class="sa-label">حصة البحث في الخرائط (extract_quota)</label>
                <input id="saPermExtractQuota" type="number" min="0" max="1000000" class="sa-input" value="5000" />
              </div>
            </div>
            <div class="sa-grid-2" style="margin-bottom:12px;">
              <label class="sa-switch">
                <span>👥 السماح بإنشاء وتعديل المندوبين (can_create_reps)</span>
                <input type="checkbox" id="saPermCanCreateReps" checked />
              </label>
              <label class="sa-switch">
                <span>🛡️ السماح بإضافة مدير مساعد (can_add_co_managers — مغلق افتراضياً)</span>
                <input type="checkbox" id="saPermCanAddCoMgrs" />
              </label>
              <label class="sa-switch">
                <span>🗺️ السماح باستخراج بيانات الخرائط (can_extract_maps)</span>
                <input type="checkbox" id="saPermCanExtractMaps" checked />
              </label>
              <label class="sa-switch">
                <span>📥 السماح بتصدير Excel / CSV (can_export_excel)</span>
                <input type="checkbox" id="saPermCanExportExcel" checked />
              </label>
              <label class="sa-switch">
                <span>📍 تفعيل الحضور والتتبع الميداني GPS (can_use_field_tracking)</span>
                <input type="checkbox" id="saPermCanTrack" checked />
              </label>
            </div>
            <button type="submit" class="sa-btn sa-btn-emerald" style="width:100%;justify-content:center;padding:10px;">💾 حفظ الشركة وتطبيق الصلاحيات فوراً</button>
          </form>

          <div class="sa-table-wrap">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>الشركة والمدير</th>
                  <th>الحالة والاشتراك</th>
                  <th>الصلاحيات والحدود</th>
                  <th>إجراءات سريعة</th>
                </tr>
              </thead>
              <tbody id="saCompaniesBody"></tbody>
            </table>
          </div>
        </div>

        <!-- TAB 2: Customer Service & Support Log -->
        <div id="saTab-support" class="sa-hidden">
          <form id="saTicketForm" class="sa-card">
            <strong style="display:block;font-size:13.5px;color:#6ee7b7;margin-bottom:10px;">🎧 تسجيل تذكرة دعم أو متابعة عميل</strong>
            <div class="sa-grid-3" style="margin-bottom:10px;">
              <div>
                <label class="sa-label">الشركة / العميل</label>
                <input id="saTktCompany" type="text" class="sa-input" required placeholder="اسم الشركة..." />
              </div>
              <div>
                <label class="sa-label">الموضوع *</label>
                <input id="saTktSubject" type="text" class="sa-input" required placeholder="تجديد اشتراك، استفسار، زيادة حد..." />
              </div>
              <div>
                <label class="sa-label">الأولوية</label>
                <select id="saTktPriority" class="sa-select">
                  <option value="normal">عادية</option>
                  <option value="high">عالية</option>
                  <option value="urgent">عاجلة</option>
                  <option value="low">منخفضة</option>
                </select>
              </div>
            </div>
            <div class="sa-grid-2" style="margin-bottom:10px;">
              <div>
                <label class="sa-label">تفاصيل الطلب</label>
                <input id="saTktMessage" type="text" class="sa-input" placeholder="تفاصيل استفسار العميل..." />
              </div>
              <div>
                <label class="sa-label">ملاحظات مالك البرنامج</label>
                <input id="saTktOwnerNotes" type="text" class="sa-input" placeholder="الإجراء المتخذ..." />
              </div>
            </div>
            <button type="submit" class="sa-btn sa-btn-emerald">➕ إضافة إلى سجل الدعم</button>
          </form>

          <div class="sa-table-wrap">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>الشركة</th>
                  <th>الموضوع والتفاصيل</th>
                  <th>الأولوية</th>
                  <th>الحالة</th>
                  <th>تحديث</th>
                </tr>
              </thead>
              <tbody id="saTicketsBody"></tbody>
            </table>
          </div>
        </div>

        <!-- TAB 3: Backend Config (Supabase) -->
        <div id="saTab-backend" class="sa-hidden">
          <div class="sa-card">
            <strong style="display:block;font-size:14px;color:#6ee7b7;margin-bottom:6px;">⚙️ ربط قاعدة بيانات Supabase الحية</strong>
            <p style="margin:0 0 12px 0;font-size:12px;color:#94a3b8;">
              قم بتنفيذ ملف <code>supabase_schema.sql</code> داخل محرر SQL في Supabase، ثم الصق رابط المشروع والمفتاح العام أدناه. عند تركها فارغة يعمل النظام تلقائياً بوضع التجربة المحلي.
            </p>
            <div class="sa-grid-2" style="margin-bottom:12px;">
              <div>
                <label class="sa-label">SUPABASE_URL</label>
                <input id="saSbUrl" type="url" class="sa-input" dir="ltr" placeholder="https://your-project.supabase.co" />
              </div>
              <div>
                <label class="sa-label">SUPABASE_ANON_KEY</label>
                <input id="saSbKey" type="text" class="sa-input" dir="ltr" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." />
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button type="button" class="sa-btn sa-btn-emerald" onclick="saveSupabaseBackendConfig()">💾 حفظ وتفعيل الربط</button>
              <button type="button" class="sa-btn sa-btn-rose" onclick="clearSupabaseBackendConfig()">🗑️ مسح المفاتيح (العودة للوضع التجريبي)</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Confirmation modal displaying newly created Company Manager credentials with 1-click Copy
    if (!document.getElementById('saCredsConfirmModal')) {
      const cm = document.createElement('div');
      cm.id = 'saCredsConfirmModal';
      cm.style.cssText = 'position:fixed;inset:0;z-index:100020;background:rgba(2,6,14,0.82);backdrop-filter:blur(5px);display:none;align-items:center;justify-content:center;padding:16px;font-family:Cairo,sans-serif;direction:rtl;';
      cm.onclick = () => window.closeSaCredsModal();
      cm.innerHTML = `
        <div style="width:100%;max-width:460px;background:#0c1728;border:1px solid rgba(16,185,129,0.55);border-radius:16px;padding:20px;color:#f1f5f9;box-shadow:0 24px 60px rgba(0,0,0,0.7);" onclick="event.stopPropagation()">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <h3 style="margin:0;font-size:15.5px;font-weight:900;color:#6ee7b7;">✅ تم إنشاء حساب مدير الشركة بنجاح</h3>
            <button type="button" class="sa-btn" onclick="closeSaCredsModal()">✕</button>
          </div>
          <p style="margin:0 0 12px 0;font-size:12px;color:#cbd5e1;">
            أنت ما زلت مسجّلاً كمشرف عام في لوحة الإدارة. يمكنك نسخ بيانات الدخول أدناه وإرسالها لمدير الشركة:
          </p>
          <div id="saCredsSummaryBox" style="background:#07101f;border:1px solid rgba(148,163,184,0.24);border-radius:12px;padding:12px;font-size:12.5px;line-height:1.9;margin-bottom:12px;"></div>
          <div id="saCredsWarnBox" class="sa-hidden" style="background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#fde68a;border-radius:10px;padding:9px 11px;font-size:11.5px;margin-bottom:12px;"></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" id="saCopyCredsBtn" class="sa-btn sa-btn-emerald" style="flex:1;justify-content:center;padding:10px;" onclick="copyCreatedManagerCreds()">📋 نسخ بيانات الدخول (Copy Login Credentials)</button>
            <button type="button" class="sa-btn" onclick="closeSaCredsModal()">إغلاق</button>
          </div>
        </div>
      `;
      document.body.appendChild(cm);
    }
  }

  let companiesCache = [];
  let ticketsCache = [];

  function updateModeBanner() {
    const RBAC = window.GeoRadarRBAC;
    const sub = document.getElementById('saRbacModeSubtitle');
    if (!sub || !RBAC) return;
    sub.textContent = RBAC.isSupabaseLive()
      ? '🟢 متصل بقاعدة بيانات Supabase الحية (RLS Multi-Tenant)'
      : '🟡 وضع التجربة المحلي نشط — يمكنك ربط Supabase من تبويب «إعدادات قاعدة البيانات»';
  }

  async function refreshHubData() {
    const RBAC = window.GeoRadarRBAC;
    if (!RBAC) return;
    updateModeBanner();
    try {
      [companiesCache, ticketsCache] = await Promise.all([
        RBAC.listCompanies(),
        RBAC.listSupportTickets()
      ]);
      renderCompaniesTable();
      renderTicketsTable();
    } catch (err) {
      RBAC.showToast(err.message || 'تعذر تحميل البيانات.', true);
    }
  }

  function renderCompaniesTable() {
    const RBAC = window.GeoRadarRBAC;
    const tbody = document.getElementById('saCompaniesBody');
    if (!tbody) return;
    if (!companiesCache.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">لا توجد شركات مسجلة بعد.</td></tr>';
      return;
    }
    tbody.innerHTML = companiesCache.map(c => {
      const p = Object.assign({}, RBAC.DEFAULT_COMPANY_PERMS, c.permissions || {});
      const stCls = c.status === 'active' ? 'sa-badge-ok' : (c.status === 'suspended' ? 'sa-badge-err' : 'sa-badge-warn');
      const stLabel = c.status === 'active' ? 'نشطة' : (c.status === 'suspended' ? 'موقوفة' : 'منتهية');
      return `
        <tr>
          <td>
            <strong>${RBAC.escapeHtml(c.name)}</strong>
            <div style="font-size:11px;color:#94a3b8;">${RBAC.escapeHtml(c.manager_name || '')} • <span dir="ltr">${RBAC.escapeHtml(c.manager_email)}</span></div>
          </td>
          <td>
            <span class="sa-badge ${stCls}">${stLabel}</span>
            <div style="font-size:11px;color:#94a3b8;margin-top:3px;">${RBAC.escapeHtml(c.subscription_plan || 'Business')} • ينتهي: ${c.subscription_expires_at ? String(c.subscription_expires_at).slice(0, 10) : '—'}</div>
          </td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              <span class="sa-badge sa-badge-ok">مندوبين: ${p.max_reps}</span>
              <span class="sa-badge ${p.can_create_reps ? 'sa-badge-ok' : 'sa-badge-err'}">إنشاء مندوبين</span>
              <span class="sa-badge ${p.can_add_co_managers ? 'sa-badge-ok' : 'sa-badge-err'}">مدير مساعد: ${p.can_add_co_managers ? p.max_co_managers : 'ممنوع'}</span>
              <span class="sa-badge ${p.can_extract_maps ? 'sa-badge-ok' : 'sa-badge-err'}">خرائط (${p.extract_quota})</span>
              <span class="sa-badge ${p.can_export_excel ? 'sa-badge-ok' : 'sa-badge-err'}">Excel</span>
              <span class="sa-badge ${p.can_use_field_tracking ? 'sa-badge-ok' : 'sa-badge-err'}">تتبع GPS</span>
            </div>
          </td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:5px;">
              <button type="button" class="sa-btn" onclick="editSaCompany('${c.id}')">✏️ تعديل</button>
              <button type="button" class="sa-btn" onclick="renewSaCompany('${c.id}')">🔄 تجديد 30ي</button>
              <button type="button" class="sa-btn sa-btn-rose" onclick="toggleSaCompanyStatus('${c.id}')">${c.status === 'active' ? '⛔ إيقاف' : '✅ تفعيل'}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderTicketsTable() {
    const RBAC = window.GeoRadarRBAC;
    const tbody = document.getElementById('saTicketsBody');
    if (!tbody) return;
    if (!ticketsCache.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:20px;">لا توجد تذاكر دعم حالياً.</td></tr>';
      return;
    }
    tbody.innerHTML = ticketsCache.map(t => {
      const stCls = t.status === 'resolved' ? 'sa-badge-ok' : (t.status === 'in_progress' ? 'sa-badge-warn' : 'sa-badge-err');
      const stLbl = t.status === 'resolved' ? '✅ محلولة' : (t.status === 'in_progress' ? '⏳ قيد المعالجة' : '🔴 مفتوحة');
      return `
        <tr>
          <td><strong>${RBAC.escapeHtml(t.company_name || '—')}</strong><div style="font-size:10.5px;color:#94a3b8;">${RBAC.formatDateTime(t.created_at)}</div></td>
          <td>
            <strong>${RBAC.escapeHtml(t.subject)}</strong>
            <div style="font-size:11px;color:#94a3b8;">${RBAC.escapeHtml(t.message || '')}</div>
            ${t.owner_notes ? `<div style="font-size:11px;color:#6ee7b7;margin-top:2px;">📝 ${RBAC.escapeHtml(t.owner_notes)}</div>` : ''}
          </td>
          <td><span class="sa-badge">${RBAC.escapeHtml(t.priority || 'normal')}</span></td>
          <td><span class="sa-badge ${stCls}">${stLbl}</span></td>
          <td>
            <select class="sa-select" style="min-width:115px;padding:5px;" onchange="updateSaTicketStatus('${t.id}', this.value)">
              <option value="open" ${t.status === 'open' ? 'selected' : ''}>مفتوحة</option>
              <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>قيد المعالجة</option>
              <option value="resolved" ${t.status === 'resolved' ? 'selected' : ''}>تم الحل</option>
            </select>
          </td>
        </tr>
      `;
    }).join('');
  }

  window.openSuperAdminRbacHub = function () {
    buildModalDom();
    const cfg = window.GeoRadarRBAC.getSupabaseConfig();
    document.getElementById('saSbUrl').value = cfg.url || '';
    document.getElementById('saSbKey').value = cfg.anonKey || '';
    document.getElementById('saRbacModalBackdrop').classList.add('open');
    refreshHubData();
  };

  window.closeSuperAdminRbacHub = function () {
    const el = document.getElementById('saRbacModalBackdrop');
    if (el) el.classList.remove('open');
  };

  window.switchSaRbacTab = function (tab) {
    document.querySelectorAll('.sa-rbac-tab').forEach(b => b.classList.toggle('active', b.dataset.satab === tab));
    ['companies', 'support', 'backend'].forEach(id => {
      document.getElementById('saTab-' + id).classList.toggle('sa-hidden', id !== tab);
    });
  };

  window.resetCompanyForm = function () {
    document.getElementById('saCompId').value = '';
    document.getElementById('saCompFormTitle').textContent = '➕ إنشاء حساب مدير شركة جديد';
    document.getElementById('saCompName').value = '';
    document.getElementById('saCompMgrName').value = '';
    document.getElementById('saCompMgrEmail').value = '';
    document.getElementById('saCompMgrPass').value = '';
    document.getElementById('saCompPlan').value = 'Business Pro';
    document.getElementById('saCompStatus').value = 'active';
    document.getElementById('saPermMaxReps').value = '5';
    document.getElementById('saPermMaxCoMgrs').value = '0';
    document.getElementById('saPermExtractQuota').value = '5000';
    document.getElementById('saPermCanCreateReps').checked = true;
    document.getElementById('saPermCanAddCoMgrs').checked = false;
    document.getElementById('saPermCanExtractMaps').checked = true;
    document.getElementById('saPermCanExportExcel').checked = true;
    document.getElementById('saPermCanTrack').checked = true;
  };

  window.editSaCompany = function (id) {
    const c = companiesCache.find(x => x.id === id);
    if (!c) return;
    const p = Object.assign({}, window.GeoRadarRBAC.DEFAULT_COMPANY_PERMS, c.permissions || {});
    document.getElementById('saCompId').value = c.id;
    document.getElementById('saCompFormTitle').textContent = '✏️ تعديل الشركة: ' + c.name;
    document.getElementById('saCompName').value = c.name || '';
    document.getElementById('saCompMgrName').value = c.manager_name || '';
    document.getElementById('saCompMgrEmail').value = c.manager_email || '';
    document.getElementById('saCompMgrPass').value = '';
    document.getElementById('saCompPlan').value = c.subscription_plan || 'Business Pro';
    document.getElementById('saCompStatus').value = c.status || 'active';
    document.getElementById('saPermMaxReps').value = String(p.max_reps ?? 5);
    document.getElementById('saPermMaxCoMgrs').value = String(p.max_co_managers ?? 0);
    document.getElementById('saPermExtractQuota').value = String(p.extract_quota ?? 5000);
    document.getElementById('saPermCanCreateReps').checked = Boolean(p.can_create_reps);
    document.getElementById('saPermCanAddCoMgrs').checked = Boolean(p.can_add_co_managers);
    document.getElementById('saPermCanExtractMaps').checked = Boolean(p.can_extract_maps);
    document.getElementById('saPermCanExportExcel').checked = Boolean(p.can_export_excel);
    document.getElementById('saPermCanTrack').checked = Boolean(p.can_use_field_tracking);
  };

  window.renewSaCompany = async function (id) {
    const c = companiesCache.find(x => x.id === id);
    if (!c) return;
    const nextExp = new Date(Date.now() + 30 * 86400000).toISOString();
    await window.GeoRadarRBAC.saveCompany(Object.assign({}, c, { status: 'active', subscription_expires_at: nextExp }));
    window.GeoRadarRBAC.showToast('✅ تم تجديد اشتراك الشركة لمدة 30 يوماً.');
    refreshHubData();
  };

  window.toggleSaCompanyStatus = async function (id) {
    const c = companiesCache.find(x => x.id === id);
    if (!c) return;
    const nextStatus = c.status === 'active' ? 'suspended' : 'active';
    await window.GeoRadarRBAC.saveCompany(Object.assign({}, c, { status: nextStatus }));
    window.GeoRadarRBAC.showToast(nextStatus === 'active' ? '✅ تم تفعيل الشركة.' : '⛔ تم إيقاف الشركة.');
    refreshHubData();
  };

  window.updateSaTicketStatus = async function (id, nextStatus) {
    await window.GeoRadarRBAC.saveSupportTicket({ id, status: nextStatus });
    window.GeoRadarRBAC.showToast('✅ تم تحديث حالة التذكرة.');
    refreshHubData();
  };

  window.saveSupabaseBackendConfig = function () {
    const url = document.getElementById('saSbUrl').value.trim();
    const key = document.getElementById('saSbKey').value.trim();
    if (!url || !key) {
      window.GeoRadarRBAC.showToast('يرجى إدخال SUPABASE_URL و SUPABASE_ANON_KEY معاً.', true);
      return;
    }
    window.GeoRadarRBAC.saveSupabaseConfig(url, key);
    window.GeoRadarRBAC.showToast('🟢 تم حفظ إعدادات Supabase بنجاح.');
    refreshHubData();
  };

  window.clearSupabaseBackendConfig = function () {
    window.GeoRadarRBAC.saveSupabaseConfig('', '');
    document.getElementById('saSbUrl').value = '';
    document.getElementById('saSbKey').value = '';
    window.GeoRadarRBAC.showToast('🟡 تم التحويل إلى وضع التجربة المحلي.');
    refreshHubData();
  };

  let lastCreatedCredsText = '';

  window.showSaCredsModal = function (companyName, managerName, creds, warningMsg) {
    const RBAC = window.GeoRadarRBAC;
    const modal = document.getElementById('saCredsConfirmModal');
    const box = document.getElementById('saCredsSummaryBox');
    const warn = document.getElementById('saCredsWarnBox');
    if (!modal || !box || !creds) return;
    const loginUrl = creds.loginUrl || ((window.location.origin || '') + '/login');
    lastCreatedCredsText = [
      `الشركة: ${companyName}`,
      `المدير: ${managerName}`,
      `رابط الدخول: ${loginUrl}`,
      `البريد الإلكتروني: ${creds.email}`,
      `كلمة المرور: ${creds.password}`
    ].join('\n');
    box.innerHTML = `
      <div><strong>الشركة:</strong> ${RBAC.escapeHtml(companyName)}</div>
      <div><strong>المدير:</strong> ${RBAC.escapeHtml(managerName)}</div>
      <div><strong>رابط الدخول:</strong> <span dir="ltr" style="color:#7dd3fc;">${RBAC.escapeHtml(loginUrl)}</span></div>
      <div><strong>البريد (Email):</strong> <span dir="ltr" style="color:#6ee7b7;font-weight:800;">${RBAC.escapeHtml(creds.email)}</span></div>
      <div><strong>كلمة المرور (Password):</strong> <span dir="ltr" style="color:#fcd34d;font-weight:800;">${RBAC.escapeHtml(creds.password)}</span></div>
    `;
    if (warningMsg) {
      warn.textContent = '⚠️ ملاحظة: ' + warningMsg;
      warn.classList.remove('sa-hidden');
    } else {
      warn.classList.add('sa-hidden');
    }
    modal.style.display = 'flex';
  };

  window.closeSaCredsModal = function () {
    const modal = document.getElementById('saCredsConfirmModal');
    if (modal) modal.style.display = 'none';
  };

  window.copyCreatedManagerCreds = async function () {
    if (!lastCreatedCredsText) return;
    try {
      await navigator.clipboard.writeText(lastCreatedCredsText);
      window.GeoRadarRBAC.showToast('📋 تم نسخ بيانات الدخول (البريد + كلمة المرور + رابط /login) بنجاح!');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = lastCreatedCredsText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      window.GeoRadarRBAC.showToast('📋 تم نسخ بيانات الدخول بنجاح!');
    }
  };

  function boot() {
    if (!window.GeoRadarRBAC) return;
    injectScopedStyles();
    buildModalDom();

    document.getElementById('saCompanyForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const isEditing = Boolean(document.getElementById('saCompId').value);
      const companyName = document.getElementById('saCompName').value.trim();
      const managerName = document.getElementById('saCompMgrName').value.trim();
      try {
        const saved = await window.GeoRadarRBAC.saveCompany({
          id: document.getElementById('saCompId').value || undefined,
          name: companyName,
          manager_name: managerName,
          manager_email: document.getElementById('saCompMgrEmail').value.trim(),
          manager_password: document.getElementById('saCompMgrPass').value.trim(),
          subscription_plan: document.getElementById('saCompPlan').value.trim(),
          status: document.getElementById('saCompStatus').value,
          permissions: {
            max_reps: Number(document.getElementById('saPermMaxReps').value) || 0,
            max_co_managers: Number(document.getElementById('saPermMaxCoMgrs').value) || 0,
            extract_quota: Number(document.getElementById('saPermExtractQuota').value) || 0,
            can_create_reps: document.getElementById('saPermCanCreateReps').checked,
            can_add_co_managers: document.getElementById('saPermCanAddCoMgrs').checked,
            can_extract_maps: document.getElementById('saPermCanExtractMaps').checked,
            can_export_excel: document.getElementById('saPermCanExportExcel').checked,
            can_use_field_tracking: document.getElementById('saPermCanTrack').checked
          }
        });
        window.resetCompanyForm();
        // Immediately reflect in the companies table without leaving admin.html or altering Super Admin session
        if (saved && saved.id) {
          const existingIdx = companiesCache.findIndex(c => c.id === saved.id);
          if (existingIdx >= 0) companiesCache[existingIdx] = saved;
          else companiesCache.unshift(saved);
          renderCompaniesTable();
        }
        window.GeoRadarRBAC.showToast(isEditing ? '✅ تم تحديث بيانات وصلاحيات الشركة بنجاح.' : '✅ تم إنشاء حساب مدير الشركة بنجاح مع بقاء جلستك نشطة.');
        if (!isEditing && saved && saved._createdCredentials) {
          window.showSaCredsModal(companyName, managerName, saved._createdCredentials, saved._authProvisionWarning || '');
        }
        refreshHubData();
      } catch (err) {
        window.GeoRadarRBAC.showToast(err.message || 'تعذر حفظ الشركة.', true);
      }
    });

    document.getElementById('saTicketForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await window.GeoRadarRBAC.saveSupportTicket({
          company_name: document.getElementById('saTktCompany').value.trim(),
          subject: document.getElementById('saTktSubject').value.trim(),
          priority: document.getElementById('saTktPriority').value,
          message: document.getElementById('saTktMessage').value.trim(),
          owner_notes: document.getElementById('saTktOwnerNotes').value.trim(),
          status: 'open'
        });
        e.target.reset();
        window.GeoRadarRBAC.showToast('✅ تم تسجيل تذكرة الدعم.');
        refreshHubData();
      } catch (err) {
        window.GeoRadarRBAC.showToast(err.message || 'تعذر حفظ التذكرة.', true);
      }
    });

    // If user arrived directly from login.html as super_admin, open the RBAC Hub automatically if requested
    const sess = window.GeoRadarRBAC.getSession();
    if (sess && sess.profile && sess.profile.role === 'super_admin' && location.hash === '#rbac') {
      window.openSuperAdminRbacHub();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
