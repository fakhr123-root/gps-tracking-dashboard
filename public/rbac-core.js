/* ============================================================================
 * GeoRadar 3-Tier RBAC & Field Operations Core Engine
 * Supports:
 *  1) Live Supabase Auth + PostgREST (when SUPABASE_URL & SUPABASE_ANON_KEY are saved)
 *  2) Instant Local / Demo Test Mode (works immediately with zero configuration)
 * ============================================================================ */
(function (global) {
  'use strict';

  const CONFIG_KEY = 'georadar_supabase_config_v1';
  const SESSION_KEY = 'georadar_rbac_session_v1';
  const DEMO_DB_KEY = 'georadar_rbac_demo_db_v1';

  const DEFAULT_COMPANY_PERMS = {
    max_reps: 5,
    can_create_reps: true,
    can_add_co_managers: false,
    max_co_managers: 0,
    can_extract_maps: true,
    extract_quota: 5000,
    can_export_excel: true,
    can_use_field_tracking: true
  };

  const DEFAULT_REP_PERMS = {
    rep_can_search_map: false,
    rep_require_gps_checkin: true,
    rep_can_log_visits: true,
    rep_can_add_places: true,
    rep_can_upload_photos: true,
    rep_can_export: false
  };

  function enforceRepPermissionInheritance(companyPerms, repPerms) {
    const c = Object.assign({}, DEFAULT_COMPANY_PERMS, companyPerms || {});
    const r = Object.assign({}, DEFAULT_REP_PERMS, repPerms || {});
    if (!c.can_extract_maps) r.rep_can_search_map = false;
    if (!c.can_export_excel) r.rep_can_export = false;
    if (!c.can_use_field_tracking) {
      r.rep_require_gps_checkin = false;
      r.rep_can_log_visits = false;
    }
    return r;
  }

  const VISIT_STATUS_META = {
    interested: { label: '🟡 مهتم', cls: 'rbac-badge-amber' },
    order_placed: { label: '✅ تم الطلب / البيع', cls: 'rbac-badge-emerald' },
    closed: { label: '🔴 المحل مغلق', cls: 'rbac-badge-rose' },
    followup_needed: { label: '🔵 يحتاج متابعة', cls: 'rbac-badge-cyan' }
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-YE', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (_) {
      return String(iso).slice(0, 16).replace('T', ' ');
    }
  }

  function showToast(msg, isError) {
    const existing = document.getElementById('rbacToastEl');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.id = 'rbacToastEl';
    el.className = 'rbac-toast';
    if (isError) {
      el.style.borderColor = 'rgba(244,63,94,0.6)';
      el.style.color = '#fecdd3';
    }
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 3400);
  }

  // ==================== SUPABASE CONFIG ====================
  function getSupabaseConfig() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
      return {
        url: String(raw.url || '').trim().replace(/\/+$/, ''),
        anonKey: String(raw.anonKey || '').trim()
      };
    } catch (_) {
      return { url: '', anonKey: '' };
    }
  }

  function saveSupabaseConfig(url, anonKey) {
    const clean = {
      url: String(url || '').trim().replace(/\/+$/, ''),
      anonKey: String(anonKey || '').trim()
    };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
    return clean;
  }

  function isSupabaseLive() {
    const cfg = getSupabaseConfig();
    return Boolean(cfg.url && cfg.anonKey && /^https?:\/\//i.test(cfg.url));
  }

  async function sbFetch(path, options) {
    const cfg = getSupabaseConfig();
    const session = getSession();
    const headers = Object.assign({
      'apikey': cfg.anonKey,
      'Content-Type': 'application/json'
    }, (options && options.headers) || {});
    if (session && session.accessToken) {
      headers['Authorization'] = 'Bearer ' + session.accessToken;
    } else {
      headers['Authorization'] = 'Bearer ' + cfg.anonKey;
    }
    const res = await fetch(cfg.url + path, Object.assign({}, options || {}, { headers }));
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('HTTP ' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  // Secondary non-persisting Supabase Auth signUp (equivalent to persistSession: false)
  // Never reads, modifies, or overwrites the currently logged-in Super Admin / Manager session!
  async function sbAnonSignUp(email, password) {
    const cfg = getSupabaseConfig();
    const res = await fetch(cfg.url + '/auth/v1/signup', {
      method: 'POST',
      headers: {
        'apikey': cfg.anonKey,
        'Authorization': 'Bearer ' + cfg.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: String(email || '').trim().toLowerCase(),
        password: String(password || '')
      })
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('HTTP ' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  // ==================== DEMO / LOCAL STORAGE DB ====================
  function seedDemoDb() {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 86400000).toISOString();
    const comp1Id = 'comp_alnukhba';
    const mgr1Id = 'prof_mgr_alnukhba';
    const rep1Id = 'prof_rep_ayman';

    return {
      companies: [
        {
          id: comp1Id,
          name: 'شركة النخبة للتوزيع والتجارة',
          manager_name: 'أ. خالد المنصور',
          manager_email: 'manager@alnukhba.com',
          phone: '+967771234567',
          status: 'active',
          subscription_plan: 'Business Pro',
          subscription_expires_at: in30Days,
          permissions: Object.assign({}, DEFAULT_COMPANY_PERMS),
          created_at: now.toISOString()
        }
      ],
      profiles: [
        {
          id: 'prof_super_admin',
          company_id: null,
          full_name: 'مالك البرنامج (المشرف العام)',
          email: 'admin@georadar.app',
          username: 'admin',
          password_demo: 'admin123',
          phone: '',
          role: 'super_admin',
          status: 'active',
          permissions: {},
          created_at: now.toISOString()
        },
        {
          id: mgr1Id,
          company_id: comp1Id,
          full_name: 'أ. خالد المنصور',
          email: 'manager@alnukhba.com',
          username: 'manager',
          password_demo: 'manager123',
          phone: '+967771234567',
          role: 'manager',
          status: 'active',
          permissions: {},
          created_at: now.toISOString()
        },
        {
          id: rep1Id,
          company_id: comp1Id,
          full_name: 'أيمن علي (مندوب حدة)',
          email: 'rep@alnukhba.com',
          username: 'rep',
          password_demo: 'rep123',
          phone: '+967777654321',
          role: 'rep',
          status: 'active',
          permissions: Object.assign({}, DEFAULT_REP_PERMS),
          created_at: now.toISOString()
        }
      ],
      assigned_places: [
        {
          id: 'plc_1',
          company_id: comp1Id,
          assigned_to: rep1Id,
          assigned_by: mgr1Id,
          place_name: 'سوبر ماركت النخبة - حدة',
          category: 'بقالة وسوبرماركت',
          address: 'صنعاء - شارع حدة - الحي السياسي',
          city: 'صنعاء',
          phone: '+967771028020',
          lat: 15.34054,
          lng: 44.19250,
          status: 'pending',
          notes: 'عرض قائمة الأسعار الجديدة للمشروبات والألبان',
          created_at: now.toISOString()
        },
        {
          id: 'plc_2',
          company_id: comp1Id,
          assigned_to: rep1Id,
          assigned_by: mgr1Id,
          place_name: 'تموينات حدائق بابل',
          category: 'بقالة وسوبرماركت',
          address: 'صنعاء - الدائري الغربي',
          city: 'صنعاء',
          phone: '+967776180214',
          lat: 15.34103,
          lng: 44.19164,
          status: 'pending',
          notes: 'متابعة طلب الأسبوع الماضي',
          created_at: now.toISOString()
        }
      ],
      attendance_logs: [],
      field_visits: [],
      support_tickets: [
        {
          id: 'tkt_1',
          company_id: comp1Id,
          company_name: 'شركة النخبة للتوزيع والتجارة',
          subject: 'طلب زيادة حد المندوبين إلى 10 حسابات',
          message: 'نرغب في ترقية الباقة الشهرية لإضافة 5 مندوبين جدد في منطقة تعز وعدن.',
          priority: 'high',
          status: 'open',
          owner_notes: 'تم التواصل مع المدير وفي انتظار تأكيد التجديد.',
          created_at: now.toISOString(),
          updated_at: now.toISOString()
        }
      ]
    };
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(DEMO_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.companies) && Array.isArray(parsed.profiles)) {
          return parsed;
        }
      }
    } catch (_) {}
    const seeded = seedDemoDb();
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seeded));
    return seeded;
  }

  function saveDemoDb(db) {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  }

  // ==================== SESSION & ROUTING ====================
  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function setSession(sessionObj) {
    if (!sessionObj) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
  }

  function getRoleHomePath(role) {
    if (role === 'super_admin') return 'admin.html';
    if (role === 'manager') return 'manager.html';
    if (role === 'rep') return 'rep.html';
    return 'index.html';
  }

  async function login(identifier, password) {
    const cleanId = String(identifier || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    if (!cleanId || !cleanPass) {
      throw new Error('يرجى إدخال البريد الإلكتروني أو اسم المستخدم وكلمة المرور.');
    }

    if (isSupabaseLive()) {
      const authData = await sbFetch('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanId, password: cleanPass })
      });
      const accessToken = authData.access_token;
      const userId = authData.user && authData.user.id;
      setSession({ mode: 'supabase', accessToken, userId, email: cleanId });

      const rows = await sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`);
      const profile = Array.isArray(rows) ? rows[0] : null;
      if (!profile) {
        setSession(null);
        throw new Error('الحساب غير مرتبط بملف صلاحيات في جدول profiles.');
      }
      if (profile.status === 'suspended') {
        setSession(null);
        throw new Error('هذا الحساب موقوف حالياً. يرجى مراجعة الإدارة.');
      }
      let company = null;
      if (profile.company_id) {
        const cRows = await sbFetch(`/rest/v1/companies?id=eq.${encodeURIComponent(profile.company_id)}&select=*`);
        company = Array.isArray(cRows) ? cRows[0] : null;
        if (company && company.status !== 'active' && profile.role !== 'super_admin') {
          setSession(null);
          throw new Error('اشتراك الشركة موقوف أو منتهي الصلاحية. يرجى التواصل مع الدعم الفني.');
        }
      }
      const sess = { mode: 'supabase', accessToken, userId, profile, company };
      setSession(sess);
      return sess;
    }

    // Local / Demo Mode
    const db = loadDemoDb();
    const profile = db.profiles.find(p =>
      (String(p.email || '').toLowerCase() === cleanId || String(p.username || '').toLowerCase() === cleanId)
    );
    if (!profile || profile.password_demo !== cleanPass) {
      throw new Error('بيانات الدخول غير صحيحة. تأكد من البريد وكلمة المرور أو استخدم أزرار الدخول السريع للتجربة.');
    }
    if (profile.status === 'suspended') {
      throw new Error('هذا الحساب موقوف حالياً.');
    }
    const company = profile.company_id ? db.companies.find(c => c.id === profile.company_id) || null : null;
    if (company && company.status !== 'active' && profile.role !== 'super_admin') {
      throw new Error('اشتراك الشركة موقوف أو منتهي الصلاحية. يرجى التواصل مع مالك البرنامج.');
    }
    const sess = { mode: 'demo', userId: profile.id, profile, company };
    setSession(sess);
    return sess;
  }

  function logout() {
    setSession(null);
    window.location.href = 'login.html';
  }

  async function refreshSession() {
    const sess = getSession();
    if (!sess) return null;
    if (sess.mode === 'supabase' && isSupabaseLive()) {
      try {
        const rows = await sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(sess.userId)}&select=*`);
        const profile = Array.isArray(rows) ? rows[0] : null;
        if (!profile || profile.status === 'suspended') { setSession(null); return null; }
        let company = null;
        if (profile.company_id) {
          const cRows = await sbFetch(`/rest/v1/companies?id=eq.${encodeURIComponent(profile.company_id)}&select=*`);
          company = Array.isArray(cRows) ? cRows[0] : null;
        }
        const next = Object.assign({}, sess, { profile, company });
        setSession(next);
        return next;
      } catch (_) {
        return sess;
      }
    }
    const db = loadDemoDb();
    const profile = db.profiles.find(p => p.id === sess.userId);
    if (!profile || profile.status === 'suspended') { setSession(null); return null; }
    const company = profile.company_id ? db.companies.find(c => c.id === profile.company_id) || null : null;
    const next = Object.assign({}, sess, { profile, company });
    setSession(next);
    return next;
  }

  async function requireRole(allowedRoles) {
    const sess = await refreshSession();
    if (!sess || !sess.profile) {
      window.location.href = 'login.html';
      return null;
    }
    if (allowedRoles && !allowedRoles.includes(sess.profile.role)) {
      window.location.href = getRoleHomePath(sess.profile.role);
      return null;
    }
    if (sess.company && sess.company.status !== 'active' && sess.profile.role !== 'super_admin') {
      setSession(null);
      window.location.href = 'login.html';
      return null;
    }
    return sess;
  }

  // ==================== SUPER ADMIN API (LEVEL 1) ====================
  async function listCompanies() {
    if (isSupabaseLive()) {
      return await sbFetch('/rest/v1/companies?select=*&order=created_at.desc');
    }
    return loadDemoDb().companies;
  }

  async function saveCompany(payload) {
    const perms = Object.assign({}, DEFAULT_COMPANY_PERMS, payload.permissions || {});
    perms.max_reps = Math.max(0, Number(perms.max_reps) || 0);
    perms.extract_quota = Math.max(0, Number(perms.extract_quota) || 0);
    perms.can_add_co_managers = Boolean(perms.can_add_co_managers);
    perms.max_co_managers = perms.can_add_co_managers ? Math.max(0, Number(perms.max_co_managers) || 0) : 0;

    if (isSupabaseLive()) {
      if (payload.id) {
        const updated = await sbFetch(`/rest/v1/companies?id=eq.${encodeURIComponent(payload.id)}`, {
          method: 'PATCH',
          headers: { 'Prefer': 'return=representation' },
          body: JSON.stringify({
            name: payload.name,
            manager_name: payload.manager_name,
            manager_email: payload.manager_email,
            phone: payload.phone || '',
            status: payload.status || 'active',
            subscription_plan: payload.subscription_plan || 'Business',
            subscription_expires_at: payload.subscription_expires_at || null,
            permissions: perms,
            updated_at: new Date().toISOString()
          })
        });
        return Array.isArray(updated) ? updated[0] : updated;
      }
      const cleanEmail = String(payload.manager_email || '').trim().toLowerCase();
      const assignedPassword = String(payload.manager_password || '').trim() || ('Mgr@' + Math.floor(1000 + Math.random() * 9000));
      const created = await sbFetch('/rest/v1/companies', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          name: payload.name,
          manager_name: payload.manager_name,
          manager_email: cleanEmail,
          phone: payload.phone || '',
          status: payload.status || 'active',
          subscription_plan: payload.subscription_plan || 'Business',
          subscription_expires_at: payload.subscription_expires_at || new Date(Date.now() + 30 * 86400000).toISOString(),
          permissions: perms
        })
      });
      const compRow = Array.isArray(created) ? created[0] : created;

      // Provision Manager auth user via non-persisting signUp (keeps Super Admin session untouched!)
      if (compRow && compRow.id && cleanEmail) {
        try {
          const signup = await sbAnonSignUp(cleanEmail, assignedPassword);
          const newUserId = (signup && signup.user && signup.user.id) || (signup && signup.id);
          if (newUserId) {
            await sbFetch('/rest/v1/profiles', {
              method: 'POST',
              headers: { 'Prefer': 'return=representation' },
              body: JSON.stringify({
                id: newUserId,
                company_id: compRow.id,
                full_name: payload.manager_name || payload.name,
                email: cleanEmail,
                username: cleanEmail.split('@')[0],
                phone: payload.phone || '',
                role: 'manager',
                status: (payload.status || 'active') === 'active' ? 'active' : 'suspended',
                permissions: {}
              })
            });
          }
        } catch (authErr) {
          compRow._authProvisionWarning = authErr && authErr.message ? authErr.message : 'تم إنشاء الشركة؛ يرجى التأكد من تفعيل حساب البريد في Supabase Auth.';
        }
      }
      compRow._createdCredentials = {
        email: cleanEmail,
        password: assignedPassword,
        loginUrl: (window.location.origin || '') + '/login'
      };
      return compRow;
    }

    const db = loadDemoDb();
    const now = new Date().toISOString();
    if (payload.id) {
      const idx = db.companies.findIndex(c => c.id === payload.id);
      if (idx === -1) throw new Error('الشركة غير موجودة.');
      const cleanEmail = String(payload.manager_email || '').trim().toLowerCase();
      db.companies[idx] = Object.assign({}, db.companies[idx], {
        name: payload.name,
        manager_name: payload.manager_name,
        manager_email: cleanEmail,
        phone: payload.phone || '',
        status: payload.status || 'active',
        subscription_plan: payload.subscription_plan || 'Business',
        subscription_expires_at: payload.subscription_expires_at || db.companies[idx].subscription_expires_at,
        permissions: perms,
        updated_at: now
      });
      // Sync manager profile email/name/password if provided (NEVER touches active Super Admin session)
      const mgr = db.profiles.find(p => p.company_id === payload.id && p.role === 'manager');
      if (mgr) {
        mgr.full_name = payload.manager_name || mgr.full_name;
        mgr.email = cleanEmail || mgr.email;
        mgr.status = (payload.status || 'active') === 'active' ? 'active' : 'suspended';
        if (payload.manager_password) mgr.password_demo = payload.manager_password;
      }
      saveDemoDb(db);
      return db.companies[idx];
    }

    const cleanEmail = String(payload.manager_email || '').trim().toLowerCase();
    if (db.profiles.some(p => String(p.email || '').toLowerCase() === cleanEmail)) {
      throw new Error('هذا البريد الإلكتروني مسجّل مسبقاً لحساب آخر. استخدم بريداً جديداً.');
    }
    const assignedPassword = String(payload.manager_password || '').trim() || ('Mgr@' + Math.floor(1000 + Math.random() * 9000));
    const compId = uid('comp');
    const newComp = {
      id: compId,
      name: payload.name,
      manager_name: payload.manager_name,
      manager_email: cleanEmail,
      phone: payload.phone || '',
      status: payload.status || 'active',
      subscription_plan: payload.subscription_plan || 'Business',
      subscription_expires_at: payload.subscription_expires_at || new Date(Date.now() + 30 * 86400000).toISOString(),
      permissions: perms,
      created_at: now,
      updated_at: now
    };
    db.companies.unshift(newComp);

    // Provision manager login account in demo mode (Super Admin session stays untouched!)
    db.profiles.push({
      id: uid('prof_mgr'),
      company_id: compId,
      full_name: payload.manager_name || payload.name,
      email: cleanEmail,
      username: cleanEmail.split('@')[0],
      password_demo: assignedPassword,
      phone: payload.phone || '',
      role: 'manager',
      status: (payload.status || 'active') === 'active' ? 'active' : 'suspended',
      permissions: {},
      created_at: now
    });
    saveDemoDb(db);
    return Object.assign({}, newComp, {
      _createdCredentials: {
        email: cleanEmail,
        password: assignedPassword,
        loginUrl: (window.location.origin || '') + '/login'
      }
    });
  }

  async function listSupportTickets() {
    if (isSupabaseLive()) {
      return await sbFetch('/rest/v1/support_tickets?select=*&order=created_at.desc');
    }
    return loadDemoDb().support_tickets;
  }

  async function saveSupportTicket(payload) {
    const now = new Date().toISOString();
    if (isSupabaseLive()) {
      if (payload.id) {
        const res = await sbFetch(`/rest/v1/support_tickets?id=eq.${encodeURIComponent(payload.id)}`, {
          method: 'PATCH',
          headers: { 'Prefer': 'return=representation' },
          body: JSON.stringify({
            status: payload.status,
            priority: payload.priority,
            owner_notes: payload.owner_notes || '',
            updated_at: now
          })
        });
        return Array.isArray(res) ? res[0] : res;
      }
      const res = await sbFetch('/rest/v1/support_tickets', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          company_id: payload.company_id || null,
          company_name: payload.company_name || '',
          subject: payload.subject,
          message: payload.message || '',
          priority: payload.priority || 'normal',
          status: payload.status || 'open',
          owner_notes: payload.owner_notes || ''
        })
      });
      return Array.isArray(res) ? res[0] : res;
    }

    const db = loadDemoDb();
    if (payload.id) {
      const idx = db.support_tickets.findIndex(t => t.id === payload.id);
      if (idx !== -1) {
        db.support_tickets[idx] = Object.assign({}, db.support_tickets[idx], payload, { updated_at: now });
        saveDemoDb(db);
        return db.support_tickets[idx];
      }
    }
    const item = {
      id: uid('tkt'),
      company_id: payload.company_id || null,
      company_name: payload.company_name || 'عميل جديد',
      subject: payload.subject,
      message: payload.message || '',
      priority: payload.priority || 'normal',
      status: payload.status || 'open',
      owner_notes: payload.owner_notes || '',
      created_at: now,
      updated_at: now
    };
    db.support_tickets.unshift(item);
    saveDemoDb(db);
    return item;
  }

  // ==================== COMPANY MANAGER API (LEVEL 2) ====================
  async function listCompanyCoManagers(companyId) {
    if (isSupabaseLive()) {
      return await sbFetch(`/rest/v1/profiles?company_id=eq.${encodeURIComponent(companyId)}&role=eq.manager&select=*&order=created_at.asc`);
    }
    return loadDemoDb().profiles.filter(p => p.company_id === companyId && p.role === 'manager');
  }

  async function addCompanyCoManager(company, payload) {
    const companyPerms = Object.assign({}, DEFAULT_COMPANY_PERMS, (company && company.permissions) || {});
    if (!companyPerms.can_add_co_managers) {
      throw new Error('غير مصرح لهذا الحساب بإضافة مدير مساعد (مقيد افتراضياً من المشرف العام).');
    }
    const maxCo = Math.max(0, Number(companyPerms.max_co_managers) || 0);
    const existingMgrs = await listCompanyCoManagers(company.id);
    // Primary manager counts as 1; additional co-managers cannot exceed max_co_managers
    if (existingMgrs.length >= (1 + maxCo)) {
      throw new Error(`تم الوصول للحد الأقصى للمدراء المساعدين (${maxCo}). تواصل مع المشرف العام لزيادة الحد.`);
    }

    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!cleanEmail) throw new Error('يرجى إدخال البريد الإلكتروني للمدير المساعد.');
    const assignedPassword = String(payload.password || '').trim() || ('CoMgr@' + Math.floor(1000 + Math.random() * 9000));
    const now = new Date().toISOString();

    if (isSupabaseLive()) {
      const signup = await sbAnonSignUp(cleanEmail, assignedPassword);
      const newUserId = (signup && signup.user && signup.user.id) || (signup && signup.id);
      const res = await sbFetch('/rest/v1/profiles', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          id: newUserId,
          company_id: company.id,
          full_name: payload.full_name,
          email: cleanEmail,
          username: cleanEmail.split('@')[0],
          phone: payload.phone || '',
          role: 'manager',
          status: 'active',
          permissions: {}
        })
      });
      const row = Array.isArray(res) ? res[0] : res;
      row._createdCredentials = { email: cleanEmail, password: assignedPassword, loginUrl: (window.location.origin || '') + '/login' };
      return row;
    }

    const db = loadDemoDb();
    if (db.profiles.some(p => String(p.email || '').toLowerCase() === cleanEmail)) {
      throw new Error('البريد الإلكتروني مستخدم مسبقاً.');
    }
    const coMgr = {
      id: uid('prof_comgr'),
      company_id: company.id,
      full_name: payload.full_name,
      email: cleanEmail,
      username: cleanEmail.split('@')[0],
      password_demo: assignedPassword,
      phone: payload.phone || '',
      role: 'manager',
      status: 'active',
      permissions: {},
      created_at: now,
      updated_at: now
    };
    db.profiles.push(coMgr);
    saveDemoDb(db);
    return Object.assign({}, coMgr, {
      _createdCredentials: { email: cleanEmail, password: assignedPassword, loginUrl: (window.location.origin || '') + '/login' }
    });
  }

  async function listCompanyReps(companyId) {
    if (isSupabaseLive()) {
      return await sbFetch(`/rest/v1/profiles?company_id=eq.${encodeURIComponent(companyId)}&role=eq.rep&select=*&order=created_at.desc`);
    }
    return loadDemoDb().profiles.filter(p => p.company_id === companyId && p.role === 'rep');
  }

  async function saveCompanyRep(company, payload) {
    const companyPerms = Object.assign({}, DEFAULT_COMPANY_PERMS, (company && company.permissions) || {});
    if (!companyPerms.can_create_reps) {
      throw new Error('غير مصرح لهذا الحساب بإنشاء أو تعديل حسابات المندوبين (مقيد من المشرف العام).');
    }
    // Enforce strict permission inheritance: Manager cannot grant capabilities disabled by Super Admin
    const repPerms = enforceRepPermissionInheritance(companyPerms, payload.permissions || {});
    const now = new Date().toISOString();

    if (isSupabaseLive()) {
      if (payload.id) {
        const res = await sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(payload.id)}`, {
          method: 'PATCH',
          headers: { 'Prefer': 'return=representation' },
          body: JSON.stringify({
            full_name: payload.full_name,
            phone: payload.phone || '',
            status: payload.status || 'active',
            permissions: repPerms,
            updated_at: now
          })
        });
        return Array.isArray(res) ? res[0] : res;
      }
      const existingReps = await listCompanyReps(company.id);
      if (existingReps.length >= Number(companyPerms.max_reps || 0)) {
        throw new Error(`تم الوصول للحد الأقصى للمندوبين (${companyPerms.max_reps}). تواصل مع المشرف العام لزيادة الحد.`);
      }
      const cleanEmail = String(payload.email || '').trim().toLowerCase();
      const assignedPassword = String(payload.password || '').trim() || ('Rep@' + Math.floor(1000 + Math.random() * 9000));
      // Create Auth user via non-persisting Supabase signUp (keeps Manager session untouched!), then insert profile
      const signup = await sbAnonSignUp(cleanEmail, assignedPassword);
      const newUserId = (signup.user && signup.user.id) || signup.id;
      const res = await sbFetch('/rest/v1/profiles', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          id: newUserId,
          company_id: company.id,
          full_name: payload.full_name,
          email: cleanEmail,
          username: String(payload.username || cleanEmail.split('@')[0]).trim().toLowerCase(),
          phone: payload.phone || '',
          role: 'rep',
          status: 'active',
          permissions: repPerms
        })
      });
      const row = Array.isArray(res) ? res[0] : res;
      row._createdCredentials = { email: cleanEmail, password: assignedPassword, loginUrl: (window.location.origin || '') + '/login' };
      return row;
    }

    const db = loadDemoDb();
    if (payload.id) {
      const idx = db.profiles.findIndex(p => p.id === payload.id && p.company_id === company.id && p.role === 'rep');
      if (idx === -1) throw new Error('حساب المندوب غير موجود.');
      db.profiles[idx] = Object.assign({}, db.profiles[idx], {
        full_name: payload.full_name,
        phone: payload.phone || '',
        status: payload.status || 'active',
        permissions: repPerms,
        updated_at: now
      });
      if (payload.password) db.profiles[idx].password_demo = payload.password;
      saveDemoDb(db);
      return db.profiles[idx];
    }

    const existingReps = db.profiles.filter(p => p.company_id === company.id && p.role === 'rep');
    if (existingReps.length >= Number(companyPerms.max_reps || 0)) {
      throw new Error(`تم الوصول للحد الأقصى للمندوبين (${companyPerms.max_reps}). تواصل مع المشرف العام لزيادة الحد.`);
    }
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (db.profiles.some(p => String(p.email || '').toLowerCase() === cleanEmail)) {
      throw new Error('البريد الإلكتروني مستخدم مسبقاً.');
    }
    const assignedPassword = String(payload.password || '').trim() || ('Rep@' + Math.floor(1000 + Math.random() * 9000));
    const rep = {
      id: uid('prof_rep'),
      company_id: company.id,
      full_name: payload.full_name,
      email: cleanEmail,
      username: String(payload.username || cleanEmail.split('@')[0]).trim().toLowerCase(),
      password_demo: assignedPassword,
      phone: payload.phone || '',
      role: 'rep',
      status: 'active',
      permissions: repPerms,
      created_at: now,
      updated_at: now
    };
    db.profiles.unshift(rep);
    saveDemoDb(db);
    return Object.assign({}, rep, {
      _createdCredentials: { email: cleanEmail, password: assignedPassword, loginUrl: (window.location.origin || '') + '/login' }
    });
  }

  async function listAssignedPlaces(companyId, repId) {
    if (isSupabaseLive()) {
      let q = `/rest/v1/assigned_places?company_id=eq.${encodeURIComponent(companyId)}&select=*&order=created_at.desc`;
      if (repId) q += `&assigned_to=eq.${encodeURIComponent(repId)}`;
      return await sbFetch(q);
    }
    return loadDemoDb().assigned_places.filter(p => p.company_id === companyId && (!repId || p.assigned_to === repId));
  }

  async function addAssignedPlace(payload) {
    const now = new Date().toISOString();
    if (isSupabaseLive()) {
      const res = await sbFetch('/rest/v1/assigned_places', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify(payload)
      });
      return Array.isArray(res) ? res[0] : res;
    }
    const db = loadDemoDb();
    const item = Object.assign({
      id: uid('plc'),
      status: 'pending',
      created_at: now
    }, payload);
    db.assigned_places.unshift(item);
    saveDemoDb(db);
    return item;
  }

  // ==================== FIELD OPERATIONS API (LEVEL 2 & 3) ====================
  async function listAttendanceLogs(companyId, repId) {
    if (isSupabaseLive()) {
      let q = `/rest/v1/attendance_logs?company_id=eq.${encodeURIComponent(companyId)}&select=*&order=recorded_at.desc&limit=100`;
      if (repId) q += `&rep_id=eq.${encodeURIComponent(repId)}`;
      return await sbFetch(q);
    }
    return loadDemoDb().attendance_logs.filter(a => a.company_id === companyId && (!repId || a.rep_id === repId));
  }

  async function logAttendance(payload) {
    const now = new Date().toISOString();
    if (isSupabaseLive()) {
      const res = await sbFetch('/rest/v1/attendance_logs', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify(Object.assign({ recorded_at: now }, payload))
      });
      return Array.isArray(res) ? res[0] : res;
    }
    const db = loadDemoDb();
    const item = Object.assign({ id: uid('att'), recorded_at: now }, payload);
    db.attendance_logs.unshift(item);
    saveDemoDb(db);
    return item;
  }

  async function listFieldVisits(companyId, repId) {
    if (isSupabaseLive()) {
      let q = `/rest/v1/field_visits?company_id=eq.${encodeURIComponent(companyId)}&select=*&order=visited_at.desc&limit=200`;
      if (repId) q += `&rep_id=eq.${encodeURIComponent(repId)}`;
      return await sbFetch(q);
    }
    return loadDemoDb().field_visits.filter(v => v.company_id === companyId && (!repId || v.rep_id === repId));
  }

  async function logFieldVisit(payload) {
    const now = new Date().toISOString();
    if (isSupabaseLive()) {
      const res = await sbFetch('/rest/v1/field_visits', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify(Object.assign({ visited_at: now }, payload))
      });
      if (payload.place_id) {
        await sbFetch(`/rest/v1/assigned_places?id=eq.${encodeURIComponent(payload.place_id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'visited' })
        }).catch(() => {});
      }
      return Array.isArray(res) ? res[0] : res;
    }
    const db = loadDemoDb();
    const item = Object.assign({ id: uid('vis'), visited_at: now }, payload);
    db.field_visits.unshift(item);
    if (payload.place_id) {
      const pl = db.assigned_places.find(p => p.id === payload.place_id);
      if (pl) pl.status = 'visited';
    }
    saveDemoDb(db);
    return item;
  }

  // ==================== UTILITIES: GPS, PHOTO, CSV EXPORT ====================
  function captureGpsPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('المتصفح لا يدعم خدمة تحديد الموقع GPS.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Math.round(pos.coords.accuracy || 0)
          });
        },
        (err) => {
          reject(new Error(err && err.code === 1
            ? 'يرجى السماح بصلاحية الموقع (GPS) من المتصفح لتسجيل الحضور والزيارة.'
            : 'تعذر التقاط إشارة GPS حالياً. تأكد من تشغيل الموقع وحاول مجدداً.'));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
      );
    });
  }

  function compressPhotoToDataUrl(file, maxWidth) {
    return new Promise((resolve, reject) => {
      if (!file) { resolve(''); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const limit = maxWidth || 720;
          const scale = img.width > limit ? (limit / img.width) : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportCsv(filename, headers, rows) {
    const csv = '\uFEFF' + [headers, ...rows]
      .map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  global.GeoRadarRBAC = {
    DEFAULT_COMPANY_PERMS,
    DEFAULT_REP_PERMS,
    VISIT_STATUS_META,
    enforceRepPermissionInheritance,
    escapeHtml,
    formatDateTime,
    showToast,
    getSupabaseConfig,
    saveSupabaseConfig,
    isSupabaseLive,
    getSession,
    setSession,
    getRoleHomePath,
    login,
    logout,
    refreshSession,
    requireRole,
    listCompanies,
    saveCompany,
    listSupportTickets,
    saveSupportTicket,
    listCompanyCoManagers,
    addCompanyCoManager,
    listCompanyReps,
    saveCompanyRep,
    listAssignedPlaces,
    addAssignedPlace,
    listAttendanceLogs,
    logAttendance,
    listFieldVisits,
    logFieldVisit,
    captureGpsPosition,
    compressPhotoToDataUrl,
    exportCsv
  };
})(window);
