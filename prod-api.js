// 랭커클래스 멤버십 강의실 — 운영판 연결
// 화면이 부르는 주소(/api/...)를 운영 서버로 보내고, 로그인 입장표를 함께 붙입니다.
// 이 브라우저에 남는 것은 입장표 하나뿐입니다. 과제·기록은 모두 서버에 저장됩니다.
(function () {
  'use strict';
  var BASE = '/classroom', API = 'https://ranker-classroom-api.passionpm-classroom-api.workers.dev', KAKAO_KEY = '96e091fdd1fbdad7e109135c85b3677f', TEST = false;
  var TOKEN_KEY = 'rk_token';
  var MAX_FILE = 10 * 1024 * 1024, SHRINK_OVER = 500 * 1024, MAX_SIDE = 1920;
  // 다른 사이트가 이 화면을 틀(iframe) 안에 넣어 보여 주는 것을 막습니다
  if (window.top !== window.self) {
    try { window.top.location = window.self.location.href; } catch (e) {}
    document.documentElement.style.display = 'none';
    return;
  }
  // 서버에서 받은 화면이 이 파일을 다시 부르면 연결만 다시 겁니다
  if (window.__app && window.__app.attach) { window.__app.attach(); return; }
  var apiOrigin = new URL(API).origin;
  var realFetch = window.fetch.bind(window);

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {} }

  // 큰 사진은 올리기 전에 줄입니다 (긴 쪽 1920px, JPEG)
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

  // 양식 파일은 로그인한 사람만 서버에서 받습니다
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
    if (/\/(enter|logout|kakao|privacy|pending)\.html$/.test(location.pathname) || document.getElementById('rk-foot')) return;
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
    // 화면 받기: 강의실 화면은 로그인한 사람에게만 서버가 내려줍니다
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
          if (!r.ok) throw new Error('x');
          return r.text().then(function (html) { document.open(); document.write(html); document.close(); });
        })
        .catch(function () {
          var d = document.createElement('p');
          d.style.cssText = 'margin:80px 20px;text-align:center;color:#C5CCD6;font:500 15px/1.6 Pretendard,-apple-system,"Malgun Gothic",sans-serif';
          d.textContent = '화면을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.';
          (document.body || document.documentElement).appendChild(d);
        });
    },
    // 카카오 로그인 (kakao.html 에서 부릅니다). 카카오가 준 code 는 서버가 확인합니다.
    kakao: function () {
      var q = new URLSearchParams(location.search);
      var redirectUri = location.origin + BASE + '/kakao.html';
      if (!KAKAO_KEY) return failTo('server_error');
      if (q.get('error')) return failTo('access_denied');
      var code = q.get('code');
      if (!code) {
        var state = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
        sessionStorage.setItem('rk_kakao_state', state);
        sessionStorage.setItem('rk_kakao_return', q.get('return') || '');
        location.replace('https://kauth.kakao.com/oauth/authorize?response_type=code'
          + '&client_id=' + encodeURIComponent(KAKAO_KEY)
          + '&redirect_uri=' + encodeURIComponent(redirectUri)
          + '&state=' + encodeURIComponent(state));
        return;
      }
      var saved = sessionStorage.getItem('rk_kakao_state');
      sessionStorage.removeItem('rk_kakao_state');
      if (!saved || saved !== q.get('state')) return failTo('no_code');
      post('/api/auth/kakao', { code: code, redirect_uri: redirectUri })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok || !x.j.token) return failTo((x.j && x.j.error) || 'server_error');
          setToken(x.j.token);
          var ret = sessionStorage.getItem('rk_kakao_return'); sessionStorage.removeItem('rk_kakao_return');
          location.replace(safeReturn(ret));
        })
        .catch(function () { failTo('server_error'); });
    },
    // 시험용 닉네임 입장 (노트북 안 시험판에서만 만들어집니다)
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
    // 내 기록 모두 삭제 (privacy.html 의 버튼)
    deleteMe: function () {
      return realFetch(API + '/api/me', { method: 'DELETE', headers: { Authorization: 'Bearer ' + getToken() } })
        .then(function (r) { if (r.ok) setToken(''); return r.ok; });
    }
  };

  attach();
})();
