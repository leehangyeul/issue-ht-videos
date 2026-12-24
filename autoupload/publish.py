"""채팅의 "올리자" 한마디로 실행되는 업로드 스크립트.

GitHub Actions에서만 돌아요. 비밀번호는 쓰지 않고, gyeul님이 GitHub Secrets에 넣은
공식 연결 허락(토큰)만 써요. 토큰 값은 화면이나 기록에 남기지 않아요.
"""
import datetime
import json
import os
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "uploads.jsonl")


def env(name, default=""):
    return os.environ.get(name, default).strip()


def record(entry):
    entry["at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def youtube_upload():
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    token = env("YT_REFRESH_TOKEN")
    if not token or not env("YT_CLIENT_ID"):
        raise SystemExit("유튜브 연결 허락(토큰)이 GitHub Secrets에 없어요: YT_CLIENT_ID, YT_REFRESH_TOKEN_" + env("YT_CHANNEL_KEY"))
    creds = Credentials(
        None,
        refresh_token=token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=env("YT_CLIENT_ID"),
        client_secret=env("YT_CLIENT_SECRET"),
    )
    yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
    privacy = env("PRIVACY", "private")
    if privacy not in ("public", "unlisted", "private"):
        raise SystemExit("privacy는 public, unlisted, private 중 하나여야 해요")
    body = {
        "snippet": {
            "title": env("TITLE")[:100],
            "description": env("DESCRIPTION")[:5000],
            "categoryId": "25",
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(env("VIDEO_FILE"), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True)
    req = yt.videos().insert(part="snippet,status", body=body, media_body=media)
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    vid = resp["id"]
    got = resp.get("status", {}).get("privacyStatus")
    print(f"유튜브 완료: https://youtube.com/shorts/{vid} (공개 상태: {got})")
    record({"platform": "youtube", "channel": env("YT_CHANNEL_KEY"), "upload_id": env("UPLOAD_ID"),
            "video_id": vid, "privacy_requested": privacy, "privacy_result": got})


def instagram_reel():
    token = env("IG_TOKEN")
    if not token:
        raise SystemExit("인스타 연결 허락(토큰)이 GitHub Secrets에 없어요: IG_TOKEN_" + env("IG_ACCOUNT_KEY"))
    base = "https://graph.instagram.com/v21.0"
    r = requests.post(f"{base}/me/media", data={
        "media_type": "REELS",
        "video_url": env("VIDEO_PUBLIC_URL"),
        "caption": env("DESCRIPTION")[:2200],
        "access_token": token,
    }, timeout=60)
    r.raise_for_status()
    container = r.json()["id"]
    for _ in range(60):
        s = requests.get(f"{base}/{container}", params={"fields": "status_code", "access_token": token}, timeout=30).json()
        code = s.get("status_code")
        if code == "FINISHED":
            break
        if code in ("ERROR", "EXPIRED"):
            raise SystemExit(f"인스타가 영상을 처리하지 못했어요: {code}")
        time.sleep(10)
    else:
        raise SystemExit("인스타 영상 처리가 10분 안에 끝나지 않았어요")
    p = requests.post(f"{base}/me/media_publish", data={"creation_id": container, "access_token": token}, timeout=60)
    p.raise_for_status()
    mid = p.json()["id"]
    print(f"인스타 완료: 미디어 {mid}")
    record({"platform": "instagram", "account": env("IG_ACCOUNT_KEY"), "upload_id": env("UPLOAD_ID"), "media_id": mid})


def main():
    if not os.path.isfile(env("VIDEO_FILE")):
        raise SystemExit("영상 파일을 찾지 못했어요: " + env("VIDEO_FILE"))
    platforms = [p.strip() for p in env("PLATFORMS").split(",") if p.strip()]
    failed = []
    for p in platforms:
        try:
            {"youtube": youtube_upload, "instagram": instagram_reel}[p]()
        except KeyError:
            print(f"모르는 플랫폼이에요: {p}")
            failed.append(p)
        except BaseException as e:  # 한 곳이 실패해도 나머지는 계속
            print(f"{p} 실패: {e}")
            record({"platform": p, "upload_id": env("UPLOAD_ID"), "error": str(e)[:300]})
            failed.append(p)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
