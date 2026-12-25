# 개인정보처리방침 (Privacy Policy)

최종 수정: 2026년 12월 26일

이 저장소의 업로드 도구(`autoupload/`)는 저장소 주인이 자기 채널에 영상을 올리고 조회수를 모으려고 만든 개인용 도구예요. 다른 사람에게 서비스로 제공하지 않아요.

## 쓰는 정보
- **YouTube:** 연결을 허용한 채널의 ID와 이름(올바른 채널인지 확인용), 이 도구로 올린 영상의 제목·조회수·좋아요 수·댓글 수.
- **Instagram:** 연결을 허용한 계정의 사용자 이름(올바른 계정인지 확인용), 이 도구로 올린 게시물의 조회수·좋아요·댓글·공유 수.
- 다른 사람의 채널, 시청자, 댓글 내용은 읽지 않아요.

## 정보를 쓰는 방법
- 저장소에 올라온 영상을 허용된 채널에 업로드해요.
- 올린 영상의 숫자를 하루 한 번 모아 `autoupload/stats.json`에, 업로드 기록을 `autoupload/uploads.jsonl`에 저장해요. 이 저장소는 공개 저장소라서 이 두 파일도 누구나 볼 수 있어요.
- 정보를 팔거나 광고에 쓰거나 다른 곳에 보내지 않아요.

## 보관과 보안
- 연결 허용 토큰은 GitHub Secrets에만 암호화되어 보관되고, 코드나 기록 파일에는 남지 않아요.
- 기록 파일은 저장소에서 지우면 사라져요.

## 연결 끊기
- Google: https://myaccount.google.com/permissions 에서 이 앱을 삭제하면 바로 끊겨요.
- Instagram: 설정 → 웹사이트 권한 → 앱 및 웹사이트에서 삭제할 수 있어요.
- GitHub Secrets에서 토큰을 지워도 도구가 더 이상 접근하지 못해요.

## 문의
이 저장소의 Issues에 남겨 주세요.

---

## English summary
This repository's `autoupload/` tool is a personal tool the repository owner uses to upload videos to their own channels and collect view counts. It uses YouTube API Services. It reads only the authorized channel's ID and name (to confirm the right channel) and the title, view, like and comment counts of videos it uploaded; for Instagram, the authorized account's username and the insights of posts it published. It does not read other users' data, and does not sell or share data. Upload logs and stats are stored in this public repository; access tokens are kept only in GitHub Secrets. Revoke access anytime at https://myaccount.google.com/permissions. By using the YouTube features you also agree to the YouTube Terms of Service (https://www.youtube.com/t/terms) and the Google Privacy Policy (https://policies.google.com/privacy). Contact: open an issue in this repository.
