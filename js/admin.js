/* =========================================================
   더 브릿지 — 기사 관리자
   ========================================================= */
(function () {
  'use strict';
  var B = window.Bridge, C = B.cfg;
  var $ = B.$, esc = B.esc;

  var state = { articles: [], tips: [], ads: [], adInquiries: [], meta: null, editing: null, image: '', imageCaption: '',
    editingAd: null, adImage: '',
    subs: [], reviewSubId: null, reviewPhotos: [] };

  /* ---------- helpers ---------- */
  /* crypto.subtle은 https(보안 컨텍스트)에서만 동작합니다.
     http로 접속했을 때도 관리자 로그인이 되도록 순수 JS SHA-256을 함께 둡니다(결과는 같음). */
  function sha256(text) {
    if (window.crypto && window.crypto.subtle && window.isSecureContext) {
      var enc = new TextEncoder().encode(text);
      return window.crypto.subtle.digest('SHA-256', enc).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve(sha256Fallback(text));
  }
  function sha256Fallback(str) {
    function rot(x, n) { return (x >>> n) | (x << (32 - n)); }
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = [], i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0xd800 || c >= 0xe000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else {
        i++;
        var cp = 0x10000 + ((c & 0x3ff) << 10) + (str.charCodeAt(i) & 0x3ff);
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
    }
    var len = bytes.length;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var hi = Math.floor(len / 536870912), lo = (len * 8) >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

    var w = new Array(64), t, off;
    for (off = 0; off < bytes.length; off += 64) {
      for (t = 0; t < 16; t++) {
        w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
      }
      for (t = 16; t < 64; t++) {
        var x = w[t - 15], y = w[t - 2];
        var s0 = rot(x, 7) ^ rot(x, 18) ^ (x >>> 3);
        var s1 = rot(y, 17) ^ rot(y, 19) ^ (y >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = rot(a, 2) ^ rot(a, 13) ^ rot(a, 22);
        var maj = (a & b) ^ (a & cc) ^ (b & cc);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function genId() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function byDateDesc(a, b) {
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  }

  /* 로그인 상태 저장 — 저장소를 막아 둔 브라우저(전체 쿠키 차단·사생활 보호)
     에서도 로그인이 되도록, 저장소 오류는 넘기고 이번 화면 동안만 기억합니다. */
  var memAuth = false;
  function authGet() {
    try { return sessionStorage.getItem('bridge.admin') === '1'; } catch (e) { return memAuth; }
  }
  function authSet(on) {
    memAuth = on;
    try {
      if (on) { sessionStorage.setItem('bridge.admin', '1'); localStorage.setItem('bridge.admin', '1'); }
      else { sessionStorage.removeItem('bridge.admin'); localStorage.removeItem('bridge.admin'); }
    } catch (e) {}
  }
  function switchTab(name) {
    B.$$('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
    B.$$('.tab-pane').forEach(function (p) { p.classList.toggle('on', p.id === 'pane-' + name); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  B.$$('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
  });

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    fillCategorySelect();
    fillRegionSelect();
    fillAdSlotSelect();
    fillSubSelects();
    fillAiModelList();
    B.api.meta().then(function (m) { state.meta = m || {}; }).catch(function () { state.meta = {}; });
    if (authGet()) showApp(); else showLogin();
  });

  function showLogin() {
    $('#loginView').style.display = '';
    $('#appView').style.display = 'none';
    $('#logoutBtn').style.display = 'none';
  }

  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('#loginBtn'), err = $('#loginErr'), pw = $('#pw').value;
    err.style.display = 'none';
    btn.disabled = true; btn.textContent = '확인 중…';
    Promise.resolve(state.meta).then(function () {
      if (state.meta === null) return B.api.meta().then(function (m) { state.meta = m || {}; });
    }).then(function () {
      var target = (state.meta && state.meta.pwHash) || C.adminHash;
      return sha256(pw).then(function (h) {
        if (h === target) {
          authSet(true);
          showApp();
        } else {
          err.textContent = '비밀번호가 맞지 않습니다.';
          err.style.display = 'block';
        }
      });
    }).catch(function (e2) {
      console.warn(e2);
      err.textContent = '확인 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.';
      err.style.display = 'block';
    }).then(function () {
      btn.disabled = false; btn.textContent = '들어가기';
    });
  });

  $('#logoutBtn').addEventListener('click', function () {
    authSet(false);
    location.reload();
  });

  function showApp() {
    $('#loginView').style.display = 'none';
    $('#appView').style.display = '';
    $('#logoutBtn').style.display = '';
    loadAll();
    loadTips();
    loadAds();
    loadAdInquiries();
    loadSubs();
  }

  /* ---------- data ---------- */
  function loadAll() {
    B.api.articles().then(function (list) {
      state.articles = list.sort(byDateDesc);
      if (!list.length && B.api.lastError) {
        $('#articleList').innerHTML = '<div style="text-align:center;padding:34px 10px">' +
          '<p style="color:#9C4A3F;font-size:13px;margin:0 0 14px">기사 목록을 불러오지 못했습니다. 연결이 느리거나 끊겼을 수 있습니다.</p>' +
          '<button class="icon-btn" id="retryBtn" type="button">다시 불러오기</button></div>';
        var rb = document.getElementById('retryBtn');
        if (rb) rb.addEventListener('click', function () { loadAll(); });
      } else {
        renderList();
      }
      renderStats();
    }).catch(function (err) {
      console.warn(err);
      $('#articleList').innerHTML = '<p style="color:#9C4A3F;font-size:13px">기사 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>';
    });
    B.api.meta().then(function (m) {
      state.meta = m || {};
      renderSettings();
      renderStats();
    }).catch(function () { state.meta = state.meta || {}; renderSettings(); });
  }

  function renderStats() {
    var pub = state.articles.filter(function (a) { return a.status === 'published'; }).length;
    $('#stAll').textContent = state.articles.length;
    $('#stPub').textContent = pub;
    $('#stDraft').textContent = state.articles.length - pub;
    var open = !!(state.meta && state.meta.siteOpen === true);
    var el = $('#stOpen');
    el.textContent = open ? '공개 중' : '창간 준비 중';
    el.style.color = open ? '#2f6b43' : '#8a6a3c';
  }

  function renderList() {
    var host = $('#articleList');
    if (!state.articles.length) {
      host.innerHTML = '<div style="text-align:center;padding:40px 10px;color:var(--muted);font-size:13.5px">' +
        '아직 기사가 없습니다.<br><span style="color:var(--faint);font-size:12.5px">‘새 기사 쓰기’를 눌러 첫 기사를 준비해 보세요.</span></div>';
      return;
    }
    host.innerHTML = state.articles.map(function (a) {
      var isPub = a.status === 'published';
      return '<div class="adm-item" data-id="' + esc(a.id) + '">' +
        '<div class="ai-thumb">' + (a.image ? '<img src="' + esc(a.image) + '" alt="">' : '') + '</div>' +
        '<div>' +
          '<p class="ai-title">' + esc(a.title || '(제목 없음)') + '</p>' +
          '<div class="ai-meta">' +
            '<span class="badge ' + (isPub ? 'pub">발행' : 'draft">임시저장') + '</span>' +
            '<span>' + esc(B.catLabel(a.category)) + '</span>' +
            '<span>' + esc(B.regionLabel(B.regionOf(a))) + '</span>' +
            '<span>' + esc(a.author || '') + '</span>' +
            '<span>' + esc(B.fmtDate(a.updatedAt || a.createdAt)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ai-actions">' +
          '<button class="icon-btn" data-act="edit">수정</button>' +
          (isPub ? '<button class="icon-btn" data-act="unpub">비공개</button>' : '<button class="icon-btn" data-act="pub">발행</button>') +
          '<button class="icon-btn" data-act="view">보기</button>' +
          '<button class="icon-btn del" data-act="del">삭제</button>' +
        '</div>' +
      '</div>';
    }).join('');

    B.$$('.adm-item [data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.closest('.adm-item').getAttribute('data-id');
        var act = btn.getAttribute('data-act');
        var a = state.articles.filter(function (x) { return x.id === id; })[0];
        if (!a) return;
        if (act === 'edit') openEditor(a);
        if (act === 'view') window.open('article.html?id=' + encodeURIComponent(id) + '&preview=1', '_blank');
        if (act === 'pub') setStatus(a, 'published');
        if (act === 'unpub') setStatus(a, 'draft');
        if (act === 'del') removeArticle(a);
      });
    });
  }

  function setStatus(a, status) {
    var patch = Object.assign({}, a, { status: status, updatedAt: Date.now() });
    delete patch.id; /* id 는 저장소 키로만 쓰고 데이터에는 넣지 않습니다(보안 규칙 $other 검증용) */
    if (status === 'published' && !patch.publishedAt) patch.publishedAt = Date.now();
    B.api.save(a.id, patch).then(function () {
      B.toast(status === 'published' ? '발행했습니다' : '비공개로 바꿨습니다');
      loadAll();
    }).catch(function () { B.toast('저장에 실패했습니다. 연결을 확인해 주세요.'); });
  }

  function removeArticle(a) {
    if (!window.confirm('「' + (a.title || '제목 없음') + '」 기사를 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    B.api.remove(a.id).then(function () {
      B.toast('삭제했습니다');
      if (state.editing && state.editing.id === a.id) { state.editing = null; switchTab('list'); }
      loadAll();
    }).catch(function () { B.toast('삭제에 실패했습니다.'); });
  }

  /* ---------- 기사제보 ---------- */
  var TIP_STATUS = {
    new:     { label: '새 제보', cls: 't-new' },
    checked: { label: '확인함',  cls: 't-checked' },
    article: { label: '기사화',  cls: 't-article' }
  };

  function loadTips() {
    B.api.tips().then(function (list) {
      state.tips = list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      renderTips();
      renderTipBadge();
    }).catch(function (err) {
      console.warn(err);
      $('#tipList').innerHTML = '<p style="color:#9C4A3F;font-size:13px">제보 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>';
    });
  }

  function renderTipBadge() {
    var n = state.tips.filter(function (t) { return (t.status || 'new') === 'new'; }).length;
    var b = document.getElementById('tipNewCount');
    if (!b) return;
    b.textContent = n;
    b.style.display = n ? 'inline-block' : 'none';
  }

  function tipStatus(t) { return TIP_STATUS[t.status] ? t.status : 'new'; }

  function renderTips() {
    var host = $('#tipList');
    if (!host) return;
    var filter = ($('#tipFilter') || {}).value || 'all';
    var list = state.tips.filter(function (t) { return filter === 'all' || tipStatus(t) === filter; });

    if (!state.tips.length) {
      host.innerHTML = '<div style="text-align:center;padding:36px 10px;color:var(--muted);font-size:13.5px">' +
        '아직 들어온 제보가 없습니다.<br><span style="color:var(--faint);font-size:12.5px">독자가 사이트의 ‘기사제보’로 보낸 내용이 이곳에 모입니다.</span></div>';
      return;
    }
    if (!list.length) {
      host.innerHTML = '<p style="color:var(--faint);font-size:13px;padding:24px 0">해당 상태의 제보가 없습니다.</p>';
      return;
    }

    host.innerHTML = list.map(function (t) {
      var st = tipStatus(t);
      var meta = TIP_STATUS[st];
      var contact = String(t.contact || '').trim();
      var isMail = /@/.test(contact);
      var opts = ['new', 'checked', 'article'].map(function (k) {
        return '<option value="' + k + '"' + (k === st ? ' selected' : '') + '>' + TIP_STATUS[k].label + '</option>';
      }).join('');

      return '<div class="tip-row" data-id="' + esc(t.id) + '">' +
        '<div>' +
          '<div class="tp-h">' +
            '<p class="tp-title">' + esc(t.title || '(제목 없음)') + '</p>' +
            '<span class="badge ' + meta.cls + '">' + meta.label + '</span>' +
          '</div>' +
          '<div class="tp-meta">' +
            '<span>' + esc(t.name || '익명') + '</span>' +
            (contact ? '<span>' + esc(contact) + '</span>' : '<span>연락처 없음</span>') +
            '<span>' + esc(B.fmtDateTime(t.createdAt)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="tp-acts">' +
          '<select class="select" data-act="status">' + opts + '</select>' +
          (isMail ? '<a class="icon-btn" href="mailto:' + esc(contact) + '?subject=' + encodeURIComponent('더 브릿지 제보 확인') + '">답장</a>' : '') +
          '<button class="icon-btn del" data-act="del" type="button">삭제</button>' +
        '</div>' +
        (t.message ? '<div class="tp-msg">' + esc(t.message) + '</div>' : '') +
      '</div>';
    }).join('');

    B.$$('.tip-row', host).forEach(function (row) {
      var id = row.getAttribute('data-id');
      var sel = row.querySelector('[data-act="status"]');
      if (sel) sel.addEventListener('change', function () {
        setTipStatus(id, this.value, this);
      });
      var del = row.querySelector('[data-act="del"]');
      if (del) del.addEventListener('click', function () {
        var t = state.tips.filter(function (x) { return x.id === id; })[0] || {};
        removeTip(id, t.title || '(제목 없음)');
      });
    });
  }

  function setTipStatus(id, status, sel) {
    if (!TIP_STATUS[status]) return;
    var t = state.tips.filter(function (x) { return x.id === id; })[0];
    var prev = t ? tipStatus(t) : 'new';
    if (sel) sel.disabled = true;
    B.api.tipPatch(id, { status: status }).then(function () {
      if (t) t.status = status;
      if (sel) sel.disabled = false;
      renderTipBadge();
      if (status !== 'new' && prev === 'new') renderTips();
      B.toast('제보 상태를 ‘' + TIP_STATUS[status].label + '’(으)로 바꿨습니다');
    }).catch(function () {
      if (sel) { sel.disabled = false; sel.value = prev; }
      B.toast('상태를 바꾸지 못했습니다. 연결을 확인해 주세요.');
    });
  }

  function removeTip(id, title) {
    if (!window.confirm('「' + title + '」 제보를 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    B.api.tipRemove(id).then(function () {
      state.tips = state.tips.filter(function (x) { return x.id !== id; });
      renderTips(); renderTipBadge();
      B.toast('제보를 삭제했습니다');
    }).catch(function () { B.toast('삭제에 실패했습니다.'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var f = document.getElementById('tipFilter');
    if (f) f.addEventListener('change', renderTips);
    var r = document.getElementById('tipRefresh');
    if (r) r.addEventListener('click', function () { B.toast('제보 목록을 새로 불러옵니다'); loadTips(); });
  });

  /* ---------- 광고 ---------- */
  function adSlotLabel(k) {
    if (k === 'any') return '위치 미정';
    var slots = (C.ads && C.ads.slots) || [];
    for (var i = 0; i < slots.length; i++) if (slots[i].key === k) return slots[i].label;
    return k || '-';
  }

  var INQ_STATUS = {
    new:     { label: '새 문의',   cls: 't-new' },
    checked: { label: '확인함',    cls: 't-checked' },
    done:    { label: '진행 완료', cls: 't-article' }
  };

  function loadAds() {
    B.api.ads().then(function (list) {
      state.ads = list.slice().sort(function (a, b) {
        return ((a.order || 0) - (b.order || 0)) || ((b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
      });
      renderAdList();
    }).catch(function (err) {
      console.warn(err);
      var host = $('#adList');
      if (host) host.innerHTML = '<p style="color:#9C4A3F;font-size:13px">광고 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>';
    });
  }

  function renderAdList() {
    var host = $('#adList');
    if (!host) return;
    if (!state.ads.length) {
      host.innerHTML = '<div style="text-align:center;padding:34px 10px;color:var(--muted);font-size:13.5px">' +
        '아직 등록된 광고가 없습니다.<br><span style="color:var(--faint);font-size:12.5px">위에서 첫 광고를 등록하면 사이트 지면에 바로 올라갑니다.</span></div>';
      return;
    }
    host.innerHTML = state.ads.map(function (ad) {
      var on = ad.active !== false;
      return '<div class="adm-item' + (on ? '' : ' is-off') + '" data-id="' + esc(ad.id) + '">' +
        '<div class="ai-thumb">' + (ad.image ? '<img src="' + esc(ad.image) + '" alt="">' : '') + '</div>' +
        '<div>' +
          '<p class="ai-title">' + esc(ad.title || '(제목 없음)') + '</p>' +
          '<div class="ai-meta">' +
            '<span>' + esc(adSlotLabel(ad.slot)) + '</span>' +
            '<span>' + (on ? '노출 중' : '꺼짐') + '</span>' +
            '<span>' + esc(B.fmtDate(ad.updatedAt || ad.createdAt)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ai-actions">' +
          '<button class="icon-btn" data-act="edit">수정</button>' +
          '<button class="icon-btn" data-act="toggle">' + (on ? '끄기' : '켜기') + '</button>' +
          '<button class="icon-btn del" data-act="del">삭제</button>' +
        '</div>' +
      '</div>';
    }).join('');

    B.$$('#adList .adm-item [data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.closest('.adm-item').getAttribute('data-id');
        var ad = state.ads.filter(function (x) { return x.id === id; })[0];
        if (!ad) return;
        var act = btn.getAttribute('data-act');
        if (act === 'edit') openAdEditor(ad);
        if (act === 'toggle') toggleAd(ad);
        if (act === 'del') removeAd(ad);
      });
    });
  }

  function paintAdImage(src) {
    var wrap = $('#adImgPreview'), img = $('#adImgPreviewImg');
    if (!wrap) return;
    if (src) { img.src = src; wrap.style.display = 'block'; }
    else { img.removeAttribute('src'); wrap.style.display = 'none'; }
    state.adImage = src || '';
  }

  function paintAdSwitch(on) {
    var sw = $('#adActiveSw'), lb = $('#adActiveLabel');
    if (sw) sw.checked = on;
    if (lb) lb.textContent = on ? '지면에 노출 중' : '꺼짐 (보관 중)';
  }

  function resetAdEditor() {
    state.editingAd = null;
    state.adImage = '';
    $('#adEditorTitle').textContent = '새 광고 등록';
    $('#adTitle').value = '';
    $('#adSub').value = '';
    $('#adLink').value = '';
    $('#adImgUrl').value = '';
    $('#adOrder').value = '1';
    var first = ((C.ads && C.ads.slots) || [])[0];
    if (first) $('#adSlotSel').value = first.key;
    $('#adEditStatus').style.display = 'none';
    $('#adDelBtn').style.display = 'none';
    paintAdSwitch(true);
    paintAdImage(null);
  }

  function openAdEditor(ad) {
    state.editingAd = ad;
    state.adImage = ad.image || '';
    $('#adEditorTitle').textContent = '광고 수정';
    $('#adTitle').value = ad.title || '';
    $('#adSub').value = ad.sub || '';
    $('#adLink').value = ad.link || '';
    $('#adImgUrl').value = /^https?:/.test(ad.image || '') ? ad.image : '';
    $('#adOrder').value = String(typeof ad.order === 'number' ? ad.order : 1);
    if (ad.slot) $('#adSlotSel').value = ad.slot;
    var st = $('#adEditStatus');
    st.style.display = '';
    st.className = 'badge ' + (ad.active !== false ? 'pub' : 'draft');
    st.textContent = ad.active !== false ? '노출 중' : '꺼짐';
    $('#adDelBtn').style.display = '';
    paintAdSwitch(ad.active !== false);
    paintAdImage(ad.image || '');
    switchTab('ads');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function collectAd() {
    var title = $('#adTitle').value.trim();
    if (!title) { B.toast('광고 제목을 적어 주세요'); $('#adTitle').focus(); return null; }
    var now = Date.now();
    var cur = state.editingAd || {};
    return {
      title: title,
      sub: $('#adSub').value.trim(),
      image: state.adImage || '',
      link: $('#adLink').value.trim(),
      slot: $('#adSlotSel').value,
      order: Number($('#adOrder').value) || 0,
      active: $('#adActiveSw').checked,
      createdAt: cur.createdAt || now,
      updatedAt: now
    };
  }

  function persistAd() {
    var data = collectAd();
    if (!data) return;
    var id = (state.editingAd && state.editingAd.id) || ('ad' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
    var btn = $('#adSaveBtn');
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = '저장 중…';
    B.api.adSave(id, data).then(function () {
      data.id = id;
      state.editingAd = data;
      $('#adEditorTitle').textContent = '광고 수정';
      $('#adDelBtn').style.display = '';
      var st = $('#adEditStatus');
      st.style.display = ''; st.className = 'badge ' + (data.active ? 'pub' : 'draft');
      st.textContent = data.active ? '노출 중' : '꺼짐';
      B.toast('광고를 저장했습니다. 사이트 지면에 반영됩니다');
      loadAds();
    }).catch(function (err) {
      console.warn(err);
      B.toast('광고 저장에 실패했습니다. 연결을 확인해 주세요.');
    }).then(function () {
      btn.disabled = false; btn.textContent = label;
    });
  }

  function toggleAd(ad) {
    var next = !(ad.active !== false);
    var data = Object.assign({}, ad, { active: next, updatedAt: Date.now() });
    delete data.id;
    B.api.adSave(ad.id, data).then(function () {
      ad.active = next;
      B.toast(next ? '광고를 지면에 올렸습니다' : '광고를 지면에서 뺐습니다');
      if (state.editingAd && state.editingAd.id === ad.id) openAdEditor(ad);
      loadAds();
    }).catch(function () { B.toast('변경에 실패했습니다. 연결을 확인해 주세요.'); });
  }

  function removeAd(ad) {
    if (!window.confirm('「' + (ad.title || '광고') + '」 광고를 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    B.api.adRemove(ad.id).then(function () {
      B.toast('광고를 삭제했습니다');
      if (state.editingAd && state.editingAd.id === ad.id) resetAdEditor();
      loadAds();
    }).catch(function () { B.toast('삭제에 실패했습니다.'); });
  }

  /* ---------- 광고·제휴 문의 ---------- */
  function loadAdInquiries() {
    B.api.adInquiries().then(function (list) {
      state.adInquiries = list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      renderAdInquiries();
      renderAdInqBadge();
    }).catch(function (err) {
      console.warn(err);
      var host = $('#adInqList');
      if (host) host.innerHTML = '<p style="color:#9C4A3F;font-size:13px">광고 문의를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>';
    });
  }

  function renderAdInqBadge() {
    var n = state.adInquiries.filter(function (x) { return inqStatus(x) === 'new'; }).length;
    var b = document.getElementById('adNewCount');
    if (!b) return;
    b.textContent = n;
    b.style.display = n ? 'inline-block' : 'none';
  }

  function inqStatus(x) { return INQ_STATUS[x.status] ? x.status : 'new'; }

  function renderAdInquiries() {
    var host = $('#adInqList');
    if (!host) return;
    var filter = ($('#adInqFilter') || {}).value || 'all';
    var list = state.adInquiries.filter(function (x) { return filter === 'all' || inqStatus(x) === filter; });

    if (!state.adInquiries.length) {
      host.innerHTML = '<div style="text-align:center;padding:36px 10px;color:var(--muted);font-size:13.5px">' +
        '아직 들어온 광고 문의가 없습니다.<br><span style="color:var(--faint);font-size:12.5px">사이트의 ‘광고·제휴 문의’로 들어온 내용이 이곳에 모입니다.</span></div>';
      return;
    }
    if (!list.length) {
      host.innerHTML = '<p style="color:var(--faint);font-size:13px;padding:24px 0">해당 상태의 문의가 없습니다.</p>';
      return;
    }

    host.innerHTML = list.map(function (x) {
      var st = inqStatus(x);
      var meta = INQ_STATUS[st];
      var contact = String(x.contact || '').trim();
      var isMail = /@/.test(contact);
      var opts = ['new', 'checked', 'done'].map(function (k) {
        return '<option value="' + k + '"' + (k === st ? ' selected' : '') + '>' + INQ_STATUS[k].label + '</option>';
      }).join('');

      return '<div class="tip-row" data-id="' + esc(x.id) + '">' +
        '<div>' +
          '<div class="tp-h">' +
            '<p class="tp-title">' + esc(x.name || '(이름 없음)') + ' · ' + esc(adSlotLabel(x.slot) || '위치 미정') + '</p>' +
            '<span class="badge ' + meta.cls + '">' + meta.label + '</span>' +
          '</div>' +
          '<div class="tp-meta">' +
            (contact ? '<span>' + esc(contact) + '</span>' : '<span>연락처 없음</span>') +
            '<span>' + esc(B.fmtDateTime(x.createdAt)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="tp-acts">' +
          '<select class="select" data-act="status">' + opts + '</select>' +
          (isMail ? '<a class="icon-btn" href="mailto:' + esc(contact) + '?subject=' + encodeURIComponent('더 브릿지 광고 문의 회신') + '">답장</a>' : '') +
          '<button class="icon-btn del" data-act="del" type="button">삭제</button>' +
        '</div>' +
        (x.message ? '<div class="tp-msg">' + esc(x.message) + '</div>' : '') +
      '</div>';
    }).join('');

    B.$$('.tip-row', host).forEach(function (row) {
      var id = row.getAttribute('data-id');
      var sel = row.querySelector('[data-act="status"]');
      if (sel) sel.addEventListener('change', function () { setInqStatus(id, this.value, this); });
      var del = row.querySelector('[data-act="del"]');
      if (del) del.addEventListener('click', function () {
        var x = state.adInquiries.filter(function (y) { return y.id === id; })[0] || {};
        removeInq(id, x.name || '(이름 없음)');
      });
    });
  }

  function setInqStatus(id, status, sel) {
    if (!INQ_STATUS[status]) return;
    var x = state.adInquiries.filter(function (y) { return y.id === id; })[0];
    var prev = x ? inqStatus(x) : 'new';
    if (sel) sel.disabled = true;
    B.api.adInquiryPatch(id, { status: status }).then(function () {
      if (x) x.status = status;
      if (sel) sel.disabled = false;
      renderAdInqBadge();
      if (status !== 'new' && prev === 'new') renderAdInquiries();
      B.toast('문의 상태를 ‘' + INQ_STATUS[status].label + '’(으)로 바꿨습니다');
    }).catch(function () {
      if (sel) { sel.disabled = false; sel.value = prev; }
      B.toast('상태를 바꾸지 못했습니다. 연결을 확인해 주세요.');
    });
  }

  function removeInq(id, name) {
    if (!window.confirm('「' + name + '」 광고 문의를 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    B.api.adInquiryRemove(id).then(function () {
      state.adInquiries = state.adInquiries.filter(function (x) { return x.id !== id; });
      renderAdInquiries(); renderAdInqBadge();
      B.toast('문의를 삭제했습니다');
    }).catch(function () { B.toast('삭제에 실패했습니다.'); });
  }

  /* ---------- settings ---------- */
  function renderSettings() {
    var m = state.meta || {};
    $('#siteOpenSw').checked = m.siteOpen === true;
    $('#swLabel').textContent = m.siteOpen === true ? '공개 중 (발행한 기사가 홈에 보입니다)' : '창간 준비 중 (기사 비공개)';
    var ph = m.adPlaceholder !== false;
    if ($('#adPlaceholderSw')) $('#adPlaceholderSw').checked = ph;
    if ($('#adPlaceholderLabel')) $('#adPlaceholderLabel').textContent = ph ? '안내문 표시' : '안내문 표시 안 함';
    $('#sRegNo').value = m.regNo || '';
    $('#sRegDate').value = m.regDate || '';
    $('#sAddress').value = m.address || '';
    $('#sPhone').value = m.phone || '';
    $('#sEmail').value = m.email || C.site.email;
    if ($('#sGeminiKey')) $('#sGeminiKey').value = m.geminiKey || '';
    if ($('#sAiModel')) $('#sAiModel').value = m.aiModel || ((C.ai && C.ai.defaultModel) || 'gemini-3.5-flash-lite');
  }

  /* ---------- 🤖 AI 보도자료 생성 설정 (Gemini) ---------- */
  function fillAiModelList() {
    var dl = document.getElementById('aiModelList');
    if (!dl) return;
    var list = (C.ai && C.ai.models) || [];
    dl.innerHTML = list.map(function (m) { return '<option value="' + esc(m) + '"></option>'; }).join('');
  }

  function setAiTestResult(kind, text) {
    var el = $('#aiTestResult');
    if (!el) return;
    if (!kind) { el.hidden = true; el.textContent = ''; el.className = 'ai-test-result'; return; }
    el.hidden = false;
    el.className = 'ai-test-result ' + (kind === 'ok' ? 'ok' : kind === 'wait' ? 'wait' : 'err');
    el.textContent = text;
  }

  var aiModelDefault = (C.ai && C.ai.defaultModel) || 'gemini-3.5-flash-lite';

  if ($('#sGeminiKeyToggle')) {
    $('#sGeminiKeyToggle').addEventListener('click', function () {
      var inp = $('#sGeminiKey');
      if (!inp) return;
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      this.textContent = show ? '숨기기' : '보기';
    });
  }

  if ($('#saveAiBtn')) {
    $('#saveAiBtn').addEventListener('click', function () {
      var key = ($('#sGeminiKey').value || '').trim();
      var model = ($('#sAiModel').value || '').trim() || aiModelDefault;
      if (key.length > 200) { B.toast('API 키가 너무 깁니다(200자 이하)'); return; }
      if (model.length > 60) { B.toast('모델명이 너무 깁니다(60자 이하)'); return; }
      var btn = this;
      btn.disabled = true;
      B.api.saveMeta({ geminiKey: key, aiModel: model }).then(function () {
        state.meta = Object.assign({}, state.meta || {}, { geminiKey: key, aiModel: model });
        $('#sAiModel').value = model;
        setAiTestResult(null);
        B.toast(key ? 'AI 설정을 저장했습니다' : '저장했습니다. API 키를 비워 두면 기자 화면의 AI 기능이 꺼집니다');
      }).catch(function () {
        B.toast('저장에 실패했습니다. 연결을 확인해 주세요.');
      }).then(function () { btn.disabled = false; });
    });
  }

  if ($('#aiTestBtn')) {
    $('#aiTestBtn').addEventListener('click', function () {
      if (!window.BridgeAI) { B.toast('AI 모듈을 불러오지 못했습니다. 페이지를 새로고침해 주세요'); return; }
      var key = ($('#sGeminiKey').value || '').trim();
      var model = ($('#sAiModel').value || '').trim() || aiModelDefault;
      if (!key) { setAiTestResult('err', 'API 키를 먼저 입력해 주세요'); B.toast('API 키를 먼저 입력해 주세요'); return; }
      var btn = this, label = btn.textContent;
      btn.disabled = true; btn.textContent = '확인 중…';
      setAiTestResult('wait', '연결을 확인하는 중…');
      window.BridgeAI.testConnection(key, model).then(function (res) {
        setAiTestResult('ok', '✅ 연결 성공 — ' + model + ' 모델이 응답했습니다' + (res && res.title ? ' (“' + res.title + '”)' : ''));
        B.toast('Gemini 연결에 성공했습니다');
      }).catch(function (err) {
        console.warn('[bridge] AI test failed', err);
        var msg;
        if (err && err.kind === 'http' && err.status === 404) msg = '연결 실패 — 모델명 ‘' + model + '’을 찾지 못했습니다 (404)'; 
        else if (err && err.kind === 'http' && (err.status === 400 || err.status === 401 || err.status === 403)) msg = '연결 실패 — API 키·키 제한·API 사용 설정을 확인해 주세요 (' + err.status + ')';
        else if (err && err.kind === 'http' && err.status === 429) msg = '연결 실패 — 지금 사용량 한도를 넘었습니다 (429). 잠시 뒤 다시 시도해 주세요';
        else msg = '연결 실패 — ' + (window.BridgeAI.friendlyError(err) || '다시 시도해 주세요');
        setAiTestResult('err', msg);
        B.toast('연결 테스트에 실패했습니다');
      }).then(function () { btn.disabled = false; btn.textContent = label; });
    });
  }

  $('#siteOpenSw').addEventListener('change', function () {
    var on = this.checked;
    B.api.saveMeta({ siteOpen: on }).then(function () {
      state.meta = Object.assign({}, state.meta || {}, { siteOpen: on });
      renderSettings(); renderStats();
      B.toast(on ? '사이트를 공개했습니다' : '창간 준비 화면으로 돌렸습니다');
    }).catch(function () {
      this.checked = !on;
      B.toast('변경에 실패했습니다.');
    }.bind(this));
  });

  $('#adPlaceholderSw').addEventListener('change', function () {
    var on = this.checked, self = this;
    B.api.saveMeta({ adPlaceholder: on }).then(function () {
      state.meta = Object.assign({}, state.meta || {}, { adPlaceholder: on });
      $('#adPlaceholderLabel').textContent = on ? '안내문 표시' : '안내문 표시 안 함';
      B.toast(on ? '빈 광고 자리에 안내문을 보여 줍니다' : '빈 광고 자리는 비워 둡니다');
    }).catch(function () {
      self.checked = !on;
      B.toast('변경에 실패했습니다.');
    });
  });

  $('#saveInfoBtn').addEventListener('click', function () {
    var patch = {
      regNo: $('#sRegNo').value.trim(),
      regDate: $('#sRegDate').value.trim(),
      address: $('#sAddress').value.trim(),
      phone: $('#sPhone').value.trim(),
      email: $('#sEmail').value.trim()
    };
    B.api.saveMeta(patch).then(function () {
      state.meta = Object.assign({}, state.meta || {}, patch);
      B.toast('표기 정보를 저장했습니다');
    }).catch(function () { B.toast('저장에 실패했습니다.'); });
  });

  $('#savePwBtn').addEventListener('click', function () {
    var a = $('#npw').value, b = $('#npw2').value;
    if (a.length < 4) { B.toast('비밀번호는 4자 이상으로 해 주세요'); return; }
    if (a !== b) { B.toast('두 번 입력한 비밀번호가 다릅니다'); return; }
    sha256(a).then(function (h) {
      return B.api.saveMeta({ pwHash: h });
    }).then(function () {
      state.meta = Object.assign({}, state.meta || {}, { pwHash: 'x' });
      $('#npw').value = ''; $('#npw2').value = '';
      B.toast('비밀번호를 바꿨습니다. 꼭 따로 적어 두세요');
    }).catch(function () { B.toast('변경에 실패했습니다.'); });
  });

  $('#exportBtn').addEventListener('click', function () {
    B.api.articles().then(function (list) {
      var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), articles: list }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'thebridge-articles-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    });
  });

  /* ---------- editor ---------- */
  function fillCategorySelect() {
    $('#fCat').innerHTML = C.categories.filter(function (c) { return c.key !== 'all'; })
      .map(function (c) { return '<option value="' + c.key + '">' + c.label + '</option>'; }).join('');
  }

  function fillRegionSelect() {
    var host = $('#fRegion');
    if (!host) return;
    host.innerHTML = (C.regions || []).filter(function (r) { return r.key !== 'all'; })
      .map(function (r) {
        return '<option value="' + esc(r.key) + '"' + (r.key === C.defaultRegion ? ' selected' : '') + '>' + esc(r.label) + '</option>';
      }).join('');
  }

  function fillAdSlotSelect() {
    var host = $('#adSlotSel');
    if (!host) return;
    host.innerHTML = ((C.ads && C.ads.slots) || [])
      .map(function (s) { return '<option value="' + esc(s.key) + '">' + esc(s.label) + '</option>'; }).join('');
  }

  function resetEditor() {
    state.editing = null;
    state.image = '';
    $('#editorTitle').textContent = '새 기사 쓰기';
    $('#fTitle').value = '';
    $('#fSub').value = '';
    $('#fCat').value = 'local';
    if ($('#fRegion')) $('#fRegion').value = C.defaultRegion || 'gwangju';
    $('#fAuthor').value = '길성은';
    $('#fBody').value = '';
    $('#fImgUrl').value = '';
    $('#fImgCap').value = '';
    $('#fAudioF').value = '';
    $('#fAudioM').value = '';
    paintAudioState();
    $('#editStatus').style.display = 'none';
    $('#delBtn').style.display = 'none';
    paintImage(null);
  }

  function openEditor(a) {
    state.editing = a;
    state.image = a.image || '';
    $('#editorTitle').textContent = '기사 수정';
    $('#fTitle').value = a.title || '';
    $('#fSub').value = a.subtitle || '';
    $('#fCat').value = a.category || 'local';
    if ($('#fRegion')) $('#fRegion').value = a.region || C.defaultRegion || 'gwangju';
    $('#fAuthor').value = a.author || '길성은';
    $('#fBody').value = a.body || '';
    $('#fImgUrl').value = /^https?:/.test(a.image || '') ? a.image : '';
    $('#fImgCap').value = a.imageCaption || '';
    $('#fAudioF').value = a.audioFemaleUrl || '';
    $('#fAudioM').value = a.audioMaleUrl || '';
    paintAudioState();
    var st = $('#editStatus');
    st.style.display = '';
    st.className = 'badge ' + (a.status === 'published' ? 'pub' : 'draft');
    st.textContent = a.status === 'published' ? '발행됨' : '임시저장';
    $('#delBtn').style.display = '';
    paintImage(a.image || '');
    switchTab('edit');
  }

  $('#newBtn').addEventListener('click', function () { resetEditor(); switchTab('edit'); });

  /* ---------- 형광펜 강조 (==문장==) ---------- */
  function toggleHighlight(ta) {
    if (!ta) return;
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e);

    /* 감싸진 부분까지 통째로 골랐을 때 → 해제 */
    if (sel.length > 4 && sel.slice(0, 2) === '==' && sel.slice(-2) === '==') {
      var inner = sel.slice(2, -2);
      ta.value = v.slice(0, s) + inner + v.slice(e);
      ta.focus(); ta.setSelectionRange(s, s + inner.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      B.toast('형광펜을 지웠습니다');
      return;
    }
    /* 선택한 문장 바깥에 이미 ==가 있을 때 → 해제 */
    if (sel && v.slice(s - 2, s) === '==' && v.slice(e, e + 2) === '==') {
      ta.value = v.slice(0, s - 2) + sel + v.slice(e + 2);
      ta.focus(); ta.setSelectionRange(s - 2, s - 2 + sel.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      B.toast('형광펜을 지웠습니다');
      return;
    }
    if (!sel) {
      var ins = '강조할 문장';
      ta.value = v.slice(0, s) + '==' + ins + '==' + v.slice(e);
      ta.focus(); ta.setSelectionRange(s + 2, s + 2 + ins.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      B.toast('강조할 문장을 고쳐 쓰세요');
      return;
    }
    sel = sel.replace(/==/g, '');
    /* 여러 줄을 골랐으면 줄마다 따로 감싸서, 문단을 넘어도 형광펜이 그어진 채로 보이게 합니다 */
    var wrapped = sel.split('\n').map(function (line) {
      return line.trim() ? '==' + line + '==' : line;
    }).join('\n');
    ta.value = v.slice(0, s) + wrapped + v.slice(e);
    ta.focus(); ta.setSelectionRange(s + 2, s + wrapped.length - 2);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    B.toast('형광펜을 그었습니다');
  }
  var hlBtn = $('#hlBtn');
  if (hlBtn) hlBtn.addEventListener('click', function () { toggleHighlight($('#fBody')); });

  /* ---------- AI 음성 연결 상태 ---------- */
  function paintAudioState() {
    var box = $('#aiAudioState');
    if (!box) return;
    var f = ($('#fAudioF').value || '').trim();
    var m = ($('#fAudioM').value || '').trim();
    var parts = [];
    if (f) parts.push('여성');
    if (m) parts.push('남성');
    box.className = 'aa-state' + (parts.length ? ' on' : '');
    box.textContent = parts.length
      ? 'AI 음성 연결됨 · ' + parts.join(' · ') + (parts.length === 2 ? ' (독자가 목소리를 골라 들을 수 있습니다)' : ' (한 목소리만 연결됨)')
      : 'AI 음성 연결 안 됨 — 지금은 기기 내장 음성으로 읽습니다';
  }
  ['#fAudioF', '#fAudioM'].forEach(function (sel) {
    var n = $(sel);
    if (n) n.addEventListener('input', paintAudioState);
  });

  function paintImage(src) {
    var wrap = $('#imgPreview'), img = $('#imgPreviewImg');
    if (src) { img.src = src; wrap.style.display = 'block'; }
    else { img.removeAttribute('src'); wrap.style.display = 'none'; }
    state.image = src || '';
  }

  $('#imgDrop').addEventListener('click', function () { $('#imgFile').click(); });
  $('#imgDrop').addEventListener('dragover', function (e) { e.preventDefault(); this.classList.add('over'); });
  $('#imgDrop').addEventListener('dragleave', function () { this.classList.remove('over'); });
  $('#imgDrop').addEventListener('drop', function (e) {
    e.preventDefault(); this.classList.remove('over');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });
  $('#imgFile').addEventListener('change', function () {
    if (this.files && this.files[0]) handleFile(this.files[0]);
    this.value = '';
  });
  $('#imgRemove').addEventListener('click', function () { $('#fImgUrl').value = ''; paintImage(null); });
  $('#fImgUrl').addEventListener('change', function () {
    var v = this.value.trim();
    if (v) paintImage(v);
  });

  function handleFile(file) {
    if (!/^image\//.test(file.type)) { B.toast('사진 파일만 올릴 수 있습니다'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxW = 1280, maxH = 1600;
        var w = img.width, h = img.height;
        var r = Math.min(1, maxW / w, maxH / h);
        var cw = Math.round(w * r), ch = Math.round(h * r);
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        var out = cv.toDataURL('image/jpeg', 0.82);
        paintImage(out);
        B.toast('사진을 올렸습니다');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- 광고 화면 연결 ---------- */
  $('#adImgDrop').addEventListener('click', function () { $('#adImgFile').click(); });
  $('#adImgDrop').addEventListener('dragover', function (e) { e.preventDefault(); this.classList.add('over'); });
  $('#adImgDrop').addEventListener('dragleave', function () { this.classList.remove('over'); });
  $('#adImgDrop').addEventListener('drop', function (e) {
    e.preventDefault(); this.classList.remove('over');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleAdFile(e.dataTransfer.files[0]);
  });
  $('#adImgFile').addEventListener('change', function () {
    if (this.files && this.files[0]) handleAdFile(this.files[0]);
    this.value = '';
  });
  $('#adImgUrl').addEventListener('change', function () {
    var v = this.value.trim();
    if (v) paintAdImage(v);
  });
  $('#adImgRemove').addEventListener('click', function () { $('#adImgUrl').value = ''; paintAdImage(null); });
  $('#adActiveSw').addEventListener('change', function () { paintAdSwitch(this.checked); });
  $('#adSaveBtn').addEventListener('click', persistAd);
  $('#adNewBtn').addEventListener('click', resetAdEditor);
  $('#adDelBtn').addEventListener('click', function () {
    if (state.editingAd && state.editingAd.id) removeAd(state.editingAd);
  });
  $('#adRefresh').addEventListener('click', function () { B.toast('광고 목록을 새로 불러옵니다'); loadAds(); });
  $('#adInqRefresh').addEventListener('click', function () { B.toast('광고 문의를 새로 불러옵니다'); loadAdInquiries(); });
  $('#adInqFilter').addEventListener('change', renderAdInquiries);

  function handleAdFile(file) {
    if (!/^image\//.test(file.type)) { B.toast('사진 파일만 올릴 수 있습니다'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxW = 1280, maxH = 1000;
        var w = img.width, h = img.height;
        var r = Math.min(1, maxW / w, maxH / h);
        var cw = Math.round(w * r), ch = Math.round(h * r);
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        paintAdImage(cv.toDataURL('image/jpeg', 0.82));
        B.toast('광고 사진을 올렸습니다');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function collect(status) {
    var title = $('#fTitle').value.trim();
    if (!title) { B.toast('제목을 입력해 주세요'); $('#fTitle').focus(); return null; }
    var now = Date.now();
    var cur = state.editing || {};
    var data = {
      title: title,
      subtitle: $('#fSub').value.trim(),
      category: $('#fCat').value,
      region: ($('#fRegion') || {}).value || C.defaultRegion || 'gwangju',
      author: $('#fAuthor').value.trim() || '길성은',
      body: $('#fBody').value,
      image: state.image || '',
      imageCaption: $('#fImgCap').value.trim(),
      audioFemaleUrl: ($('#fAudioF').value || '').trim(),
      audioMaleUrl: ($('#fAudioM').value || '').trim(),
      images: Array.isArray(cur.images) ? cur.images : [],
      sourceSubmissionId: cur.sourceSubmissionId || '',
      status: status,
      createdAt: cur.createdAt || now,
      updatedAt: now
    };
    if (status === 'published') data.publishedAt = cur.publishedAt || now;
    else data.publishedAt = cur.publishedAt || 0;
    return data;
  }

  function persist(status) {
    var data = collect(status);
    if (!data) return;
    var id = (state.editing && state.editing.id) || genId();
    var btn = status === 'published' ? $('#publishBtn') : $('#saveDraftBtn');
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = '저장 중…';

    B.api.save(id, data).then(function () {
      data.id = id;
      state.editing = data;
      $('#editorTitle').textContent = '기사 수정';
      $('#delBtn').style.display = '';
      var st = $('#editStatus');
      st.style.display = ''; st.className = 'badge ' + (status === 'published' ? 'pub' : 'draft');
      st.textContent = status === 'published' ? '발행됨' : '임시저장';
      B.toast(status === 'published' ? '발행했습니다' : '임시저장했습니다');
      B.api.articles().then(function (list) {
        state.articles = list.sort(byDateDesc);
        renderList(); renderStats();
      });
    }).catch(function (err) {
      console.warn(err);
      B.toast('저장에 실패했습니다. 연결을 확인해 주세요.');
    }).then(function () {
      btn.disabled = false; btn.textContent = label;
    });
  }

  $('#saveDraftBtn').addEventListener('click', function () { persist('draft'); });
  $('#publishBtn').addEventListener('click', function () {
    if (!(state.meta && state.meta.siteOpen === true)) {
      if (!window.confirm('지금은 사이트가 ‘창간 준비 중’ 상태입니다.\n기사를 발행하면 목록에는 발행으로 표시되지만, 사이트 공개를 켜기 전까지는 홈에 나타나지 않습니다.\n\n그래도 발행할까요?')) return;
    }
    persist('published');
  });
  $('#delBtn').addEventListener('click', function () {
    if (state.editing && state.editing.id) {
      var a = state.articles.filter(function (x) { return x.id === state.editing.id; })[0] || state.editing;
      removeArticle(a);
    }
  });
  $('#previewBtn').addEventListener('click', function () {
    if (!state.editing || !state.editing.id) { B.toast('먼저 저장하면 미리보기를 볼 수 있어요'); return; }
    window.open('article.html?id=' + encodeURIComponent(state.editing.id) + '&preview=1', '_blank');
  });

  /* ---------- 기자단 송고 대기함 (/submissions) ---------- */
  var SUB_STATUS = {
    pending:            { label: '승인 대기', cls: 's-pending' },
    revision_requested: { label: '수정 요청', cls: 's-revision' },
    approved:           { label: '승인됨',   cls: 's-published' },
    published:          { label: '발행 완료', cls: 's-published' }
  };

  function subStatus(s) { return SUB_STATUS[s && s.status] ? s.status : 'pending'; }
  function subLocked(s) { var st = subStatus(s); return st === 'published' || st === 'approved'; }
  function subPhotoSrc(p) { return typeof p === 'string' ? p : (p && p.src) || ''; }
  function subPhotoCap(p) { return typeof p === 'string' ? '' : (p && p.caption) || ''; }
  function subPhotosOf(s) {
    var arr = Array.isArray(s && s.images) ? s.images.slice() : [];
    if (!arr.length && s && s.image) arr.push({ src: s.image, caption: s.imageCaption || '' });
    return arr.map(function (p) { return { src: subPhotoSrc(p), caption: subPhotoCap(p) }; })
      .filter(function (p) { return !!p.src; });
  }
  function subTime(s) { return (s && (s.updatedAt || s.submittedAt || s.createdAt)) || 0; }
  function bySubRecent(a, b) { return subTime(b) - subTime(a); }
  function withoutId(o) { var c = Object.assign({}, o); delete c.id; return c; }

  function fillSubSelects() {
    var cat = $('#srCat');
    if (cat) cat.innerHTML = (C.categories || []).filter(function (c) { return c.key !== 'all'; })
      .map(function (c) { return '<option value="' + esc(c.key) + '">' + esc(c.label) + '</option>'; }).join('');
    var reg = $('#srRegion');
    if (reg) reg.innerHTML = (C.regions || []).filter(function (r) { return r.key !== 'all'; })
      .map(function (r) { return '<option value="' + esc(r.key) + '">' + esc(r.label) + '</option>'; }).join('');
  }

  function loadSubs() {
    if (!$('#subList')) return;
    B.api.submissions().then(function (list) {
      state.subs = list.slice().sort(bySubRecent);
      if (!list.length && B.api.lastError) {
        $('#subList').innerHTML = '<div style="text-align:center;padding:34px 10px">' +
          '<p style="color:#9C4A3F;font-size:13px;margin:0 0 14px">송고 목록을 불러오지 못했습니다. 연결이 느리거나 끊겼을 수 있습니다.</p>' +
          '<button class="icon-btn" id="subRetry" type="button">다시 불러오기</button></div>';
        if ($('#subReqList')) $('#subReqList').innerHTML = '<p style="color:var(--faint);font-size:13px;padding:14px 0">불러오지 못했습니다.</p>';
        var rb = document.getElementById('subRetry');
        if (rb) rb.addEventListener('click', loadSubs);
      } else {
        renderSubs();
        renderSubReqs();
      }
      renderSubBadge();
      if (state.reviewSubId && !state.subs.some(function (s) { return s.id === state.reviewSubId; })) closeSubReview();
    });
  }

  function renderSubBadge() {
    var n = state.subs.filter(function (s) { return subStatus(s) === 'pending' || s.editRequestPending === true; }).length;
    var b = document.getElementById('subNewCount');
    if (!b) return;
    b.textContent = n;
    b.style.display = n ? 'inline-block' : 'none';
  }

  function renderSubReqs() {
    var host = $('#subReqList');
    if (!host) return;
    var list = state.subs.filter(function (s) { return s.editRequestPending === true; })
      .sort(function (a, b) { return (b.editRequestAt || 0) - (a.editRequestAt || 0); });
    if (!list.length) {
      host.innerHTML = '<div style="text-align:center;padding:26px 10px;color:var(--muted);font-size:13px">지금은 처리할 수정 요청이 없습니다.</div>';
      return;
    }
    host.innerHTML = list.map(function (s) {
      return '<div class="sub-req-row" data-id="' + esc(s.id) + '">' +
        '<div class="rq-head">' +
          '<p class="tp-title" style="margin:0">' + esc(s.title || '(제목 없음)') + '</p>' +
          '<span class="badge s-editreq">수정 요청</span>' +
        '</div>' +
        '<div class="tp-meta" style="display:flex;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--faint)">' +
          '<span>' + esc(s.author || '') + '</span>' +
          (s.contact ? '<span>' + esc(s.contact) + '</span>' : '') +
          '<span>요청 ' + esc(B.fmtDateTime(s.editRequestAt)) + '</span>' +
        '</div>' +
        '<div class="rq-note">' + esc(s.editRequestNote || '(내용 없음)') + '</div>' +
        '<div class="rq-acts">' +
          (s.publishedArticleId ? '<button class="icon-btn" data-rq="view" type="button">기사 보기</button>' : '') +
          (s.publishedArticleId ? '<button class="icon-btn" data-rq="edit" type="button">기사 수정</button>' : '') +
          '<input class="input" data-rq="reply" maxlength="200" placeholder="기자에게 남길 처리 메모 (선택)">' +
          '<button class="icon-btn" data-rq="done" type="button">처리 완료</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderSubs() {
    var host = $('#subList');
    if (!host) return;
    var f = ($('#subFilter') || {}).value || 'all';
    var pend = state.subs.filter(function (s) { return subStatus(s) === 'pending'; }).length;
    var rev = state.subs.filter(function (s) { return subStatus(s) === 'revision_requested'; }).length;
    var pubd = state.subs.filter(function (s) { return subLocked(s); }).length;
    var er = state.subs.filter(function (s) { return s.editRequestPending === true; }).length;
    if ($('#subCounts')) {
      $('#subCounts').innerHTML = '전체 <b>' + state.subs.length + '</b> · 승인 대기 <b>' + pend + '</b> · 수정 요청 <b>' + rev +
        '</b> · 발행 완료 <b>' + pubd + '</b> · 기사 수정 요청 <b>' + er + '</b>';
    }

    if (!state.subs.length) {
      host.innerHTML = '<div style="text-align:center;padding:40px 10px;color:var(--muted);font-size:13.5px">' +
        '아직 들어온 송고 글이 없습니다.<br><span style="color:var(--faint);font-size:12.5px">기자단이 reporter.html에서 글과 사진을 보내면 이곳에 모입니다.</span></div>';
      return;
    }

    var list = state.subs.filter(function (s) {
      var st = subStatus(s);
      if (f === 'pending') return st === 'pending';
      if (f === 'revision_requested') return st === 'revision_requested';
      if (f === 'published') return st === 'published' || st === 'approved';
      return true;
    });
    if (!list.length) {
      host.innerHTML = '<p style="color:var(--faint);font-size:13px;padding:24px 0">해당 상태의 송고 글이 없습니다.</p>';
      return;
    }

    host.innerHTML = list.map(function (s) {
      var st = subStatus(s), meta = SUB_STATUS[st];
      var photos = subPhotosOf(s);
      var thumb = photos.length
        ? '<div class="ai-thumb"><img src="' + esc(photos[0].src) + '" alt=""></div>'
        : '<div class="ai-thumb"></div>';
      var open = st === 'pending' || st === 'revision_requested';
      return '<div class="adm-item" data-id="' + esc(s.id) + '">' + thumb +
        '<div>' +
          '<p class="ai-title">' + esc(s.title || '(제목 없음)') + '</p>' +
          '<div class="ai-meta">' +
            '<span class="badge ' + meta.cls + '">' + meta.label + '</span>' +
            (s.editRequestPending === true ? '<span class="badge s-editreq">기사 수정 요청</span>' : '') +
            '<span>' + esc(B.catLabel(s.category)) + '</span>' +
            '<span>' + esc(B.regionLabel(s.region || C.defaultRegion)) + '</span>' +
            '<span>' + esc(s.author || '') + '</span>' +
            '<span>' + esc(B.fmtDateTime(subTime(s))) + '</span>' +
            '<span>사진 ' + photos.length + '장</span>' +
          '</div>' +
        '</div>' +
        '<div class="ai-actions">' +
          (open ? '<button class="icon-btn" data-sact="review" type="button">확인·수정</button>' : '') +
          (open ? '<button class="icon-btn" data-sact="approve" type="button">승인·발행</button>' : '') +
          (open ? '<button class="icon-btn" data-sact="revise" type="button">수정 요청</button>' : '') +
          (s.publishedArticleId ? '<button class="icon-btn" data-sact="view" type="button">기사 보기</button>' : '') +
          (open ? '<button class="icon-btn del" data-sact="del" type="button">삭제</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function findSub(id) {
    for (var i = 0; i < state.subs.length; i++) if (state.subs[i].id === id) return state.subs[i];
    return null;
  }

  function renderReviewPhotos() {
    var host = $('#srPhotos');
    if (!host) return;
    if (!state.reviewPhotos.length) {
      host.innerHTML = '<p style="font-size:12.5px;color:var(--faint);margin:0">첨부된 사진이 없습니다.</p>';
      return;
    }
    host.innerHTML = state.reviewPhotos.map(function (p, i) {
      return '<figure class="sub-photo"><img src="' + esc(p.src) + '" alt="사진 ' + (i + 1) + '">' +
        '<figcaption>' + (i === 0 ? '<b>대표</b> · ' : '') + esc(p.caption || '설명 없음') + '</figcaption></figure>';
    }).join('');
  }

  function openSubReview(id, focusNote) {
    var s = findSub(id);
    if (!s) return;
    if (subLocked(s)) { B.toast('승인·발행된 글은 기사 관리에서 직접 수정합니다'); return; }
    var st = subStatus(s);
    state.reviewSubId = id;
    state.reviewPhotos = subPhotosOf(s);
    $('#srTitle').value = s.title || '';
    $('#srSub').value = s.subtitle || '';
    $('#srCat').value = s.category || 'local';
    $('#srRegion').value = s.region || C.defaultRegion || 'gwangju';
    $('#srAuthor').value = s.author || '';
    $('#srBody').value = s.body || '';
    $('#srNote').value = (st === 'revision_requested' ? (s.deskNote || '') : '');
    $('#srContact').textContent = s.contact ? s.contact : '연락처 없음';
    var memoField = $('#srMemoField'), memoEl = $('#srRawMemo');
    if (memoField && memoEl) {
      var raw = String(s.rawMemo || '').trim();
      if (raw) { memoField.style.display = ''; memoEl.textContent = raw; }
      else { memoField.style.display = 'none'; memoEl.textContent = ''; }
    }
    var b = $('#srStatus');
    b.style.display = ''; b.className = 'badge ' + SUB_STATUS[st].cls; b.textContent = SUB_STATUS[st].label;
    var pv = $('#srPreview'); if (pv) pv.hidden = true;
    renderReviewPhotos();
    $('#subReview').style.display = '';
    switchTab('subs');
    $('#subReview').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusNote) { setTimeout(function () { var n = $('#srNote'); if (n) n.focus(); }, 120); }
  }

  function closeSubReview() {
    state.reviewSubId = null;
    state.reviewPhotos = [];
    var box = $('#subReview'); if (box) box.style.display = 'none';
  }

  function collectReview() {
    var title = $('#srTitle').value.trim();
    if (!title) { B.toast('제목을 적어 주세요'); $('#srTitle').focus(); return null; }
    return {
      title: title,
      subtitle: $('#srSub').value.trim(),
      category: $('#srCat').value || 'local',
      region: $('#srRegion').value || C.defaultRegion || 'gwangju',
      author: $('#srAuthor').value.trim(),
      body: $('#srBody').value,
      images: state.reviewPhotos.map(function (p) { return { src: p.src, caption: p.caption || '' }; })
    };
  }

  function saveReviewEdits(showToast) {
    var s = findSub(state.reviewSubId);
    if (!s) return Promise.resolve(null);
    var fields = collectReview();
    if (!fields) return Promise.reject(new Error('invalid'));
    var now = Date.now();
    var obj = withoutId(Object.assign({}, s, fields, { updatedAt: now }));
    return B.api.submissionSave(s.id, obj).then(function () {
      Object.assign(s, fields, { updatedAt: now });
      if (showToast) B.toast('송고 글의 수정 내용을 저장했습니다');
      renderSubs();
      return s;
    }).catch(function (err) {
      console.warn(err);
      B.toast('저장에 실패했습니다. 연결을 확인해 주세요.');
      throw err;
    });
  }

  function approveSub(id) {
    var s = findSub(id);
    if (!s) return;
    if (subLocked(s)) { B.toast('이미 승인·발행된 글입니다'); return; }
    var fields;
    if (state.reviewSubId === id) {
      fields = collectReview();
      if (!fields) return;
    } else {
      fields = {
        title: s.title || '', subtitle: s.subtitle || '', category: s.category || 'local',
        region: s.region || C.defaultRegion || 'gwangju', author: s.author || '', body: s.body || '',
        images: subPhotosOf(s)
      };
    }
    if (!fields.title) { B.toast('제목이 비어 있어 발행할 수 없습니다'); return; }
    if (String(fields.body || '').trim().length < 10) { B.toast('본문이 너무 짧아 발행할 수 없습니다'); return; }

    var msg = '「' + fields.title + '」 글을 승인·발행할까요?\n기사 목록에 ‘발행’ 상태로 저장됩니다.';
    if (!(state.meta && state.meta.siteOpen === true)) {
      msg += '\n\n지금은 ‘창간 준비 중’이라 홈에는 보이지 않습니다. 사이트 공개 설정은 바꾸지 않습니다.';
    }
    if (!window.confirm(msg)) return;

    var now = Date.now();
    var articleId = genId();
    var photos = fields.images || [];
    var article = {
      title: fields.title,
      subtitle: fields.subtitle || '',
      category: fields.category || 'local',
      region: fields.region || C.defaultRegion || 'gwangju',
      author: fields.author || '더 브릿지',
      body: fields.body || '',
      image: photos.length ? photos[0].src : '',
      imageCaption: photos.length ? (photos[0].caption || '') : '',
      images: photos.slice(1).map(function (p) { return { src: p.src, caption: p.caption || '' }; }),
      audioFemaleUrl: '',
      audioMaleUrl: '',
      status: 'published',
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
      sourceSubmissionId: s.id
    };
    var history = Array.isArray(s.history) ? s.history.slice(-19) : [];
    history.push({ at: now, action: 'published', note: '' });
    var subObj = withoutId(Object.assign({}, s, fields, {
      status: 'published',
      publishedArticleId: articleId,
      lockedAt: now,
      lockedBy: 'desk',
      deskNote: '',
      editRequestPending: false,
      history: history,
      updatedAt: now
    }));

    B.api.save(articleId, article).then(function () {
      return B.api.submissionSave(s.id, subObj);
    }).then(function () {
      B.toast('승인·발행했습니다. 기사 관리에서 확인할 수 있습니다');
      closeSubReview();
      loadSubs();
      loadAll();
    }).catch(function (err) {
      console.warn(err);
      B.toast('승인·발행에 실패했습니다. 연결을 확인해 주세요.');
      loadSubs();
      loadAll();
    });
  }

  function requestRevision() {
    var s = findSub(state.reviewSubId);
    if (!s) return;
    if (subLocked(s)) { B.toast('이미 발행된 글입니다. 기사 관리에서 직접 수정해 주세요'); return; }
    var note = ($('#srNote').value || '').trim();
    if (note.length < 2) { B.toast('수정 요청 내용을 데스크 메모에 적어 주세요'); $('#srNote').focus(); return; }
    var fields = collectReview();
    if (!fields) return;
    var now = Date.now();
    var history = Array.isArray(s.history) ? s.history.slice(-19) : [];
    history.push({ at: now, action: 'revision_requested', note: note });
    var obj = withoutId(Object.assign({}, s, fields, {
      status: 'revision_requested',
      deskNote: note,
      deskNoteAt: now,
      history: history,
      updatedAt: now
    }));
    B.api.submissionSave(s.id, obj).then(function () {
      B.toast('기자에게 수정 요청을 보냈습니다');
      closeSubReview();
      loadSubs();
    }).catch(function (err) {
      console.warn(err);
      B.toast('저장에 실패했습니다. 연결을 확인해 주세요.');
    });
  }

  function removeSub(id) {
    var s = findSub(id);
    if (!s) return;
    if (subLocked(s)) { B.toast('승인·발행된 송고 기록은 잠겨 삭제할 수 없습니다. 기사는 기사 관리에서 삭제할 수 있습니다'); return; }
    if (!window.confirm('「' + (s.title || '제목 없음') + '」 송고 글을 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    B.api.submissionRemove(id).then(function () {
      B.toast('송고 글을 삭제했습니다');
      if (state.reviewSubId === id) closeSubReview();
      loadSubs();
    }).catch(function () { B.toast('삭제에 실패했습니다.'); });
  }

  function openLiveArticleForSub(sub) {
    if (!sub.publishedArticleId) { B.toast('연결된 발행 기사를 찾을 수 없습니다'); return; }
    B.api.article(sub.publishedArticleId).then(function (a) {
      if (!a) { B.toast('발행 기사를 불러오지 못했습니다'); return; }
      openEditor(a);
      switchTab('edit');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(function () { B.toast('발행 기사를 불러오지 못했습니다'); });
  }

  function resolveEditRequest(sub, reply) {
    var now = Date.now();
    B.api.submissionPatch(sub.id, {
      editRequestPending: false,
      editRequestResolvedAt: now,
      editRequestReply: String(reply || '').trim(),
      updatedAt: now
    }).then(function () {
      B.toast('수정 요청을 처리 완료로 표시했습니다');
      loadSubs();
    }).catch(function () { B.toast('처리에 실패했습니다. 연결을 확인해 주세요.'); });
  }

  function toggleSubPreview() {
    var pv = $('#srPreview');
    if (!pv) return;
    if (!pv.hidden) { pv.hidden = true; return; }
    pv.innerHTML = B.renderBody($('#srBody').value);
    pv.hidden = false;
  }

  $('#subFilter').addEventListener('change', renderSubs);
  $('#subRefresh').addEventListener('click', function () { B.toast('송고 목록을 새로 불러옵니다'); loadSubs(); });
  $('#srClose').addEventListener('click', closeSubReview);
  $('#srSave').addEventListener('click', function () { saveReviewEdits(true).catch(function () {}); });
  $('#srRevise').addEventListener('click', requestRevision);
  $('#srApprove').addEventListener('click', function () { if (state.reviewSubId) approveSub(state.reviewSubId); });
  $('#srDel').addEventListener('click', function () { if (state.reviewSubId) removeSub(state.reviewSubId); });
  $('#srHlBtn').addEventListener('click', function () { toggleHighlight($('#srBody')); });
  $('#srPrevBtn').addEventListener('click', toggleSubPreview);

  $('#subList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-sact]');
    if (!btn) return;
    var row = btn.closest('.adm-item');
    if (!row) return;
    var id = row.getAttribute('data-id');
    var act = btn.getAttribute('data-sact');
    if (act === 'review') openSubReview(id, false);
    if (act === 'approve') approveSub(id);
    if (act === 'revise') openSubReview(id, true);
    if (act === 'del') removeSub(id);
    if (act === 'view') {
      var s = findSub(id);
      if (s && s.publishedArticleId) window.open('article.html?id=' + encodeURIComponent(s.publishedArticleId) + '&preview=1', '_blank');
    }
  });

  $('#subReqList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-rq]');
    if (!btn) return;
    var row = btn.closest('.sub-req-row');
    if (!row) return;
    var sub = findSub(row.getAttribute('data-id'));
    if (!sub) return;
    var act = btn.getAttribute('data-rq');
    if (act === 'view' && sub.publishedArticleId) {
      window.open('article.html?id=' + encodeURIComponent(sub.publishedArticleId) + '&preview=1', '_blank');
    }
    if (act === 'edit') openLiveArticleForSub(sub);
    if (act === 'done') {
      var reply = row.querySelector('[data-rq="reply"]');
      resolveEditRequest(sub, reply ? reply.value : '');
    }
  });

  /* 자동 저장 안내: 편집 중 이탈 방지 */
  window.addEventListener('beforeunload', function (e) {
    var t = $('#fTitle').value.trim();
    var dirty = t && (!state.editing || t !== (state.editing.title || ''));
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });
})();
