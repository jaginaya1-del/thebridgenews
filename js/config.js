/* =========================================================
   더 브릿지 (THE BRIDGE) — 사이트 설정
   이 파일의 값만 고치면 사이트 전체 표기가 바뀝니다.
   ========================================================= */
window.BRIDGE = {

  site: {
    name:     '더 브릿지',
    nameEn:   'THE BRIDGE',
    tagline:  '사람과 지역, 세상을 잇는 미디어',
    // 전국 확장 플랫폼 소개 문구
    intro:    '경기 광주에서 시작해 전국의 지역과 사람을 잇는 인터넷신문',
    introLong:'지역과 지역, 사람과 세상을 잇는 인터넷신문',
    // 경기도청 인터넷신문 등록 정보 (등록증이 나오면 아래 값을 채워 주세요)
    // 2026-12-29 경기도청 방문 접수 → 현재 등록 심사 중
    regNo:    '등록 심사 중',
    regDate:  '등록 심사 중',
    publisher:'길성은',   // 발행인
    editor:   '길성은',   // 편집인
    youth:    '길성은',   // 청소년보호책임자
    address:  '경기도 광주시 (상세 주소 추후 반영)',
    email:    'admin@thebridgenews.kr',
    phone:    '',
    domain:   'thebridgenews.kr'
  },

  // 더 브릿지 전용 Firebase 프로젝트 (thebridge-news · 무료 Spark 요금제)
  // 웹 앱 `thebridgenews-web` 의 공개 클라이언트 설정값입니다.
  firebase: {
    apiKey: 'AIzaSyCYfp7TQE8hkkKdE7HtiFg9T0IsLuxKpK0',
    authDomain: 'thebridge-news.firebaseapp.com',
    databaseURL: 'https://thebridge-news-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'thebridge-news',
    storageBucket: 'thebridge-news.firebasestorage.app',
    messagingSenderId: '149954548921',
    appId: '1:149954548921:web:0756e074eaa81f1e0e7768'
  },

  // 데이터 저장소 — 위 프로젝트의 Realtime Database 루트를 그대로 씁니다.
  // (/articles, /ads, /submissions, /tips, /ad_inquiries, /meta)
  // 예전 heung-office 데이터베이스는 이제 쓰지 않습니다.
  db: {
    base: 'https://thebridge-news-default-rtdb.asia-southeast1.firebasedatabase.app',
    root: ''
  },

  categories: [
    { key:'all',     label:'전체',        en:'ALL' },
    { key:'local',   label:'지역·사회',   en:'LOCAL' },
    { key:'economy', label:'경제·상권',   en:'BIZ' },
    { key:'culture', label:'문화·라이프', en:'LIFE' },
    { key:'people',  label:'피플·인터뷰', en:'PEOPLE' },
    { key:'opinion', label:'오피니언',    en:'OPINION' }
  ],

  // 지역(Region) — 기사마다 한 곳을 골라 붙이고, 독자는 지역별로 모아 봅니다.
  //  · key      : 기사 데이터에 저장되는 값
  //  · match    : 함께 묶어 볼 하위 지역 (예: 수도권은 경기·광주 기사도 함께 보여 줌)
  //  · 기본값은 '경기·광주'(gwangju)입니다.
  regions: [
    { key:'all',       label:'전체 지역', en:'ALL' },
    { key:'national',  label:'전국',      en:'NATIONAL' },
    { key:'gwangju',   label:'경기·광주', en:'GWANGJU' },
    { key:'sudogwon',  label:'수도권',    en:'CAPITAL', match:['sudogwon', 'gwangju'] },
    { key:'chunggang', label:'충청·강원', en:'CHUNG·GANGWON' },
    { key:'yeongnam',  label:'영남',      en:'YEONGNAM' },
    { key:'honamjeju', label:'호남·제주', en:'HONAM·JEJU' }
  ],
  defaultRegion: 'gwangju',

  // 지면 감성 광고 자리 — 슬롯 이름은 기사 데이터의 ads/slot 값과 같습니다.
  ads: {
    // 등록된 광고가 없는 자리에 '광고·제휴 안내'를 보여 줄지 (관리자 [설정]에서도 바꿀 수 있습니다)
    showPlaceholder: true,
    slots: [
      { key:'sidebar',        label:'1면 사이드바' },
      { key:'mid_strip',      label:'지면 중간 띠' },
      { key:'article_bottom', label:'기사 하단' }
    ]
  },

  // AI 보도자료 생성 (Google Gemini)
  // API 키는 관리자 화면 [설정]에서 입력해 /meta/geminiKey 에 저장합니다. 이 파일에는 키를 쓰지 않습니다.
  // 모델명 기본값은 gemini-3.5-flash-lite 이고, 관리자 [설정]에서 바꿔 /meta/aiModel 에 저장할 수 있습니다.
  // (gemini-2.5-flash 는 2026-12-01 서비스 종료. 대안: gemini-3.6-flash)
  ai: {
    defaultModel: 'gemini-3.5-flash-lite',
    models: ['gemini-3.5-flash-lite', 'gemini-3.6-flash']
  },

  // 관리자 비밀번호: 관리자 화면 [설정] 탭에서 바꿀 수 있습니다.
  // 아래는 비밀번호의 SHA-256 해시 값입니다. 비밀번호 원문은 어디에도 쓰지 않습니다.
  adminHash: '2c916965ff8713248501240d7928fd228472ff4fa418521738ffa8b33ac10619',

  // 발행 전에는 항상 true 로 두세요. (등록 완료 후 관리자 화면에서 끄면 기사가 공개됩니다)
  defaultSiteOpen: false
};
