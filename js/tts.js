/* =========================================================
   더 브릿지 — 본문 듣기
   · AI 음성 모드 : 미리 만들어 둔 Google AI 음성(Chirp 3: HD) MP3 재생
       - 목소리  여성(Aoede) / 남성(Charon) 자유 전환
       - 속도    느림 0.8x / 보통 1.0x / 빠름 1.25x  (누르는 즉시 playbackRate 반영)
   · 기본 모드    : 기기 내장 음성(speechSynthesis) — AI MP3가 아직 없는 기사에 자동 사용
   · 두 모드 모두 제목 + 부제 + 본문을 차례로 읽고, 읽는 문단을 옅게 표시합니다.
   ========================================================= */
(function () {
  'use strict';

  var B = window.Bridge;
  if (!B) return;

  var synth = window.speechSynthesis;
  var Utter = window.SpeechSynthesisUtterance;
  var okBrowser = !!(synth && Utter && typeof synth.speak === 'function');

  var AI_VOICES = [
    { key: 'f', label: '여성 · Aoede' },
    { key: 'm', label: '남성 · Charon' }
  ];
  var SPEEDS = [
    { v: 0.8, label: '느림 0.8x', short: '느림' },
    { v: 1.0, label: '보통 1.0x', short: '보통' },
    { v: 1.25, label: '빠름 1.25x', short: '빠름' }
  ];

  var FEMALE = /(yuna|sora|sunhi|heami|seoyeon|jiyoung|jimin|nara|kyuri|yuri|eunji|hyeri|soyeon|한국의|female|여성)/i;
  var MALE = /(minsu|minjun|injoon|jihun|junwoo|male|남성)/i;

  var st = {
    mode: 'browser',            /* 'ai' | 'browser' */
    audio: { f: '', m: '' },    /* 기사에 연결된 MP3 경로 */
    voiceKey: '',               /* 'f' | 'm' */
    el: null,                   /* <audio> */
    rate: 1,
    playing: false, paused: false,
    blocks: [], cum: [], total: 0, i: 0,
    list: [], voice: null, gen: 0,
    open: false, mounted: false,
    pendingRatio: -1, autoResume: false, switching: false,
    dur: 0
  };

  var els = {};

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clean(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function aiShort(key) { return key === 'm' ? '남성' : '여성'; }
  function hasAI() { return !!(st.audio.f || st.audio.m); }
  function aiUrl() { return st.audio[st.voiceKey] || st.audio.f || st.audio.m || ''; }

  /* ---------- 기기 내장 음성 목록 ---------- */
  function koVoices() {
    if (!okBrowser) return [];
    var all = [];
    try { all = synth.getVoices() || []; } catch (e) { all = []; }
    return all.filter(function (v) { return /^ko([-_]|$)/i.test(v.lang || ''); });
  }
  function genderOf(v) {
    var n = (v && v.name) || '';
    if (FEMALE.test(n)) return '여성';
    if (MALE.test(n)) return '남성';
    return '기본';
  }

  /* ---------- 읽을 문단 뽑기 ---------- */
  function sentences(t) {
    var res = [], buf = '', s = String(t || '');
    for (var i = 0; i < s.length; i++) {
      buf += s.charAt(i);
      var c = s.charAt(i);
      if ((c === '.' || c === '!' || c === '?' || c === '。' || c === '！' || c === '？') && /\s/.test(s.charAt(i + 1) || ' ')) {
        if (buf.trim()) res.push(buf.trim());
        buf = '';
      }
    }
    if (buf.trim()) res.push(buf.trim());
    return res.length ? res : [s];
  }
  function chunks(t, max) {
    max = max || 180;
    var out = [], cur = '';
    sentences(t).forEach(function (sent) {
      if (sent.length > max) {
        var piece = '';
        sent.split(' ').forEach(function (w) {
          if (!w) return;
          if ((piece + ' ' + w).trim().length > max) {
            if (piece.trim()) out.push(piece.trim());
            piece = w;
          } else {
            piece = piece ? piece + ' ' + w : w;
          }
        });
        if (piece.trim()) out.push(piece.trim());
        return;
      }
      if ((cur + ' ' + sent).trim().length > max) {
        if (cur.trim()) out.push(cur.trim());
        cur = sent;
      } else {
        cur = cur ? cur + ' ' + sent : sent;
      }
    });
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [clean(t)];
  }

  /* 본문에서 읽을 순서대로 문단(요소)을 모읍니다 — AI 음성 진행 표시에도 씁니다. */
  function collectBlocks() {
    var out = [];
    function push(el) {
      var t = clean(el.textContent);
      if (t) out.push({ el: el, text: t });
    }
    var head = $('.article-head h1');
    if (head) push(head);
    var sub = $('.article-head .a-sub');
    if (sub) push(sub);
    var host = $('.article-body');
    if (host) {
      $$('h2, h3, p, blockquote, li', host).forEach(function (el) {
        if (el.closest('.tts-skip')) return;
        push(el);
      });
    }
    return out;
  }
  function buildList() {
    var list = [];
    collectBlocks().forEach(function (b) {
      chunks(b.text).forEach(function (c) { list.push({ el: b.el, text: c }); });
    });
    return list;
  }
  function measureBlocks() {
    st.blocks = collectBlocks();
    st.cum = [];
    st.total = 0;
    st.blocks.forEach(function (b) {
      st.total += Math.max(1, b.text.length);
      st.cum.push(st.total);
    });
  }

  /* ---------- 화면 ---------- */
  function speedRow() {
    return '<div class="tts-row">' +
      '<span class="tts-lb">말하기 속도</span>' +
      '<div class="tts-pills" id="ttsSpeeds" role="radiogroup" aria-label="말하기 속도">' +
        SPEEDS.map(function (s) {
          return '<label class="tts-pill"><input type="radio" name="ttsSpeed" value="' + s.v + '"' +
            (s.v === 1 ? ' checked' : '') + '><span>' + (st.mode === 'ai' ? s.label : s.short) + '</span></label>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  function progRow() {
    return '<div class="tts-prog" id="ttsProg" hidden>' +
      '<span id="ttsProgTx">준비됨</span>' +
      (st.mode === 'ai' ? '<span class="tts-time" id="ttsTime">0:00 / 0:00</span>' : '') +
      '<i><b id="ttsProgBar"></b></i>' +
    '</div>';
  }

  function aiPanelHTML() {
    return '<div class="tts-panel tts-panel-ai" id="ttsPanel" hidden>' +
      '<div class="tts-hd"><span class="tts-hk">본문 듣기</span>' +
        '<span class="tts-ai">AI 음성 · Chirp 3: HD</span>' +
        '<button class="tts-x" type="button" id="ttsClose" aria-label="닫기">×</button></div>' +
      '<div class="tts-bd">' +
        '<div class="tts-row">' +
          '<span class="tts-lb">목소리</span>' +
          '<div class="tts-pills" id="ttsVoices" role="radiogroup" aria-label="목소리 선택">' +
            AI_VOICES.map(function (v) {
              var has = !!st.audio[v.key];
              return '<label class="tts-pill' + (has ? '' : ' is-off') + '">' +
                '<input type="radio" name="ttsVoice" value="' + v.key + '"' +
                (st.voiceKey === v.key && has ? ' checked' : '') + (has ? '' : ' disabled') + '>' +
                '<span>' + v.label + '</span></label>';
            }).join('') +
          '</div>' +
        '</div>' +
        speedRow() +
        '<p class="tts-notice" id="ttsNotice" hidden></p>' +
        progRow() +
        '<div class="tts-acts">' +
          '<button class="tts-go" type="button" id="ttsGo">AI 음성으로 듣기</button>' +
          '<button class="tts-stop" type="button" id="ttsStop" hidden>정지</button>' +
        '</div>' +
        '<p class="tts-foot">Google AI 음성(Chirp 3: HD)으로 미리 만들어 둔 음성입니다. 듣는 도중 목소리를 바꾸면 듣던 자리에서 이어집니다. 이동 통신망을 이용해 음성을 재생하면 별도의 데이터 통화료가 부과될 수 있습니다.</p>' +
      '</div>' +
    '</div>';
  }

  function browserPanelHTML() {
    return '<div class="tts-panel" id="ttsPanel" hidden>' +
      '<div class="tts-hd"><span class="tts-hk">본문 듣기</span>' +
        '<button class="tts-x" type="button" id="ttsClose" aria-label="닫기">×</button></div>' +
      '<div class="tts-bd">' +
        '<div class="tts-row">' +
          '<span class="tts-lb">목소리</span>' +
          '<div class="tts-pills" id="ttsVoices" role="radiogroup" aria-label="목소리 선택"></div>' +
        '</div>' +
        speedRow() +
        '<p class="tts-notice" id="ttsNotice" hidden></p>' +
        progRow() +
        '<div class="tts-acts">' +
          '<button class="tts-go" type="button" id="ttsGo">본문듣기 시작</button>' +
          '<button class="tts-stop" type="button" id="ttsStop" hidden>정지</button>' +
        '</div>' +
        '<p class="tts-foot">이동 통신망을 이용해 음성을 재생하면 별도의 데이터 통화료가 부과될 수 있습니다.</p>' +
      '</div>' +
    '</div>';
  }

  function miniHTML() {
    return '<div class="tts-mini" id="ttsMini" hidden>' +
      '<span class="tm-k"><i aria-hidden="true">🔊</i> <span id="tmLabel">본문 듣기</span></span>' +
      '<span class="tm-p" id="tmProg">1 / 1</span>' +
      '<button class="tm-b" type="button" id="tmPause" aria-label="일시정지">❙❙</button>' +
      '<button class="tm-b tm-x" type="button" id="tmStop" aria-label="정지">■</button>' +
    '</div>';
  }

  /* ---------- 기기 음성 목록 그리기 (기본 모드) ---------- */
  function paintVoices() {
    if (st.mode === 'ai' || !els.voices) return;
    var ko = koVoices();
    var note = '';
    if (!okBrowser) {
      els.voices.innerHTML = '<span class="tts-empty">이 브라우저는 본문 듣기를 지원하지 않습니다</span>';
      note = '크롬·삼성 인터넷 최신 버전에서 사용하실 수 있습니다.';
      if (els.go) els.go.disabled = true;
      return;
    }
    if (!ko.length) {
      els.voices.innerHTML = '<span class="tts-empty">한국어 음성을 찾지 못했습니다</span>';
      note = '기기에 한국어 음성이 설치되어 있지 않으면 읽기가 되지 않습니다. (설정 → 언어 → 텍스트 음성 변환)';
      if (els.go) els.go.disabled = true;
      return;
    }
    if (els.go) els.go.disabled = false;
    var only = ko.length === 1;
    if (only && !st.voice) st.voice = ko[0];
    els.voices.innerHTML = ko.map(function (v, i) {
      var g = genderOf(v);
      var name = (v.name || '한국어 음성').replace(/\s*[-–]\s*(Korean|ko[-_]KR).*/i, '').trim();
      var lbl = g === '기본' ? name : g + ' · ' + name;
      var on = (st.voice && v.voiceURI === st.voice.voiceURI) || (!st.voice && i === 0);
      return '<label class="tts-pill' + (only ? ' is-only' : '') + '">' +
        '<input type="radio" name="ttsVoice" value="' + i + '"' + (on ? ' checked' : '') + (only ? ' disabled' : '') + '>' +
        '<span>' + B.esc(lbl) + '</span></label>';
    }).join('');
    if (only) note = '이 기기에는 한국어 음성이 1개만 있어 목소리를 고를 수 없습니다.';
    els.notice.hidden = !note;
    els.notice.textContent = note;
    $$('input[name="ttsVoice"]', els.voices).forEach(function (r) {
      r.addEventListener('change', function () {
        var v = koVoices()[parseInt(this.value, 10)];
        if (!v) return;
        st.voice = v;
        if (st.playing) restart();
      });
    });
  }

  /* ---------- 상태 그리기 ---------- */
  function paint() {
    var ai = st.mode === 'ai';
    var go = els.go;
    if (go) {
      if (ai) go.textContent = !st.playing ? 'AI 음성으로 듣기' : (st.paused ? '이어 듣기' : '일시정지');
      else go.textContent = !st.playing ? '본문듣기 시작' : (st.paused ? '이어 듣기' : '일시정지');
      go.classList.toggle('is-playing', st.playing);
    }
    if (els.stop) els.stop.hidden = !st.playing;
    if (els.prog) els.prog.hidden = !st.playing;
    if (els.mini) {
      els.mini.hidden = !st.playing;
      els.mini.classList.toggle('is-paused', !!st.paused);
      if (els.tmLabel) els.tmLabel.textContent = ai ? ('AI 본문 듣기 · ' + aiShort(st.voiceKey)) : '본문 듣기';
      els.tmPause.textContent = st.paused ? '▶' : '❙❙';
      els.tmPause.setAttribute('aria-label', st.paused ? '이어 듣기' : '일시정지');
    }
    if (els.toggle) els.toggle.classList.toggle('is-on', st.playing);
    paintProg();
  }

  function paintProg() {
    var ai = st.mode === 'ai';
    var n = st.list.length || st.blocks.length || 1;
    var idx = Math.min(st.i + 1, n);
    if (els.progTx) {
      els.progTx.textContent = st.playing
        ? (st.paused ? '일시 정지 · ' : (ai ? 'AI 음성 재생 중 · ' : '읽는 중 · ')) + idx + ' / ' + n + ' 문단'
        : (ai ? 'AI 음성 준비됨' : '');
    }
    if (els.progBar) {
      var pct = 0;
      if (ai && st.dur) pct = Math.min(100, ((st.el ? st.el.currentTime : 0) / st.dur) * 100);
      else if (st.playing && n) pct = (idx / n) * 100;
      els.progBar.style.width = Math.round(pct) + '%';
    }
    if (els.time && ai) {
      var cur = st.el ? (st.el.currentTime || 0) : 0;
      els.time.textContent = fmtTime(cur) + ' / ' + fmtTime(st.dur);
    }
    if (els.tmProg) {
      if (ai) {
        els.tmProg.textContent = fmtTime(st.el ? st.el.currentTime : 0) + ' / ' + fmtTime(st.dur);
        els.tmProg.classList.add('is-time');
      } else {
        els.tmProg.textContent = idx + ' / ' + n;
      }
    }
  }

  function clearMarks() {
    $$('.tts-on').forEach(function (n) { n.classList.remove('tts-on'); });
  }
  function markItem(i) {
    clearMarks();
    var item = st.mode === 'ai' ? st.blocks[i] : st.list[i];
    if (!item || !item.el) return;
    item.el.classList.add('tts-on');
    var r = item.el.getBoundingClientRect();
    if (r.top < 72 || r.bottom > (window.innerHeight - 150)) {
      try { item.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      catch (e) { item.el.scrollIntoView(); }
    }
  }

  /* =========================================================
     AI 음성 재생
     ========================================================= */
  function ensureAudio() {
    if (st.el) return st.el;
    var el = new Audio();
    el.preload = 'metadata';
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('play', function () {
      st.playing = true; st.paused = false; paint();
    });
    el.addEventListener('pause', function () {
      if (!st.playing || st.switching) return;
      st.paused = true; paint();
    });
    el.addEventListener('ended', function () { finishAI('본문을 끝까지 들었습니다'); });
    el.addEventListener('error', onAudioError);
    st.el = el;
    return el;
  }

  function applyRate(el) {
    if (!el) return;
    try { el.defaultPlaybackRate = st.rate; el.playbackRate = st.rate; } catch (e) {}
  }

  function onMeta() {
    var el = st.el;
    if (!el) return;
    st.dur = el.duration || 0;
    applyRate(el);   /* 파일을 바꿔 실을 때 재생 속도가 기본값으로 돌아가므로 다시 적용 */
    if (st.pendingRatio >= 0 && st.dur) {
      var t = st.pendingRatio * st.dur;
      try { el.currentTime = Math.max(0, Math.min(t, st.dur - 0.25)); } catch (e) {}
    }
    st.pendingRatio = -1;
    st.switching = false;
    if (st.autoResume) {
      st.autoResume = false;
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
    }
    paintProg();
  }

  function onTime() {
    var el = st.el;
    if (!el || !st.dur) return;
    var frac = Math.min(1, (el.currentTime || 0) / st.dur);
    if (st.blocks.length && st.total) {
      var target = frac * st.total, idx = 0;
      for (var i = 0; i < st.cum.length; i++) {
        idx = i;
        if (target <= st.cum[i]) break;
      }
      if (idx !== st.i || !$('.tts-on')) { st.i = idx; markItem(idx); }
    }
    paintProg();
  }

  function onAudioError() {
    if (!st.audio.f && !st.audio.m) return;
    if (st.fallbackDone) return;
    st.fallbackDone = true;
    var blocks = st.blocks, at = 0, cur = st.i;
    stopAI();
    /* AI 파일에 문제가 있으면 같은 자리에서 기본(기기) 음성으로 물러섭니다. */
    st.mode = 'browser';
    remountPanel();
    var list = st.list = buildList();
    if (blocks[cur]) {
      for (var k = 0; k < list.length; k++) {
        if (list[k].el === blocks[cur].el) { at = k; break; }
      }
    }
    B.toast('AI 음성을 불러오지 못해 기기 음성으로 읽습니다.');
    start(at);
  }

  function aiStart() {
    if (!hasAI()) { notice('이 기사에는 아직 AI 음성이 연결되지 않았습니다.'); return; }
    var el = ensureAudio();
    var url = aiUrl();
    if (!url) { notice('이 기사에는 아직 AI 음성이 연결되지 않았습니다.'); return; }
    if (!st.blocks.length) measureBlocks();
    st.list = [];
    if (el.getAttribute('src') !== url) {
      st.pendingRatio = -1;
      st.dur = 0;
      el.src = url;
    } else {
      st.dur = el.duration || st.dur || 0;
      if (el.ended || (st.dur && el.currentTime >= st.dur - 0.3)) {
        try { el.currentTime = 0; } catch (e) {}
      }
    }
    applyRate(el);
    if (els.notice) { els.notice.hidden = true; els.notice.textContent = ''; }
    st.playing = true; st.paused = false;
    paint();
    var p = el.play();
    if (p && p.catch) p.catch(function (err) {
      if (err && err.name === 'NotAllowedError') {
        st.playing = false; paint();
        notice('브라우저가 소리를 잠시 막았습니다. 화면을 한 번 누른 뒤 다시 시작해 주세요.');
      }
    });
  }

  function aiTogglePause() {
    var el = st.el;
    if (!el) return;
    if (st.paused) {
      st.paused = false; st.playing = true;
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
    } else {
      st.paused = true;
      try { el.pause(); } catch (e) {}
    }
    paint();
  }

  function stopAI(msg) {
    st.playing = false; st.paused = false;
    if (st.el) {
      try { st.el.pause(); st.el.currentTime = 0; } catch (e) {}
    }
    clearMarks();
    st.i = 0;
    paint();
    if (msg) B.toast(msg);
  }

  function finishAI(msg) {
    st.playing = false; st.paused = false;
    clearMarks();
    st.i = 0;
    paint();
    if (msg) B.toast(msg);
  }

  function switchVoice(key) {
    if (!st.audio[key]) return;
    var el = st.el;
    var started = !!(el && el.getAttribute('src'));
    var wasPlaying = st.playing && !st.paused;
    var ratio = (el && el.duration) ? (el.currentTime || 0) / el.duration : 0;
    st.voiceKey = key;
    if (started) {
      st.pendingRatio = ratio;
      st.autoResume = wasPlaying;
      st.switching = true;
      el.src = st.audio[key];
      try { el.load(); } catch (e) {}
      applyRate(el);
      if (!wasPlaying) { st.playing = false; st.paused = false; st.autoResume = false; st.pendingRatio = -1; }
    }
    paint();
    if (wasPlaying) B.toast(aiShort(key) + ' 목소리로 이어 듣습니다');
  }

  /* =========================================================
     기기 내장 음성 재생 (기본 모드)
     ========================================================= */
  function play(i) {
    if (!okBrowser) return;
    if (i >= st.list.length) { finish('본문을 끝까지 들었습니다'); return; }
    st.i = i;
    var item = st.list[i];
    markItem(i);
    paintProg();

    var u;
    try { u = new Utter(item.text); } catch (e) { finish('이 기기에서는 음성을 재생할 수 없습니다'); return; }
    u.lang = 'ko-KR';
    u.rate = st.rate;
    if (st.voice) { u.voice = st.voice; if (st.voice.lang) u.lang = st.voice.lang; }
    var g = st.gen;
    u.onstart = function () {
      if (g !== st.gen) return;
      st.playing = true; st.paused = false;
      paint();
    };
    u.onend = function () {
      if (g !== st.gen) return;
      play(i + 1);
    };
    u.onerror = function (e) {
      if (g !== st.gen) return;
      var err = (e && e.error) || '';
      if (err === 'interrupted' || err === 'canceled') return;
      if (err === 'not-allowed') { finish('브라우저가 소리를 잠시 막았습니다. 화면을 한 번 누른 뒤 다시 시작해 주세요.'); return; }
      play(i + 1);
    };
    try { synth.speak(u); } catch (e) { finish('본문 듣기를 시작하지 못했습니다'); }
  }

  function start(from) {
    if (!okBrowser) { notice('이 브라우저는 본문 듣기를 지원하지 않습니다.'); return; }
    st.list = buildList();
    if (!st.list.length) { notice('읽을 본문을 찾지 못했습니다.'); return; }
    if (!st.voice) { var ko = koVoices(); if (ko.length) st.voice = ko[0]; }
    st.gen++;
    var wasSpeaking = false;
    try { wasSpeaking = !!(synth.speaking || synth.pending); synth.cancel(); } catch (e) {}
    var at = (typeof from === 'number' && from > 0 && from < st.list.length) ? from : 0;
    st.i = at; st.playing = true; st.paused = false;
    paint();
    if (els.notice && !els.notice.textContent) els.notice.hidden = true;
    /* 아이폰·아이패드는 '누른 직후'에 말해야 소리를 내 주므로, 바로 시작합니다.
       반면 크롬은 읽던 것을 끊은 직후 바로 말하면 무시할 때가 있어 잠깐 쉬었다 시작합니다. */
    if (wasSpeaking) setTimeout(function () { play(at); }, 120);
    else play(at);
  }
  function togglePause() {
    if (!st.playing) return;
    try {
      if (!st.paused) { synth.pause(); st.paused = true; }
      else { synth.resume(); st.paused = false; }
    } catch (e) {}
    paint();
  }
  function stop(msg) {
    st.gen++;
    try { synth.cancel(); } catch (e) {}
    st.playing = false; st.paused = false;
    clearMarks();
    paint();
    if (msg) B.toast(msg);
  }
  function finish(msg) {
    stop();
    if (msg) B.toast(msg);
  }
  function restart() {
    var at = st.i;
    st.gen++;
    try { synth.cancel(); } catch (e) {}
    st.playing = true; st.paused = false;
    paint();
    setTimeout(function () { play(at); }, 80);
  }
  function notice(msg) {
    if (!els.notice) { B.toast(msg); return; }
    els.notice.hidden = false;
    els.notice.textContent = msg;
  }

  /* ---------- 열고 닫기 ---------- */
  function setPanel(open) {
    st.open = open;
    if (els.panel) els.panel.hidden = !open;
    if (els.toggle) els.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (st.mode === 'ai') paint();
      else paintVoices();
      paint();
    }
  }

  function cacheEls() {
    els.toggle = $('#ttsToggle');
    els.panel = $('#ttsPanel');
    els.voices = $('#ttsVoices');
    els.speeds = $('#ttsSpeeds');
    els.notice = $('#ttsNotice');
    els.prog = $('#ttsProg');
    els.progTx = $('#ttsProgTx');
    els.progBar = $('#ttsProgBar');
    els.time = $('#ttsTime');
    els.go = $('#ttsGo');
    els.stop = $('#ttsStop');
    els.mini = $('#ttsMini');
    els.tmLabel = $('#tmLabel');
    els.tmProg = $('#tmProg');
    els.tmPause = $('#tmPause');
  }

  function wire() {
    if (els.toggle) els.toggle.addEventListener('click', function () { setPanel(!st.open); });
    var cl = $('#ttsClose');
    if (cl) cl.addEventListener('click', function () { setPanel(false); });
    if (els.go) els.go.addEventListener('click', function () {
      if (st.mode === 'ai') {
        if (!st.playing) aiStart(); else aiTogglePause();
      } else {
        if (!st.playing) start(); else togglePause();
      }
    });
    if (els.stop) els.stop.addEventListener('click', function () {
      if (st.mode === 'ai') stopAI('본문 듣기를 멈췄습니다');
      else stop('본문 듣기를 멈췄습니다');
    });
    if (els.tmPause) els.tmPause.addEventListener('click', function () {
      if (st.mode === 'ai') aiTogglePause(); else togglePause();
    });
    var ts = $('#tmStop');
    if (ts) ts.addEventListener('click', function () {
      if (st.mode === 'ai') stopAI('본문 듣기를 멈췄습니다');
      else stop('본문 듣기를 멈췄습니다');
    });

    if (els.speeds) {
      $$('input[name="ttsSpeed"]', els.speeds).forEach(function (r) {
        r.addEventListener('change', function () {
          st.rate = parseFloat(this.value) || 1;
          if (st.mode === 'ai') {
            applyRate(st.el);   /* 재생 중이면 즉시 반영 */
            B.toast('말하기 속도 ' + st.rate + '배');
          } else if (st.playing) {
            restart();
          }
        });
      });
    }

    if (st.mode === 'ai' && els.voices) {
      $$('input[name="ttsVoice"]', els.voices).forEach(function (r) {
        r.addEventListener('change', function () { switchVoice(this.value); });
      });
    }
  }

  function remountPanel() {
    var host = $('#artTools');
    if (!host) return;
    var old = document.getElementById('ttsPanel');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var oldMini = document.getElementById('ttsMini');
    if (oldMini && oldMini.parentNode) oldMini.parentNode.removeChild(oldMini);
    host.insertAdjacentHTML('beforeend', st.mode === 'ai' ? aiPanelHTML() : browserPanelHTML());
    document.body.insertAdjacentHTML('beforeend', miniHTML());
    cacheEls();
    wire();
    if (st.mode === 'browser') paintVoices();
    paint();
    setPanel(st.open);
  }

  function mount(article) {
    var host = $('#artTools');
    if (!host) return;

    var a = article || {};
    st.audio = { f: a.audioFemaleUrl || '', m: a.audioMaleUrl || '' };
    if (!st.audio[st.voiceKey]) st.voiceKey = st.audio.f ? 'f' : (st.audio.m ? 'm' : '');
    st.mode = hasAI() ? 'ai' : 'browser';
    st.fallbackDone = false;

    remountPanel();

    if (!st.mounted) {
      document.addEventListener('click', function (e) {
        if (!st.open) return;
        if (els.panel && els.panel.contains(e.target)) return;
        if (els.toggle && els.toggle.contains(e.target)) return;
        setPanel(false);
      }, true);
      document.addEventListener('keydown', function (e) {
        if (st.open && (e.key === 'Escape' || e.keyCode === 27)) setPanel(false);
      });
      window.addEventListener('pagehide', function () {
        try { if (st.el) st.el.pause(); } catch (e) {}
        try { synth && synth.cancel(); } catch (e) {}
      });
      window.addEventListener('beforeunload', function () {
        try { if (st.el) st.el.pause(); } catch (e) {}
        try { synth && synth.cancel(); } catch (e) {}
      });
      if (okBrowser && typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', function () { if (st.open) paintVoices(); });
      }
      st.mounted = true;
    }

    if (st.mode === 'browser') {
      /* 음성 목록이 늦게 도착하는 브라우저(크롬) 대비 */
      if (okBrowser && !koVoices().length) {
        var tries = 0;
        var t = setInterval(function () {
          tries++;
          if (koVoices().length || tries > 10) { clearInterval(t); paintVoices(); }
        }, 300);
      }
    }
    paint();
  }

  window.BridgeTTS = {
    mount: mount,
    stop: function () {
      if (st.mode === 'ai') stopAI(); else stop();
    },
    /* 화면 확인용 상태(재생 위치·속도·목소리) — 기사 내용은 담지 않습니다. */
    status: function () {
      return {
        mode: st.mode,
        voice: st.voiceKey,
        playing: st.playing,
        paused: st.paused,
        rate: st.el ? st.el.playbackRate : st.rate,
        time: st.el ? Math.round((st.el.currentTime || 0) * 10) / 10 : 0,
        duration: Math.round(st.dur * 10) / 10,
        src: st.el ? (st.el.getAttribute('src') || '') : ''
      };
    }
  };
})();
