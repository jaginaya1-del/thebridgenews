# 더 브릿지 — Firebase Realtime Database 보안 규칙 안내

`firebase-rules.json` 은 더 브릿지 전용 Firebase 프로젝트 **`thebridge-news`** 의
Realtime Database 규칙입니다. (예전 `heung-office` 데이터베이스와는 무관합니다.)

> Realtime Database 규칙은 **순수 JSON** 만 받기 때문에 주석(`//`)을 넣을 수 없습니다.
> 그래서 규칙 하나하나의 설명과 관리자 메모는 이 문서에 따로 적어 둡니다.
> 콘솔에 붙여 넣을 값은 `firebase-rules.json` 파일 그대로입니다.

## 콘솔에 게시하는 방법 (남은 수동 단계 1가지)

1. <https://console.firebase.google.com/> 에서 프로젝트 **`thebridge-news`** 를 엽니다.
2. 왼쪽 메뉴 **빌드(Build) → Realtime Database** → 데이터 탭 위쪽의 **규칙(Rules)** 탭.
3. 지금 보이는 기본 잠금 규칙(`".read": false, ".write": false`)을 모두 지우고,
   이 저장소의 **`firebase-rules.json` 파일 내용 전체**를 그대로 붙여 넣습니다.
4. **[게시(Publish)]** 를 누릅니다. (무료 Spark 요금제 그대로 사용합니다.)

게시하기 전까지는 데이터베이스가 완전히 잠겨 있어서 사이트의 기사·광고·제보·송고 가
모두 읽기/쓰기에 실패합니다(관리자 화면에는 “불러오지 못했습니다”가 보입니다).

## 경로별 규칙 요약

| 경로 | 읽기 | 쓰기 | 설명 |
|---|---|---|---|
| `/` (루트) | ✗ | ✗ | 기본은 모두 잠금. 아래 경로만 엽니다. |
| `/meta` | ✓ | ✓ (필드별 검증) | `siteOpen`(창간 준비 중 스위치), `adPlaceholder`, 등록 정보, 관리자 비밀번호 해시, AI 설정(`geminiKey` · `aiModel`) |
| `/articles` | ✓ | ✓ (형식·길이 검증) | 발행·임시저장 기사. 홈·기사 화면이 읽고, 관리자 화면이 씁니다. |
| `/ads` | ✓ | ✓ (형식·길이 검증) | 지면 광고 3자리(`sidebar`·`mid_strip`·`article_bottom`·`any`) |
| `/submissions` | ✓ | 생성·수정은 아래 **편집 잠금** 규칙대로 | 기자단 송고 글(`reporter.html` → `admin.html [송고 대기함]`) |
| `/tips` | ✓ | 새 제보는 생성만, 기존 제보는 `status` 변경·삭제만 | 홈 ‘기사제보’ |
| `/ad_inquiries` | ✓ | 새 문의는 생성만, 기존 문의는 `status` 변경·삭제만 | 홈 ‘광고·제휴 문의’ |

공통 검증(`".validate"`)으로 막는 것

- 문자열 길이 상한(제목 200자, 본문 80,000자, 사진 data URL 700,000자, 글감 `rawMemo` 5,000자, Gemini 키 `geminiKey` 200자, `aiModel` 60자 등)
- 카테고리(`local`·`economy`·`culture`·`people`·`opinion`), 지역(`national`·`gwangju`·`sudogwon`·`chunggang`·`yeongnam`·`honamjeju`), 광고 자리 값
- 상태값(`pending`·`revision_requested`·`approved`·`published` / `new`·`checked`·`article`·`done`)
- 지정하지 않은 필드(`$other`)는 저장 거부 — 스팸·잡음 필드로 저장소가 불어나는 것을 막습니다.
  (`$other` 는 이름이 붙지 않은 모든 자식을 막으므로, `/articles` 의 `title`·`body`·`status`·`createdAt`·`updatedAt` 과 `/ads` 의 `title`·`slot`·`createdAt`·`updatedAt` 처럼 노드 검증에 쓰는 공통 필드도 이름별 규칙을 함께 두었습니다)

## 발행 기사 편집 잠금 규칙 (`/submissions/$sid`)

기자단이 보낸 글은 상태에 따라 기자가 고칠 수 있는 범위가 다릅니다. 이 잠금은
**화면(`reporter.js`)뿐 아니라 데이터베이스 규칙에서도** 강제됩니다.

1. **처음 만들 때** — `status` 는 반드시 `pending`(승인 대기)이어야 하고,
   제목·본문·기자명·카테고리·지역·시각이 모두 있어야 저장됩니다.
2. **승인 대기(`pending`) · 수정 요청(`revision_requested`)** — 기자도 데스크도 자유롭게
   고치고 다시 송고(`pending`)할 수 있고, 데스크는 `revision_requested` 로 되돌리거나
   `published` 로 승인·발행할 수 있습니다. 단 `published` 로 바꿀 때는
   `publishedArticleId`·`lockedAt`·`lockedBy: "desk"` 가 함께 있어야 합니다.
   이 상태에서는 삭제도 허용됩니다.
3. **승인·발행 완료(`approved` · `published`) — 잠금** —
   - `status`·`title`·`subtitle`·`body`·`author`·`contact`·`category`·`region`·
     `publishedArticleId`·`lockedAt`·`lockedBy` 가 **하나라도 바뀌면 쓰기 거부**,
   - `rawMemo`(기자가 처음 적은 글감)도 함께 잠깁니다 — 원래 `rawMemo`가 있던 글이면 같은 값이어야 하고, 없던 글이면 새로 넣을 수 없습니다(`!data.child('rawMemo').exists()` 로 분기),
   - **삭제 거부**,
   - 오직 수정 요청 칸(`editRequestNote`, `editRequestAt`, `editRequestPending`,
     `editRequestResolvedAt`, `editRequestReply`)과 `updatedAt` 만 갱신할 수 있습니다.
   - 그래서 기자는 발행된 글을 덮어쓸 수 없고, ‘수정 요청 남기기’로만 데스크에 요청을
     보냅니다. 데스크는 기사 관리에서 발행 기사를 직접 고치고 요청을 ‘처리 완료’로 닫습니다.

## 알아 둘 점 (한계와 다음 단계)

지금 사이트는 서버가 없는 GitHub Pages 정적 사이트이고, 관리자 화면은 `thebridge2026`
비밀번호를 브라우저에서 SHA-256 해시와 맞춰 보는 방식입니다. Firebase Authentication
로그인을 쓰지 않기 때문에 규칙이 “관리자만”과 “누구나”를 사람 단위로 구분하지는
못합니다. 위 규칙은 그 전제에서 **열린 범위를 최소화하고, 형식을 검증하고, 발행된
송고 글은 누구도 덮어쓰지 못하게** 만든 것입니다.

- `/submissions`·`/tips`·`/ad_inquiries` 는 관리자 화면이 읽어야 해서 읽기가 열려 있습니다.
  연락처 같은 개인정보가 들어가므로, 나중에 Firebase Authentication(이메일/비밀번호 또는
  익명 로그인)을 붙이면 `auth != null`, `auth.uid === reporterUid` 같은 조건으로 더 좁힐 수
  있습니다. 그때는 `reporter.html`(익명 로그인)과 `admin.html`(이메일 로그인)에 로그인 단계를
  추가하고 이 파일의 `.read`/`.write` 조건만 바꾸면 됩니다.
- `meta.pwHash` 는 공개 읽기입니다(브라우저에서 비밀번호를 확인하는 기존 방식).
  실제 데이터 보호는 위 규칙과 관리자 비밀번호 변경으로 합니다.
