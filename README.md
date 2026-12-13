# 더 브릿지 (THE BRIDGE)

사람과 지역, 세상을 잇는 미디어 — 지역 인터넷신문 홈페이지.

- 미리보기: <https://jaginaya1-del.github.io/thebridgenews/>
- 기사 관리자: <https://jaginaya1-del.github.io/thebridgenews/admin.html>
- 도메인(연결 예정): <https://thebridgenews.kr>

## 구조

| 파일 | 설명 |
|---|---|
| `index.html` | 홈 (제호·네비게이션·톱 헤드라인·주요 소식·최신 기사) |
| `article.html` | 기사 읽기 화면 `?id=기사ID` |
| `admin.html` | 기사 관리자 (비밀번호 보호) |
| `css/style.css` | 전체 디자인 (종이신문·에디토리얼 톤) |
| `assets/img/` | 지면 예시 이미지 (창간 준비용 편집 예시) |
| `js/config.js` | 제호·발행인·연락처 등 사이트 설정 |
| `js/core.js` | 데이터 연결(Firebase Realtime Database REST), 약관·방침 문서, 공통 UI |
| `js/home.js` | 홈 화면 렌더링 |
| `js/article.js` | 기사 화면 렌더링 |
| `js/admin.js` | 관리자 화면 (기사 작성·수정·삭제, 사진 압축 업로드, 설정, 기사제보 관리, 광고·제휴 문의 관리) |
| `js/engage.js` | 기사제보 · 후원하기 · 광고·제휴 문의 모달 (누구나 로그인 없이 이용) |

## 기사 저장 위치

Firebase Realtime Database `heung-office-default-rtdb`의 하위 경로를 사용합니다.

- `/thebridgenews/articles/{기사ID}` — 기사 본문
- `/thebridgenews/meta` — 사이트 공개 여부, 관리자 비밀번호 해시, 등록 정보
- `/thebridgenews/tips/{제보ID}` — 독자가 보낸 기사제보 (관리자 화면 ‘기사제보’ 탭에서 상태 변경·삭제)
- `/thebridgenews/ads/{광고ID}` — 지면 광고 (`title`, `sub`, `image`, `link`, `slot`, `order`, `active`)
- `/thebridgenews/ad_inquiries/{문의ID}` — 광고·제휴 문의 (관리자 화면 ‘광고 관리’ 탭)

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
- **기사제보**: 이름(닉네임)·연락처(선택)·제목·내용을 적어 보내면 `/thebridgenews/tips`에 `status: "new"`로 저장됩니다. 관리자 화면의 ‘기사제보’ 탭에서 새 제보/확인함/기사화로 상태를 바꾸고, 답장(메일)·삭제할 수 있습니다.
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

## 법적 표기

푸터에 제호 / 등록번호 / 등록일 / 발행인·편집인 / 청소년보호책임자 / 발행소 / 연락처를 표기하고,
이용약관 · 개인정보처리방침 · 청소년보호정책은 모달로 전문이 열립니다.
