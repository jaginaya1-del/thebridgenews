/* =========================================================
   더 브릿지 — 본문 듣기 (브라우저 내장 음성 · 무료)
   · window.speechSynthesis / ko-KR
   · 제목 + 부제 + 본문을 문단 단위로 읽고, 읽는 문단을 표시합니다.
   · 페이지를 떠나면 speechSynthesis.cancel()로 정리합니다.
   ========================================================= */
(function () {
  'use strict';

  var B = window.Bridge;
  if (!B) return;

  var synth = window.speechSynthesis;
  var Utter = window.SpeechSynthesisUtterance;
  var ok = !!(synth && Utter && typeof synth.speak === 'function');

  var SPEEDS = [{ v: 0.8, label: '느림' }, { v: 1.0, label: '보통' }, { v: 1.25, label: '빠름' }];
  var FEMALE = /(yuna|sora|sunhi|heami|seoyeon|jiyoung|jimin|nara|kyuri|yuri|eunji|hyeri|soyeon|한국의|female|여성)/i;
  var MALE = /(minsu|minjun|injoon|jihun|junwoo|male|남성)/i;

  var st = {
    list: [], i: 0, rate: 1, voice: null,
    playing: false, paused: false, gen: 0,
    open: false, mounted: false
  };

  var els = {};

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clean(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }

  /* ---------- 음성 목록 ---------- */
  function koVoices() {
    if (!ok) return [];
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
  function pushBlock(list, el) {
    var t = clean(el.textContent);
    if (!t) return;
    chunks(t).forEach(function (c) { list.push({ el: el, text: c }); });
  }
  function buildList() {
    var list = [];
    var head = $('.article-head h1');
    if (head) pushBlock(list, head);
    var sub = $('.article-head .a-sub');
    if (sub) pushBlock(list, sub);
    var host = $('.article-body');
    if (host) {
      $$('h2, h3, p, blockquote, li', host).forEach(function (el) {
        if (el.closest('.tts-skip')) return;
        pushBlock(list, el);
      });
    }
    return list;
  }

  /* ---------- 화면 ---------- */
  var PANEL_HTML =
    '<div class="tts-panel" id="ttsPanel" hidden>' +
      '<div class="tts-hd"><span class="tts-hk">본문 듣기</span>' +
        '<button class="tts-x" type="button" id="ttsClose" aria-label="닫기">×</button></div>' +
      '<div class="tts-bd">' +
        '<div class="tts-row">' +
          '<span class="tts-lb">목소리</span>' +
          '<div class="tts-pills" id="ttsVoices" role="radiogroup" aria-label="목소리 선택"></div>' +
        '</div>' +
        '<div class="tts-row">' +
          '<span class="tts-lb">말하기 속도</span>' +
          '<div class="tts-pills" id="ttsSpeeds" role="radiogroup" aria-label="말하기 속도">' +
            SPEEDS.map(function (s) {
              return '<label class="tts-pill"><input type="radio" name="ttsSpeed" value="' + s.v + '"' +
                (s.v === 1 ? ' checked' : '') + '><span>' + s.label + '</span></label>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<p class="tts-notice" id="ttsNotice" hidden></p>' +
        '<div class="tts-prog" id="ttsProg" hidden>' +
          '<span id="ttsProgTx">준비됨</span><i><b id="ttsProgBar"></b></i>' +
        '</div>' +
        '<div class="tts-acts">' +
          '<button class="tts-go" type="button" id="ttsGo">본문듣기 시작</button>' +
          '<button class="tts-stop" type="button" id="ttsStop" hidden>정지</button>' +
        '</div>' +
        '<p class="tts-foot">이동 통신망을 이용해 음성을 재생하면 별도의 데이터 통화료가 부과될 수 있습니다.</p>' +
      '</div>' +
    '</div>';

  var MINI_HTML =
    '<div class="tts-mini" id="ttsMini" hidden>' +
      '<span class="tm-k"><i aria-hidden="true">🔊</i> 본문 듣기</span>' +
      '<span class="tm-p" id="tmProg">1 / 1</span>' +
      '<button class="tm-b" type="button" id="tmPause" aria-label="일시정지">❙❙</button>' +
      '<button class="tm-b tm-x" type="button" id="tmStop" aria-label="정지">■</button>' +
    '</div>';

  function paintVoices() {
    if (!els.voices) return;
    var ko = koVoices();
    var note = '';
    if (!ok) {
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

  function paint() {
    var go = els.go;
    if (go) {
      go.textContent = !st.playing ? '본문듣기 시작' : (st.paused ? '이어 듣기' : '일시정지');
      go.classList.toggle('is-playing', st.playing);
    }
    if (els.stop) els.stop.hidden = !st.playing;
    if (els.prog) {
      els.prog.hidden = !st.playing;
      els.progTx.textContent = st.playing
        ? (st.paused ? '일시 정지 · ' : '읽는 중 · ') + Math.min(st.i + 1, st.list.length) + ' / ' + st.list.length + ' 문단'
        : '';
      els.progBar.style.width = st.list.length ? Math.round((st.i + 1) / st.list.length * 100) + '%' : '0%';
    }
    if (els.mini) {
      els.mini.hidden = !st.playing;
      els.mini.classList.toggle('is-paused', !!st.paused);
      els.tmProg.textContent = Math.min(st.i + 1, st.list.length) + ' / ' + st.list.length;
      els.tmPause.textContent = st.paused ? '▶' : '❙❙';
      els.tmPause.setAttribute('aria-label', st.paused ? '이어 듣기' : '일시정지');
    }
    if (els.toggle) els.toggle.classList.toggle('is-on', st.playing);
  }

  function clearMarks() {
    $$('.tts-on').forEach(function (n) { n.classList.remove('tts-on'); });
  }
  function markItem(i) {
    clearMarks();
    var item = st.list[i];
    if (!item || !item.el) return;
    item.el.classList.add('tts-on');
    var r = item.el.getBoundingClientRect();
    if (r.top < 72 || r.bottom > (window.innerHeight - 150)) {
      try { item.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      catch (e) { item.el.scrollIntoView(); }
    }
  }

  /* ---------- 재생 ---------- */
  function play(i) {
    if (!ok) return;
    if (i >= st.list.length) { finish('본문을 끝까지 들었습니다'); return; }
    st.i = i;
    var item = st.list[i];
    markItem(i);
    if (els.progTx) {
      els.progTx.textContent = (st.paused ? '일시 정지 · ' : '읽는 중 · ') + (i + 1) + ' / ' + st.list.length + ' 문단';
      els.progBar.style.width = Math.round((i + 1) / st.list.length * 100) + '%';
    }
    if (els.tmProg) els.tmProg.textContent = (i + 1) + ' / ' + st.list.length;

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

  function start() {
    if (!ok) { notice('이 브라우저는 본문 듣기를 지원하지 않습니다.'); return; }
    st.list = buildList();
    if (!st.list.length) { notice('읽을 본문을 찾지 못했습니다.'); return; }
    if (!st.voice) { var ko = koVoices(); if (ko.length) st.voice = ko[0]; }
    st.gen++;
    var wasSpeaking = false;
    try { wasSpeaking = !!(synth.speaking || synth.pending); synth.cancel(); } catch (e) {}
    st.i = 0; st.playing = true; st.paused = false;
    paint();
    if (els.notice && !els.notice.textContent) els.notice.hidden = true;
    /* 아이폰·아이패드는 '누른 직후'에 말해야 소리를 내 주므로, 바로 시작합니다.
       반면 크롬은 읽던 것을 끊은 직후 바로 말하면 무시할 때가 있어 잠깐 쉬었다 시작합니다. */
    if (wasSpeaking) setTimeout(function () { play(0); }, 120);
    else play(0);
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
      paintVoices();
      paint();
    }
  }

  function mount() {
    var host = $('#artTools');
    if (!host) return;
    host.insertAdjacentHTML('beforeend', PANEL_HTML);
    var oldMini = document.getElementById('ttsMini');
    if (oldMini && oldMini.parentNode) oldMini.parentNode.removeChild(oldMini);
    document.body.insertAdjacentHTML('beforeend', MINI_HTML);

    els.toggle = $('#ttsToggle');
    els.panel = $('#ttsPanel');
    els.voices = $('#ttsVoices');
    els.speeds = $('#ttsSpeeds');
    els.notice = $('#ttsNotice');
    els.prog = $('#ttsProg');
    els.progTx = $('#ttsProgTx');
    els.progBar = $('#ttsProgBar');
    els.go = $('#ttsGo');
    els.stop = $('#ttsStop');
    els.mini = $('#ttsMini');
    els.tmProg = $('#tmProg');
    els.tmPause = $('#tmPause');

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
      window.addEventListener('pagehide', function () { try { synth && synth.cancel(); } catch (e) {} });
      window.addEventListener('beforeunload', function () { try { synth && synth.cancel(); } catch (e) {} });
      if (ok && typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', function () { if (st.open) paintVoices(); });
      }
      st.mounted = true;
    }

    if (els.toggle) els.toggle.addEventListener('click', function () { setPanel(!st.open); });
    var cl = $('#ttsClose');
    if (cl) cl.addEventListener('click', function () { setPanel(false); });
    if (els.go) els.go.addEventListener('click', function () {
      if (!st.playing) start();
      else togglePause();
    });
    if (els.stop) els.stop.addEventListener('click', function () { stop('본문 듣기를 멈췄습니다'); });
    if (els.tmPause) els.tmPause.addEventListener('click', togglePause);
    var ts = $('#tmStop');
    if (ts) ts.addEventListener('click', function () { stop('본문 듣기를 멈췄습니다'); });

    if (els.speeds) {
      $$('input[name="ttsSpeed"]', els.speeds).forEach(function (r) {
        r.addEventListener('change', function () {
          st.rate = parseFloat(this.value) || 1;
          if (st.playing) restart();
        });
      });
    }

    paintVoices();
    paint();
    /* 음성 목록이 늦게 도착하는 브라우저(크롬) 대비 */
    if (ok && !koVoices().length) {
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        if (koVoices().length || tries > 10) { clearInterval(t); paintVoices(); }
      }, 300);
    }
  }

  window.BridgeTTS = { mount: mount, stop: function () { stop(); } };
})();
