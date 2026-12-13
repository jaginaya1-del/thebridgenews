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
  var TIP = 'tipModal', FUND = 'fundModal', AD = 'adModal';
  var COOLDOWN = 20000;

  /* 지역 선택 옵션 */
  function regionOptions(sel) {
    var opts = '<option value="">선택 안 함</option>';
    (C.regions || []).forEach(function (r) {
      if (r.key === 'all') return;
      opts += '<option value="' + esc(r.key) + '"' + (r.key === sel ? ' selected' : '') + '>' + esc(r.label) + '</option>';
    });
    return opts;
  }
  function adSlotOptions() {
    return ((C.ads && C.ads.slots) || []).map(function (s) {
      return '<option value="' + esc(s.key) + '">' + esc(s.label) + '</option>';
    }).join('') + '<option value="any">어디든 / 아직 미정</option>';
  }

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
          '<p class="eng-lead">동네에서 보고 들은 일, 알려 주실 이야기가 있나요? 전국 어디서나 좋습니다. 작은 제보 하나가 <b>더 브릿지</b>의 기사가 됩니다. 회원가입 없이 바로 보내실 수 있습니다.</p>' +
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
            '<div class="row2">' +
              '<div class="field">' +
                '<label for="tipType">누구의 글인가요</label>' +
                '<select class="select" id="tipType">' +
                  '<option value="제보">현장 제보</option>' +
                  '<option value="기고">기고·칼럼</option>' +
                  '<option value="인터뷰">인터뷰·취재 요청</option>' +
                '</select>' +
              '</div>' +
              '<div class="field">' +
                '<label for="tipRegion">지역 <span class="hint">선택</span></label>' +
                '<select class="select" id="tipRegion">' + regionOptions('') + '</select>' +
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

  function adModalHTML() {
    return '' +
    '<div class="modal" id="' + AD + '" role="dialog" aria-modal="true" aria-labelledby="adModalTitle">' +
      '<div class="modal-card narrow">' +
        '<div class="modal-head">' +
          '<h2 id="adModalTitle">광고·제휴 문의</h2>' +
          '<button class="x" type="button" data-eng-close aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div class="fund-kicker">Advertise · Sponsored</div>' +
          '<h3 class="fund-title">지역의 독자에게<br>정직하게 알리는 광고를 합니다</h3>' +
          '<p class="eng-lead">더 브릿지의 지면 광고는 기사 사이에 조용히 놓이는 <b>신문 지면 형식</b>입니다. 팝업이나 화려한 배너 대신, 읽는 사람의 흐름을 방해하지 않는 자리에 보내 주신 광고를 올려 드립니다.</p>' +
          '<ul class="ad-slots-note">' +
            '<li><b>1면 사이드바</b> — 메인 첫 화면 오른쪽 하단</li>' +
            '<li><b>지면 중간 띠</b> — 메인 기사 사이 가로 띠</li>' +
            '<li><b>기사 하단</b> — 기사를 다 읽은 독자 바로 아래</li>' +
          '</ul>' +
          '<form class="tip-form" id="adForm" novalidate>' +
            '<div class="row2">' +
              '<div class="field">' +
                '<label for="adName">상호·이름 <span class="hint">필수</span></label>' +
                '<input class="input" id="adName" maxlength="60" placeholder="예) 라망도르 / 길성은">' +
              '</div>' +
              '<div class="field">' +
                '<label for="adContact">연락처·이메일</label>' +
                '<input class="input" id="adContact" maxlength="80" placeholder="연락 받으실 곳">' +
              '</div>' +
            '</div>' +
            '<div class="field">' +
              '<label for="adSlot">희망 위치</label>' +
              '<select class="select" id="adSlot">' + adSlotOptions() + '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label for="adBody">알리고 싶은 내용 <span class="hint">필수</span></label>' +
              '<textarea class="textarea" id="adBody" maxlength="2000" placeholder="어떤 가게·브랜드인지, 전하고 싶은 문구나 기간을 적어 주세요."></textarea>' +
            '</div>' +
            '<p class="hp-field" aria-hidden="true"><label for="adSite">홈페이지</label>' +
              '<input id="adSite" tabindex="-1" autocomplete="off"></p>' +
            '<label class="consent"><input type="checkbox" id="adAgree">' +
              '<span>광고 문의 응대를 위해 이름·연락처를 수집·이용하는 데 동의합니다. <a href="#privacy" data-legal="privacy">개인정보처리방침</a></span>' +
            '</label>' +
            '<button class="btn accent block" type="submit" id="adSubmit">문의 보내기</button>' +
          '</form>' +
          '<div class="tip-done" id="adDone" hidden></div>' +
          '<p class="tip-alt">광고 단가는 지면과 기간에 따라 다릅니다. 바로 상담을 원하시면 <b><a href="mailto:' + esc(EMAIL) + '">' + esc(EMAIL) + '</a></b>으로 연락처와 함께 보내 주세요.</p>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function build() {
    if (document.getElementById(TIP)) return;
    var frag = document.createElement('div');
    frag.innerHTML = tipModalHTML() + fundModalHTML() + adModalHTML();
    while (frag.firstChild) document.body.appendChild(frag.firstChild);
  }

  /* ---------------- 열기 / 닫기 ---------------- */
  function open(id) {
    var m = document.getElementById(id);
    if (!m) return;
    if (id === TIP) {
      var d = document.getElementById('tipDone');
      if (d && !d.hidden) resetTip();
      try {
        var rgT = new URLSearchParams(location.search).get('region');
        var rsT = document.getElementById('tipRegion');
        if (rgT && rgT !== 'all' && rsT && !rsT.value) rsT.value = rgT;
      } catch (e) {}
    }
    if (id === AD) {
      var ad = document.getElementById('adDone');
      if (ad && !ad.hidden) resetAd();
      /* 지역을 골라 보고 있던 독자면 제보 지역을 미리 채워 둠 */
      try {
        var rg = new URLSearchParams(location.search).get('region');
        var rs = document.getElementById('tipRegion');
        if (rg && rg !== 'all' && rs && !rs.value) rs.value = rg;
      } catch (e) {}
    }
    closeOther(id);
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
    try {
      var h = id === TIP ? '#tip' : id === AD ? '#ad' : '#support';
      history.replaceState(null, '', location.pathname + location.search + h);
    } catch (e) {}
    setTimeout(function () {
      var f = id === TIP ? m.querySelector('#tipName') : id === AD ? m.querySelector('#adName') : m.querySelector('#copyBank');
      if (f) f.focus();
    }, 80);
  }

  function close(id) {
    var m = document.getElementById(id);
    if (!m) return;
    var wasOpen = m.classList.contains('open');
    m.classList.remove('open');
    if (wasOpen && id === TIP && submitted) resetTip();
    if (wasOpen && id === AD && adSubmitted) resetAd();
    var still = document.querySelector('.modal.open');
    document.body.style.overflow = still ? 'hidden' : '';
    if (wasOpen && /^#(tip|support|ad)$/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }

  function closeOther(id) {
    [TIP, FUND, AD].forEach(function (k) { if (k !== id) { var m = document.getElementById(k); if (m) m.classList.remove('open'); } });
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
      type: (document.getElementById('tipType') || {}).value || '제보',
      region: (document.getElementById('tipRegion') || {}).value || '',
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

  /* ---------------- 광고·제휴 문의 ---------------- */
  var adSubmitted = '';

  function resetAd() {
    var f = document.getElementById('adForm');
    if (f) { f.reset(); f.hidden = false; }
    var d = document.getElementById('adDone');
    if (d) { d.hidden = true; d.innerHTML = ''; }
    adSubmitted = '';
  }

  function adDone(code) {
    adSubmitted = code || 'sent';
    var f = document.getElementById('adForm');
    var d = document.getElementById('adDone');
    if (!d) return;
    if (f) f.hidden = true;
    d.hidden = false;
    d.innerHTML = '<span class="td-en">Received</span>' +
      '<h3>문의가 접수되었습니다</h3>' +
      '<p>보내 주신 내용을 확인한 뒤 연락처로 지면과 단가를 안내드리겠습니다.<br>광고는 지면 형식에 맞춰 정갈하게 제작해 드립니다.</p>' +
      '<p class="td-code">접수번호 <b>' + esc(code || '접수 완료') + '</b></p>' +
      '<p><button class="btn ghost sm" type="button" id="adAgain">새 문의 보내기</button></p>';
    var ag = document.getElementById('adAgain');
    if (ag) ag.addEventListener('click', resetAd);
    setTimeout(function () { var c = document.getElementById('adAgain'); if (c) c.focus(); }, 60);
  }

  function submitAd(e) {
    e.preventDefault();
    var name = document.getElementById('adName').value.trim();
    var contact = document.getElementById('adContact').value.trim();
    var slot = document.getElementById('adSlot').value;
    var body = document.getElementById('adBody').value.trim();

    if (!name) { B.toast('상호나 이름을 적어 주세요'); document.getElementById('adName').focus(); return; }
    if (!contact) { B.toast('연락 받으실 곳을 적어 주세요'); document.getElementById('adContact').focus(); return; }
    if (body.length < 5) { B.toast('알리고 싶은 내용을 적어 주세요'); document.getElementById('adBody').focus(); return; }
    if (!document.getElementById('adAgree').checked) { B.toast('개인정보 수집·이용에 동의해 주세요'); return; }
    if (document.getElementById('adSite').value) { adDone(''); return; }

    var last = 0;
    try { last = +(localStorage.getItem('bridge.adAt') || 0); } catch (err) {}
    if (Date.now() - last < COOLDOWN) { B.toast('방금 문의를 보내셨습니다. 잠시 후 다시 보내 주세요'); return; }

    var btn = document.getElementById('adSubmit');
    btn.disabled = true; btn.textContent = '보내는 중…';

    B.api.adInquiryPost({
      name: name,
      contact: contact,
      slot: slot,
      message: body,
      status: 'new',
      createdAt: Date.now(),
      page: location.pathname
    }).then(function (res) {
      try { localStorage.setItem('bridge.adAt', String(Date.now())); } catch (err) {}
      var key = res && (res.name || res.id) ? String(res.name || res.id) : '';
      adDone(key.slice(-6).toUpperCase());
      B.toast('광고 문의를 보냈습니다. 고맙습니다');
    }).catch(function (err) {
      console.warn('[bridge] ad inquiry failed', err);
      B.toast('문의를 보내지 못했습니다. 잠시 후 다시 시도하시거나 이메일로 보내 주세요');
    }).then(function () {
      btn.disabled = false; btn.textContent = '문의 보내기';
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
      if (t.closest('[data-ad-open]')) { e.preventDefault(); open(AD); return; }

      var x = t.closest('[data-eng-close]');
      if (x) {
        e.preventDefault();
        var m = x.closest('.modal');
        if (m) close(m.id);
        return;
      }
      var cb = t.closest('#copyBank');
      if (cb) { e.preventDefault(); copyBank(cb); return; }

      /* 제보·후원·광고 창 안의 개인정보처리방침 링크 → 창을 닫고 약관 창으로 */
      if (t.closest('.modal [data-legal]')) {
        close(TIP); close(FUND); close(AD);
        return;
      }
      /* 바깥(어두운 배경)을 누르면 닫기 */
      if (t.classList && t.classList.contains('modal') && (t.id === TIP || t.id === FUND || t.id === AD)) {
        close(t.id);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      close(TIP); close(FUND); close(AD);
    });

    var form = document.getElementById('tipForm');
    if (form) form.addEventListener('submit', submitTip);
    var adForm = document.getElementById('adForm');
    if (adForm) adForm.addEventListener('submit', submitAd);
  }

  /* ---------------- 시작 ---------------- */
  build();
  wire();

  document.addEventListener('DOMContentLoaded', function () {
    var h = location.hash.replace('#', '');
    if (h === 'tip') setTimeout(function () { open(TIP); }, 300);
    if (h === 'support' || h === 'fund') setTimeout(function () { open(FUND); }, 300);
    if (h === 'ad') setTimeout(function () { open(AD); }, 300);
  });

  window.BridgeEngage = {
    openTip: function () { open(TIP); },
    openFund: function () { open(FUND); },
    openAd: function () { open(AD); }
  };
})();
