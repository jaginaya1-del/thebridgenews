/* =========================================================
   더 브릿지 — 기자단 송고 (reporter.html)
   1단계: 글감(메모) 던지기 → AI가 보도자료로 정리
   2단계: AI 보도자료 확인·다듬기 → 데스크로 송출 (/submissions, status: pending, rawMemo 저장)
   3단계: 내 송고 현황
     · 승인 대기(pending) · 수정 요청(revision_requested) → 불러와 고치고 다시 송출
     · 승인·발행(approved · published)                 → 잠금(읽기 전용) · ‘수정 요청’만 가능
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
  var MEMO_MAX = 5000;
  var MEMO_MIN = 5;
  var BODY_MIN = 20;

  /* 1단계 글감 힌트 질문(선택) — 채운 칸만 [태그] 양식으로 묶어 AI·데스크에 넘깁니다. */
  var GUIDE_FIELDS = [
    { key: 'when',  id: 'rQWhen',  tag: '언제' },
    { key: 'where', id: 'rQWhere', tag: '어디서' },
    { key: 'who',   id: 'rQWho',   tag: '누가' },
    { key: 'what',  id: 'rQWhat',  tag: '핵심 내용' }
  ];
  var MEMO_SECTION = '현장 얘기·메모';
  var TAG_KEYS = { '언제': 'when', '어디서': 'where', '누가': 'who', '핵심 내용': 'what' };

  /* AI 보도자료 분량 선택 — js/ai.js의 LENGTHS('short' | 'standard' | 'long')와 맞춥니다. */
  var LENGTH_INFO = {
    short:    { label: '짧게',           hint: '약 450~650자 · 2~3문단 · 소제목 1개' },
    standard: { label: '기본 · 900자',   hint: '약 850~1,200자 · 4~5문단 · 소제목 2개' },
    long:     { label: '자세히 · 1,500자', hint: '약 1,300~1,800자 · 5~6문단 · 소제목 2~3개' }
  };

  var state = {
    subs: [], editingId: null, photos: [], busy: false, reqOpen: null,
    aiBusy: false, aiNotes: [], catTouched: false, draftOpen: false, manual: false,
    aiLength: 'standard', proofBusy: false, proofSnapshot: null
  };

  function normLength(v) { return LENGTH_INFO[v] ? v : 'standard'; }
  function syncLengthUi() {
    var key = normLength(state.aiLength);
    $$('#rLenOpts button').forEach(function (b) {
      var on = b.getAttribute('data-len') === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    var h = $('#rLenHint');
    if (h) h.textContent = LENGTH_INFO[key].hint;
  }
  function setLength(v) {
    state.aiLength = normLength(v);
    lsSet('bridge.aiLength', state.aiLength);
    syncLengthUi();
  }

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
    if (cat) cat.value = 'local';
  }

  /* ---------- 단계 표시 ---------- */
  function setStep(step) {
    $$('#repSteps span').forEach(function (s) {
      var n = Number(s.getAttribute('data-step'));
      s.classList.toggle('on', n === step);
      s.classList.toggle('done', n < step);
    });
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
    chain.then(function () { renderPhotos(); });
  }

  function renderPhotos() {
    var host = $('#rPhotoList');
    if (!host) return;
    if (!state.photos.length) { host.innerHTML = ''; updatePhotoNote(); return; }
    host.innerHTML = state.photos.map(function (p, i) {
      return '<div class="rep-photo" data-idx="' + i + '">' +
        '<img src="' + esc(p.src) + '" alt="첨부 사진 ' + (i + 1) + '">' +
        '<button class="rm" type="button" data-ph="rm">빼기</button>' +
        '<input class="input" data-ph="cap" maxlength="80" placeholder="사진 설명(캡션) · 선택" value="' + esc(p.caption || '') + '">' +
      '</div>';
    }).join('');
    updatePhotoNote();
  }

  /* ---------- 1단계: 글감·기본 정보 ---------- */
  function memoText() {
    var el = $('#rMemo');
    return el ? el.value.replace(/\s+$/, '') : '';
  }
  function guideValues() {
    var v = {};
    GUIDE_FIELDS.forEach(function (f) {
      var el = $('#' + f.id);
      v[f.key] = el ? String(el.value || '').replace(/\s+/g, ' ').trim() : '';
    });
    v.memo = memoText().trim();
    return v;
  }
  /* 채운 칸만 [언제] / [어디서] / [누가] / [핵심 내용] / [현장 얘기·메모] 양식으로 묶습니다.
     자유 메모만 적었으면 예전처럼 그대로 돌려줍니다. */
  function buildRawMemo(v) {
    v = v || {};
    var hasGuide = GUIDE_FIELDS.some(function (f) { return !!v[f.key]; });
    if (!hasGuide) return v.memo || '';
    var lines = [];
    GUIDE_FIELDS.forEach(function (f) { if (v[f.key]) lines.push('[' + f.tag + '] ' + v[f.key]); });
    if (v.memo) { lines.push('[' + MEMO_SECTION + ']'); lines.push(v.memo); }
    return lines.join('\n');
  }
  function currentRawMemo() { return buildRawMemo(guideValues()); }
  function inputCombinedLen(v) {
    var s = '';
    GUIDE_FIELDS.forEach(function (f) { s += v[f.key] || ''; });
    s += v.memo || '';
    return s.replace(/\s+/g, '').length;
  }
  /* 저장된 rawMemo(구조화 또는 예전 자유 메모)를 1단계 칸으로 되돌립니다. */
  function parseRawMemo(raw) {
    var out = { when: '', where: '', who: '', what: '', memo: '' };
    var t = String(raw == null ? '' : raw).replace(/\r\n/g, '\n').replace(/\s+$/, '');
    if (!t.trim()) return out;
    var tagRe = new RegExp('^\\s*\\[(언제|어디서|누가|핵심 내용|' + MEMO_SECTION + ')\\]\\s*(.*)$');
    var lines = t.split('\n'), buckets = null, cur = null, lead = [];
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(tagRe);
      if (m) {
        if (!buckets) buckets = { when: [], where: [], who: [], what: [], memo: [] };
        cur = (m[1] === MEMO_SECTION) ? 'memo' : TAG_KEYS[m[1]];
        buckets[cur].push(m[2]);
      } else if (cur) {
        buckets[cur].push(lines[i]);
      } else if (buckets) {
        buckets.memo.push(lines[i]);
      } else {
        lead.push(lines[i]);
      }
    }
    if (!buckets) { out.memo = t; return out; }
    out.when = buckets.when.join('\n').trim();
    out.where = buckets.where.join('\n').trim();
    out.who = buckets.who.join('\n').trim();
    out.what = buckets.what.join('\n').trim();
    var memo = buckets.memo.join('\n');
    if (lead.length) memo = lead.join('\n') + (memo ? '\n' + memo : '');
    out.memo = memo.replace(/^\n+/, '').replace(/\s+$/, '');
    return out;
  }
  function setGuideFields(v) {
    v = v || {};
    GUIDE_FIELDS.forEach(function (f) {
      var el = $('#' + f.id);
      if (el) el.value = v[f.key] || '';
    });
    if ($('#rMemo')) $('#rMemo').value = v.memo || '';
    updateMemoCount();
  }
  function clearGuideFields() { setGuideFields({}); }
  function updateMemoCount() {
    var el = $('#rMemo'), n = el ? el.value.length : 0;
    var c = $('#rMemoCount'); if (c) c.textContent = String(n);
  }
  function identity() {
    return {
      author: $('#rAuthor').value.trim(),
      contact: $('#rContact').value.trim(),
      region: $('#rRegion').value || C.defaultRegion || 'gwangju',
      category: $('#rCat').value || 'local'
    };
  }
  function saveIdentity() {
    var id = identity();
    if (id.author) lsSet('bridge.reporterName', id.author);
    lsSet('bridge.reporterContact', id.contact);
  }
  function requireAuthor() {
    var a = $('#rAuthor').value.trim();
    if (!a) { B.toast('기자명을 적어 주세요'); $('#rAuthor').focus(); return ''; }
    saveIdentity();
    if (!$('#myNameFilter').value.trim()) $('#myNameFilter').value = a;
    return a;
  }

  /* ---------- AI 상태·메모·안내 표시 ---------- */
  function showAiBusy() {
    var box = $('#rAiState');
    if (!box) return;
    box.hidden = false; box.className = 'rep-ai-state is-busy';
    $('#rAiStateTitle').textContent = 'AI가 보도자료로 정리하는 중…';
    var lk = normLength(state.aiLength);
    $('#rAiStateSub').textContent = LENGTH_INFO[lk].hint + ' 분량으로 쓰고 있어요 · 보통 15~30초 걸립니다.';
  }
  function showAiError(msg) {
    var box = $('#rAiState');
    if (!box) return;
    box.hidden = false; box.className = 'rep-ai-state is-err';
    $('#rAiStateTitle').textContent = '보도자료를 만들지 못했어요';
    $('#rAiStateSub').innerHTML = esc(msg) + ' <button class="rep-link" type="button" data-manual>원본 메모로 직접 쓰기</button>';
    /* 하단 고정 버튼 막대에 가리지 않도록 화면 가운데로 부드럽게 끌어올립니다. */
    setTimeout(function () {
      try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }, 30);
  }
  function hideAiState() {
    var box = $('#rAiState');
    if (!box) return;
    box.hidden = true; box.className = 'rep-ai-state';
    $('#rAiStateSub').textContent = '';
  }

  function setAiInfo(text) {
    var el = $('#rAiInfo');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false; el.textContent = text;
  }

  function setAiNotes(notes) {
    state.aiNotes = Array.isArray(notes) ? notes.filter(function (n) { return String(n || '').trim(); }) : [];
    var box = $('#rNotesBox'), list = $('#rNotesList');
    if (!box || !list) return;
    if (!state.aiNotes.length) { box.hidden = true; list.innerHTML = ''; return; }
    box.hidden = false;
    $('#rNotesCount').textContent = state.aiNotes.length + '개';
    list.innerHTML = state.aiNotes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    var body = $('#rNotesBody'); if (body) body.hidden = false;
    var tg = $('#rNotesToggle'); if (tg) tg.setAttribute('aria-expanded', 'true');
    var arrow = box.querySelector('.ai-notes-arrow'); if (arrow) arrow.textContent = '접기 ▴';
  }

  function toggleNotes() {
    var body = $('#rNotesBody'); if (!body) return;
    var open = body.hidden;
    body.hidden = !open;
    var tg = $('#rNotesToggle'); if (tg) tg.setAttribute('aria-expanded', open ? 'true' : 'false');
    var arrow = $('#rNotesBox .ai-notes-arrow'); if (arrow) arrow.textContent = open ? '접기 ▴' : '펼치기 ▾';
  }

  function setDraftBadge(text, cls) {
    var b = $('#repDraftBadge');
    if (!b) return;
    if (!text) { b.style.display = 'none'; b.textContent = ''; return; }
    b.style.display = ''; b.className = 'badge ' + (cls || 'draft'); b.textContent = text;
  }

  function setEditNotice(mode, sub) {
    var notice = $('#repEditNotice');
    if (!notice) return;
    if (!mode) { notice.style.display = 'none'; notice.innerHTML = ''; return; }
    notice.style.display = '';
    if (mode === 'ai') {
      notice.innerHTML = '<b>AI가 보도자료로 정리했습니다.</b> 제목·부제·본문을 자유롭게 고친 뒤 <b>데스크로 송출하기</b>를 눌러 주세요. 1단계 글감을 고치고 <b>🔄 다시 만들기</b>를 눌러도 됩니다.';
    } else if (mode === 'manual') {
      notice.innerHTML = '<b>원본 메모를 그대로 본문에 옮겼습니다.</b> AI를 거치지 않고 직접 쓰신 뒤 <b>데스크로 송출하기</b>를 눌러 주세요.';
    } else if (mode === 'edit') {
      var st = sub ? statusOf(sub) : 'pending';
      notice.innerHTML = st === 'revision_requested'
        ? '<b>데스크가 수정을 요청했습니다.</b> ' + (sub && sub.deskNote ? '“' + esc(sub.deskNote) + '” ' : '') + '고친 뒤 <b>수정 내용 다시 송출</b>을 누르면 다시 승인 대기로 넘어갑니다.'
        : '승인 대기 중인 글을 고치는 중입니다. 다시 송출하면 이 내용으로 바뀝니다.';
    }
  }

  function updatePhotoNote() {
    var n = $('#rPhotoNote');
    if (!n) return;
    if (!state.draftOpen || !state.photos.length) { n.hidden = true; n.innerHTML = ''; return; }
    n.hidden = false;
    n.innerHTML = '📷 사진 <b>' + state.photos.length + '장</b>이 함께 송출됩니다 · 사진은 위 1단계에서 바꿀 수 있어요';
  }

  function openDraftPanel(scroll) {
    var panel = $('#stepDraft');
    if (!panel) return;
    panel.hidden = false;
    state.draftOpen = true;
    setStep(2);
    updatePhotoNote();
    if (scroll !== false) {
      setTimeout(function () { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    }
  }
  function closeDraftPanel() {
    var panel = $('#stepDraft');
    if (panel) panel.hidden = true;
    state.draftOpen = false;
    setStep(1);
    updatePhotoNote();
  }
  function hidePreview() {
    var pv = $('#rPreview');
    if (pv) { pv.hidden = true; pv.innerHTML = ''; }
  }
  function togglePreview() {
    var pv = $('#rPreview'); if (!pv) return;
    if (!pv.hidden) { pv.hidden = true; return; }
    pv.innerHTML = B.renderBody($('#rBody').value);
    pv.hidden = false;
  }
  function refreshPreviewIfOpen() {
    var pv = $('#rPreview');
    if (pv && !pv.hidden) pv.innerHTML = B.renderBody($('#rBody').value);
  }

  /* ---------- 2단계: 오타·띄어쓰기 점검 (AI 교열) ---------- */
  function hideProofUndo() {
    state.proofSnapshot = null;
    var u = $('#rProofUndo');
    if (u) { u.hidden = true; u.disabled = false; }
  }
  function showProofUndo(snap) {
    state.proofSnapshot = snap;
    var u = $('#rProofUndo');
    if (u) { u.hidden = false; u.disabled = false; }
  }
  function runProofread() {
    if (state.proofBusy) return;
    if (!window.BridgeAI || typeof window.BridgeAI.proofreadPressRelease !== 'function') {
      B.toast('AI 기능을 불러오지 못했어요. 페이지를 새로고침해 주세요'); return;
    }
    var snap = {
      title: $('#rTitle').value,
      subtitle: $('#rSub').value,
      body: $('#rBody').value
    };
    if (!snap.title.trim() && !snap.subtitle.trim() && !snap.body.trim()) {
      B.toast('먼저 제목이나 본문을 적어 주세요'); return;
    }
    state.proofBusy = true;
    var btn = $('#rProofBtn'), label = btn.textContent;
    var undo = $('#rProofUndo');
    btn.disabled = true; btn.textContent = '점검 중…';
    if (undo) undo.disabled = true;

    window.BridgeAI.proofreadPressRelease(snap).then(function (res) {
      if (undo) undo.disabled = false;
      /* 점검 중에 기자가 글을 고쳤으면 결과를 덮어쓰지 않습니다. */
      if ($('#rTitle').value !== snap.title || $('#rSub').value !== snap.subtitle || $('#rBody').value !== snap.body) {
        B.toast('글이 바뀌어서 이번 점검 결과는 반영하지 않았어요. 다시 눌러 주세요');
        return;
      }
      var t = res && typeof res.title === 'string' ? res.title : snap.title;
      var s = res && typeof res.subtitle === 'string' ? res.subtitle : snap.subtitle;
      var b = res && typeof res.body === 'string' ? res.body : snap.body;
      var changed = (t.trim() !== snap.title.trim()) || (s.trim() !== snap.subtitle.trim()) || (b.trim() !== snap.body.trim());
      if (!changed) {
        hideProofUndo();
        B.toast('고칠 곳이 없어요, 깔끔해요!');
        return;
      }
      /* 고친 결과를 칸에 그대로 반영하고, 누르기 전 상태를 되돌리기용으로 남깁니다. */
      $('#rTitle').value = t;
      $('#rSub').value = s;
      $('#rBody').value = b;
      refreshPreviewIfOpen();
      showProofUndo(snap);
      var n = res && typeof res.changes === 'number' ? Math.floor(res.changes) : 0;
      if (!(n > 0)) n = 1;
      B.toast('오타·띄어쓰기 ' + n + '곳을 고쳤어요');
    }).catch(function (err) {
      console.warn('[bridge] proofread failed', err);
      if (undo) undo.disabled = false;
      B.toast(window.BridgeAI.friendlyError(err));
    }).then(function () {
      state.proofBusy = false;
      btn.disabled = false; btn.textContent = label;
    });
  }
  function undoProofread() {
    var snap = state.proofSnapshot;
    if (!snap) return;
    $('#rTitle').value = snap.title;
    $('#rSub').value = snap.subtitle;
    $('#rBody').value = snap.body;
    hideProofUndo();
    refreshPreviewIfOpen();
    B.toast('점검 전 내용으로 되돌렸어요');
  }

  /* ---------- 1단계 → AI 보도자료 ---------- */
  function runAi() {
    if (state.aiBusy) return;
    var author = requireAuthor();
    if (!author) return;
    var vals = guideValues();
    var memo = buildRawMemo(vals);
    var combined = inputCombinedLen(vals);
    if (combined === 0) {
      B.toast('위 질문 중 한 칸만 적어 주셔도 보도자료를 만들 수 있어요');
      var first = $('#rQWhen'); if (first) first.focus();
      return;
    }
    if (combined < MEMO_MIN) {
      B.toast('조금만 더 적어 주세요 — 다섯 글자 이상이면 AI가 보도자료를 씁니다');
      var what = $('#rQWhat');
      if (what && !what.value.trim()) what.focus();
      else if ($('#rMemo')) $('#rMemo').focus();
      return;
    }
    if (memo.length > MEMO_MAX) { B.toast('글감은 ' + MEMO_MAX + '자까지 적을 수 있습니다'); return; }
    if (!window.BridgeAI) { B.toast('AI 기능을 불러오지 못했어요. 페이지를 새로고침해 주세요'); return; }

    var hasDraft = !!($('#rTitle').value.trim() || $('#rBody').value.trim());
    if (hasDraft) {
      var ok = window.confirm(state.editingId
        ? '지금 글의 제목·부제·본문이 AI가 새로 만든 내용으로 바뀝니다. 계속할까요?'
        : '지금 다듬은 보도자료 내용이 사라지고 AI가 새로 만듭니다. 다시 만들까요?');
      if (!ok) return;
    }

    state.aiBusy = true;
    state.manual = false;
    var btn = $('#rAiBtn'), label = btn.textContent;
    btn.disabled = true; btn.textContent = 'AI가 보도자료로 정리하는 중…';
    showAiBusy();

    var id = identity();
    var opts = {
      region: id.region,
      regionLabel: B.regionLabel(id.region),
      category: id.category,
      categoryLabel: B.catLabel(id.category),
      length: normLength(state.aiLength)
    };

    window.BridgeAI.generatePressRelease(memo, opts).then(function (res) {
      $('#rTitle').value = res.title || '';
      $('#rSub').value = res.subtitle || '';
      $('#rBody').value = res.body || '';
      hideProofUndo();
      setAiNotes(res.notes || []);
      hideAiState();
      hidePreview();

      var info = '';
      var catOk = res.category && C.categories.some(function (c) { return c.key === res.category; });
      if (catOk) {
        if (!state.catTouched) {
          $('#rCat').value = res.category;
          info = 'AI 추천 분류를 ‘' + B.catLabel(res.category) + '’로 골랐습니다. 다르면 위 1단계에서 바꿔 주세요.';
        } else if ($('#rCat').value !== res.category) {
          info = 'AI는 ‘' + B.catLabel(res.category) + '’ 분류를 추천했어요. 기자가 고른 분류를 그대로 두었습니다.';
        }
      }
      setAiInfo(info);

      if (state.editingId) {
        var cur = findSub(state.editingId);
        setDraftBadge(cur ? STATUS[statusOf(cur)].label : '수정 중', cur ? STATUS[statusOf(cur)].cls : 'draft');
      } else {
        setDraftBadge('AI 초안', 'draft');
        setEditNotice('ai');
      }
      openDraftPanel(true);
      B.toast(state.aiNotes.length ? '보도자료를 만들었습니다. 확인 필요 메모도 함께 봐 주세요' : '보도자료를 만들었습니다. 확인하고 다듬어 주세요');
    }).catch(function (err) {
      console.warn('[bridge] AI failed', err);
      showAiError(window.BridgeAI.friendlyError(err));
      B.toast('AI가 보도자료를 만들지 못했어요');
    }).then(function () {
      state.aiBusy = false;
      btn.disabled = false; btn.textContent = label;
    });
  }

  /* ---------- 1단계 → 원본 메모 직접 쓰기 (AI 없이) ---------- */
  function runManual() {
    var author = requireAuthor();
    if (!author) return;
    var memo = currentRawMemo();
    state.manual = true;
    hideAiState();
    setAiInfo('');

    var body = $('#rBody').value;
    if (memo && !body.trim()) {
      $('#rBody').value = memo;
      hideProofUndo();
      setAiNotes([]);
      B.toast('메모를 본문으로 옮겼습니다. 직접 다듬어 주세요');
    } else if (memo && body.trim() && body.trim() !== memo) {
      B.toast('이미 쓰신 본문은 그대로 두었습니다. 직접 다듬어 주세요');
    } else {
      B.toast('직접 쓰기 화면을 열었습니다');
    }
    if (!state.editingId) {
      setEditNotice('manual');
      setDraftBadge('직접 쓰기', 'draft');
    }
    hidePreview();
    openDraftPanel(true);
  }

  /* ---------- 양식 읽기 · 비우기 ---------- */
  function collectForm() {
    var title = $('#rTitle').value.trim();
    var author = $('#rAuthor').value.trim();
    var body = $('#rBody').value.replace(/\s+$/, '');
    if (!author) { B.toast('기자명을 적어 주세요'); $('#rAuthor').focus(); return null; }
    if (!title) { B.toast('제목을 적어 주세요'); $('#rTitle').focus(); return null; }
    if (body.trim().length < BODY_MIN) { B.toast('본문을 ' + BODY_MIN + '자 이상 적어 주세요'); $('#rBody').focus(); return null; }
    return {
      title: title,
      subtitle: $('#rSub').value.trim(),
      category: $('#rCat').value || 'local',
      region: $('#rRegion').value || C.defaultRegion || 'gwangju',
      author: author,
      contact: $('#rContact').value.trim(),
      body: body,
      rawMemo: currentRawMemo().slice(0, MEMO_MAX),
      images: state.photos.map(function (p) { return { src: p.src, caption: p.caption || '' }; })
    };
  }

  function resetForm(clearIdentity) {
    state.editingId = null;
    state.photos = [];
    state.aiNotes = [];
    state.catTouched = false;
    state.manual = false;
    clearGuideFields();
    if ($('#rTitle')) $('#rTitle').value = '';
    if ($('#rSub')) $('#rSub').value = '';
    if ($('#rBody')) $('#rBody').value = '';
    if ($('#rCat')) $('#rCat').value = 'local';
    if ($('#rRegion')) $('#rRegion').value = C.defaultRegion || 'gwangju';
    if ($('#rContact')) $('#rContact').value = lsGet('bridge.reporterContact');
    if ($('#rImgFile')) $('#rImgFile').value = '';
    if (clearIdentity) {
      if ($('#rAuthor')) $('#rAuthor').value = '';
      if ($('#myNameFilter')) $('#myNameFilter').value = '';
    } else if ($('#rAuthor') && !$('#rAuthor').value.trim()) {
      $('#rAuthor').value = lsGet('bridge.reporterName');
    }
    updateMemoCount();
    setAiNotes([]);
    setAiInfo('');
    setEditNotice(null);
    hideAiState();
    hideProofUndo();
    hidePreview();
    setDraftBadge('');
    $('#rSubmitBtn').textContent = '데스크로 송출하기';
    $('#rRedoAi').style.display = '';
    $('#rCancelEdit').style.display = 'none';
    renderPhotos();
    closeDraftPanel();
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
    state.manual = false;
    state.catTouched = false;
    state.aiNotes = [];
    state.photos = (Array.isArray(sub.images) ? sub.images : []).map(function (p) {
      return { src: photoSrc(p), caption: photoCap(p) };
    }).filter(function (p) { return p.src; });
    if (!state.photos.length && sub.image) state.photos = [{ src: sub.image, caption: sub.imageCaption || '' }];

    /* 1단계: 기본 정보 + 원래 글감 */
    $('#rAuthor').value = sub.author || '';
    $('#rContact').value = sub.contact || '';
    $('#rCat').value = sub.category || 'local';
    if ($('#rRegion')) $('#rRegion').value = sub.region || C.defaultRegion || 'gwangju';
    setGuideFields(parseRawMemo(sub.rawMemo || ''));

    /* 2단계: 보도자료 본문 */
    $('#rTitle').value = sub.title || '';
    $('#rSub').value = sub.subtitle || '';
    $('#rBody').value = sub.body || '';
    hideProofUndo();
    setAiNotes([]);
    setAiInfo(sub.rawMemo ? '' : '처음 적은 글감이 저장되지 않은 글입니다. 1단계에 새 글감을 적고 ‘AI로 보도자료 만들기’로 다시 만들 수도 있어요.');

    setDraftBadge(STATUS[st].label, STATUS[st].cls);
    setEditNotice('edit', sub);
    $('#rSubmitBtn').textContent = st === 'revision_requested' ? '수정 내용 다시 송출' : '수정 내용 송출';
    $('#rRedoAi').style.display = '';
    $('#rCancelEdit').style.display = '';
    hidePreview();
    hideAiState();
    renderPhotos();
    openDraftPanel(true);
    B.toast('글을 불러왔습니다. 고친 뒤 다시 송출해 주세요');
  }

  /* ---------- 송출 / 다시 송출 ---------- */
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
        delete obj.id;
        return B.api.submissionSave(cur.id, obj).then(function () { return { resubmit: true }; });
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
        ? '수정한 내용을 다시 송출했습니다. 데스크의 승인을 기다립니다'
        : '데스크로 송출했습니다. 데스크가 확인한 뒤 승인·발행합니다');
      resetForm(false);
      return loadMine();
    }).catch(function (err) {
      console.warn('[bridge] submit failed', err);
      if (err && err.locked) {
        B.toast('승인·발행된 글은 고칠 수 없습니다. ‘수정 요청 남기기’를 이용해 주세요');
        resetForm(false);
        loadMine();
      } else if (err && err.notFound) {
        B.toast('송출 글을 찾을 수 없습니다. 목록을 새로 불러옵니다');
        resetForm(false);
        loadMine();
      } else {
        B.toast('송출에 실패했습니다. 연결을 확인하거나 잠시 후 다시 시도해 주세요');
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
      host.innerHTML = '<div class="rep-empty">기자명을 입력한 뒤 <b>새로고침</b>을 누르면 그 이름으로 송출한 글이 이곳에 모입니다.</div>';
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
        host.innerHTML = '<div class="rep-empty">기자명을 입력한 뒤 <b>새로고침</b>을 누르면 그 이름으로 송출한 글이 이곳에 모입니다.</div>';
        return;
      }
      host.innerHTML = '<div class="rep-empty">‘' + esc(fname) + '’ 이름으로 송출한 글이 아직 없습니다.<br>' +
        '<span style="color:var(--faint);font-size:12.5px">위 1단계에 글감을 적어 첫 보도자료를 만들어 보세요.</span></div>';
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
      if (!cur) { B.toast('송출 글을 찾을 수 없습니다'); loadMine(); return; }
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
      if (!window.confirm('「' + (cur.title || '제목 없음') + '」 송출 글을 정말 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
      return B.api.submissionRemove(id).then(function () {
        if (state.editingId === id) resetForm(false);
        B.toast('송출 글을 삭제했습니다');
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
    state.aiLength = normLength(lsGet('bridge.aiLength'));
    syncLengthUi();
    updateMemoCount();
    setStep(1);
    if ($('#myNameFilter').value.trim()) loadMine(); else renderMine();
  });

  if ($('#rLenOpts')) {
    $('#rLenOpts').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-len]');
      if (!b) return;
      setLength(b.getAttribute('data-len'));
    });
  }

  $('#rHlBtn').addEventListener('click', function () { toggleHighlight($('#rBody')); });
  $('#rPrevBtn').addEventListener('click', togglePreview);
  $('#rProofBtn').addEventListener('click', runProofread);
  $('#rProofUndo').addEventListener('click', undoProofread);
  /* 점검 뒤 기자가 칸을 직접 고치면 되돌리기 스냅샷은 쓰지 않습니다. */
  ['#rTitle', '#rSub', '#rBody'].forEach(function (sel) {
    $(sel).addEventListener('input', function () { if (state.proofSnapshot) hideProofUndo(); });
  });
  $('#rNotesToggle').addEventListener('click', toggleNotes);
  $('#rAiBtn').addEventListener('click', runAi);
  $('#rRedoAi').addEventListener('click', runAi);
  $('#rManualBtn').addEventListener('click', runManual);
  $('#rAiState').addEventListener('click', function (e) {
    if (e.target.closest('[data-manual]')) runManual();
  });
  $('#rBackStep1').addEventListener('click', function () {
    var memo = $('#rMemo');
    $('#stepMemo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (memo) setTimeout(function () { memo.focus(); }, 320);
  });
  $('#rSubmitBtn').addEventListener('click', submitForm);
  $('#rCancelEdit').addEventListener('click', function () { resetForm(false); B.toast('편집을 취소했습니다'); });
  $('#rResetBtn').addEventListener('click', function () { resetForm(false); B.toast('양식을 비웠습니다 (기자명·연락처는 그대로 둡니다)'); });

  $('#rMemo').addEventListener('input', updateMemoCount);
  $('#rCat').addEventListener('change', function () { state.catTouched = true; });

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
        if (!cur) { B.toast('송출 글을 찾을 수 없습니다'); loadMine(); return; }
        loadForEdit(cur);
      }).catch(function () { B.toast('송출 글을 불러오지 못했습니다'); });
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
    reload: loadMine,
    runAi: runAi,
    runManual: runManual,
    loadForEdit: loadForEdit
  };
})();
