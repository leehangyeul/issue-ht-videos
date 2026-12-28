"""인스타 예약 실행. GitHub 예약 실행(ig-schedule.yml)이 5분마다 불러요.

ig_schedule.json에서 approved가 true이고 시각이 된 편만 한 번 올려요.
- 같은 upload_id는 uploads.jsonl을 보고 두 번 올리지 않아요.
- post_by_at이 지났으면 올리지 않고 건너뛴 걸 기록해요.
- 시간표에 적힌 프로젝트의 accounts.json 인스타 계정에만 올려요(토큰 주인 확인).
- 토큰은 헤더로만 보내고, 기록·화면에 남기지 않아요(publish.ig_call).
SCHEDULE_DRY_RUN=true면 계정 확인과 게시 계획만 보고(시간이 된 첫 편은 컨테이너까지 만들고 게시는 안 함).
"""
import datetime
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish  # noqa: E402
from publish import already_uploaded, ig_call, ig_connect, record  # noqa: E402
from route import RouteError, resolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEDULE = os.path.join(HERE, "ig_schedule.json")
MAX_ERRORS = 3
REPO = os.environ.get("GITHUB_REPOSITORY", "leehangyeul/issue-ht-videos")
OUT = []


def say(msg):
    print(msg)
    OUT.append(msg)


def ts(s):
    return datetime.datetime.fromisoformat(s) if s else None


def now():
    o = os.environ.get("NOW_OVERRIDE", "").strip()
    if o and os.environ.get("SCHEDULE_DRY_RUN") == "true":  # 시간 바꾸기는 시험에서만
        return ts(o)
    return datetime.datetime.now(datetime.timezone.utc)


def log_entries():
    if not os.path.isfile(publish.LOG):
        return []
    out = []
    with open(publish.LOG, encoding="utf-8") as f:
        for line in f:
            try:
                out.append(json.loads(line))
            except ValueError:
                pass
    return out


def entries_for(uid, project):
    return [e for e in log_entries() if e.get("platform") == "instagram" and e.get("upload_id") == uid
            and project in (e.get("account"), e.get("project"))]


def media_url(it):
    return f"https://raw.githubusercontent.com/{REPO}/{it['media_ref']}/{it['media_path']}"


def already_on_account(base, uid, token, caption):
    """올리기 전에, 실제로는 이미 올라갔는지 계정의 최근 게시물 문구로 확인해요."""
    data = ig_call("GET", f"{base}/{uid}/media", token, params={"fields": "id,caption", "limit": 25}).get("data", [])
    head = caption.strip()[:80]
    for m in data:
        if (m.get("caption") or "").strip()[:80] == head:
            return m.get("id")
    return None


def make_container(base, uid, token, it):
    data = {"caption": it["caption"][:2200]}
    if it["media_type"] == "REELS":
        data.update(media_type="REELS", video_url=media_url(it))
    elif it["media_type"] == "IMAGE":
        data.update(image_url=media_url(it))
    else:
        raise SystemExit(f"모르는 media_type: {it['media_type']}")
    if it.get("ai_generated"):
        data["is_ai_generated"] = "true"
    cid = ig_call("POST", f"{base}/{uid}/media", token, data=data)["id"]
    for _ in range(60):
        code = ig_call("GET", f"{base}/{cid}", token, params={"fields": "status_code"}).get("status_code")
        if code == "FINISHED":
            return cid
        if code in ("ERROR", "EXPIRED"):
            raise SystemExit(f"인스타가 미디어를 처리하지 못했어요: {code}")
        time.sleep(10)
    raise SystemExit("인스타 처리가 10분 안에 끝나지 않았어요")


def pending(t):
    """아직 안 올린 승인 편 가운데 앞으로 올릴 수 있는 것들의 publish_at 목록."""
    out = []
    for it in json.load(open(SCHEDULE, encoding="utf-8"))["items"]:
        uid, proj = it["upload_id"], it["project"]
        if not it.get("approved") or already_uploaded("instagram", proj, uid):
            continue
        prev = entries_for(uid, proj)
        if any("skipped" in e for e in prev) or len([e for e in prev if "error" in e]) >= MAX_ERRORS:
            continue
        by = ts(it.get("post_by_at"))
        if by and t > by:
            continue
        out.append(ts(it["publish_at"]))
    return out


def main():
    if len(sys.argv) > 1 and sys.argv[1] in ("--next-wait", "--pending"):
        t = now()
        p = pending(t)
        if sys.argv[1] == "--pending":
            print(len(p))
        else:
            future = [x for x in p if x > t]
            print(int((min(future) - t).total_seconds()) + 60 if future else -1)
        return
    dry = os.environ.get("SCHEDULE_DRY_RUN") == "true"
    t = now()
    sched = json.load(open(SCHEDULE, encoding="utf-8"))["items"]
    say(f"{'[시험] ' if dry else ''}지금 {t.isoformat()} · 시간표 {len(sched)}편")
    connected, failed, made_test_container = {}, False, False
    for it in sched:
        uid, proj = it["upload_id"], it["project"]
        if not it.get("approved"):
            say(f"- {uid}: 승인 안 됨, 건너뜀")
            continue
        at, by = ts(it["publish_at"]), ts(it.get("post_by_at"))
        if already_uploaded("instagram", proj, uid):
            say(f"- {uid}: 이미 올라감")
            continue
        if t < at:
            say(f"- {uid}: 대기 ({it['publish_at']})")
            continue
        prev = entries_for(uid, proj)
        if by and t > by:
            say(f"- {uid}: post_by({it['post_by_at']})가 지나서 건너뜀")
            if not dry and not any("skipped" in e for e in prev):
                record({"platform": "instagram", "account": proj, "upload_id": uid,
                        "skipped": f"post_by {it['post_by_at']} 지남"})
            continue
        if any("skipped" in e for e in prev):
            say(f"- {uid}: 앞서 건너뛴 편이라 올리지 않음")
            continue
        errs = [e for e in prev if "error" in e]
        if len(errs) >= MAX_ERRORS:
            say(f"- {uid}: {len(errs)}번 실패해서 멈춤, 사람이 확인해야 함")
            continue
        try:
            dest = resolve(proj, "instagram")[0]
            token = os.environ.get(f"IG_TOKEN_{proj}", "").strip()
            if not token:
                raise SystemExit(f"GitHub Secrets에 IG_TOKEN_{proj}가 없어요")
            if proj not in connected:
                connected[proj] = ig_connect(dest, token)
            base, iuid, got = connected[proj]
            # 기록을 못 남긴 때도 두 번 올리지 않게, 올리기 직전에 항상 계정의 최근 게시물을 확인해요.
            try:
                found = already_on_account(base, iuid, token, it["caption"])
            except BaseException as e:  # 확인이 안 되면 이번에는 올리지 않아요
                say(f"- {uid}: 이미 올라갔는지 확인하지 못해 이번엔 올리지 않음 ({str(e)[:120]})")
                failed = True
                continue
            if found:
                say(f"- {uid}: 계정에 같은 문구 게시물이 이미 있어 올리지 않음 ({found})")
                if not dry:
                    record({"platform": "instagram", "account": proj, "upload_id": uid,
                            "media_id": found, "recovered": True})
                continue
            if dry:
                say(f"- {uid}: [시험] 지금 올릴 차례 → 인스타 '{got}', {it['media_type']}")
                if not made_test_container:
                    cid = make_container(base, iuid, token, it)
                    made_test_container = True
                    say(f"  [시험] 컨테이너 만들기 성공(게시 안 함, 24시간 뒤 사라짐)")
                continue
            cid = make_container(base, iuid, token, it)
            mid = ig_call("POST", f"{base}/{iuid}/media_publish", token, data={"creation_id": cid})["id"]
            say(f"- {uid}: 게시 완료 ({got}, 미디어 {mid})")
            record({"platform": "instagram", "account": proj, "upload_id": uid, "media_id": mid})
        except (BaseException) as e:  # 한 편이 실패해도 다음 편은 계속
            if isinstance(e, KeyboardInterrupt):
                raise
            msg = str(e)[:300]
            say(f"- {uid}: 실패 {msg}")
            failed = True
            if not dry:
                record({"platform": "instagram", "account": proj, "upload_id": uid, "error": msg})
    if dry and os.environ.get("RESULT_FILE"):
        with open(os.environ["RESULT_FILE"], "w", encoding="utf-8") as f:
            f.write("\n".join(OUT) + "\n")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
