/* =========================================================
   더 브릿지 — 기사제보 · 후원하기 (모달)
   · 로그인 없이 누구나 이용
   · 제보는 Firebase Realtime Database(/tips)에 저장 → admin.html에서 확인
   ========================================================= */
(function () {
  'use strict';
  var B = window.Bridge, C = B.cfg;
  var $ = B.$, esc = B.esc;

  var BANK = { bank: '우리은행', number: '1002-632-219308', owner: '길성은' };
  var EMAIL = C.site.email;
  var TIP = 'tipModal', FUND = 'fundModal';
  var COOLDOWN = 20000;

  /* ---------------- 모달 마크업 ---------------- */
  function tipModalHTML() {
    return '' +
    '<div class="modal" id="' + TIP + '" role="dialog" aria-modal="true" aria-labelledby="tipModalTitle">' +
      '<div class="modal-card narrow">' +
        '<div class="modal-head">' +
          '<h2 id="tipModalTitle">기사제보</h2>' +
          '<button class="x" type="button" data-eng-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<p class="eng-lead">동네에서 보고 들은 일, 알려 주실 이야기가 있나요? 작은 제보 하나가 <b>더 브릿지</b>의 기사가 됩니다. 회원가입 없이 바로 보내실 수 있습니다.</p>' +
          '<form class="tip-form" id="tipForm" novalidate>' +
            '<div class="row2">' +
              '<div class="field">' +
                '<label for="tipName">제보자 이름 <span class="hint">또는 닉네임</span></label>' +
                '<input class="input" id="tipName" maxlength="40" placeholder="예) 김광주 / 골목지기">' +
              '</div>' +
              '<div class="field">' +
                '<label for="tipContact">연락처·이메일 <span class="hint">선택</span></label>' +
                '<input class="input" id="tipContact" maxlength="80" placeholder="사실 확인 때 연락드립니다">' +
              '</div>' +
            '</div>' +
            '<div class="field">' +
              '<label for="tipTitle">제보 제목</label>' +
              '<input class="input" id="tipTitle" maxlength="100" placeholder="한 줄로 알려 주세요">' +
            '</div>' +
            '<div class="field">' +
              '<label for="tipBody">제보 내용</label>' +
              '<textarea class="textarea" id="tipBody" maxlength="3000" placeholder="언제, 어디서, 어떤 일이 있었는지 적어 주시면 취재에 큰 도움이 됩니다."></textarea>' +
            '</div>' +
            '<p class="hp-field" aria-hidden="true"><label for="tipSite">홈페이지</label>' +
              '<input id="tipSite" tabindex="-1" autocomplete="off"></p>' +
            '<label class="consent"><input type="checkbox" id="tipAgree">' +
              '<span>제보 접수와 사실 확인을 위해 이름·연락처를 수집·이용하는 데 동의합니다. <a href="#privacy" data-legal="privacy">개인정보처리방침</a></span>' +
            '</label>' +
            '<button class="btn accent block" type="submit" id="tipSubmit">제보 보내기</button>' +
          '</form>' +
          '<div class="tip-done" id="tipDone" hidden></div>' +
          '<p class="tip-alt">사진이나 자료가 있거나 급한 소식이면 <b><a href="mailto:' + esc(EMAIL) + '">' + esc(EMAIL) + '</a></b>으로 보내 주셔도 됩니다. 제보자의 신원은 취재 과정에서 보호합니다.</p>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function fundModalHTML() {
    return '' +
    '<div class="modal" id="' + FUND + '" role="dialog" aria-modal="true" aria-labelledby="fundModalTitle">' +
      '<div class="modal-card narrow">' +
        '<div class="modal-head">' +
          '<h2 id="fundModalTitle">후원하기</h2>' +
          '<button class="x" type="button" data-eng-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div class="fund-kicker">Support The Bridge</div>' +
          '<h3 class="fund-title">「더 브릿지」의 취재를<br>커피 한 잔으로 응원해 주세요</h3>' +
          '<p class="eng-lead">더 브릿지는 광고가 아니라 독자의 응원으로 지역의 이야기를 기록하는 <b>독립 지역 매체</b>입니다. 보내 주신 후원금은 취재를 다니는 발걸음과 사진·기록 장비, 홈페이지 운영에 쓰입니다.</p>' +
          '<p class="eng-lead small">이 후원은 공익을 위한 모금이 아니라, 「더 브릿지」의 취재와 운영을 응원하는 후원입니다. 금액과 관계없이 마음을 담아 주시면 큰 힘이 됩니다.</p>' +
          '<div class="bank-box">' +
            '<div class="bk-main">' +
              '<span class="bk-l">후원 계좌</span>' +
              '<span class="bk-no" id="bankNo">' + esc(BANK.number) + '</span>' +
              '<span class="bk-owner">' + esc(BANK.bank) + ' · 예금주 ' + esc(BANK.owner) + '</span>' +
            '</div>' +
            '<button class="btn accent sm copy-btn" type="button" id="copyBank">계좌번호 복사</button>' +
          '</div>' +
          '<ul class="fund-use">' +
            '<li>취재 교통비와 현장 방문</li>' +
            '<li>사진·기록 장비와 홈페이지 운영</li>' +
            '<li>지역의 이야기를 오래 남기는 기록 작업</li>' +
          '</ul>' +
          '<p class="tip-alt">후원 확인이나 영수증이 필요하시면 <b><a href="mailto:' + esc(EMAIL) + '">' + esc(EMAIL) + '</a></b>으로 성함과 함께 알려 주세요. 보내 주신 마음은 기사로 갚겠습니다.</p>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function build() {
    if (document.getElementById(TIP)) return;
    var frag = document.createElement('div');
    frag.innerHTML = tipModalHTML() + fundModalHTML();
    while (frag.firstChild) document.body.appendChild(frag.firstChild);
  }

  /* ---------------- 열기 / 닫기 ---------------- */
  function open(id) {
    var m = document.getElementById(id);
    if (!m) return;
    if (id === TIP) {
      var d = document.getElementById('tipDone');
      if (d && !d.hidden) resetTip();
    }
    closeOther(id);
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
    try {
      history.replaceState(null, '', location.pathname + location.search + (id === TIP ? '#tip' : '#support'));
    } catch (e) {}
    setTimeout(function () {
      var f = id === TIP ? m.querySelector('#tipName') : m.querySelector('#copyBank');
      if (f) f.focus();
    }, 80);
  }

  function close(id) {
    var m = document.getElementById(id);
    if (!m) return;
    var wasOpen = m.classList.contains('open');
    m.classList.remove('open');
    if (wasOpen && id === TIP && submitted) resetTip();
    var still = document.querySelector('.modal.open');
    document.body.style.overflow = still ? 'hidden' : '';
    if (wasOpen && /^#(tip|support)$/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }

  function closeOther(id) {
    [TIP, FUND].forEach(function (k) { if (k !== id) { var m = document.getElementById(k); if (m) m.classList.remove('open'); } });
  }

  /* ---------------- 제보 보내기 ---------------- */
  var submitted = '';

  function resetTip() {
    var f = document.getElementById('tipForm');
    if (f) { f.reset(); f.hidden = false; }
    var d = document.getElementById('tipDone');
    if (d) { d.hidden = true; d.innerHTML = ''; }
    submitted = '';
  }

  function tipDone(code) {
    submitted = code || 'sent';
    var f = document.getElementById('tipForm');
    var d = document.getElementById('tipDone');
    if (!d) return;
    if (f) f.hidden = true;
    d.hidden = false;
    d.innerHTML = '<span class="td-en">Received</span>' +
      '<h3>제보가 접수되었습니다</h3>' +
      '<p>보내 주신 내용은 확인한 뒤 취재에 반영하겠습니다.<br>연락처를 남겨 주시면 사실 확인을 위해 연락드리겠습니다.</p>' +
      '<p class="td-code">접수번호 <b>' + esc(code || '접수 완료') + '</b></p>' +
      '<p><button class="btn ghost sm" type="button" id="tipAgain">새 제보 보내기</button></p>';
    var ag = document.getElementById('tipAgain');
    if (ag) ag.addEventListener('click', resetTip);
    setTimeout(function () { var c = document.getElementById('tipAgain'); if (c) c.focus(); }, 60);
  }

  function submitTip(e) {
    e.preventDefault();
    var name = document.getElementById('tipName').value.trim();
    var contact = document.getElementById('tipContact').value.trim();
    var title = document.getElementById('tipTitle').value.trim();
    var body = document.getElementById('tipBody').value.trim();

    if (!name) { B.toast('이름 또는 닉네임을 적어 주세요'); document.getElementById('tipName').focus(); return; }
    if (!title) { B.toast('제보 제목을 적어 주세요'); document.getElementById('tipTitle').focus(); return; }
    if (body.length < 10) { B.toast('제보 내용을 10자 이상 적어 주세요'); document.getElementById('tipBody').focus(); return; }
    if (!document.getElementById('tipAgree').checked) { B.toast('개인정보 수집·이용에 동의해 주세요'); return; }
    if (document.getElementById('tipSite').value) { tipDone(''); return; }  /* 자동 입력: 조용히 무시 */

    var last = 0;
    try { last = +(localStorage.getItem('bridge.tipAt') || 0); } catch (err) {}
    if (Date.now() - last < COOLDOWN) { B.toast('방금 제보를 보내셨습니다. 잠시 후 다시 보내 주세요'); return; }

    var btn = document.getElementById('tipSubmit');
    btn.disabled = true; btn.textContent = '보내는 중…';

    B.api.tipPost({
      name: name,
      contact: contact,
      title: title,
      message: body,
      status: 'new',
      createdAt: Date.now(),
      page: location.pathname
    }).then(function (res) {
      try { localStorage.setItem('bridge.tipAt', String(Date.now())); } catch (err) {}
      var key = res && (res.name || res.id) ? String(res.name || res.id) : '';
      tipDone(key.slice(-6).toUpperCase());
      B.toast('제보를 보냈습니다. 고맙습니다');
    }).catch(function (err) {
      console.warn('[bridge] tip failed', err);
      B.toast('제보를 보내지 못했습니다. 잠시 후 다시 시도하시거나 이메일로 보내 주세요');
    }).then(function () {
      btn.disabled = false; btn.textContent = '제보 보내기';
    });
  }

  /* ---------------- 계좌번호 복사 ---------------- */
  function copyBank(btn) {
    var text = BANK.number;
    function doneBtn() {
      btn.textContent = '복사되었습니다 ✓';
      btn.classList.add('done');
      B.toast('계좌번호를 복사했습니다 · ' + BANK.bank + ' ' + text);
      setTimeout(function () {
        btn.textContent = '계좌번호 복사';
        btn.classList.remove('done');
      }, 2600);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      if (ok) doneBtn();
      else B.toast('복사가 안 되면 계좌번호를 길게 눌러 선택해 주세요');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(doneBtn, fallback);
    } else fallback();
  }

  /* ---------------- 이벤트 ---------------- */
  function wire() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-tip-open]')) { e.preventDefault(); open(TIP); return; }
      if (t.closest('[data-fund-open]')) { e.preventDefault(); open(FUND); return; }

      var x = t.closest('[data-eng-close]');
      if (x) {
        e.preventDefault();
        var m = x.closest('.modal');
        if (m) close(m.id);
        return;
      }
      var cb = t.closest('#copyBank');
      if (cb) { e.preventDefault(); copyBank(cb); return; }

      /* 제보·후원 창 안의 개인정보처리방침 링크 → 창을 닫고 약관 창으로 */
      if (t.closest('.modal [data-legal]')) {
        close(TIP); close(FUND);
        return;
      }
      /* 바깥(어두운 배경)을 누르면 닫기 */
      if (t.classList && t.classList.contains('modal') && (t.id === TIP || t.id === FUND)) {
        close(t.id);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      close(TIP); close(FUND);
    });

    var form = document.getElementById('tipForm');
    if (form) form.addEventListener('submit', submitTip);
  }

  /* ---------------- 시작 ---------------- */
  build();
  wire();

  document.addEventListener('DOMContentLoaded', function () {
    var h = location.hash.replace('#', '');
    if (h === 'tip') setTimeout(function () { open(TIP); }, 300);
    if (h === 'support' || h === 'fund') setTimeout(function () { open(FUND); }, 300);
  });

  window.BridgeEngage = { openTip: function () { open(TIP); }, openFund: function () { open(FUND); } };
})();
