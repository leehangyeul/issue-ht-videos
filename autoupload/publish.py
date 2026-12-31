"""채팅의 "올리자" 한마디로 실행되는 업로드 스크립트.

GitHub Actions에서만 돌아요. 비밀번호는 쓰지 않고, gyeul님이 GitHub Secrets에 넣은
공식 연결 허락(토큰)만 써요. 토큰 값은 화면이나 기록에 남기지 않아요.
"""
import datetime
import json
import os
import re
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
            "PUBLISH_AT": "publish_at", "AI_GENERATED": "ai_generated",
            "VIDEO_PATH": "video_path", "IMAGE_PATH": "image_path", "COVER_PATH": "cover_path",
            "CHECK_MEDIA": "check_media", "TITLE_EN": "title_en", "DESCRIPTION_EN": "description_en"}


def env(name, default=""):
    if name in REQ_KEYS and os.environ.get("REQUEST_FILE"):
        v = req().get(REQ_KEYS[name], default)
        if isinstance(v, bool):
            v = "true" if v else "false"
        if isinstance(v, list):
            v = ",".join(v)
        return str(v).strip()
    return os.environ.get(name, default).strip()


def english():
    """request.json의 영어 제목·설명. 둘 다 없으면 None(예전처럼 한국어만), 하나만 있으면 멈춰요."""
    title, desc = env("TITLE_EN"), env("DESCRIPTION_EN")
    if not title and not desc:
        return None
    if not title or not desc:
        raise SystemExit("영어 제목(title_en)과 영어 설명(description_en)은 둘 다 적어 주세요")
    if len(title) > 100:
        raise SystemExit(f"영어 제목이 100자를 넘어요({len(title)}자)")
    return {"title": title, "description": desc}


def is_tag_line(line):
    words = line.split()
    return bool(words) and all(w.startswith("#") and len(w) > 1 for w in words)


def full_text(limit, korean, eng=None, footer=""):
    """한국어 설명 → 영어 설명 → 다른 계정 안내 → 해시태그 순서로 이어요. 길면 자르지 않고 멈춰요.

    영어도 안내도 없으면 예전과 똑같이 한국어 설명을 limit까지만 써요.
    """
    if not eng and not footer:
        return korean[:limit]
    lines, tags = korean.rstrip().split("\n"), []
    while lines and (is_tag_line(lines[-1]) or not lines[-1].strip()):
        line = lines.pop()
        if line.strip():
            tags.insert(0, line.strip())
    parts = ["\n".join(lines).strip(), eng["description"] if eng else "", footer, "\n".join(tags)]
    text = "\n\n".join(p for p in parts if p)
    if len(text) > limit:
        raise SystemExit(f"설명이 {limit}자를 넘어요({len(text)}자). 한국어나 영어 설명을 줄여 주세요.")
    return text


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
                    and "error" not in e and "skipped" not in e and project in (e.get("channel"), e.get("account"))):
                return True
    return False


def youtube_text(dest):
    """유튜브에 넣을 제목·설명과 영어판. 영어판은 유튜브 언어를 영어로 쓰는 사람에게 보여요."""
    eng, footer = english(), dest.get("footer", "")
    snippet = {
        "title": env("TITLE")[:100],
        "description": full_text(5000, env("DESCRIPTION"), eng, footer),
        "categoryId": dest.get("category_id", "25"),  # 25는 뉴스·정치. 다르면 accounts.json에 적어요
    }
    if not eng:
        return snippet, {}
    snippet["defaultLanguage"] = snippet["defaultAudioLanguage"] = "ko"
    return snippet, {"en": {"title": eng["title"], "description": full_text(5000, eng["description"], None, footer)}}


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
    snippet, localizations = youtube_text(dest)
    if env("DRY_RUN") == "true":
        print(f"[미리 보기] 유튜브 '{got_title}' 확인됨, 영어 {'있음' if localizations else '없음'}, 올리지 않음")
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
        "snippet": snippet,
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
            # AI 사용 표시(유튜브의 "AI 사용" 예). request.json에 "ai_generated": true면 켜요.
            **({"containsSyntheticMedia": True} if env("AI_GENERATED") == "true" else {}),
            **({"publishAt": when.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")} if publish_at else {}),
        },
    }
    if localizations:
        body["localizations"] = localizations
    media = MediaFileUpload(env("VIDEO_FILE"), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True)
    req = yt.videos().insert(part=",".join(body), body=body, media_body=media)
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    vid = resp["id"]
    got = resp.get("status", {}).get("privacyStatus")
    print(f"유튜브 완료: https://youtube.com/shorts/{vid} (공개 상태: {got})")
    # 유튜브는 AI 표시를 올릴 때의 답에서만 알려 줘요. 나중에는 읽을 수 없어서 기록에 남겨요.
    ai_label = resp.get("status", {}).get("containsSyntheticMedia") is True
    if env("AI_GENERATED") == "true" and not ai_label:
        print("주의: AI 표시를 켜 달라고 했지만 유튜브 답에 없어요. 유튜브 스튜디오에서 확인해 주세요.")
    record({"platform": "youtube", "channel": dest["project"], "upload_id": env("UPLOAD_ID"),
            "video_id": vid, "privacy_requested": privacy, "privacy_result": got,
            "publish_at": publish_at or None, "ai_label": ai_label})


IG_BASES = ("https://graph.facebook.com/v21.0", "https://graph.instagram.com/v21.0")


def ig_call(method, url, token, **kw):
    """토큰은 주소가 아니라 헤더로만 보내요. 오류 문구에도 토큰이 섞이지 않게 해요(기록 파일이 공개라서)."""
    try:
        r = requests.request(method, url, headers={"Authorization": f"Bearer {token}"}, timeout=60, **kw)
        body = r.json()
    except (requests.RequestException, ValueError) as e:
        raise RuntimeError(f"인스타 응답을 받지 못했어요 ({type(e).__name__})") from None
    if r.status_code >= 400 or "error" in body:
        err = body.get("error") or {}
        msg = str(err.get("message", "")).replace(token, "***")[:200]
        raise RuntimeError(f"인스타 오류 {r.status_code} (코드 {err.get('code')}/{err.get('error_subcode')}): {msg}")
    return body


def ig_connect(dest, token):
    """토큰이 정해진 계정(user_id)의 것인지 확인하고, 통하는 API 주소를 돌려줘요."""
    uid, problems = (dest.get("user_id") or "").strip(), []
    if not uid or not (dest.get("username") or "").strip():
        raise SystemExit(f"'{dest['label']}'은 계정 번호나 아이디가 accounts.json에 아직 없어 멈췄어요. 확인되면 적어 주세요.")
    for base in IG_BASES:
        try:
            me = ig_call("GET", f"{base}/{uid}", token, params={"fields": "username"})
        except RuntimeError as e:
            problems.append(f"{base.split('/')[2]}: {e}")
            continue
        got = me.get("username", "")
        if got.lower() != dest["username"].lower():
            raise SystemExit(f"다른 인스타 계정이 연결돼 있어 멈췄어요: 토큰은 '{got}', 정해진 곳은 '{dest['username']}'")
        return base, uid, got
    raise SystemExit("인스타 연결을 확인하지 못했어요. " + " / ".join(problems))


def fetch_url(repo, ref, path):
    """저장소 파일을 받을 수 있는 주소. 비공개 저장소면 잠깐만 열리는 주소를 GitHub에서 받아요.

    이 주소에는 짧은 열쇠가 붙을 수 있어서 화면이나 기록에 남기지 않아요.
    """
    gh = os.environ.get("GH_TOKEN", "").strip()
    if not gh:
        return f"https://raw.githubusercontent.com/{repo}/{ref}/{path}"
    try:
        r = requests.get(f"https://api.github.com/repos/{repo}/contents/{path}", params={"ref": ref}, timeout=60,
                         headers={"Authorization": f"Bearer {gh}", "Accept": "application/vnd.github.object+json"})
        url = r.json().get("download_url") if r.status_code == 200 else None
    except (requests.RequestException, ValueError) as e:
        raise SystemExit(f"저장소에서 파일 주소를 받지 못했어요 ({type(e).__name__}): {path}") from None
    if not url:
        raise SystemExit(f"저장소에서 파일을 찾지 못했어요({r.status_code}): {path}")
    return url


def ig_send_file(container, token, path):
    """영상 파일을 인스타로 직접 보내요. 공개 주소가 없어도 돼요(Meta resumable upload)."""
    size = os.path.getsize(path)
    try:
        with open(path, "rb") as f:
            r = requests.post(f"https://rupload.facebook.com/ig-api-upload/v21.0/{container}", data=f, timeout=600,
                              headers={"Authorization": f"OAuth {token}", "offset": "0", "file_size": str(size)})
        body = r.json()
    except (requests.RequestException, ValueError) as e:
        raise RuntimeError(f"인스타로 영상을 보내지 못했어요 ({type(e).__name__})") from None
    if r.status_code >= 400 or not body.get("success"):
        raise RuntimeError(f"인스타 영상 보내기 오류 {r.status_code}: {json.dumps(body, ensure_ascii=False).replace(token, '***')[:200]}")


def ig_reel(base, uid, token, data, path, url):
    """릴스 컨테이너를 만들어요. 페이스북 로그인 토큰은 파일을 직접 보내고, 아니면 url()로 받은 주소를 줘요."""
    data = {**data, "media_type": "REELS"}
    if "graph.facebook.com" not in base:  # 직접 보내기는 페이스북 로그인 연결에서만 돼요
        return ig_call("POST", f"{base}/{uid}/media", token, data={**data, "video_url": url()})["id"]
    container = ig_call("POST", f"{base}/{uid}/media", token, data={**data, "upload_type": "resumable"})["id"]
    ig_send_file(container, token, path)
    return container


def media_fetch_url(path):
    """이번 upload/ 브랜치에 있는 파일의 주소."""
    return fetch_url(env("GITHUB_REPOSITORY"), env("GITHUB_SHA"), path)


def cover_url():
    """request.json의 cover_path(커버 그림)를 인스타가 가져갈 공개 주소로 바꿔요. 안 적었으면 빈 값.

    그림은 영상과 같은 upload/ 브랜치에 넣어요. 못 쓰는 그림이면 커버 없이 올리지 않고 멈춰요.
    """
    path = env("COVER_PATH")
    if not path:
        return ""
    if not re.fullmatch(r"[A-Za-z0-9_./-]{1,200}\.jpe?g", path) or ".." in path:
        raise SystemExit("cover_path가 올바르지 않아요. 영문 이름의 .jpg 그림만 돼요: " + path[:200])
    url = media_fetch_url(path)
    try:
        r = requests.get(url, timeout=60)
    except requests.RequestException as e:
        raise SystemExit(f"커버 그림을 확인하지 못했어요 ({type(e).__name__})") from None
    if r.status_code != 200:
        raise SystemExit(f"커버 그림을 찾지 못했어요({r.status_code}). 영상과 같은 브랜치에 넣어 주세요: {path}")
    if not r.content.startswith(b"\xff\xd8\xff"):
        raise SystemExit("커버 그림이 JPG 파일이 아니에요: " + path)
    if len(r.content) > 8 * 1024 * 1024:
        raise SystemExit("커버 그림이 8MB를 넘어요: " + path)
    return url


def ig_container(base, uid, token, cover="", footer=""):
    """릴스나 사진 게시물을 올릴 준비를 하고, 인스타 처리가 끝나면 번호를 돌려줘요. 아직 공개되지는 않아요."""
    # request.json에 image_path가 있으면 사진 한 장짜리 피드 게시물이에요.
    data = {
        "caption": full_text(2200, env("DESCRIPTION"), english(), footer),
        # 커버 그림. request.json에 cover_path가 있을 때만 보내요.
        **({"cover_url": cover} if cover else {}),
        # AI 사용 표시(Meta의 is_ai_generated). request.json에 "ai_generated": true면 켜요.
        **({"is_ai_generated": "true"} if env("AI_GENERATED") == "true" else {}),
    }
    if env("IMAGE_PATH"):
        data["image_url"] = media_fetch_url(env("IMAGE_PATH"))
        container = ig_call("POST", f"{base}/{uid}/media", token, data=data)["id"]
    else:
        container = ig_reel(base, uid, token, data, env("VIDEO_FILE"), lambda: media_fetch_url(env("VIDEO_PATH")))
    for _ in range(60):
        code = ig_call("GET", f"{base}/{container}", token, params={"fields": "status_code"}).get("status_code")
        if code == "FINISHED":
            return container
        if code in ("ERROR", "EXPIRED"):
            raise SystemExit(f"인스타가 영상(사진)을 처리하지 못했어요: {code}")
        time.sleep(10)
    raise SystemExit("인스타 영상 처리가 10분 안에 끝나지 않았어요")


def instagram_reel(dest):
    if already_uploaded("instagram", dest["project"], env("UPLOAD_ID")):
        raise SystemExit(f"upload_id '{env('UPLOAD_ID')}'는 이미 인스타에 올라갔어요. 두 번 올리지 않아요.")
    token = env("IG_TOKEN")
    if not token:
        raise SystemExit("인스타 연결 허락(토큰)이 GitHub Secrets에 없어요: IG_TOKEN_" + dest["project"])
    base, uid, got = ig_connect(dest, token)
    cover = cover_url()
    footer = dest.get("footer", "")
    full_text(2200, env("DESCRIPTION"), english(), footer)  # 너무 길면 올리기 전에 멈춰요
    if env("DRY_RUN") == "true":
        limit = ig_call("GET", f"{base}/{uid}/content_publishing_limit", token, params={"fields": "quota_usage"})
        used = (limit.get("data") or [{}])[0].get("quota_usage")
        print(f"[미리 보기] 인스타 '{got}' 확인됨 ({base.split('/')[2]}, 오늘 올린 수 {used}), 올리지 않음")
        if cover or env("IMAGE_PATH") or env("CHECK_MEDIA") == "true":
            ig_container(base, uid, token, cover, footer)
            print("[미리 보기] 인스타가 영상(사진)과 커버 그림을 받았어요. 게시하지 않았고, 준비한 것은 24시간 뒤 사라져요")
        return
    if dest.get("dry_run_only"):
        raise SystemExit(f"'{dest['label']}'은 아직 시험만 되는 계정이에요. 준비되면 accounts.json에서 dry_run_only를 지워 주세요.")
    if env("PUBLISH_AT"):
        raise SystemExit("인스타는 예약(publish_at)을 아직 지원하지 않아요. 바로 올리지 않고 멈췄어요.")
    container = ig_container(base, uid, token, cover, footer)
    mid = ig_call("POST", f"{base}/{uid}/media_publish", token, data={"creation_id": container})["id"]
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
    if env("IMAGE_PATH") and any(d["platform"] == "youtube" for d in dests):
        raise SystemExit("유튜브 게시물(사진)은 공식 연결로 올릴 수 없어요. 스튜디오에서 올려 주세요.")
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
