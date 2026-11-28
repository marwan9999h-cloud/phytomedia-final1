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

  var BADGE = '<span title="حساب موثّق من φ To Media" style="display:inline-flex;align-items:center;gap:3px;background:#DBEAFE;color:#1D4ED8;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:800;vertical-align:middle;white-space:nowrap">✓ موثّق</span>';
  function compress(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return rej(new Error('type'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
        var m = Math.min(img.width, img.height), sx = (img.width - m) / 2, sy = (img.height - m) / 2;
        c.getContext('2d').drawImage(img, sx, sy, m, m, 0, 0, S, S);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { rej(new Error('img')); };
      img.src = url;
    });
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
      '<div id="pa-result" style="margin-bottom:12px"></div>' +
      '<div id="pa-list" style="margin-bottom:14px"></div>' +
      '<details id="pa-det" style="border:2px dashed #DDD6FE;border-radius:16px;padding:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#6D28D9">➕ إضافة حساب جديد</summary><div style="height:10px"></div>' +
      '<form id="pa-create" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end">' +
      '<label style="font-size:12px;font-weight:700">النوع<select id="pa-role" style="' + INPUT + '"><option value="mentor">منتور</option><option value="company">مؤسسة</option></select></label>' +
      '<label style="font-size:12px;font-weight:700">الاسم<input id="pa-name" required maxlength="80" style="' + INPUT + '"></label>' +
      '<label style="font-size:12px;font-weight:700">البريد الإلكتروني<input id="pa-mail" type="email" required style="' + INPUT + '"></label>' +
      '<label style="font-size:12px;font-weight:700">الصورة (ثابتة، لا يستطيع صاحب الحساب تغييرها)<input id="pa-photo" type="file" accept="image/jpeg,image/png,image/webp" style="' + INPUT + '"></label>' +
      '<label style="font-size:12px;font-weight:700;display:flex;gap:8px;align-items:center;padding-bottom:12px"><input id="pa-ver" type="checkbox" style="width:18px;height:18px"> حساب موثّق ✓</label>' +
      '<button type="submit" style="' + BTN + '">إنشاء الحساب</button></form></details>';
    p.querySelector('#pa-create').onsubmit = function (e) {
      e.preventDefault();
      var res = p.querySelector('#pa-result'); res.innerHTML = '';
      var file = p.querySelector('#pa-photo').files[0];
      var pre = file ? compress(file).catch(function () { return null; }) : Promise.resolve('');
      pre.then(function (photo) {
        if (photo === null) return { ok: false, error: 'photo' };
        return api({ op: 'create', role: p.querySelector('#pa-role').value, name: p.querySelector('#pa-name').value, email: p.querySelector('#pa-mail').value, photo: photo, verified: p.querySelector('#pa-ver').checked }, adminToken());
      }).then(function (j) {
        if (j.ok) { showPw(res, j.account.name + ' (' + j.account.email + ')', j.tempPassword); p.querySelector('#pa-create').reset(); loadList(p); }
        else res.innerHTML = '<div style="color:#E11D48;font-weight:700;font-size:13px">' + (j.error === 'photo' ? 'الصورة غير صالحة. استخدم JPG أو PNG أو WebP.' : j.error === 'exists' ? 'هذا البريد مسجل بالفعل.' : j.error === 'reserved' ? 'هذا البريد محجوز.' : j.status === 401 ? 'انتهت جلسة الإدارة. سجّل الدخول من جديد.' : 'تعذر إنشاء الحساب.') + '</div>';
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
          '<div style="display:flex;gap:10px;align-items:center"><div style="width:44px;height:44px;border-radius:14px;overflow:hidden;background:#EDE9FE;flex:none;display:flex;align-items:center;justify-content:center;font-size:20px">' + (a.photo ? '<img alt="" src="' + esc(a.photo) + '" style="width:100%;height:100%;object-fit:cover">' : (a.role === 'mentor' ? '🧠' : '🏢')) + '</div><div><div style="font-weight:800;font-size:13px">' + esc(a.name) + ' ' + (a.verified ? BADGE : '') + ' <span style="font-size:11px;font-weight:700;color:#7C3AED">' + (a.role === 'mentor' ? 'منتور' : 'مؤسسة') + '</span></div>' +
          '<div style="font-size:12px;color:#64748B;direction:ltr;text-align:right">' + esc(a.email) + (a.mustChange ? ' · لم يغيّر كلمة المرور بعد' : '') + '</div></div></div>' +
          '<div><button data-edit="' + esc(a.id) + '" style="padding:7px 12px;border-radius:10px;border:0;background:#E0F2FE;color:#075985;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">تعديل</button> ' +
          '<button data-ver="' + esc(a.id) + '" data-v="' + (a.verified ? '1' : '0') + '" style="padding:7px 12px;border-radius:10px;border:0;background:#DBEAFE;color:#1D4ED8;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">' + (a.verified ? 'إلغاء التوثيق' : 'توثيق ✓') + '</button> ' +
          '<button data-reset="' + esc(a.id) + '" style="padding:7px 12px;border-radius:10px;border:0;background:#EDE9FE;color:#5B21B6;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">كلمة مرور جديدة</button> ' +
          '<button data-del="' + esc(a.id) + '" style="padding:7px 12px;border-radius:10px;border:0;background:#FFE4E6;color:#BE123C;font-weight:700;cursor:pointer;font-size:12px;font-family:inherit">حذف</button></div></div>';
      }).join('');
      box.querySelectorAll('[data-ver]').forEach(function (b) {
        b.onclick = function () {
          api({ op: 'update', id: b.getAttribute('data-ver'), verified: b.getAttribute('data-v') !== '1' }, adminToken()).then(function () { loadList(p); });
        };
      });
      box.querySelectorAll('[data-edit]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-edit');
          var acc = j.accounts.filter(function (x) { return x.id === id; })[0];
          editUI(acc, function () { loadList(p); });
        };
      });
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

  function editUI(acc, done) {
    var f = el('form', '');
    f.innerHTML = '<h3 style="margin:0 0 12px;font-size:18px;font-weight:900">تعديل الحساب</h3>' +
      '<label style="font-size:12px;font-weight:700">الاسم<input id="pe-name" required maxlength="80" value="' + esc(acc.name) + '" style="' + INPUT + '"></label>' +
      '<div style="height:10px"></div>' +
      '<div style="display:flex;gap:12px;align-items:center"><div id="pe-prev" style="width:64px;height:64px;border-radius:18px;overflow:hidden;background:#EDE9FE;flex:none;display:flex;align-items:center;justify-content:center;font-size:28px">' + (acc.photo ? '<img alt="" src="' + esc(acc.photo) + '" style="width:100%;height:100%;object-fit:cover">' : (acc.role === 'mentor' ? '🧠' : '🏢')) + '</div>' +
      '<label style="font-size:12px;font-weight:700;flex:1">صورة جديدة<input id="pe-photo" type="file" accept="image/jpeg,image/png,image/webp" style="' + INPUT + '"></label></div>' +
      '<label style="font-size:12px;font-weight:700;display:block;margin-top:10px"><input id="pe-rm" type="checkbox"> حذف الصورة</label>' +
      '<div id="pe-err" style="color:#E11D48;font-size:12px;font-weight:700;margin:10px 0 0;min-height:16px" role="alert"></div>' +
      '<button type="submit" style="' + BTN + ';margin-top:8px">حفظ</button>' +
      '<button type="button" id="pe-cancel" style="width:100%;margin-top:8px;padding:11px;border-radius:14px;border:0;background:#F1F5F9;font-weight:700;cursor:pointer;font-family:inherit">إلغاء</button>';
    var ov = modal(f);
    f.querySelector('#pe-cancel').onclick = function () { ov.remove(); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var file = f.querySelector('#pe-photo').files[0];
      var pre = file ? compress(file).catch(function () { return null; }) : Promise.resolve('');
      pre.then(function (photo) {
        if (photo === null) { f.querySelector('#pe-err').textContent = 'الصورة غير صالحة. استخدم JPG أو PNG أو WebP.'; return null; }
        var body = { op: 'update', id: acc.id, name: f.querySelector('#pe-name').value, removePhoto: f.querySelector('#pe-rm').checked };
        if (photo) body.photo = photo;
        return api(body, adminToken());
      }).then(function (j) {
        if (!j) return;
        if (j.ok) { ov.remove(); done(); } else f.querySelector('#pe-err').textContent = 'تعذر الحفظ.';
      });
    };
  }

  /* ---------- Account side: name, photo and verified badge come from the server and are read-only ---------- */
  var acct = null, lastSync = 0;
  function acctToken() { try { return sessionStorage.getItem('phi_acct_token'); } catch (e) { return null; } }
  function syncAcct() {
    var tk = acctToken();
    if (!tk || Date.now() - lastSync < 60000) return;
    lastSync = Date.now();
    api({ op: 'me', token: tk }).then(function (j) {
      if (j.ok) {
        acct = j.user;
        try { var u = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); if (u && u.id === acct.id) { u.name = acct.name; u.photo = acct.photo; u.verified = acct.verified; localStorage.setItem(USER_KEY, JSON.stringify(u)); } } catch (e) {}
      } else if (j.status === 401) { try { sessionStorage.removeItem('phi_acct_token'); } catch (e) {} acct = null; }
    });
  }
  function applyAcct() {
    if (!acct) return;
    var nv = document.getElementById('nav-username'); if (nv && nv.textContent !== acct.name) nv.textContent = acct.name;
    var id = acct.role === 'mentor' ? 'mentor-dash-name' : 'company-dash-name';
    var view = document.getElementById(acct.role === 'mentor' ? 'view-mentor-app' : 'view-company-app');
    var nameEl = document.getElementById(id);
    if (!view || view.classList.contains('hidden') || !nameEl) return;
    if (nameEl.textContent !== acct.name) nameEl.textContent = acct.name;
    var row = nameEl.closest('.flex.items-center.gap-4');
    var av = row && row.firstElementChild;
    if (av && acct.photo && !av.getAttribute('data-locked')) {
      av.setAttribute('data-locked', '1'); av.innerHTML = '';
      var im = document.createElement('img'); im.alt = acct.name; im.src = acct.photo;
      im.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:inherit';
      av.style.overflow = 'hidden'; av.appendChild(im);
    }
    var b = nameEl.parentElement.querySelector('[data-acct-badge]');
    if (acct.verified && !b) { var s = el('span', '', BADGE); s.setAttribute('data-acct-badge', '1'); nameEl.parentElement.insertBefore(s, nameEl.nextSibling); }
    else if (!acct.verified && b) b.remove();
    if (acct.role === 'mentor') {
      var e1 = document.getElementById('mentor-dash-earnings'); if (e1) e1.textContent = '0 ج.م';
      var sp = document.getElementById('mentor-dash-specialty'); if (sp) sp.textContent = 'حساب منتور من φ To Media';
    } else {
      var ty = document.getElementById('company-dash-type'); if (ty) ty.textContent = 'مؤسسة إعلامية';
    }
  }

  function tick() {
    syncAcct(); applyAcct();
    var v = document.getElementById('view-admin-app');
    var has = document.getElementById('pa-admin-panel');
    var visible = v && !v.classList.contains('hidden') && adminToken();
    if (visible && !has) v.insertBefore(buildPanel(), v.firstChild);
    else if (!visible && has) has.remove();
  }
  setInterval(tick, 800);
})();
