/* φ To Media community: a feed for students, mentors and companies. Plain script, inline styles. */
(function () {
  'use strict';
  var USER_KEY = 'phi_user_account_ecosystem_v1';
  var el = function (t, css, html) { var e = document.createElement(t); if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ss = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  var ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var BADGE = '<span title="حساب موثّق" style="display:inline-flex;background:#DBEAFE;color:#1D4ED8;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:800">✓ موثّق</span>';
  var KIND = { mentor: 'منتور', company: 'مؤسسة', student: 'طالب', admin: 'الإدارة' };
  var INPUT = 'width:100%;box-sizing:border-box;padding:12px 14px;border-radius:14px;border:1px solid #DDD6FE;background:#FAF5FF;font-size:14px;outline:none;font-family:inherit;color:#1E1B4B';
  var BTN = 'padding:11px 20px;border-radius:14px;border:0;background:linear-gradient(90deg,#7C3AED,#EC4899);color:#fff;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit';
  var SMALL = 'padding:5px 10px;border-radius:10px;border:0;font-weight:700;cursor:pointer;font-size:11px;font-family:inherit;';

  var root = null, data = { posts: [], me: null }, timer = null, showBans = false, bans = [], msg = '';

  function adminTk() { return ss('phi_admin_token'); }
  function auth() {
    var a = ss('phi_acct_token');
    if (a) return { acctToken: a };
    var id = ls('phi_comm_id'), tk = ls('phi_comm_token');
    return id && tk ? { memberId: id, memberToken: tk } : {};
  }
  function api(body, admin) {
    var h = { 'Content-Type': 'application/json' };
    if (admin && adminTk()) h.Authorization = 'Bearer ' + adminTk();
    return fetch('/api/community', { method: 'POST', headers: h, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.status = r.status; return j; }); })
      .catch(function () { return { ok: false, status: 0 }; });
  }
  function ago(t) {
    var s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
    if (s < 60) return 'الآن';
    if (s < 3600) return 'منذ ' + Math.floor(s / 60) + ' دقيقة';
    if (s < 86400) return 'منذ ' + Math.floor(s / 3600) + ' ساعة';
    return 'منذ ' + Math.floor(s / 86400) + ' يوم';
  }
  function avatar(a, size) {
    var st = 'width:' + size + 'px;height:' + size + 'px;border-radius:' + Math.round(size * 0.32) + 'px;overflow:hidden;background:#EDE9FE;flex:none;display:flex;align-items:center;justify-content:center;font-size:' + Math.round(size * 0.5) + 'px;font-weight:900;color:#7C3AED';
    var inner = a.avatar ? '<img alt="" loading="lazy" src="/api/community?avatar=' + encodeURIComponent(a.avatar) + '" style="width:100%;height:100%;object-fit:cover">' : esc((a.name || '؟').trim().charAt(0));
    return '<div style="' + st + '">' + inner + '</div>';
  }
  function who(a, time) {
    return '<div style="display:flex;gap:10px;align-items:center">' + avatar(a, 38) + '<div><div style="font-weight:800;font-size:13px">' + esc(a.name) + ' ' + (a.verified ? BADGE : '') +
      ' <span style="font-size:10px;font-weight:700;color:#7C3AED;background:#F5F3FF;border-radius:999px;padding:1px 7px">' + KIND[a.kind || 'student'] + '</span></div><div style="font-size:11px;color:#94A3B8">' + ago(time) + (a.pinned ? ' · <span style="color:#7C3AED;font-weight:800">📌 مثبّت</span>' : '') + (a.hidden ? ' · <span style="color:#E11D48;font-weight:800">مخفي</span>' : '') + (adminTk() && a.reports ? ' · <span style="color:#B45309;font-weight:800">' + a.reports + ' بلاغ</span>' : '') + '</div></div></div>';
  }
  function adminBtns(kind, a) {
    if (!adminTk()) return '';
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
      '<button data-act="hide" data-kind="' + kind + '" data-id="' + a.id + '" data-h="' + (a.hidden ? '0' : '1') + '" style="' + SMALL + 'background:#FEF3C7;color:#92400E">' + (a.hidden ? 'إظهار' : 'إخفاء') + '</button>' +
      (kind === 'post' ? '<button data-act="pin" data-id="' + a.id + '" data-p="' + (a.pinned ? '0' : '1') + '" style="' + SMALL + 'background:#EDE9FE;color:#6D28D9">' + (a.pinned ? 'إلغاء التثبيت' : 'تثبيت') + '</button>' : '') +
      (a.reports ? '<button data-act="clear" data-kind="' + kind + '" data-id="' + a.id + '" style="' + SMALL + 'background:#DCFCE7;color:#166534">تجاهل البلاغات</button>' : '') +
      '<button data-act="remove" data-kind="' + kind + '" data-id="' + a.id + '" style="' + SMALL + 'background:#FFE4E6;color:#BE123C">حذف</button>' +
      '<button data-act="ban" data-key="' + esc(a.authorKey) + '" data-name="' + esc(a.name) + '" style="' + SMALL + 'background:#1E1B4B;color:#fff">حظر الكاتب</button></div>';
  }
  function reportBtn(kind, a) {
    if (!data.me || data.me.banned || data.me.key === a.authorKey || adminTk() || a.authorKey === 'admin') return '';
    return '<button data-act="report" data-kind="' + kind + '" data-id="' + a.id + '" style="' + SMALL + 'background:transparent;color:#94A3B8">⚑ إبلاغ</button>';
  }
  function ownBtn(kind, a) {
    if (!data.me || data.me.key !== a.authorKey || adminTk()) return '';
    return '<button data-act="own" data-kind="' + kind + '" data-id="' + a.id + '" style="' + SMALL + 'background:#F1F5F9;color:#475569;margin-top:8px">حذف</button>';
  }

  function postHTML(p) {
    var cs = p.comments.map(function (c) {
      return '<div style="padding:10px 12px;background:#F8FAFC;border-radius:14px;margin-top:8px;' + (c.hidden ? 'opacity:.55' : '') + '">' + who(c, c.createdAt) +
        '<div style="font-size:13px;line-height:1.8;margin-top:6px;white-space:pre-wrap;word-break:break-word">' + esc(c.body) + '</div>' + adminBtns('comment', c) + ownBtn('comment', c) + reportBtn('comment', c) + '</div>';
    }).join('');
    var canC = data.me && !data.me.banned;
    return '<article style="background:' + (p.authorKey === 'admin' ? '#FAF5FF' : '#fff') + ';border:1px solid ' + (p.pinned ? '#C4B5FD' : '#EDE9FE') + ';border-radius:22px;padding:16px;margin-bottom:14px;box-shadow:0 1px 3px rgba(124,58,237,.06);' + (p.hidden ? 'opacity:.6' : '') + '">' + who(p, p.createdAt) +
      '<div style="font-size:14px;line-height:1.9;margin-top:10px;white-space:pre-wrap;word-break:break-word">' + esc(p.body) + '</div>' + adminBtns('post', p) + '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
      '<button data-act="like" data-id="' + p.id + '" aria-pressed="' + (p.liked ? 'true' : 'false') + '" style="' + SMALL + 'padding:7px 14px;font-size:12px;' + (p.liked ? 'background:#FCE7F3;color:#BE185D' : 'background:#F1F5F9;color:#475569') + '">' + (p.liked ? '❤' : '♡') + ' ' + (p.likes || 0) + '</button>' + ownBtn('post', p).replace('margin-top:8px', 'margin-top:0') + reportBtn('post', p) + '</div>' +
      '<div style="margin-top:12px;border-top:1px solid #F1F5F9;padding-top:6px"><div style="font-size:12px;font-weight:800;color:#64748B">التعليقات (' + p.comments.length + ')</div>' + cs +
      (canC ? '<form data-comment="' + p.id + '" style="display:flex;gap:8px;margin-top:10px"><input maxlength="500" required placeholder="اكتب تعليقًا" style="' + INPUT + ';padding:10px 12px"><button style="' + BTN + ';padding:10px 16px">إرسال</button></form>' : '') + '</div></article>';
  }

  function composeHTML() {
    var me = data.me;
    if (adminTk() && !me) return '';
    if (me && me.banned) return '<div style="background:#FFE4E6;color:#BE123C;border-radius:16px;padding:14px;font-weight:700;font-size:13px">تم إيقاف المشاركة لهذا الحساب من الإدارة.</div>';
    if (me) {
      return '<form id="pc-post" style="background:#fff;border:1px solid #DDD6FE;border-radius:22px;padding:14px;margin-bottom:16px">' +
        '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:#64748B">تنشر باسم: ' + esc(me.name) + ' ' + (me.verified ? BADGE : '') + '</div>' +
        '<textarea id="pc-text" maxlength="1000" required rows="3" placeholder="شارك فكرة أو سؤالًا أو فرصة مع المجتمع" style="' + INPUT + ';resize:vertical"></textarea>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px"><span style="font-size:11px;color:#94A3B8">ممنوع الإساءة والإعلانات المزعجة</span><button style="' + BTN + '">نشر</button></div></form>';
    }
    var u = null; try { u = JSON.parse(ls(USER_KEY) || 'null'); } catch (e) {}
    var pre = (u && u.name) || (window.phiApp && window.phiApp.state && window.phiApp.state.currentUser && window.phiApp.state.currentUser.name) || '';
    return '<form id="pc-join" style="background:#fff;border:1px solid #DDD6FE;border-radius:22px;padding:14px;margin-bottom:16px">' +
      '<div style="font-weight:800;font-size:14px;margin-bottom:4px">انضم للمجتمع</div><div style="font-size:12px;color:#64748B;margin-bottom:10px">اكتب اسمك لتنشر وتعلّق. المنتورز والمؤسسات يدخلون من رابط الدخول أسفل الموقع ويظهرون بعلامة التوثيق.</div>' +
      '<div style="display:flex;gap:8px"><input id="pc-name" required minlength="2" maxlength="40" value="' + esc(pre) + '" placeholder="اسمك" style="' + INPUT + '"><button style="' + BTN + ';white-space:nowrap">انضمام</button></div></form>';
  }

  function render() {
    if (!root) return;
    var list = root.querySelector('#pc-body'); if (!list) return;
    var scroll = root.querySelector('#pc-scroll').scrollTop;
    var draft = root.querySelector('#pc-text'); var dv = draft ? draft.value : '';
    var admin = adminTk();
    list.innerHTML = composeHTML() + (msg ? '<div style="color:#E11D48;font-weight:700;font-size:12px;margin-bottom:10px">' + esc(msg) + '</div>' : '') +
       (admin ? '<form id="pc-announce" style="background:#FAF5FF;border:1px dashed #C4B5FD;border-radius:18px;padding:12px;margin-bottom:14px"><div style="font-size:12px;font-weight:800;color:#6D28D9;margin-bottom:8px">📌 إعلان من الإدارة (يظهر مثبّتًا في الأعلى)</div><textarea id="pc-ann" maxlength="1000" required rows="2" style="' + INPUT + ';resize:vertical"></textarea><button style="' + BTN + ';margin-top:8px">نشر الإعلان</button></form>' : '') +
      (admin ? '<div style="margin-bottom:12px"><button data-act="bans" style="' + SMALL + 'background:#EDE9FE;color:#6D28D9">المحظورون</button></div>' : '') +
      (showBans && admin ? '<div style="background:#fff;border:1px solid #EDE9FE;border-radius:16px;padding:12px;margin-bottom:14px;font-size:12px">' + (bans.length ? bans.map(function (b) { return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0"><span>' + esc(b.author_name || b.author_key) + '</span><button data-act="unban" data-key="' + esc(b.author_key) + '" style="' + SMALL + 'background:#DCFCE7;color:#166534">رفع الحظر</button></div>'; }).join('') : 'لا يوجد محظورون.') + '</div>' : '') +
      (data.posts.length ? data.posts.map(postHTML).join('') : '<div style="text-align:center;color:#94A3B8;padding:40px 0;font-size:14px">لا توجد منشورات بعد. كن أول من يشارك.</div>');
    var d2 = root.querySelector('#pc-text'); if (d2 && dv) d2.value = dv;
    root.querySelector('#pc-scroll').scrollTop = scroll;
  }

  function load() {
    var body = Object.assign({ op: 'feed' }, auth());
    api(body, true).then(function (j) {
      if (!j.ok) { msg = 'تعذر تحميل المجتمع الآن. حاول بعد قليل.'; render(); return; }
      msg = ''; data = j;
      if (!j.me && (ss('phi_acct_token') || ls('phi_comm_token'))) { try { localStorage.removeItem('phi_comm_token'); } catch (e) {} }
      render();
    });
  }

  function onClick(e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.getAttribute('data-act'), kind = b.getAttribute('data-kind'), id = b.getAttribute('data-id');
    if (act === 'bans') { showBans = !showBans; if (showBans) api({ op: 'bans' }, true).then(function (j) { bans = j.bans || []; render(); }); else render(); return; }
    if (act === 'unban') { api({ op: 'ban', authorKey: b.getAttribute('data-key'), banned: false }, true).then(function () { api({ op: 'bans' }, true).then(function (j) { bans = j.bans || []; load(); }); }); return; }
    if (act === 'ban') { if (!confirm('حظر "' + b.getAttribute('data-name') + '" من المشاركة؟')) return; api({ op: 'ban', authorKey: b.getAttribute('data-key'), name: b.getAttribute('data-name') }, true).then(function () { api({ op: 'bans' }, true).then(function (j) { bans = j.bans || []; load(); }); }); return; }
    if (act === 'like') { if (!data.me) { msg = 'انضم للمجتمع أولًا لتتفاعل.'; render(); return; } api(Object.assign({ op: 'like', postId: id }, auth())).then(load); return; }
    if (act === 'report') { if (!confirm('إبلاغ الإدارة عن هذا المحتوى؟')) return; api(Object.assign({ op: 'report', kind: kind, id: id }, auth())).then(function () { msg = 'تم إرسال البلاغ. شكرًا لك.'; load(); }); return; }
    if (act === 'pin') { api({ op: 'pin', id: id, pinned: b.getAttribute('data-p') === '1' }, true).then(load); return; }
    if (act === 'clear') { api({ op: 'clear-reports', kind: kind, id: id, unhide: true }, true).then(load); return; }
    if (act === 'hide') { api({ op: 'hide', kind: kind, id: id, hidden: b.getAttribute('data-h') === '1' }, true).then(load); return; }
    if (act === 'remove') { if (!confirm('حذف نهائي؟')) return; api({ op: 'remove', kind: kind, id: id }, true).then(load); return; }
    if (act === 'own') { if (!confirm('حذف؟')) return; api(Object.assign({ op: 'delete-own', kind: kind, id: id }, auth())).then(load); return; }
  }
  function onSubmit(e) {
    var f = e.target; e.preventDefault();
    if (f.id === 'pc-join') {
      api({ op: 'join', name: f.querySelector('#pc-name').value }).then(function (j) {
        if (j.ok) { try { localStorage.setItem('phi_comm_id', j.memberId); localStorage.setItem('phi_comm_token', j.memberToken); } catch (x) {} load(); }
        else { msg = j.status === 429 ? 'محاولات كثيرة. حاول بعد قليل.' : 'اكتب اسمًا صحيحًا.'; render(); }
      });
    } else if (f.id === 'pc-announce') {
      api({ op: 'announce', body: f.querySelector('#pc-ann').value, pinned: true }, true).then(function (j) { if (j.ok) { f.querySelector('#pc-ann').value = ''; msg = ''; } else msg = 'تعذر نشر الإعلان.'; load(); });
    } else if (f.id === 'pc-post') {
      var t = f.querySelector('#pc-text');
      api(Object.assign({ op: 'post', body: t.value }, auth())).then(function (j) {
        if (j.ok) { t.value = ''; msg = ''; load(); } else { msg = j.status === 429 ? 'انتظر قليلًا قبل النشر مرة أخرى.' : j.error === 'banned' ? 'تم إيقاف المشاركة لهذا الحساب.' : 'تعذر النشر.'; render(); }
      });
    } else if (f.hasAttribute('data-comment')) {
      var inp = f.querySelector('input');
      api(Object.assign({ op: 'comment', postId: f.getAttribute('data-comment'), body: inp.value }, auth())).then(function (j) {
        if (j.ok) { msg = ''; load(); } else { msg = j.status === 429 ? 'انتظر قليلًا قبل التعليق مرة أخرى.' : 'تعذر إرسال التعليق.'; render(); }
      });
    }
  }

  function open() {
    if (root) return;
    root = el('div', 'position:fixed;inset:0;z-index:99990;background:#F5F3FF;display:flex;flex-direction:column;direction:rtl;text-align:right;color:#1E1B4B;font-family:inherit');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'المجتمع');
    root.innerHTML = '<div style="background:#1E1B4B;color:#fff;padding:14px 16px;display:flex;justify-content:space-between;align-items:center"><div style="font-weight:900;font-size:18px">💬 مجتمع φ To Media</div><button id="pc-close" aria-label="إغلاق" style="border:0;background:rgba(255,255,255,.12);color:#fff;border-radius:12px;padding:8px 14px;font-weight:800;cursor:pointer;font-family:inherit">إغلاق ✕</button></div>' +
      '<div id="pc-scroll" style="flex:1;overflow:auto;padding:16px 14px 90px"><div id="pc-body" style="max-width:640px;margin:0 auto"></div></div>';
    document.body.appendChild(root);
    root.querySelector('#pc-close').onclick = close;
    root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', esck);
    render(); load(); timer = setInterval(function () { var a = document.activeElement; if (!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.value)) load(); }, 30000);
  }
  function esck(e) { if (e.key === 'Escape') close(); }
  function close() { if (root) { root.remove(); root = null; clearInterval(timer); document.removeEventListener('keydown', esck); } }

  function mount() {
    if (document.getElementById('pc-fab')) return;
    var b = el('button', 'position:fixed;left:14px;bottom:88px;z-index:9990;border:0;border-radius:999px;padding:12px 18px;background:linear-gradient(90deg,#7C3AED,#EC4899);color:#fff;font-weight:900;font-size:14px;box-shadow:0 8px 24px rgba(124,58,237,.45);cursor:pointer;font-family:inherit', '💬 المجتمع');
    b.id = 'pc-fab'; b.setAttribute('aria-label', 'فتح المجتمع'); b.onclick = open;
    document.body.appendChild(b);
  }
  window.phiCommunity = { open: open, close: close };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
