(function () {
  'use strict';
  var BASE = '/classroom', API = 'https://ranker-classroom-api.passionpm-classroom-api.workers.dev', TEST = false;
  var TOKEN_KEY = 'rk_token', GATE_KEY = 'rk_gate';
  var MAX_FILE = 10 * 1024 * 1024, SHRINK_OVER = 500 * 1024, MAX_SIDE = 1920;
  if (window.top !== window.self) {
    try { window.top.location = window.self.location.href; } catch (e) {}
    document.documentElement.style.display = 'none';
    return;
  }
  if (window.__app && window.__app.attach) { window.__app.attach(); return; }
  var apiOrigin = new URL(API).origin;
  var realFetch = window.fetch.bind(window);

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function getGate() { try { return localStorage.getItem(GATE_KEY) || ''; } catch (e) { return ''; } }
  function setGate(t) { try { if (t) localStorage.setItem(GATE_KEY, t); else localStorage.removeItem(GATE_KEY); } catch (e) {} }
  function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {} }

  function shrink(file) {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type || '') || file.size < SHRINK_OVER || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      var cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
      return new Promise(function (resolve) {
        cv.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/jpeg', 0.82);
      });
    }).catch(function () { return file; });
  }

  window.fetch = function (input, init) {
    var raw = typeof input === 'string' ? input : (input && input.url) || String(input);
    var url, target = '';
    try { url = new URL(raw, location.href); } catch (e) { return realFetch(input, init); }
    if (url.origin === location.origin) {
      var path = url.pathname.indexOf(BASE + '/') === 0 ? url.pathname.slice(BASE.length) : url.pathname;
      if (path.indexOf('/api/') === 0) target = API + path + url.search;
    } else if (url.origin === apiOrigin && url.pathname.indexOf('/api/') === 0) target = url.href;
    if (!target) return realFetch(input, init);

    var o = {}; if (init) Object.keys(init).forEach(function (k) { o[k] = init[k]; });
    var h = new Headers(o.headers || {});
    if (getToken()) h.set('Authorization', 'Bearer ' + getToken());
    o.headers = h; o.credentials = 'omit'; o.mode = 'cors';
    var method = (o.method || 'GET').toUpperCase();
    if (method === 'PUT' && o.body && typeof o.body.size === 'number') {
      return shrink(o.body).then(function (b) {
        if (b.size > MAX_FILE) {
          alert('파일 하나는 10MB까지 붙일 수 있습니다.');
          return new Response(JSON.stringify({ error: 'too_large' }), { status: 413, headers: { 'Content-Type': 'application/json' } });
        }
        if (b !== o.body) h.set('Content-Type', 'image/jpeg');
        o.body = b;
        return realFetch(target, o);
      });
    }
    return realFetch(target, o);
  };

  function post(path, body) {
    return realFetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: getToken() ? 'Bearer ' + getToken() : '' },
      body: JSON.stringify(body || {}) });
  }
  function safeReturn(r) {
    return (typeof r === 'string' && r.indexOf(BASE + '/') === 0 && r.indexOf('://') < 0 && r.indexOf('//') !== 0) ? r : BASE + '/';
  }
  function failTo(code) { location.replace(BASE + '/login.html?err=' + code); }

  function toLogin() { location.replace(BASE + '/login.html?return=' + encodeURIComponent(location.pathname + location.search)); }
  function auth() { return { Authorization: 'Bearer ' + getToken() }; }
  function openHeaders() { var h = { 'X-Gate': getGate() }; if (getToken()) h.Authorization = 'Bearer ' + getToken(); return h; }
  function write(html) { document.open(); document.write(html); document.close(); }
  function note(text) {
    var d = document.createElement('p');
    d.style.cssText = 'margin:80px 20px;text-align:center;color:#8B95A1;font:500 15px/1.6 Pretendard,-apple-system,"Malgun Gothic",sans-serif';
    d.textContent = text;
    (document.body || document.documentElement).appendChild(d);
  }
  function gateForm(after) {
    var old = document.getElementById('gate-box'); if (old) old.remove();
    var font = document.createElement('link'); font.rel = 'stylesheet';
    font.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';
    document.head.appendChild(font);
    document.body.style.cssText = 'margin:0;background:#F4F5F7';
    var box = document.createElement('form'); box.id = 'gate-box';
    box.style.cssText = 'max-width:340px;margin:22vh auto 0;padding:28px 24px;background:#fff;border:1px solid #E3E6EB;border-radius:16px;text-align:center;font-family:"Pretendard Variable",Pretendard,-apple-system,"Malgun Gothic",sans-serif;box-sizing:border-box';
    var h = document.createElement('p'); h.textContent = '회원 전용 페이지입니다';
    h.style.cssText = 'margin:0 0 6px;font-size:17px;font-weight:700;color:#1C2430';
    var d = document.createElement('p'); d.textContent = '안내받은 입장 코드를 입력해 주세요.';
    d.style.cssText = 'margin:0 0 18px;font-size:13.5px;color:#55606E';
    var inp = document.createElement('input'); inp.type = 'password'; inp.autocomplete = 'off'; inp.maxLength = 40; inp.setAttribute('aria-label', '입장 코드');
    inp.style.cssText = 'width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #C9CFD8;border-radius:10px;font:500 16px/1.2 inherit;text-align:center';
    var btn = document.createElement('button'); btn.type = 'submit'; btn.textContent = '확인';
    btn.style.cssText = 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#1C2430;color:#fff;font:700 15px/1.2 inherit;cursor:pointer';
    var msg = document.createElement('p'); msg.setAttribute('role', 'alert');
    msg.style.cssText = 'min-height:18px;margin:12px 0 0;font-size:13px;color:#B42318';
    [h, d, inp, btn, msg].forEach(function (el) { box.appendChild(el); });
    box.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!inp.value.trim()) return;
      btn.disabled = true; msg.textContent = '';
      post('/api/gate', { code: inp.value })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (x) {
          btn.disabled = false;
          if (x.s === 200) { setGate(x.j.pass || ''); box.remove(); return after(); }
          msg.textContent = x.s === 429 ? '여러 번 틀려 잠시 막혔습니다. 10분 뒤 다시 입력해 주세요.' : '입장 코드가 맞지 않습니다.';
          inp.value = ''; inp.focus();
        })
        .catch(function () { btn.disabled = false; msg.textContent = '확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; });
    });
    document.body.appendChild(box); inp.focus();
  }
  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  function onClick(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
    if (u.origin !== location.origin || u.pathname.indexOf(BASE + '/assignments/') !== 0) return;
    ev.preventDefault();
    var name = decodeURIComponent(u.pathname.slice((BASE + '/assignments/').length));
    realFetch(API + '/api/template?name=' + encodeURIComponent(name), { headers: auth(), cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('x'); return r.blob(); })
      .then(function (b) {
        var link = document.createElement('a'), obj = URL.createObjectURL(b);
        link.href = obj; link.download = name; document.body.appendChild(link); link.click();
        setTimeout(function () { link.remove(); URL.revokeObjectURL(obj); }, 3000);
      })
      .catch(function () { alert('양식을 받지 못했습니다. 다시 로그인한 뒤 눌러 주세요.'); });
  }
  function footer() {
    if (document.title === '회원 전용' || /\/(enter|logout|kakao|privacy|pending)\.html$/.test(location.pathname) || document.getElementById('rk-foot')) return;
    var f = document.createElement('div');
    f.id = 'rk-foot';
    f.style.cssText = 'padding:18px 14px 26px;text-align:center;font:500 12px/1.5 Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;visibility:visible';
    var a = document.createElement('a');
    a.href = BASE + '/privacy.html'; a.textContent = '개인정보 처리방침';
    a.style.cssText = 'color:#8b95a5;text-decoration:underline';
    f.appendChild(a);
    document.body.appendChild(f);
  }
  function attach() {
    document.addEventListener('click', onClick, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', footer);
    else if (document.body) footer();
  }

  window.__app = {
    base: BASE, api: API, safeReturn: safeReturn, token: getToken, attach: attach,
    page: function (name) {
      if (!getToken()) return toLogin();
      realFetch(API + '/api/page?p=' + encodeURIComponent(name), { headers: auth(), cache: 'no-store' })
        .then(function (r) {
          if (r.status === 401) { setToken(''); return toLogin(); }
          if (r.status === 403) {
            return r.json().then(function (j) {
              if (j.error === 'pending') return location.replace(BASE + '/pending.html');
              if (j.error !== 'banned') return location.replace(BASE + '/');
              return realFetch(API + '/api/me', { headers: auth(), cache: 'no-store' }).then(function (m) { return m.json(); })
                .then(function (me) { location.replace(BASE + '/banned.html' + (me && me.reason ? '?reason=' + encodeURIComponent(me.reason) : '')); });
            });
          }
          if (r.status === 429) return note('화면을 너무 자주 열었습니다. 10분 뒤 다시 들어와 주세요.');
          if (!r.ok) throw new Error('x');
          return r.text().then(write);
        })
        .catch(function () { note('화면을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.'); });
    },
    open: function (name) {
      var self = this;
      realFetch(API + '/api/open?p=' + encodeURIComponent(name), { headers: openHeaders(), cache: 'no-store' })
        .then(function (r) {
          if (r.status === 403) { setGate(''); return ready(function () { gateForm(function () { self.open(name); }); }); }
          if (!r.ok) throw new Error('x');
          return r.text().then(write);
        })
        .catch(function () { ready(function () { note('화면을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.'); }); });
    },
    kakao: function () {
      var q = new URLSearchParams(location.search);
      var redirectUri = location.origin + BASE + '/kakao.html';
      if (q.get('error')) return failTo('access_denied');
      var code = q.get('code');
      if (!code) {
        var state = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
        sessionStorage.setItem('rk_kakao_state', state);
        sessionStorage.setItem('rk_kakao_return', q.get('return') || '');
        realFetch(API + '/api/auth/kakao-key', { headers: openHeaders(), cache: 'no-store' })
          .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
          .then(function (x) {
            if (x.s === 403) { setGate(''); return location.replace(BASE + '/login.html'); }
            if (!x.j.key) return failTo('server_error');
            location.replace('https://kauth.kakao.com/oauth/authorize?response_type=code'
              + '&client_id=' + encodeURIComponent(x.j.key)
              + '&redirect_uri=' + encodeURIComponent(redirectUri)
              + '&state=' + encodeURIComponent(state));
          })
          .catch(function () { failTo('server_error'); });
        return;
      }
      var saved = sessionStorage.getItem('rk_kakao_state');
      sessionStorage.removeItem('rk_kakao_state');
      if (!saved || saved !== q.get('state')) return failTo('no_code');
      post('/api/auth/kakao', { code: code, redirect_uri: redirectUri, gate: getGate() })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (x.j && x.j.error === 'gate') { setGate(''); return location.replace(BASE + '/login.html'); }
          if (!x.ok || !x.j.token) return failTo((x.j && x.j.error) || 'server_error');
          setToken(x.j.token);
          var ret = sessionStorage.getItem('rk_kakao_return'); sessionStorage.removeItem('rk_kakao_return');
          location.replace(safeReturn(ret));
        })
        .catch(function () { failTo('server_error'); });
    },
    testLogin: function () {
      var q = new URLSearchParams(location.search);
      if (!TEST) return failTo('server_error');
      post('/api/auth/test', { nick: q.get('nick') || '' })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.token) return failTo('no_code'); setToken(j.token); location.replace(safeReturn(q.get('return'))); })
        .catch(function () { failTo('server_error'); });
    },
    logout: function () {
      var done = function () { setToken(''); location.replace(BASE + '/login.html'); };
      if (!getToken()) return done();
      post('/api/auth/logout').then(done, done);
    },
    deleteMe: function () {
      return realFetch(API + '/api/me', { method: 'DELETE', headers: { Authorization: 'Bearer ' + getToken() } })
        .then(function (r) { if (r.ok) setToken(''); return r.ok; });
    }
  };

  attach();
})();
