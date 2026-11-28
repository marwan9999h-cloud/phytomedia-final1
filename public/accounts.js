/* φ To Media: mentor/company login (footer) and admin account creation panel.
   Plain script, no build step. Talks only to /api/accounts. Passwords are never stored here. */
(function () {
  var USER_KEY = 'phi_user_account_ecosystem_v1';
  var el = function (t, css, html) { var e = document.createElement(t); if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function api(body, token) {
    var h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch('/api/accounts', { method: 'POST', headers: h, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.status = r.status; return j; }); })
      .catch(function () { return { ok: false, status: 0 }; });
  }

  var INPUT = 'width:100%;box-sizing:border-box;padding:12px 14px;border-radius:12px;border:1px solid #DDD6FE;background:#FAF5FF;font-size:14px;outline:none;margin-top:6px;font-family:inherit';
  var BTN = 'width:100%;padding:13px;border-radius:14px;border:0;background:linear-gradient(90deg,#7C3AED,#EC4899);color:#fff;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit';

  function modal(inner) {
    var ov = el('div', 'position:fixed;inset:0;z-index:99999;background:rgba(30,27,75,.85);display:flex;align-items:center;justify-content:center;padding:16px');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var box = el('div', 'background:#fff;border-radius:24px;max-width:420px;width:100%;padding:26px;direction:rtl;text-align:right;box-shadow:0 25px 60px rgba(0,0,0,.4);color:#1E1B4B;font-family:inherit;max-height:90vh;overflow:auto');
    box.appendChild(inner); ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    return ov;
  }

  function loginUI() {
    var f = el('form', '');
    f.innerHTML = '<h3 style="margin:0 0 4px;font-size:20px;font-weight:900">دخول المنتورز والمؤسسات</h3>' +
      '<p style="margin:0 0 14px;font-size:12px;color:#64748B">الحسابات يُنشئها فريق φ To Media بعد التوثيق. أدخل البيانات التي وصلتك.</p>' +
      '<label style="font-size:12px;font-weight:700">البريد الإلكتروني<input id="pa-email" type="email" autocomplete="username" required style="' + INPUT + '"></label>' +
      '<div style="height:10px"></div>' +
      '<label style="font-size:12px;font-weight:700">كلمة المرور<input id="pa-pass" type="password" autocomplete="current-password" required style="' + INPUT + '"></label>' +
      '<div id="pa-err" style="color:#E11D48;font-size:12px;font-weight:700;margin:10px 0 0;min-height:16px" role="alert"></div>' +
      '<button type="submit" style="' + BTN + ';margin-top:8px">تأكيد الدخول</button>' +
      '<button type="button" id="pa-cancel" style="width:100%;margin-top:8px;padding:11px;border-radius:14px;border:0;background:#F1F5F9;font-weight:700;cursor:pointer;font-family:inherit">إلغاء</button>';
    var ov = modal(f);
    f.querySelector('#pa-cancel').onclick = function () { ov.remove(); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = f.querySelector('#pa-err'); err.textContent = '';
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      var pw = f.querySelector('#pa-pass').value;
      api({ op: 'login', email: f.querySelector('#pa-email').value, password: pw }).then(function (j) {
        btn.disabled = false;
        if (j.ok && j.token) {
          if (j.mustChange) { ov.remove(); changeUI(j, pw); } else finish(j);
        } else if (j.status === 429) err.textContent = 'محاولات كثيرة. حاول بعد عدة دقائق.';
        else err.textContent = 'تعذر تسجيل الدخول. تأكد من البريد وكلمة المرور.';
      });
    };
    setTimeout(function () { var i = f.querySelector('#pa-email'); i && i.focus(); }, 50);
  }

  function changeUI(session, oldPw) {
    var f = el('form', '');
    f.innerHTML = '<h3 style="margin:0 0 4px;font-size:20px;font-weight:900">اختر كلمة مرور جديدة</h3>' +
      '<p style="margin:0 0 14px;font-size:12px;color:#64748B">كلمة المرور المؤقتة تُستخدم مرة واحدة فقط. اختر كلمة مرور خاصة بك (10 أحرف على الأقل).</p>' +
      '<label style="font-size:12px;font-weight:700">كلمة المرور الجديدة<input id="pa-n1" type="password" autocomplete="new-password" minlength="10" required style="' + INPUT + '"></label>' +
      '<div style="height:10px"></div>' +
      '<label style="font-size:12px;font-weight:700">أعد كتابتها<input id="pa-n2" type="password" autocomplete="new-password" minlength="10" required style="' + INPUT + '"></label>' +
      '<div id="pa-err" style="color:#E11D48;font-size:12px;font-weight:700;margin:10px 0 0;min-height:16px" role="alert"></div>' +
      '<button type="submit" style="' + BTN + ';margin-top:8px">حفظ ومتابعة</button>';
    var ov = modal(f);
    f.onsubmit = function (e) {
      e.preventDefault();
      var a = f.querySelector('#pa-n1').value, b = f.querySelector('#pa-n2').value, err = f.querySelector('#pa-err');
      if (a !== b) { err.textContent = 'كلمتا المرور غير متطابقتين.'; return; }
      api({ op: 'change-password', token: session.token, oldPassword: oldPw, newPassword: a }).then(function (j) {
        if (j.ok) { ov.remove(); finish(session); } else err.textContent = 'تعذر الحفظ. جرّب كلمة مرور أخرى.';
      });
    };
  }

  function finish(j) {
    var u = j.user || {};
    var user = { id: u.id, role: u.role, name: u.name, email: u.email, status: 'active', isVerified: true, verificationStatus: 'verified', joinedAt: new Date().toLocaleDateString('ar-EG') };
    try { localStorage.setItem(USER_KEY, JSON.stringify(user)); sessionStorage.setItem('phi_acct_token', j.token); } catch (e) {}
    location.hash = '';
    location.reload();
  }

  window.phiAccounts = { openLogin: loginUI };

  /* ---------- Admin panel: create and manage mentor/company accounts ---------- */
  function adminToken() { try { return sessionStorage.getItem('phi_admin_token'); } catch (e) { return null; } }

  function buildPanel() {
    var p = el('section', 'background:#fff;border-radius:24px;padding:22px;border:1px solid #E9D5FF;box-shadow:0 10px 30px rgba(124,58,237,.08);direction:rtl;text-align:right;color:#1E1B4B');
    p.id = 'pa-admin-panel';
    p.innerHTML = '<h3 style="margin:0 0 4px;font-size:18px;font-weight:900">حسابات المنتورز والمؤسسات</h3>' +
      '<p style="margin:0 0 14px;font-size:12px;color:#64748B">أنشئ حساب بعد التوثيق. تظهر كلمة المرور المؤقتة مرة واحدة هنا فقط، سلّمها للشخص بنفسك (لا ترسلها في محادثة عامة).</p>' +
      '<form id="pa-create" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end">' +
      '<label style="font-size:12px;font-weight:700">النوع<select id="pa-role" style="' + INPUT + '"><option value="mentor">منتور</option><option value="company">مؤسسة</option></select></label>' +
      '<label style="font-size:12px;font-weight:700">الاسم<input id="pa-name" required maxlength="80" style="' + INPUT + '"></label>' +
      '<label style="font-size:12px;font-weight:700">البريد الإلكتروني<input id="pa-mail" type="email" required style="' + INPUT + '"></label>' +
      '<button type="submit" style="' + BTN + '">إنشاء الحساب</button></form>' +
      '<div id="pa-result" style="margin-top:12px"></div>' +
      '<div id="pa-list" style="margin-top:14px"></div>';
    p.querySelector('#pa-create').onsubmit = function (e) {
      e.preventDefault();
      var res = p.querySelector('#pa-result'); res.innerHTML = '';
      api({ op: 'create', role: p.querySelector('#pa-role').value, name: p.querySelector('#pa-name').value, email: p.querySelector('#pa-mail').value }, adminToken()).then(function (j) {
        if (j.ok) { showPw(res, j.account.name + ' (' + j.account.email + ')', j.tempPassword); p.querySelector('#pa-create').reset(); loadList(p); }
        else res.innerHTML = '<div style="color:#E11D48;font-weight:700;font-size:13px">' + (j.error === 'exists' ? 'هذا البريد مسجل بالفعل.' : j.error === 'reserved' ? 'هذا البريد محجوز.' : j.status === 401 ? 'انتهت جلسة الإدارة. سجّل الدخول من جديد.' : 'تعذر إنشاء الحساب.') + '</div>';
      });
    };
    loadList(p);
    return p;
  }

  function showPw(box, who, pw) {
    box.innerHTML = '<div style="background:#FEF3C7;border:1px solid #FCD34D;border-radius:16px;padding:14px">' +
      '<div style="font-size:12px;font-weight:800;margin-bottom:6px">كلمة المرور المؤقتة لـ ' + esc(who) + ' (تظهر مرة واحدة فقط)</div>' +
      '<code id="pa-pw" style="display:block;direction:ltr;text-align:center;font-size:20px;font-weight:900;letter-spacing:1px;background:#fff;border-radius:10px;padding:10px;user-select:all">' + esc(pw) + '</code>' +
      '<button type="button" id="pa-copy" style="margin-top:8px;padding:8px 14px;border-radius:10px;border:0;background:#1E1B4B;color:#fff;font-weight:700;cursor:pointer;font-family:inherit">نسخ</button> ' +
      '<button type="button" id="pa-hide" style="margin-top:8px;padding:8px 14px;border-radius:10px;border:0;background:#F1F5F9;font-weight:700;cursor:pointer;font-family:inherit">إخفاء</button>' +
      '<div style="font-size:11px;color:#92400E;margin-top:8px">لن تُحفظ أو تُعرض مرة أخرى. سيُطلب من الشخص اختيار كلمة مرور خاصة عند أول دخول.</div></div>';
    box.querySelector('#pa-copy').onclick = function () { try { navigator.clipboard.writeText(pw); this.textContent = 'تم النسخ'; } catch (e) {} };
    box.querySelector('#pa-hide').onclick = function () { box.innerHTML = ''; };
  }

  function loadList(p) {
    api({ op: 'list' }, adminToken()).then(function (j) {
      var box = p.querySelector('#pa-list');
      if (!j.ok) { box.innerHTML = ''; return; }
      if (!j.accounts.length) { box.innerHTML = '<div style="font-size:12px;color:#64748B">لا توجد حسابات بعد.</div>'; return; }
      box.innerHTML = j.accounts.map(function (a) {
        return '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-top:1px solid #F1F5F9">' +
          '<div><div style="font-weight:800;font-size:13px">' + esc(a.name) + ' <span style="font-size:11px;font-weight:700;color:#7C3AED">' + (a.role === 'mentor' ? 'منتور' : 'مؤسسة') + '</span></div>' +
          '<div style="font-size:12px;color:#64748B;direction:ltr;text-align:right">' + esc(a.email) + (a.mustChange ? ' · لم يغيّر كلمة المرور بعد' : '') + '</div></div>' +
          '<div><button data-reset="' + esc(a.id) + '" style="padding:7px 12px;border-radius:10px;border:0;background:#EDE9FE;color:#5B21B6;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">كلمة مرور جديدة</button> ' +
          '<button data-del="' + esc(a.id) + '" style="padding:7px 12px;border-radius:10px;border:0;background:#FFE4E6;color:#BE123C;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">حذف</button></div></div>';
      }).join('');
      box.querySelectorAll('[data-reset]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-reset');
          if (!confirm('إنشاء كلمة مرور مؤقتة جديدة لهذا الحساب؟')) return;
          api({ op: 'reset', id: id }, adminToken()).then(function (r) { if (r.ok) { showPw(p.querySelector('#pa-result'), 'الحساب', r.tempPassword); loadList(p); } });
        };
      });
      box.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          if (!confirm('حذف هذا الحساب نهائيًا؟')) return;
          api({ op: 'remove', id: b.getAttribute('data-del') }, adminToken()).then(function () { loadList(p); });
        };
      });
    });
  }

  function tick() {
    var v = document.getElementById('view-admin-app');
    var has = document.getElementById('pa-admin-panel');
    var visible = v && !v.classList.contains('hidden') && adminToken();
    if (visible && !has) v.insertBefore(buildPanel(), v.firstChild);
    else if (!visible && has) has.remove();
  }
  setInterval(tick, 1000);
})();
