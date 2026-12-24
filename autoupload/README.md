# "올리자" 자동 업로드 시스템

채팅에서 영상을 보고 "올리자"라고 하면 Claude가 이 저장소의 `publish` 작업을 실행해요.
작업은 GitHub 서버에서 돌아서 **PC가 꺼져 있어도** 올라가요.

```
채팅 "올리자" → Claude가 영상을 upload/<이름> 브랜치에 올림 → publish 작업 실행
            → 유튜브(공식 API) · 인스타(Meta 공식 API) 업로드 → uploads.jsonl 기록
매일 오전 9시 → stats 작업 → stats.json에 조회수 저장 → Claude가 한눈에 보여 드림
틱톡은 Buffer, 네이버는 휴대폰 업로드 페이지(직접 탭)
```

## 어느 계정으로 가는지: accounts.json

프로젝트마다 유튜브·인스타·틱톡 계정을 `accounts.json`에 적어 둬요.
- 적혀 있지 않은 프로젝트나 플랫폼은 **멈춰요**.
- 올리기 전에 토큰이 정말 그 채널·계정 것인지 확인하고, 다르면 **멈춰요**.
- "올리자" 전에 Claude가 `보낼 곳: 이슈한컷 → 유튜브 이슈한컷 · 인스타 issue_ht · 틱톡 issue_ht`처럼 한 줄로 보여 드려요.
- `dry_run=true`로 돌리면 계정 확인만 하고 올리지 않아요.

토큰 이름은 프로젝트 키를 붙여요: `YT_REFRESH_TOKEN_ISSUEHT`, `IG_TOKEN_HOLDEM`처럼.

## 비밀번호는 쓰지 않아요

플랫폼마다 한 번 "허락"을 하면 나오는 토큰을 **GitHub Secrets**에 gyeul님이 직접 넣어요.
Secrets는 넣은 뒤에는 아무도(Claude도) 볼 수 없고, 작업이 돌 때만 쓰여요.
토큰을 채팅, 메모, 페이지에 붙여 넣지 마세요.

## gyeul님이 하실 일 (한 번만)

### 1. 유튜브 연결 (채널마다 2·3번 반복)

1. [Google Cloud 콘솔](https://console.cloud.google.com)에서 새 프로젝트를 만들고
   **YouTube Data API v3**를 사용 설정해요.
   - OAuth 동의 화면: 사용자 유형 **외부**, 그리고 **앱 게시(프로덕션)** 를 눌러요.
     "테스트" 상태로 두면 연결 허락이 7일 뒤에 끊겨요.
   - 사용자 인증 정보 → OAuth 클라이언트 ID → **웹 애플리케이션**,
     승인된 리디렉션 URI에 `https://developers.google.com/oauthplayground` 추가.
2. [OAuth Playground](https://developers.google.com/oauthplayground)에서 톱니바퀴 →
   **Use your own OAuth credentials** 체크 → 1번의 클라이언트 ID·비밀번호 입력.
   범위에 아래 두 줄을 넣고 **Authorize APIs**:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube.readonly`
   올릴 채널을 고르고, "확인되지 않은 앱" 화면이 나오면 **고급 → 이동**을 눌러요(내가 만든 앱이라 괜찮아요).
   **Exchange authorization code for tokens**를 누르면 Refresh token이 나와요.
3. 이 저장소 **Settings → Secrets and variables → Actions → New repository secret**:
   - `YT_CLIENT_ID`, `YT_CLIENT_SECRET` (처음 한 번)
   - `YT_REFRESH_TOKEN_ISSUEHT` (이슈한컷), `YT_REFRESH_TOKEN_SAEBYEOK` (새벽뽑기)처럼 프로젝트 키를 붙여요.

### 2. 인스타 연결 (Meta 공식, 프로페셔널 계정 필요)

1. [Meta for Developers](https://developers.facebook.com)에서 앱을 만들고
   **Instagram API (Instagram 로그인)** 를 추가해요.
2. 권한: `instagram_business_basic`, `instagram_business_content_publish`,
   `instagram_business_manage_insights`. 앱 대시보드에서 계정을 연결해 토큰을 만들어요.
3. Secrets에 `IG_TOKEN_HOLDEM`처럼 넣어요. 토큰은 60일마다 다시 만들어야 할 수 있어요.

### 3. 이 변경을 main에 합치기

`publish` 작업은 main 브랜치에 있어야 실행돼요. 이 PR을 확인하고 합쳐 주세요.

## 시험

첫 영상은 `privacy=private`로 올려 실제로 공개 전환이 되는지 확인한 뒤,
`public`으로 바꿔요.

## 알아 두실 점

- 이 저장소는 공개라서, 올리기 전 영상과 accounts.json(프로젝트↔계정 이름 연결, Buffer 채널 번호),
  올린 기록과 조회수도 누구나 볼 수 있어요. 토큰은 Secrets에 있어서 보이지 않아요.
  인스타는 공개 주소가 있어야 영상을 가져가서 이렇게 했어요. 싫으시면 비공개 저장소와
  다른 공개 저장 공간(예: Cloudflare R2 무료)으로 바꿀 수 있어요.
- 유튜브 무료 한도는 하루 약 100편이에요(업로드 한 번에 약 100단위, 하루 10,000단위).
