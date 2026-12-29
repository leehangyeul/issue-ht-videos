"""모든 계정의 공개 숫자를 모아 stats.json에 저장해요. GitHub Actions(stats.yml)에서 돌아요.

이 저장소는 공개라서 누구나 볼 수 있는 종류의 숫자만 적어요.
- 유튜브: 구독자, 총조회수, 공개 영상별 조회수·좋아요·댓글 (비공개·예약 영상은 제목도 적지 않아요)
- 인스타: 팔로워, 게시물 수, 게시물별 좋아요·댓글, 권한이 있으면 조회수
- 도달, 시청 시간, 토큰, 전화번호는 적지 않아요. 못 읽은 값은 null로 두고 이유를 짧게 남겨요.
"""
import datetime
import json
import os
import re

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "stats.json")
IG_BASES = ("https://graph.facebook.com/v21.0", "https://graph.instagram.com/v21.0")
RECENT = 30


def secrets():
    raw = json.loads(os.environ.get("SECRETS_JSON", "{}"))
    return {k: v for k, v in raw.items() if k.startswith(("YT_REFRESH_TOKEN_", "IG_TOKEN_"))}


def clean(text, n=80):
    """제목·문구에서 전화번호처럼 보이는 숫자를 가리고 첫 줄만 남겨요."""
    line = next((l.strip() for l in (text or "").splitlines() if l.strip()), "")
    return re.sub(r"0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}", "(번호)", line)[:n]


def num(v):
    return int(v) if v is not None else None


def youtube_service(token):
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    creds = Credentials(None, refresh_token=token, token_uri="https://oauth2.googleapis.com/token",
                        client_id=os.environ["YT_CLIENT_ID"], client_secret=os.environ["YT_CLIENT_SECRET"])
    return build("youtube", "v3", credentials=creds, cache_discovery=False)


def youtube_account(yt, channel_id):
    ch = yt.channels().list(part="snippet,statistics,contentDetails", mine=True).execute().get("items", [])
    if len(ch) != 1 or ch[0]["id"] != channel_id:
        return {"error": "다른 채널이 연결돼 있어요"}
    st = ch[0]["statistics"]
    uploads = ch[0]["contentDetails"]["relatedPlaylists"]["uploads"]
    ids, page = [], None
    while len(ids) < 2 * RECENT:  # 비공개·예약 편이 섞여 있어 넉넉히 읽고 공개 편만 남겨요
        r = yt.playlistItems().list(part="contentDetails", playlistId=uploads, maxResults=50, pageToken=page).execute()
        ids += [i["contentDetails"]["videoId"] for i in r.get("items", [])]
        page = r.get("nextPageToken")
        if not page:
            break
    recent = []
    for i in range(0, len(ids), 50):
        r = yt.videos().list(part="statistics,snippet,status", id=",".join(ids[i:i + 50])).execute()
        for v in r.get("items", []):
            if v.get("status", {}).get("privacyStatus") != "public":
                continue
            s = v.get("statistics", {})
            recent.append({"id": v["id"], "title": clean(v["snippet"]["title"], 100),
                           "posted": v["snippet"]["publishedAt"], "views": num(s.get("viewCount")),
                           "likes": num(s.get("likeCount")), "comments": num(s.get("commentCount"))})
    recent.sort(key=lambda x: x["posted"], reverse=True)
    return {"followers": num(st.get("subscriberCount")), "total_views": num(st.get("viewCount")),
            "videos": num(st.get("videoCount")), "recent": recent[:RECENT]}


class IgError(Exception):
    pass


def ig_get(url, token, **params):
    """토큰은 헤더로만 보내요. 오류는 코드만 남겨요(이 저장소가 공개라서)."""
    try:
        r = requests.get(url, params=params, headers={"Authorization": f"Bearer {token}"}, timeout=40)
        body = r.json()
    except (requests.RequestException, ValueError) as e:
        raise IgError(type(e).__name__) from None
    if r.status_code >= 400 or "error" in body:
        raise IgError(f"HTTP {r.status_code}, 코드 {(body.get('error') or {}).get('code')}")
    return body


def instagram_account(dest, token):
    uid, me, base, last = dest["user_id"], None, None, ""
    for base in IG_BASES:
        try:
            me = ig_get(f"{base}/{uid}", token, fields="username,followers_count,media_count")
            break
        except IgError as e:
            last = str(e)
    if me is None:
        return {"error": f"인스타가 답하지 않았어요 ({last})"}
    if me.get("username", "").lower() != dest["username"].lower():
        return {"error": "다른 계정이 연결돼 있어요"}
    out = {"followers": num(me.get("followers_count")), "videos": num(me.get("media_count")), "total_views": None,
           "recent": [], "views_note": None}
    try:
        media = ig_get(f"{base}/{uid}/media", token, limit=RECENT,
                       fields="id,caption,timestamp,media_product_type,permalink,like_count,comments_count").get("data", [])
    except IgError as e:
        out["views_note"] = f"게시물 목록을 읽지 못했어요 ({e})"
        return out
    can_view = True
    for m in media:
        item = {"id": m["id"], "title": clean(m.get("caption")), "posted": m.get("timestamp"),
                "kind": m.get("media_product_type"), "url": m.get("permalink"), "views": None,
                "likes": num(m.get("like_count")), "comments": num(m.get("comments_count"))}
        if can_view and m.get("media_product_type") == "REELS":
            try:
                got = ig_get(f"{base}/{m['id']}/insights", token, metric="views").get("data", [])
                item["views"] = num(got[0]["values"][0]["value"]) if got else None
            except IgError as e:
                can_view = False
                out["views_note"] = f"조회수 읽기 권한이 없어요 ({e})"
        out["recent"].append(item)
    return out


def collect(projects, sec, yt_factory=youtube_service):
    out = {}
    for key, p in projects.items():
        yt, ig = p.get("youtube"), p.get("instagram")
        tok = sec.get("YT_REFRESH_TOKEN_" + key)
        if yt and yt.get("channel_id") and tok:
            try:
                got = youtube_account(yt_factory(tok), yt["channel_id"])
            except Exception as e:  # 한 계정이 막혀도 나머지는 모아요
                got = {"error": f"유튜브를 읽지 못했어요 ({type(e).__name__})"}
            out["youtube:" + key] = {"platform": "youtube", "label": yt["label"], **got}
        tok = sec.get("IG_TOKEN_" + key)
        if ig and ig.get("user_id"):
            got = instagram_account(ig, tok) if tok else {"error": "토큰이 이 저장소에 없어요"}
            out["instagram:" + key] = {"platform": "instagram", "label": ig["label"], **got}
    return out


def main():
    with open(os.path.join(HERE, "accounts.json"), encoding="utf-8") as f:
        projects = json.load(f)["projects"]
    accounts = collect(projects, secrets())
    data = {"updated": datetime.datetime.now(datetime.timezone.utc).isoformat(), "accounts": accounts}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    for k, v in accounts.items():
        print(k, "→", v.get("error") or f"팔로워 {v['followers']}, 최근 {len(v['recent'])}편, {v.get('views_note') or '조회수 읽음'}")


if __name__ == "__main__":
    main()
