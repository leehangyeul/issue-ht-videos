# "올리자" 자동 업로드 시스템

채팅에서 영상을 보고 "올리자"라고 하면 Claude가 영상과 `autoupload/request.json`을
`upload/<프로젝트>/<이름>` 브랜치로 올려요. 그 순간 `publish` 작업이 GitHub 서버에서 돌아서
**PC가 꺼져 있어도** 올라가요.

**main에 합치기만 해서는 아무것도 올라가지 않아요.** publish는 upload/ 브랜치에서만 돌고,
합친 뒤 저녁마다 도는 stats 작업은 조회수 파일만 고쳐요.

```
채팅 "올리자" → Claude가 영상 + request.json을 upload/ 브랜치에 올림 → publish 작업 자동 실행
            → 유튜브(공식 API) · 인스타(Meta 공식 API) 업로드 → uploads.jsonl 기록
매일 저녁 → stats 작업 → stats.json에 모든 계정 구독자·팔로워·조회수 저장 → 밤 11시 통합 보고가 읽음
틱톡은 Buffer, 네이버는 휴대폰 업로드 페이지(직접 탭)
```

## 어느 계정으로 가는지: accounts.json

프로젝트마다 유튜브·인스타·틱톡 계정을 `accounts.json`에 적어 둬요.
- 적혀 있지 않은 프로젝트나 플랫폼은 **멈춰요**.
- 올리기 전에 토큰이 정말 그 채널·계정 것인지 확인하고, 다르면 **멈춰요**.
- "올리자" 전에 Claude가 `보낼 곳: 당떼고 → 유튜브 당떼고 · 인스타 dangttego · 틱톡 issue_ht`처럼 한 줄로 보여 드려요.
- `dry_run=true`로 돌리면 계정 확인만 하고 올리지 않아요.

토큰 이름은 프로젝트 키를 붙여요: `YT_REFRESH_TOKEN_ISSUEHT`, `IG_TOKEN_HOLDEM`처럼.

## 비밀번호는 쓰지 않아요

플랫폼마다 한 번 "허락"을 하면 나오는 토큰을 **GitHub Secrets**에 gyeul님이 직접 넣어요.
Secrets는 넣은 뒤에는 아무도(Claude도) 볼 수 없고, 작업이 돌 때만 쓰여요.
토큰을 채팅, 메모, 페이지에 붙여 넣지 마세요.

## gyeul님이 하실 일 (한 번만)

### 1. 유튜브 연결 (화면마다 누를 것)

화면 이름은 구글이 가끔 바꿔요. 다르게 보이면 캡처를 보내 주세요. PC가 편해요.

**A. 구글 앱 만들기 (한 번)**
1. [Google Cloud 콘솔](https://console.cloud.google.com)에 **당떼고(예전 이슈한컷) 채널을 가진 구글 계정**으로 로그인해요.
2. 맨 위 프로젝트 이름 → **새 프로젝트** → 이름 `upload-system` → **만들기**.
3. 위 검색창에 `YouTube Data API v3` → 결과 클릭 → **사용**.
4. 왼쪽 메뉴 **Google 인증 플랫폼**(또는 "OAuth 동의 화면") → **시작하기**:
   앱 이름 `upload-system`, 지원 이메일은 본인, 대상은 **외부**, 연락처 이메일 본인 → 동의 → **만들기**.
5. **대상**(Audience) 화면 → **앱 게시** → 확인. "테스트"로 두면 7일 뒤 연결이 끊겨요.
6. **클라이언트** 화면 → **클라이언트 만들기** → 유형 **웹 애플리케이션** →
   승인된 리디렉션 URI에 `https://developers.google.com/oauthplayground` → **만들기**.
   클라이언트 ID와 보안 비밀이 나오면 창을 열어 둬요.

**B. GitHub 금고에 앱 정보 넣기 (한 번)**

7. 이 저장소 → **Settings → Secrets and variables → Actions → New repository secret**:
   `YT_CLIENT_ID` = 클라이언트 ID, `YT_CLIENT_SECRET` = 보안 비밀.

**C. 채널 허용 (채널마다)**

새 채널은 accounts.json에 프로젝트 키(예: `STOCK`)를 먼저 적어요. Claude가 PC 크롬에 OAuth Playground(클라이언트 ID·권한 두 줄을 넣어 둠)와 GitHub 새 비밀 화면(이름을 넣어 둠)을 열어 두면, gyeul님은 아래만 누르면 돼요.

8. Playground 탭 오른쪽 위 **톱니바퀴** → 비어 있는 **OAuth Client secret** 칸에 보안 비밀을 붙여 넣기 → **Close**.
9. 왼쪽 아래 **Authorize APIs**.
10. 구글 계정 → **새 채널** 선택 → "확인되지 않은 앱"이 나오면 **고급 → upload-system(으)로 이동** → **계속**. 내가 만든 앱이라 괜찮아요.
11. **Exchange authorization code for tokens** → 나온 **Refresh token** 복사 → GitHub 새 비밀 탭의 **Secret** 칸에 붙여 넣기 → **Add secret**.
12. 채팅에 "저장했어"라고만 해 주세요. 토큰은 채팅에 붙여 넣지 마세요.

비밀 이름은 `YT_REFRESH_TOKEN_` 뒤에 프로젝트 키를 붙여요: `YT_REFRESH_TOKEN_ISSUEHT`, `YT_REFRESH_TOKEN_SAEBYEOK`, `YT_REFRESH_TOKEN_AAILLN`, `YT_REFRESH_TOKEN_STOCK`, `YT_REFRESH_TOKEN_HODU`.
저장한 뒤 Claude가 게시 없는 미리 보기로 토큰이 어느 채널 것인지 확인하고, 그 channel_id를 accounts.json에 적어요. 적기 전에는 그 채널로 올라가지 않아요.

### 2. 인스타 연결 (Meta 공식, 프로페셔널 계정 필요)

이미 연결된 dangttego(예전 issue_ht), glass_gyeul, saebyeokppopgi의 토큰은 그대로 두면 돼요. 새 계정을 더해도 끊기지 않아요.
새 계정(예: `STOCK`)은 accounts.json에 `username`, `user_id`가 비어 있고 `dry_run_only`가 켜진 채로 먼저 들어가요. 이 상태에서는 아무것도 올라가지 않아요.

gyeul님이 누를 것 (Claude가 PC 크롬에 화면을 열고 채워 둬요):
1. 인스타 앱에서 새 계정 → **설정 → 계정 유형 및 도구 → 프로페셔널 계정으로 전환 → 크리에이터**. 페이스북 페이지는 연결하지 않아도 돼요.
2. Meta 개발자 앱 "Gyeul Uploader" **앱 역할 → Instagram 테스터 추가** 화면(아이디를 넣어 둠)에서 **제출**.
3. 새 계정으로 로그인한 인스타 웹 **설정 → 앱 및 웹사이트 → 테스터 초대** → **수락**.
4. 로그인 구성 "Instagram Upload"에서 새 계정의 **토큰 생성** → 복사 → GitHub 새 비밀 탭(이름 `IG_TOKEN_STOCK`을 넣어 둠) **Secret** 칸에 붙여 넣기 → **Add secret**.
5. 채팅에 "저장했어"라고만 해 주세요.

그다음 Claude가 계정 번호(user_id)와 최종 아이디를 accounts.json에 적고, 게시 없는 미리 보기로 확인한 뒤 `dry_run_only`를 지워요.

### 3. 이 변경을 main에 합치기

`publish` 작업은 main 브랜치에 있어야 실행돼요. 이 PR을 확인하고 합쳐 주세요.

## 시험

첫 영상은 `privacy=private`로 올려 실제로 공개 전환이 되는지 확인한 뒤,
`public`으로 바꿔요.

## 예약 공개

request.json에 `"publish_at": "2026-12-26T20:00:00+09:00"`처럼 시각을 적으면,
비공개로 올라간 뒤 그 시각에 유튜브가 공개로 바꿔요. 시간대(+09:00)를 꼭 붙이고,
지금부터 15분 넘게 뒤여야 해요. 비워 두면 `privacy` 값대로 바로 올라가요.

## 영어 제목과 설명, 다른 계정 안내

request.json에 `"title_en"`과 `"description_en"`을 적으면 영어가 같이 올라가요. 둘 다 적거나 둘 다 비워요. 비우면 예전처럼 한국어만 올라가요.
- **유튜브:** 설명은 한국어 → 영어 순서로 같이 들어가고, 유튜브를 영어로 쓰는 사람에게는 영어 제목과 영어 설명만 보여요. 영상 언어는 한국어로 적어요.
- **인스타:** 한 문구 안에 한국어 → 영어 → 해시태그 순서로 들어가요. 합쳐서 2,200자를 넘으면 자르지 않고 멈춰요.
- `description`에 이미 영어를 섞어 썼다면 겹치니, 영어는 `description_en`으로 옮겨 주세요.
- accounts.json의 `footer`는 설명 끝(해시태그 앞)에 붙는 다른 계정 안내예요. 쇼츠 설명과 인스타 문구의 주소는 눌리지 않아서 주소 대신 이름을 적어요. 다른 플랫폼 아이디 앞에 `@`를 붙이면 엉뚱한 사람에게 걸릴 수 있어 붙이지 않아요.
- 이미 올린 영상의 제목·설명과 영어 자막 파일은 지금 연결 허락(올리기·읽기)으로는 바꿀 수 없어요. 유튜브 스튜디오에서 바꿔요.
- 인스타 예약(ig_schedule.json)은 `caption`에 적힌 그대로 올라가요. 영어도 거기에 같이 적어요.

## 인스타 커버 그림

request.json에 `"cover_path": "saebyeok/영상이름_cover.jpg"`처럼 적고, 그 그림을 영상과 **같은 upload/ 브랜치**에 넣으면
릴스가 그 커버로 올라가요. 적지 않으면 지금까지처럼 올라가요.
- JPG만, 8MB 이하, 1080x1920(9:16)이 좋아요. 파일 이름은 영문·숫자로 써요. 프로필에서는 위아래가 잘려요.
- 그림이 없거나 JPG가 아니면 커버 없이 올리지 않고 **멈춰요**.
- `dry_run=true`면 게시하지 않고, 인스타가 영상과 커버를 받는지까지 확인해요.
- 유튜브 썸네일은 여기서 넣지 않아요(스튜디오에서). 이미 올린 릴스와 예약(ig_schedule.json)에는 쓰지 못해요.

인스타에 사진 한 장을 피드 게시물로 올릴 때는 `video_path` 대신 `"image_path": "폴더/그림이름.jpg"`를 적고 그 그림을 같은 upload/ 브랜치에 넣어요(가로세로 4:5, 8MB 이하 JPG). 유튜브 게시물(사진)은 공식 연결이 없어 스튜디오에서 올려요.

## 유튜브 AI 표시와 영상 분류

- request.json에 `"ai_generated": true`를 적으면 인스타뿐 아니라 유튜브에도 AI 표시를 켜서 올려요.
  유튜브가 켰다고 답했는지는 uploads.jsonl의 `ai_label`에 남아요. 나중에는 유튜브에서 다시 읽을 수 없어요.
- 분류는 accounts.json의 `youtube.category_id`로 정해요. 새벽뽑기는 20(게임), 적지 않은 채널은 25(뉴스·정치)예요.
- 이미 올라간 영상은 바뀌지 않아요. 유튜브 스튜디오에서 고쳐요.

## 알아 두실 점

- 저장소가 비공개여도 올라가요. 인스타 릴스는 파일을 직접 보내고, 커버와 사진은 GitHub가 잠깐만 여는 주소로 보내요.
  request.json에 `"dry_run": true, "check_media": true`를 적으면 게시하지 않고 인스타가 영상을 받는지까지 확인해요.
- 비공개 저장소는 GitHub 실행 시간이 한 달 약 2,000분까지 무료예요. 그래서 인스타 예약(ig-schedule)은 저절로 돌지 않아요.
  올릴 시각 30분 전부터 시각 사이에 한 번 실행하면, 그 시각까지 기다렸다가 올려요.
- 휴대폰 업로드 페이지(docs/)는 공개 저장소에서만 영상을 읽어요. 비공개로 바꾸면 쓰지 못해요.
- 유튜브 무료 한도는 하루 약 100편이에요(업로드 한 번에 약 100단위, 하루 10,000단위).
