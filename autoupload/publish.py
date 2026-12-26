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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from route import RouteError, preview_line, resolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "uploads.jsonl")


_REQ = None


def req():
    global _REQ
    if _REQ is None:
        with open(os.environ["REQUEST_FILE"], encoding="utf-8") as f:
            _REQ = json.load(f)
    return _REQ


REQ_KEYS = {"PROJECT": "project", "PLATFORMS": "platforms", "TITLE": "title", "DESCRIPTION": "description",
            "PRIVACY": "privacy", "UPLOAD_ID": "upload_id", "DRY_RUN": "dry_run",
            "PUBLISH_AT": "publish_at"}


def env(name, default=""):
    if name in REQ_KEYS and os.environ.get("REQUEST_FILE"):
        v = req().get(REQ_KEYS[name], default)
        if isinstance(v, bool):
            v = "true" if v else "false"
        if isinstance(v, list):
            v = ",".join(v)
        return str(v).strip()
    return os.environ.get(name, default).strip()


def record(entry):
    entry["at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def already_uploaded(platform, project, upload_id):
    """같은 upload_id로 이미 올라간 기록이 있으면 True (두 번 올리기 막기)."""
    if not upload_id or not os.path.isfile(LOG):
        return False
    with open(LOG, encoding="utf-8") as f:
        for line in f:
            try:
                e = json.loads(line)
            except ValueError:
                continue
            if (e.get("platform") == platform and e.get("upload_id") == upload_id
                    and "error" not in e and project in (e.get("channel"), e.get("account"))):
                return True
    return False


def youtube_upload(dest):
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    token = env("YT_REFRESH_TOKEN")
    if not token or not env("YT_CLIENT_ID"):
        raise SystemExit("유튜브 연결 허락(토큰)이 GitHub Secrets에 없어요: YT_CLIENT_ID, YT_REFRESH_TOKEN_" + dest["project"])
    creds = Credentials(
        None,
        refresh_token=token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=env("YT_CLIENT_ID"),
        client_secret=env("YT_CLIENT_SECRET"),
    )
    yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
    mine = yt.channels().list(part="snippet", mine=True).execute().get("items", [])
    if len(mine) != 1:
        raise SystemExit(f"이 토큰에 연결된 유튜브 채널이 {len(mine)}개예요. 채널 하나로 다시 연결해 주세요.")
    got_id, got_title = mine[0]["id"], mine[0]["snippet"]["title"]
    want = dest.get("channel_id", "")
    if not want:
        raise SystemExit(f"accounts.json에 채널 ID가 비어 있어 멈췄어요. 이 토큰은 '{got_title}' ({got_id}) 채널이에요. 맞으면 이 ID를 적어 주세요.")
    if got_id != want:
        raise SystemExit(f"다른 채널이 연결돼 있어 멈췄어요: 토큰은 '{got_title}', 정해진 곳은 '{dest['label']}'")
    if already_uploaded("youtube", dest["project"], env("UPLOAD_ID")):
        raise SystemExit(f"upload_id '{env('UPLOAD_ID')}'는 이미 유튜브에 올라갔어요. 두 번 올리지 않아요.")
    if env("DRY_RUN") == "true":
        print(f"[미리 보기] 유튜브 '{got_title}' 확인됨, 올리지 않음")
        return
    privacy = env("PRIVACY", "private")
    if privacy not in ("public", "unlisted", "private"):
        raise SystemExit("privacy는 public, unlisted, private 중 하나여야 해요")
    publish_at = env("PUBLISH_AT")
    if publish_at:
        # 예약 공개: 비공개로 올리고 정한 시각에 유튜브가 공개로 바꿔요. 예: 2026-12-26T20:00:00+09:00
        try:
            when = datetime.datetime.fromisoformat(publish_at)
        except ValueError:
            raise SystemExit("publish_at 형식이 달라요. 예: 2026-12-26T20:00:00+09:00")
        if when.tzinfo is None:
            raise SystemExit("publish_at에 시간대(+09:00)를 꼭 붙여 주세요")
        if when <= datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=15):
            raise SystemExit("publish_at은 지금부터 15분 넘게 뒤여야 해요")
        privacy = "private"
    body = {
        "snippet": {
            "title": env("TITLE")[:100],
            "description": env("DESCRIPTION")[:5000],
            "categoryId": "25",
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
            **({"publishAt": when.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")} if publish_at else {}),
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
    record({"platform": "youtube", "channel": dest["project"], "upload_id": env("UPLOAD_ID"),
            "video_id": vid, "privacy_requested": privacy, "privacy_result": got,
            "publish_at": publish_at or None})


def instagram_reel(dest):
    if already_uploaded("instagram", dest["project"], env("UPLOAD_ID")):
        raise SystemExit(f"upload_id '{env('UPLOAD_ID')}'는 이미 인스타에 올라갔어요. 두 번 올리지 않아요.")
    token = env("IG_TOKEN")
    if not token:
        raise SystemExit("인스타 연결 허락(토큰)이 GitHub Secrets에 없어요: IG_TOKEN_" + dest["project"])
    base = "https://graph.instagram.com/v21.0"
    me = requests.get(f"{base}/me", params={"fields": "username", "access_token": token}, timeout=30)
    me.raise_for_status()
    got = me.json().get("username", "")
    if got.lower() != dest["username"].lower():
        raise SystemExit(f"다른 인스타 계정이 연결돼 있어 멈췄어요: 토큰은 '{got}', 정해진 곳은 '{dest['username']}'")
    if env("DRY_RUN") == "true":
        print(f"[미리 보기] 인스타 '{got}' 확인됨, 올리지 않음")
        return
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
    record({"platform": "instagram", "account": dest["project"], "upload_id": env("UPLOAD_ID"), "media_id": mid})


def main():
    try:
        dests = resolve(env("PROJECT"), env("PLATFORMS"))
    except RouteError as e:
        raise SystemExit("멈춤: " + str(e))
    line = preview_line(dests)
    print("보낼 곳:", line)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"### 보낼 곳\n{line}\n")
    if not os.path.isfile(env("VIDEO_FILE")):
        raise SystemExit("영상 파일을 찾지 못했어요: " + env("VIDEO_FILE"))
    failed = []
    for d in dests:
        if d["platform"] == "tiktok":
            print("틱톡은 Buffer로 따로 올려요(Claude가 같은 '올리자'에서 처리):", d["label"])
            continue
        try:
            {"youtube": youtube_upload, "instagram": instagram_reel}[d["platform"]](d)
        except BaseException as e:  # 한 곳이 실패해도 나머지는 계속
            print(f"{d['platform']} 실패: {e}")
            record({"platform": d["platform"], "project": d["project"], "upload_id": env("UPLOAD_ID"), "error": str(e)[:300]})
            failed.append(d["platform"])
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
