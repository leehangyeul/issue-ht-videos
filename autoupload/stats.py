"""올린 영상의 조회수를 모아 stats.json에 저장해요. 하루 한 번 GitHub Actions에서 돌아요."""
import datetime
import json
import os

import requests

HERE = os.path.dirname(os.path.abspath(__file__))


def load_uploads():
    path = os.path.join(HERE, "uploads.jsonl")
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def secrets():
    raw = json.loads(os.environ.get("SECRETS_JSON", "{}"))
    return {k: v for k, v in raw.items() if k.startswith(("YT_REFRESH_TOKEN_", "IG_TOKEN_"))}


def youtube_stats(ids_by_channel, sec):
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    out = {}
    for ch, ids in ids_by_channel.items():
        tok = sec.get("YT_REFRESH_TOKEN_" + ch)
        if not tok:
            continue
        creds = Credentials(None, refresh_token=tok, token_uri="https://oauth2.googleapis.com/token",
                            client_id=os.environ["YT_CLIENT_ID"], client_secret=os.environ["YT_CLIENT_SECRET"])
        yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
        for i in range(0, len(ids), 50):
            r = yt.videos().list(part="statistics,snippet", id=",".join(ids[i:i + 50])).execute()
            for v in r.get("items", []):
                s = v.get("statistics", {})
                out[v["id"]] = {"platform": "youtube", "channel": ch, "title": v["snippet"]["title"],
                                "views": int(s.get("viewCount", 0)), "likes": int(s.get("likeCount", 0)),
                                "comments": int(s.get("commentCount", 0))}
    return out


def instagram_stats(ids_by_account, sec):
    out = {}
    for acc, ids in ids_by_account.items():
        tok = sec.get("IG_TOKEN_" + acc)
        if not tok:
            continue
        for mid in ids:
            r = requests.get(f"https://graph.facebook.com/v21.0/{mid}/insights",
                             params={"metric": "views,likes,comments,shares"},
                             headers={"Authorization": f"Bearer {tok}"}, timeout=30)
            if r.status_code != 200:
                continue  # 조회수 읽기 권한(instagram_manage_insights)은 아직 넣지 않았어요
            vals = {m["name"]: m["values"][0]["value"] for m in r.json().get("data", [])}
            out[mid] = {"platform": "instagram", "account": acc, **vals}
    return out


def main():
    ups = [u for u in load_uploads() if "error" not in u]
    yt, ig, names = {}, {}, {}
    for u in ups:
        if u["platform"] == "youtube":
            yt.setdefault(u["channel"], []).append(u["video_id"])
            names[u["video_id"]] = u["upload_id"]
        elif u["platform"] == "instagram":
            ig.setdefault(u["account"], []).append(u["media_id"])
            names[u["media_id"]] = u["upload_id"]
    sec = secrets()
    items = {**youtube_stats(yt, sec), **instagram_stats(ig, sec)}
    for k, v in items.items():
        v["upload_id"] = names.get(k)
    data = {"updated": datetime.datetime.now(datetime.timezone.utc).isoformat(), "items": items}
    with open(os.path.join(HERE, "stats.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"{len(items)}개 영상 조회수 저장")


if __name__ == "__main__":
    main()
