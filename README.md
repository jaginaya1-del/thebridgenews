# 더 브릿지 (THE BRIDGE)

사람과 지역, 세상을 잇는 미디어 — 지역 인터넷신문 홈페이지.

- 미리보기: <https://jaginaya1-del.github.io/thebridgenews/>
- 기사 관리자(데스크): <https://jaginaya1-del.github.io/thebridgenews/admin.html>
- 기자단 송고: <https://jaginaya1-del.github.io/thebridgenews/reporter.html>
- 도메인: <https://thebridgenews.kr>

## 구조

| 파일 | 설명 |
|---|---|
| `index.html` | 홈 (제호·네비게이션·톱 헤드라인·주요 소식·최신 기사) |
| `article.html` | 기사 읽기 화면 `?id=기사ID` |
| `admin.html` | 기사 관리자 (비밀번호 보호) · `[송고 대기함]` 탭 포함 |
| `reporter.html` | 기자단 송고 페이지 (3단계: 글감 던지기 → AI 보도자료 확인·다듬기 → 데스크 송출·송고 현황) |
| `css/style.css` | 전체 디자인 (종이신문·에디토리얼 톤) |
| `assets/img/` | 지면 예시 이미지 (창간 준비용 편집 예시) |
| `js/config.js` | 제호·발행인·연락처 등 사이트 설정 |
| `js/core.js` | 데이터 연결(Firebase Realtime Database REST), 약관·방침 문서, 공통 UI |
| `js/home.js` | 홈 화면 렌더링 |
| `js/article.js` | 기사 화면 렌더링 (상단 도구 모음: 본문 듣기 · 공유 · 인쇄) |
| `js/tts.js` | 본문 듣기 — 브라우저 내장 음성(speechSynthesis, ko-KR)으로 제목·부제·본문 읽기 |
| `js/admin.js` | 관리자 화면 (기사 작성·수정·삭제, 사진 압축 업로드, 설정, 기사제보 관리, 광고·제휴 문의 관리, 송고 대기함) |
| `js/reporter.js` | 기자단 송고 화면 (글감 → AI 보도자료, 직접 쓰기, 사진 자동 축소, 내 송고 현황, 편집 잠금·수정 요청) |
| `js/ai.js` | AI 보도자료 생성 (Google Gemini `generateContent` 호출·보도자료 프롬프트·JSON 결과 파싱). 키는 `/meta/geminiKey`에서 읽음 |
| `js/engage.js` | 기사제보 · 후원하기 · 광고·제휴 문의 모달 (누구나 로그인 없이 이용) |
| `firebase-rules.json` | Realtime Database 보안 규칙 (설명은 `firebase-rules.README.md`) |

## 본문 듣기 · 형광펜

- **본문 듣기**: 기사 화면 상단 도구 모음의 `🔊 본문 듣기`. 목소리(기기에 한국어 음성이 2개 이상일 때)와 말하기 속도(느림 0.8x · 보통 1.0x · 빠름 1.25x)를 고르고 시작·일시정지·정지를 할 수 있습니다. 읽는 동안 지금 읽는 문단이 `tts-on`으로 옅게 표시되고, 화면 아래 작은 막대에서도 조작할 수 있습니다. 페이지를 떠나면 `speechSynthesis.cancel()`로 정리합니다. 브라우저·기기 내장 음성을 쓰므로 비용이 들지 않고, 목소리는 기기마다 다릅니다.
- **형광펜**: 관리자 글쓰기에서 본문 문장을 드래그한 뒤 `🖍️ 형광펜` 버튼을 누르면 `==문장==`으로 저장됩니다(다시 누르면 해제). 기사 화면에서는 `renderBody`가 **HTML 이스케이프 후** `==…==`만 `<mark class="hl-mark">`로 바꿔 노란 형광펜으로 보여 줍니다. `##` 소제목·`>` 인용·`-` 목록 안에서도 그을 수 있으므로 XSS 위험은 없습니다.

## 기사 저장 위치

더 브릿지 전용 Firebase 프로젝트 **`thebridge-news`** (무료 Spark 요금제, 싱가포르 리전)의
Realtime Database 루트를 그대로 씁니다. 설정은 `js/config.js`의 `firebase`·`db`에 있습니다.
(예전 `heung-office` 데이터베이스는 더 이상 쓰지 않습니다.)

- `/articles/{기사ID}` — 기사 본문
- `/meta` — 사이트 공개 여부(`siteOpen`), 관리자 비밀번호 해시, 등록 정보, AI 설정(`geminiKey`·`aiModel`)
- `/submissions/{송고ID}` — 기자단이 보낸 송고 글 (`reporter.html` → 관리자 `[송고 대기함]`). `rawMemo`에 기자가 처음 적은 글감이 함께 저장됩니다
- `/tips/{제보ID}` — 독자가 보낸 기사제보 (관리자 화면 ‘기사제보’ 탭에서 상태 변경·삭제)
- `/ads/{광고ID}` — 지면 광고 (`title`, `sub`, `image`, `link`, `slot`, `order`, `active`)
- `/ad_inquiries/{문의ID}` — 광고·제휴 문의 (관리자 화면 ‘광고 관리’ 탭)

보안 규칙은 `firebase-rules.json`에 있고, **Firebase 콘솔에서 게시해야** 읽기·쓰기가 됩니다.
(= 잠금 모드로 만든 새 프로젝트라 게시 전에는 모든 요청이 거절됩니다.) 게시 방법과 경로별
설명은 [`firebase-rules.README.md`](firebase-rules.README.md)를 보세요.

## 기자단 송고 · AI 보도자료 · 데스크 승인 · 발행 기사 편집 잠금

1. **1단계 — 글감 던지기 (`reporter.html`)**: 기자명(필수, `localStorage`에 기억)·연락처(선택)·지역(기본 경기·광주)·카테고리(기본 지역·사회)를 고르고, 사진(최대 6장 · **가로 1000px·높이 1400px·JPEG 품질 0.72**로 브라우저에서 자동 축소)을 붙인 뒤 **`✨ AI로 보도자료 만들기`**를 누르면 Google Gemini(`gemini-3.5-flash-lite` 기본, 대안 `gemini-3.6-flash`)가 글감을 따뜻한 **합니다체** 보도자료로 정리해 줍니다. 글감에 없는 사실은 지어내지 않고, 확인이 필요하면 ‘확인 필요 메모’로 따로 보여 줍니다.
2. **2단계 — 보도자료 확인·다듬기**: AI가 채운 제목·부제·본문(핵심 문장 `==형광펜==`, `##` 소제목, `>` 인용, `-` 목록)을 자유롭게 고치고, **`🔄 다시 만들기`**(1단계 글감으로 재생성) 또는 **`데스크로 송출하기`**를 누릅니다. 송출하면 `/submissions`에 `status: "pending"`, `rawMemo`(원래 글감)와 함께 들어갑니다. AI 없이 **‘원본 메모 직접 쓰기’**로 메모를 본문에 옮겨 직접 쓸 수도 있습니다.
3. **내 송고 현황**: 기자명으로 거른 목록에서 상태 배지(승인 대기·수정 요청·발행 완료)와 데스크 메모를 봅니다.
   - `pending` · `revision_requested` → **불러와 수정**(1단계 글감·2단계 본문을 불러와 고치고 다시 송출 → 다시 `pending`) · **삭제**
   - `approved` · `published` → **잠금** (수정·덮어쓰기·삭제 불가, 화면과 로직·규칙에서 모두 막음). 대신 **수정 요청 남기기** → `editRequestNote`·`editRequestAt`·`editRequestPending: true`만 기록하고 발행 기사는 건드리지 않습니다.
4. **데스크 (`admin.html` → `[송고 대기함]`)**: 탭 배지에 승인 대기 + 기사 수정 요청 건수가 뜹니다. 송고 글을 확인·수정(형광펜·미리보기·사진 확인, **기자가 처음 적은 글감 `rawMemo` 참고 표시**)한 뒤 **승인·발행**하면 `/articles`에 `status: "published"` 기사로 저장되고 송고 글은 `status: "published"`, `publishedArticleId`, `lockedAt`, `lockedBy: "desk"`로 잠깁니다. **수정 요청**은 메모(`deskNote`)를 적어 `revision_requested`로 되돌립니다. 기자가 남긴 수정 요청은 ‘발행 기사 수정 요청’에서 기사를 직접 고치고 **처리 완료**로 닫습니다.
5. 승인·발행은 `siteOpen`(창간 준비 중)을 바꾸지 않습니다. 등록 전에는 홈에 나타나지 않습니다.
6. 여러 장의 사진은 첫 장이 대표 이미지(`image`), 나머지는 기사 하단(`images`)에 이어 붙습니다.

## AI 보도자료 생성 설정 (Gemini)

- 관리자 → **설정** → **`🤖 AI 보도자료 생성 설정 (Gemini)`**에서 **Gemini API 키**와 **모델명**(기본 `gemini-3.5-flash-lite`, 대안으로 `gemini-3.6-flash` 제안)을 입력하고 **`AI 설정 저장`** → `/meta/geminiKey` · `/meta/aiModel`에 저장됩니다. **`연결 테스트`**로 실제 호출이 되는지 확인할 수 있습니다.
- 기자 화면(`reporter.html`)에는 키 입력칸이나 설정 용어가 보이지 않고, `js/ai.js`가 `/meta`에서 조용히 읽어 `https://generativelanguage.googleapis.com/v1beta/models/{모델}:generateContent`를 호출합니다(출력은 `responseMimeType: application/json` + 스키마).
- 기자 화면 1단계의 **AI 분량** 선택으로 기사 길이를 고릅니다: **짧게**(약 450~650자 · 2~3문단 · 소제목 1개) · **기본 · 900자**(약 850~1,200자 · 4~5문단 · 소제목 2개, 기본값) · **자세히 · 1,500자**(약 1,300~1,800자 · 5~6문단 · 소제목 2~3개 + `-` 목록 1곳). 선택값은 `js/ai.js`의 `generatePressRelease(memo, { length })`와 `🔄 다시 만들기`에 그대로 적용됩니다.
- API 키는 저장소·설정 파일(`js/config.js`)에 절대 쓰지 않습니다. Google Cloud Console에서 키에 **HTTP 리퍼러 제한**(`http://thebridgenews.kr/*`, `https://thebridgenews.kr/*`, 미리보기 `https://jaginaya1-del.github.io/thebridgenews/*`)을 걸어 두세요.
- 키가 비어 있으면 기자 화면은 “AI가 아직 준비되지 않았어요” 안내와 함께 **‘원본 메모 직접 쓰기’**로 직접 작성할 수 있게 안내합니다.

## 지역(Region) 플랫폼 구조

- `js/config.js`의 `regions`에 지역 목록이 있습니다. 기본은 `전체 지역 · 전국 · 경기·광주 · 수도권 · 충청·강원 · 영남 · 호남·제주` 7개입니다.
- 기사마다 `region` 값이 저장되고(관리자 글쓰기의 ‘지역’ 선택, 기본값 `경기·광주`), 홈·기사 화면 상단의 **지역 필터**로 모아 봅니다. `?region=sudogwon`처럼 주소로도 들어갈 수 있습니다.
- `수도권`은 `match` 설정으로 `경기·광주` 기사를 함께 보여 줍니다. 지역을 더하거나 이름을 바꾸려면 `regions` 배열만 고치면 됩니다.

## 광고 자리

종이신문 톤의 `AD · SPONSORED` 박스가 세 곳에 놓입니다.

| 슬롯 | 위치 |
|---|---|
| `sidebar` | 홈 1면 오른쪽 사이드바 하단 |
| `mid_strip` | 홈 지면 중간 가로 띠 |
| `article_bottom` | 기사 본문 하단 |

- 관리자 → **광고 관리** 탭에서 제목·문구·이미지(자동 축소 또는 URL)·연결 링크·자리·순서·ON/OFF를 다룹니다. 끈 광고는 사이트에 나오지 않고 보관됩니다.
- 등록된 광고가 없는 자리에는 ‘광고·제휴 안내 (Sponsored Space)’ 자리 안내가 나오고, 누르면 광고·제휴 문의 창이 열립니다. 이 안내는 관리자 → 설정 → ‘광고 자리’에서 끌 수 있습니다.
- 광고·제휴 문의는 `index.html#ad`로도 바로 열립니다.

## 기사제보 · 후원하기

- 홈·기사 화면 상단 네비게이션과 하단 푸터에 `기사제보` · `후원하기` 버튼이 있습니다. `index.html#tip`, `index.html#support`로 바로 열 수도 있습니다.
- **기사제보**: 이름(닉네임)·연락처(선택)·제목·내용을 적어 보내면 `/tips`에 `status: "new"`로 저장됩니다. 관리자 화면의 ‘기사제보’ 탭에서 새 제보/확인함/기사화로 상태를 바꾸고, 답장(메일)·삭제할 수 있습니다.
- **후원하기**: 공익 모금이 아니라 「더 브릿지」 취재·운영을 응원하는 후원임을 밝히고, 우리은행 1002-632-219308(예금주 길성은) 계좌와 ‘계좌번호 복사’ 버튼을 보여 줍니다.

## 디자인

따뜻한 미색 종이 바탕(#F6F3EC)과 먹색 잉크(#1E1C1A), 얇은 구분선(#CFC8BA)으로 구성한
종이신문 지면 스타일입니다. 제호·영문 라벨·날짜·쪽번호는 Playfair Display,
한글 본문과 헤드라인은 Noto Serif KR 을 씁니다.

- 상단: 날짜 / VOL.·NO. / 제호 / 슬로건 / 카테고리
- 지면: 리드 기사 · 대표 사진 · TOP STORIES 3단 → COMMUNITY · LIFESTYLE · QUOTE 3단 → LATEST 목록
- 창간 준비 중에는 실제 기사 대신 편집 예시 지면이 보입니다. (등록 후 사이트 공개를 켜면 실제 기사로 바뀝니다)

## 운영 메모

1. **등록 전에는 사이트 공개를 켜지 않습니다.** 홈은 ‘창간 준비 중’ 화면을 보여 주고, 기사는 임시저장만 합니다.
2. 기사는 `status: published` 이면서 `meta.siteOpen === true` 일 때만 홈에 나타납니다.
3. 등록증이 나오면 관리자 → 설정에서 등록번호·등록일·발행소 주소를 입력하면 하단 표기에 바로 반영됩니다.
4. 도메인 연결 시 이 저장소 루트에 `CNAME` 파일(`thebridgenews.kr`)을 추가하고, 가비아 DNS에 GitHub Pages 주소를 설정합니다.
5. 관리자 로그인은 https(보안 접속)에서 `crypto.subtle`을 쓰고, http로 열었을 때는 같은 값의 순수 JS SHA-256으로 계산합니다. 두 경우 모두 같은 비밀번호로 들어갑니다.
6. 새 Firebase 프로젝트(`thebridge-news`)는 **`firebase-rules.json`을 콘솔에 게시하기 전까지 잠겨 있습니다.** 게시 후에 기사·광고·제보·송고가 정상 동작합니다. 정적 파일을 고치면 `?v=` 버전을 올려 캐시를 갱신해 주세요.

## 법적 표기

푸터에 제호 / 등록번호 / 등록일 / 발행인·편집인 / 청소년보호책임자 / 발행소 / 연락처를 표기하고,
이용약관 · 개인정보처리방침 · 청소년보호정책은 모달로 전문이 열립니다.
