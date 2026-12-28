/* =========================================================
   더 브릿지 — 기자단 송고 (reporter.html)
   · 글·사진을 /submissions 에 보냅니다 → admin.html [송고 대기함] 에서 데스크가 확인
   · 승인 대기(pending) · 수정 요청(revision_requested)  → 기자가 불러와 고치고 다시 송고
   · 승인·발행(approved · published)                   → 잠금(읽기 전용) · ‘수정 요청’만 가능
   ========================================================= */
(function () {
  'use strict';
  var B = window.Bridge, C = B.cfg;
  var $ = B.$, $$ = B.$$, esc = B.esc;

  /* 데스크가 승인·발행한 글은 기자가 고칠 수 없습니다(잠금 상태). */
  var LOCKED = { approved: true, published: true };
  var STATUS = {
    pending:            { label: '승인 대기', cls: 's-pending' },
    revision_requested: { label: '수정 요청', cls: 's-revision' },
    approved:           { label: '승인됨',   cls: 's-published' },
    published:          { label: '발행 완료', cls: 's-published' }
  };
  var MAX_PHOTOS = 6;
  var MAX_W = 1000, MAX_H = 1400, JPEG_Q = 0.72;

  var state = { subs: [], editingId: null, photos: [], busy: false, reqOpen: null };

  /* ---------- helpers ---------- */
  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function genId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function statusOf(s) { return (s && STATUS[s.status]) ? s.status : 'pending'; }
  function isEditable(s) { return !!s && !LOCKED[s.status]; }
  function isLocked(s) { return !!s && !!LOCKED[s.status]; }
  function normName(s) { return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function photoSrc(p) { return typeof p === 'string' ? p : (p && p.src) || ''; }
  function photoCap(p) { return typeof p === 'string' ? '' : (p && p.caption) || ''; }
  function byRecent(a, b) {
    return (b.updatedAt || b.submittedAt || b.createdAt || 0) - (a.updatedAt || a.submittedAt || a.createdAt || 0);
  }
  function withoutId(obj) { var o = Object.assign({}, obj); delete o.id; return o; }

  /* ---------- 초기 선택 칸 ---------- */
  function fillSelects() {
    var cat = $('#rCat');
    if (cat) cat.innerHTML = (C.categories || []).filter(function (c) { return c.key !== 'all'; })
      .map(function (c) { return '<option value="' + esc(c.key) + '">' + esc(c.label) + '</option>'; }).join('');
    var reg = $('#rRegion');
    if (reg) reg.innerHTML = (C.regions || []).filter(function (r) { return r.key !== 'all'; })
      .map(function (r) {
        return '<option value="' + esc(r.key) + '"' + (r.key === C.defaultRegion ? ' selected' : '') + '>' + esc(r.label) + '</option>';
      }).join('');
  }

  /* ---------- 형광펜 (==문장==) ---------- */
  function toggleHighlight(ta) {
    if (!ta) return;
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e);

    if (sel.length > 4 && sel.slice(0, 2) === '==' && sel.slice(-2) === '==') {
      var inner = sel.slice(2, -2);
      ta.value = v.slice(0, s) + inner + v.slice(e);
      ta.focus(); ta.setSelectionRange(s, s + inner.length);
      B.toast('형광펜을 지웠습니다');
      return;
    }
    if (sel && v.slice(s - 2, s) === '==' && v.slice(e, e + 2) === '==') {
      ta.value = v.slice(0, s - 2) + sel + v.slice(e + 2);
      ta.focus(); ta.setSelectionRange(s - 2, s - 2 + sel.length);
      B.toast('형광펜을 지웠습니다');
      return;
    }
    if (!sel) {
      var ins = '강조할 문장';
      ta.value = v.slice(0, s) + '==' + ins + '==' + v.slice(e);
      ta.focus(); ta.setSelectionRange(s + 2, s + 2 + ins.length);
      B.toast('강조할 문장을 고쳐 쓰세요');
      return;
    }
    sel = sel.replace(/==/g, '');
    var wrapped = sel.split('\n').map(function (line) {
      return line.trim() ? '==' + line + '==' : line;
    }).join('\n');
    ta.value = v.slice(0, s) + wrapped + v.slice(e);
    ta.focus(); ta.setSelectionRange(s + 2, s + wrapped.length - 2);
    B.toast('형광펜을 그었습니다');
  }

  /* ---------- 사진: 브라우저에서 바로 줄여 저장 (가로 1000px·JPEG 0.72) ---------- */
  function addPhoto(file) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type)) { B.toast('사진 파일만 올릴 수 있습니다'); resolve(); return; }
      if (file.size > 25 * 1024 * 1024) { B.toast('사진 한 장은 25MB 이하로 올려 주세요'); resolve(); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) { B.toast('사진 크기를 읽지 못했습니다'); resolve(); return; }
          var r = Math.min(1, MAX_W / w, MAX_H / h);
          var cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          state.photos.push({ src: cv.toDataURL('image/jpeg', JPEG_Q), caption: '', w: cw, h: ch });
          B.toast('사진 ' + state.photos.length + '장 · ' + cw + '×' + ch + 'px로 줄여 담았습니다');
          resolve();
        };
        img.onerror = function () { B.toast('사진을 읽지 못했습니다'); resolve(); };
        img.src = reader.result;
      };
      reader.onerror = function () { B.toast('사진을 읽지 못했습니다'); resolve(); };
      reader.readAsDataURL(file);
    });
  }

  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var room = MAX_PHOTOS - state.photos.length;
    if (room <= 0) { B.toast('사진은 최대 ' + MAX_PHOTOS + '장까지 올릴 수 있습니다'); return; }
    if (files.length > room) { B.toast('사진은 최대 ' + MAX_PHOTOS + '장까지라 ' + room + '장만 담았습니다'); files = files.slice(0, room); }
    var chain = Promise.resolve();
    files.forEach(function (f) { chain = chain.then(function () { return addPhoto(f); }); });
    chain.then(renderPhotos);
  }

  function renderPhotos() {
    var host = $('#rPhotoList');
    if (!host) return;
    if (!state.photos.length) { host.innerHTML = ''; return; }
    host.innerHTML = state.photos.map(function (p, i) {
      return '<div class="rep-photo" data-idx="' + i + '">' +
        '<img src="' + esc(p.src) + '" alt="첨부 사진 ' + (i + 1) + '">' +
        '<button class="rm" type="button" data-ph="rm">빼기</button>' +
        '<input class="input" data-ph="cap" maxlength="80" placeholder="사진 설명(캡션) · 선택" value="' + esc(p.caption || '') + '">' +
      '</div>';
    }).join('');
  }

  /* ---------- 양식 읽기 · 비우기 ---------- */
  function collectForm() {
    var title = $('#rTitle').value.trim();
    var author = $('#rAuthor').value.trim();
    var body = $('#rBody').value.replace(/\s+$/, '');
    if (!title) { B.toast('제목을 적어 주세요'); $('#rTitle').focus(); return null; }
    if (!author) { B.toast('기자명을 적어 주세요'); $('#rAuthor').focus(); return null; }
    if (body.trim().length < 20) { B.toast('본문을 20자 이상 적어 주세요'); $('#rBody').focus(); return null; }
    return {
      title: title,
      subtitle: $('#rSub').value.trim(),
      category: $('#rCat').value || 'local',
      region: $('#rRegion').value || C.defaultRegion || 'gwangju',
      author: author,
      contact: $('#rContact').value.trim(),
      body: body,
      images: state.photos.map(function (p) { return { src: p.src, caption: p.caption || '' }; })
    };
  }

  function resetForm(clearIdentity) {
    state.editingId = null;
    state.photos = [];
    $('#repEditorTitle').textContent = '새 송고 글';
    $('#repEditBadge').style.display = 'none';
    $('#repEditNotice').style.display = 'none';
    $('#repEditNotice').innerHTML = '';
    $('#rTitle').value = '';
    $('#rSub').value = '';
    $('#rBody').value = '';
    $('#rCat').value = 'local';
    if ($('#rRegion')) $('#rRegion').value = C.defaultRegion || 'gwangju';
    if ($('#rContact')) $('#rContact').value = lsGet('bridge.reporterContact');
    $('#rImgFile').value = '';
    if (clearIdentity) {
      $('#rAuthor').value = '';
      $('#myNameFilter').value = '';
    } else if (!$('#rAuthor').value.trim()) {
      $('#rAuthor').value = lsGet('bridge.reporterName');
    }
    $('#rSubmitBtn').textContent = '송고하기';
    $('#rCancelEdit').style.display = 'none';
    renderPhotos();
  }

  /* ---------- 불러와 수정 (승인 대기·수정 요청만) ---------- */
  function loadForEdit(sub) {
    if (!sub) return;
    if (isLocked(sub)) {
      B.toast('승인·발행된 글은 고칠 수 없습니다. ‘수정 요청 남기기’를 이용해 주세요');
      return;
    }
    var st = statusOf(sub);
    state.editingId = sub.id;
    state.photos = (Array.isArray(sub.images) ? sub.images : []).map(function (p) {
      return { src: photoSrc(p), caption: photoCap(p) };
    }).filter(function (p) { return p.src; });
    if (!state.photos.length && sub.image) state.photos = [{ src: sub.image, caption: sub.imageCaption || '' }];

    $('#repEditorTitle').textContent = '송고 글 수정';
    var badge = $('#repEditBadge');
    badge.style.display = ''; badge.className = 'badge ' + STATUS[st].cls; badge.textContent = STATUS[st].label;

    var notice = $('#repEditNotice');
    notice.style.display = '';
    notice.innerHTML = st === 'revision_requested'
      ? '<b>데스크가 수정을 요청했습니다.</b> ' + (sub.deskNote ? '“' + esc(sub.deskNote) + '” ' : '') + '고친 뒤 <b>수정 내용 다시 송고</b>를 누르면 다시 승인 대기로 넘어갑니다.'
      : '승인 대기 중인 글을 고치는 중입니다. 다시 송고하면 이 내용으로 바뀝니다.';

    $('#rTitle').value = sub.title || '';
    $('#rSub').value = sub.subtitle || '';
    $('#rCat').value = sub.category || 'local';
    if ($('#rRegion')) $('#rRegion').value = sub.region || C.defaultRegion || 'gwangju';
    $('#rAuthor').value = sub.author || '';
    $('#rContact').value = sub.contact || '';
    $('#rBody').value = sub.body || '';
    $('#rSubmitBtn').textContent = st === 'revision_requested' ? '수정 내용 다시 송고' : '수정 내용 송고';
    $('#rCancelEdit').style.display = '';
    renderPhotos();
    $('#editorPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    B.toast('글을 양식에 불러왔습니다. 고친 뒤 다시 송고해 주세요');
  }

  /* ---------- 송고 / 다시 송고 ---------- */
  function submitForm() {
    if (state.busy) return;
    var data = collectForm();
    if (!data) return;
    var now = Date.now();
    var btn = $('#rSubmitBtn'), label = btn.textContent;
    state.busy = true; btn.disabled = true; btn.textContent = '보내는 중…';

    lsSet('bridge.reporterName', data.author);
    lsSet('bridge.reporterContact', data.contact);
    $('#myNameFilter').value = data.author;

    var p;
    if (state.editingId) {
      var editingId = state.editingId;
      /* 잠긴 글을 덮어쓰지 않도록 서버의 최신 상태를 다시 확인합니다. */
      p = B.api.submission(editingId).then(function (cur) {
        if (!cur) { var nf = new Error('not-found'); nf.notFound = true; throw nf; }
        if (isLocked(cur)) { var lk = new Error('locked'); lk.locked = true; throw lk; }
        var history = Array.isArray(cur.history) ? cur.history.slice(-19) : [];
        if (cur.status === 'revision_requested') {
          history.push({ at: cur.deskNoteAt || now, action: 'revision_requested', note: cur.deskNote || '' });
        }
        history.push({ at: now, action: 'resubmitted', note: '' });
        var obj = Object.assign({}, cur, data, {
          status: 'pending',
          deskNote: '',
          deskNoteAt: 0,
          editRequestPending: false,
          editRequestNote: '',
          editRequestAt: 0,
          editRequestResolvedAt: 0,
          editRequestReply: '',
          history: history,
          createdAt: cur.createdAt || now,
          submittedAt: now,
          updatedAt: now
        });
        return B.api.submissionSave(cur.id, withoutId(obj)).then(function () { return { resubmit: true }; });
      });
    } else {
      var id = genId();
      var obj = Object.assign({}, data, {
        status: 'pending',
        deskNote: '',
        deskNoteAt: 0,
        editRequestPending: false,
        editRequestNote: '',
        editRequestAt: 0,
        editRequestResolvedAt: 0,
        editRequestReply: '',
        publishedArticleId: '',
        lockedAt: 0,
        lockedBy: '',
        history: [{ at: now, action: 'submitted', note: '' }],
        createdAt: now,
        submittedAt: now,
        updatedAt: now
      });
      p = B.api.submissionSave(id, obj).then(function () { return { resubmit: false }; });
    }

    p.then(function (res) {
      B.toast(res.resubmit
        ? '수정한 내용을 다시 송고했습니다. 데스크의 승인을 기다립니다'
        : '송고했습니다. 데스크가 확인한 뒤 승인·발행합니다');
      resetForm(false);
      return loadMine();
    }).catch(function (err) {
      console.warn('[bridge] submit failed', err);
      if (err && err.locked) {
        B.toast('승인·발행된 글은 고칠 수 없습니다. ‘수정 요청 남기기’를 이용해 주세요');
        resetForm(false);
        loadMine();
      } else if (err && err.notFound) {
        B.toast('송고 글을 찾을 수 없습니다. 목록을 새로 불러옵니다');
        resetForm(false);
        loadMine();
      } else {
        B.toast('송고에 실패했습니다. 연결을 확인하거나 잠시 후 다시 시도해 주세요');
      }
    }).then(function () {
      state.busy = false; btn.disabled = false; btn.textContent = label;
    });
  }

  /* ---------- 내 송고 현황 ---------- */
  function loadMine() {
    var filter = $('#myNameFilter').value.trim();
    var host = $('#myList');
    if (!host) return Promise.resolve();
    if (!filter) {
      state.subs = [];
      host.innerHTML = '<div class="rep-empty">기자명을 입력한 뒤 <b>새로고침</b>을 누르면 그 이름으로 송고한 글이 이곳에 모입니다.</div>';
      return Promise.resolve();
    }
    host.innerHTML = '<p style="color:var(--muted);font-size:13px">불러오는 중…</p>';
    return B.api.submissions().then(function (list) {
      if (B.api.lastError) {
        host.innerHTML = '<div class="rep-empty" style="color:#9C4A3F">송고 목록을 불러오지 못했습니다. 연결을 확인해 주세요.<br>' +
          '<button class="icon-btn" id="myRetry" type="button" style="margin-top:12px">다시 불러오기</button></div>';
        var rb = document.getElementById('myRetry');
        if (rb) rb.addEventListener('click', loadMine);
        return;
      }
      var key = normName(filter);
      if (key) lsSet('bridge.reporterFilter', filter);
      state.subs = list.filter(function (s) { return normName(s.author) === key; }).sort(byRecent);
      renderMine();
    });
  }

  function renderMine() {
    var host = $('#myList');
    if (!host) return;
    if (!state.subs.length) {
      var fname = $('#myNameFilter').value.trim();
      if (!fname) {
        host.innerHTML = '<div class="rep-empty">기자명을 입력한 뒤 <b>새로고침</b>을 누르면 그 이름으로 송고한 글이 이곳에 모입니다.</div>';
        return;
      }
      host.innerHTML = '<div class="rep-empty">‘' + esc(fname) + '’ 이름으로 송고한 글이 아직 없습니다.<br>' +
        '<span style="color:var(--faint);font-size:12.5px">위 양식을 채워 첫 송고 글을 보내 보세요.</span></div>';
      return;
    }

    var pend = state.subs.filter(function (s) { return statusOf(s) === 'pending'; }).length;
    var rev = state.subs.filter(function (s) { return statusOf(s) === 'revision_requested'; }).length;
    var done = state.subs.filter(function (s) { return isLocked(s); }).length;
    var reqs = state.subs.filter(function (s) { return s.editRequestPending === true; }).length;

    var head = '<div class="sub-count-row">총 <b>' + state.subs.length + '</b>건 · 승인 대기 <b>' + pend + '</b> · 수정 요청 <b>' + rev + '</b> · 발행 완료 <b>' + done + '</b>' +
      (reqs ? ' · 수정 요청 접수 <b>' + reqs + '</b>' : '') + '</div>';

    host.innerHTML = head + state.subs.map(function (s) {
      var st = statusOf(s), meta = STATUS[st], locked = isLocked(s);
      var photos = Array.isArray(s.images) ? s.images.filter(function (p) { return photoSrc(p); }) : [];
      var reqOpen = state.reqOpen === s.id;

      var badge = '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
      if (s.editRequestPending === true) badge += '<span class="badge s-editreq">수정 요청 접수</span>';

      var acts = locked
        ? (s.publishedArticleId ? '<a class="icon-btn" href="article.html?id=' + encodeURIComponent(s.publishedArticleId) + '" target="_blank" rel="noopener">기사 페이지</a>' : '') +
          '<button class="icon-btn" type="button" data-act="editreq">수정 요청 남기기</button>'
        : '<button class="icon-btn" type="button" data-act="edit">불러와 수정</button>' +
          '<button class="icon-btn del" type="button" data-act="del">삭제</button>';

      var notes = '';
      if (st === 'revision_requested' && s.deskNote) {
        notes += '<div class="sub-note"><b>데스크 수정 요청</b>' + esc(s.deskNote) +
          '<span class="at">' + esc(B.fmtDateTime(s.deskNoteAt || s.updatedAt)) + '</span></div>';
      }
      if (s.editRequestPending === true) {
        notes += '<div class="sub-note req"><b>수정 요청을 데스크에 보냈습니다 · 처리 대기</b>' + esc(s.editRequestNote || '') +
          '<span class="at">' + esc(B.fmtDateTime(s.editRequestAt)) + '</span></div>';
      } else if (s.editRequestResolvedAt) {
        notes += '<div class="sub-note ok"><b>수정 요청이 처리되었습니다</b>' +
          (s.editRequestReply ? esc(s.editRequestReply) + ' ' : '') +
          '<span class="at">' + esc(B.fmtDateTime(s.editRequestResolvedAt)) + '</span></div>';
      }

      var reqForm = '';
      if (locked && reqOpen) {
        reqForm = '<div class="sub-reqform">' +
          '<textarea class="textarea" data-reqnote maxlength="500" placeholder="데스크에 요청할 내용을 적어 주세요. 예) 2문단의 날짜를 12월 27일로 고쳐 주세요.">' + esc(s.editRequestNote || '') + '</textarea>' +
          '<div class="bar">' +
            '<button class="icon-btn" type="button" data-act="reqclose">닫기</button>' +
            '<button class="btn accent sm" type="button" data-act="reqsend">수정 요청 보내기</button>' +
          '</div>' +
        '</div>';
      }

      var excerpt = B.strip(s.body || '', 110);
      return '<div class="sub-item" data-id="' + esc(s.id) + '">' +
        '<div class="sub-top">' +
          '<div class="sub-main">' +
            '<p class="sub-title">' + esc(s.title || '(제목 없음)') + badge + '</p>' +
            '<div class="sub-meta">' +
              '<span>' + esc(B.catLabel(s.category)) + '</span>' +
              '<span>' + esc(B.regionLabel(s.region || C.defaultRegion)) + '</span>' +
              '<span>' + esc(s.author || '') + '</span>' +
              '<span>보낸 시각 ' + esc(B.fmtDateTime(s.submittedAt || s.createdAt)) + '</span>' +
              '<span>사진 ' + photos.length + '장</span>' +
            '</div>' +
          '</div>' +
          '<div class="sub-acts">' + acts + '</div>' +
        '</div>' +
        notes +
        (excerpt ? '<p class="sub-excerpt">' + esc(excerpt) + '</p>' : '') +
        reqForm +
      '</div>';
    }).join('');
  }

  function findSub(id) {
    for (var i = 0; i < state.subs.length; i++) if (state.subs[i].id === id) return state.subs[i];
    return null;
  }

  /* ---------- 잠긴 글: 수정 요청 남기기 ---------- */
  function sendEditRequest(id, note) {
    var text = String(note || '').replace(/\s+$/, '').trim();
    if (text.length < 2) { B.toast('수정 요청 내용을 적어 주세요'); return; }
    B.api.submission(id).then(function (cur) {
      if (!cur) { B.toast('송고 글을 찾을 수 없습니다'); loadMine(); return; }
      if (!isLocked(cur)) { B.toast('아직 승인 전인 글은 ‘불러와 수정’으로 직접 고칠 수 있습니다'); resetForm(false); loadForEdit(cur); return; }
      var now = Date.now();
      /* 기사 원문·제목 등은 건드리지 않고 수정 요청 칸만 보냅니다. */
      return B.api.submissionPatch(cur.id, {
        editRequestNote: text,
        editRequestAt: now,
        editRequestPending: true,
        editRequestResolvedAt: 0,
        editRequestReply: '',
        updatedAt: now
      }).then(function () {
        state.reqOpen = null;
        B.toast('수정 요청을 데스크에 보냈습니다');
        return loadMine();
      });
    }).catch(function (err) {
      console.warn('[bridge] edit request failed', err);
      B.toast('수정 요청을 보내지 못했습니다. 연결을 확인해 주세요');
    });
  }

  /* ---------- 삭제 (승인 전 글만) ---------- */
  function deleteSub(id) {
    B.api.submission(id).then(function (cur) {
      if (!cur) { B.toast('이미 없는 글입니다'); loadMine(); return; }
      if (isLocked(cur)) { B.toast('승인·발행된 글은 삭제할 수 없습니다'); loadMine(); return; }
      if (!window.confirm('「' + (cur.title || '제목 없음') + '」 송고 글을 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
      return B.api.submissionRemove(id).then(function () {
        if (state.editingId === id) resetForm(false);
        B.toast('송고 글을 삭제했습니다');
        loadMine();
      });
    }).catch(function (err) {
      console.warn('[bridge] delete failed', err);
      B.toast('삭제에 실패했습니다. 연결을 확인해 주세요');
    });
  }

  /* ---------- 이벤트 연결 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    fillSelects();
    var savedName = lsGet('bridge.reporterName');
    var savedContact = lsGet('bridge.reporterContact');
    var savedFilter = lsGet('bridge.reporterFilter') || savedName;
    if (savedName) $('#rAuthor').value = savedName;
    if (savedContact) $('#rContact').value = savedContact;
    if (savedFilter) $('#myNameFilter').value = savedFilter;
    if ($('#myNameFilter').value.trim()) loadMine(); else renderMine();
  });

  $('#rHlBtn').addEventListener('click', function () { toggleHighlight($('#rBody')); });
  $('#rSubmitBtn').addEventListener('click', submitForm);
  $('#rCancelEdit').addEventListener('click', function () { resetForm(false); B.toast('편집을 취소했습니다'); });
  $('#rResetBtn').addEventListener('click', function () { resetForm(false); B.toast('양식을 비웠습니다 (기자명·연락처는 그대로 둡니다)'); });

  $('#rImgDrop').addEventListener('click', function (e) {
    if (e.target && e.target.id === 'rImgFile') return;
    $('#rImgFile').click();
  });
  $('#rImgDrop').addEventListener('dragover', function (e) { e.preventDefault(); this.classList.add('over'); });
  $('#rImgDrop').addEventListener('dragleave', function () { this.classList.remove('over'); });
  $('#rImgDrop').addEventListener('drop', function (e) {
    e.preventDefault(); this.classList.remove('over');
    if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  });
  $('#rImgFile').addEventListener('change', function () {
    if (this.files && this.files.length) handleFiles(this.files);
    this.value = '';
  });
  $('#rPhotoList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-ph="rm"]');
    if (!btn) return;
    var box = btn.closest('.rep-photo');
    var idx = Number(box.getAttribute('data-idx'));
    if (isNaN(idx)) return;
    state.photos.splice(idx, 1);
    renderPhotos();
    B.toast('사진을 뺐습니다');
  });
  $('#rPhotoList').addEventListener('input', function (e) {
    var inp = e.target.closest('[data-ph="cap"]');
    if (!inp) return;
    var box = inp.closest('.rep-photo');
    var idx = Number(box.getAttribute('data-idx'));
    if (!isNaN(idx) && state.photos[idx]) state.photos[idx].caption = inp.value;
  });

  $('#rAuthor').addEventListener('change', function () {
    var v = this.value.trim();
    if (v) { lsSet('bridge.reporterName', v); if (!$('#myNameFilter').value.trim()) $('#myNameFilter').value = v; }
  });
  $('#rContact').addEventListener('change', function () { lsSet('bridge.reporterContact', this.value.trim()); });

  $('#myRefresh').addEventListener('click', function () { B.toast('송고 현황을 새로 불러옵니다'); loadMine(); });
  $('#myNameFilter').addEventListener('change', loadMine);
  $('#myNameFilter').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); loadMine(); } });

  $('#myList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var item = btn.closest('.sub-item');
    if (!item) return;
    var id = item.getAttribute('data-id');
    var act = btn.getAttribute('data-act');
    var sub = findSub(id);

    if (act === 'edit') {
      /* 목록의 오래된 사본이 아니라 서버의 최신 상태를 받아 확인합니다. */
      B.api.submission(id).then(function (cur) {
        if (!cur) { B.toast('송고 글을 찾을 수 없습니다'); loadMine(); return; }
        loadForEdit(cur);
      }).catch(function () { B.toast('송고 글을 불러오지 못했습니다'); });
    }
    if (act === 'del') deleteSub(id);
    if (act === 'editreq') {
      if (!sub || !isLocked(sub)) { B.toast('승인·발행된 글에만 수정 요청을 남길 수 있습니다'); return; }
      state.reqOpen = (state.reqOpen === id) ? null : id;
      renderMine();
      var form = document.querySelector('.sub-item[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"] [data-reqnote]');
      if (form) form.focus();
    }
    if (act === 'reqclose') { state.reqOpen = null; renderMine(); }
    if (act === 'reqsend') {
      var ta = item.querySelector('[data-reqnote]');
      sendEditRequest(id, ta ? ta.value : '');
    }
  });

  window.BridgeReporter = {
    state: state,
    isLocked: isLocked,
    isEditable: isEditable,
    reload: loadMine
  };
})();
