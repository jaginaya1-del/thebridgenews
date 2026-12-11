/* =========================================================
   더 브릿지 — 기사 관리자
   ========================================================= */
(function () {
  'use strict';
  var B = window.Bridge, C = B.cfg;
  var $ = B.$, esc = B.esc;

  var state = { articles: [], tips: [], meta: null, editing: null, image: '', imageCaption: '' };

  /* ---------- helpers ---------- */
  function sha256(text) {
    var enc = new TextEncoder().encode(text);
    return window.crypto.subtle.digest('SHA-256', enc).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }
  function genId() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function byDateDesc(a, b) {
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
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
    B.api.meta().then(function (m) { state.meta = m || {}; }).catch(function () { state.meta = {}; });
    if (sessionStorage.getItem('bridge.admin') === '1') showApp(); else showLogin();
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
          sessionStorage.setItem('bridge.admin', '1');
          localStorage.setItem('bridge.admin', '1');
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
    sessionStorage.removeItem('bridge.admin');
    localStorage.removeItem('bridge.admin');
    location.reload();
  });

  function showApp() {
    $('#loginView').style.display = 'none';
    $('#appView').style.display = '';
    $('#logoutBtn').style.display = '';
    loadAll();
    loadTips();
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

  /* ---------- settings ---------- */
  function renderSettings() {
    var m = state.meta || {};
    $('#siteOpenSw').checked = m.siteOpen === true;
    $('#swLabel').textContent = m.siteOpen === true ? '공개 중 (발행한 기사가 홈에 보입니다)' : '창간 준비 중 (기사 비공개)';
    $('#sRegNo').value = m.regNo || '';
    $('#sRegDate').value = m.regDate || '';
    $('#sAddress').value = m.address || '';
    $('#sPhone').value = m.phone || '';
    $('#sEmail').value = m.email || C.site.email;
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

  function resetEditor() {
    state.editing = null;
    state.image = '';
    $('#editorTitle').textContent = '새 기사 쓰기';
    $('#fTitle').value = '';
    $('#fSub').value = '';
    $('#fCat').value = 'local';
    $('#fAuthor').value = '길성은';
    $('#fBody').value = '';
    $('#fImgUrl').value = '';
    $('#fImgCap').value = '';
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
    $('#fAuthor').value = a.author || '길성은';
    $('#fBody').value = a.body || '';
    $('#fImgUrl').value = /^https?:/.test(a.image || '') ? a.image : '';
    $('#fImgCap').value = a.imageCaption || '';
    var st = $('#editStatus');
    st.style.display = '';
    st.className = 'badge ' + (a.status === 'published' ? 'pub' : 'draft');
    st.textContent = a.status === 'published' ? '발행됨' : '임시저장';
    $('#delBtn').style.display = '';
    paintImage(a.image || '');
    switchTab('edit');
  }

  $('#newBtn').addEventListener('click', function () { resetEditor(); switchTab('edit'); });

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

  function collect(status) {
    var title = $('#fTitle').value.trim();
    if (!title) { B.toast('제목을 입력해 주세요'); $('#fTitle').focus(); return null; }
    var now = Date.now();
    var cur = state.editing || {};
    var data = {
      title: title,
      subtitle: $('#fSub').value.trim(),
      category: $('#fCat').value,
      author: $('#fAuthor').value.trim() || '길성은',
      body: $('#fBody').value,
      image: state.image || '',
      imageCaption: $('#fImgCap').value.trim(),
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

  /* 자동 저장 안내: 편집 중 이탈 방지 */
  window.addEventListener('beforeunload', function (e) {
    var t = $('#fTitle').value.trim();
    var dirty = t && (!state.editing || t !== (state.editing.title || ''));
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });
})();
