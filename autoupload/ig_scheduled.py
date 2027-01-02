"""인스타 예약 실행. ig-schedule.yml이 불러요.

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
import tempfile
import time

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish  # noqa: E402
from publish import already_uploaded, fetch_url, ig_call, ig_connect, ig_reel, record  # noqa: E402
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
    return fetch_url(REPO, it["media_ref"], it["media_path"])


def download(it, f):
    try:
        with requests.get(media_url(it), stream=True, timeout=120) as r:
            if r.status_code != 200:
                raise SystemExit(f"저장소에서 영상을 받지 못했어요({r.status_code}): {it['media_path']}")
            for chunk in r.iter_content(1024 * 1024):
                f.write(chunk)
    except requests.RequestException as e:  # 주소에 짧은 열쇠가 있을 수 있어 오류 문구를 그대로 쓰지 않아요
        raise SystemExit(f"저장소에서 영상을 받지 못했어요 ({type(e).__name__}): {it['media_path']}") from None
    f.flush()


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
    if it.get("ai_generated"):
        data["is_ai_generated"] = "true"
    if it["media_type"] == "REELS":
        with tempfile.NamedTemporaryFile(suffix=".mp4") as f:
            download(it, f)
            cid = ig_reel(base, uid, token, data, f.name, lambda: media_url(it))
    elif it["media_type"] == "IMAGE":
        cid = ig_call("POST", f"{base}/{uid}/media", token, data={**data, "image_url": media_url(it)})["id"]
    else:
        raise SystemExit(f"모르는 media_type: {it['media_type']}")
    for _ in range(60):
        code = ig_call("GET", f"{base}/{cid}", token, params={"fields": "status_code"}).get("status_code")
        if code == "FINISHED":
            return cid
        if code in ("ERROR", "EXPIRED"):
            raise SystemExit(f"인스타가 미디어를 처리하지 못했어요: {code}")
        time.sleep(10)
    raise SystemExit("인스타 처리가 10분 안에 끝나지 않았어요")


GAP_MIN = int(os.environ.get("IG_GAP_MIN", "60"))  # 같은 계정에 연달아 올리지 않게 두는 간격(분)
BLOCK_MARK = os.path.join(HERE, ".ig_blocked")
BLOCK_RETRY_SEC = 3600  # 메타가 막았을 때 다시 확인하는 간격


def is_block(text):
    """메타가 계정 접속 자체를 막은 오류(편 문제 아님). 편의 실패 횟수에 세지 않아요."""
    text = str(text)
    return "5258005" in text or "API access blocked" in text


def real_errors(prev):
    return [e for e in prev if "error" in e and not is_block(e["error"])]


def last_post(proj):
    """그 계정에 마지막으로 올라간 시각("올리자"로 올린 것도 포함)."""
    times = [ts(e["at"]) for e in log_entries() if e.get("platform") == "instagram" and "media_id" in e
             and not e.get("recovered") and proj in (e.get("account"), e.get("project")) and e.get("at")]
    return max(times) if times else None


def ready_at(proj, at):
    """간격을 지킨 채로 올릴 수 있는 가장 이른 시각."""
    lp = last_post(proj)
    gap = lp + datetime.timedelta(minutes=GAP_MIN) if lp else at
    return max(at, gap)


def pending(t):
    """아직 안 올린 승인 편: (프로젝트, publish_at) 목록."""
    out = []
    for it in json.load(open(SCHEDULE, encoding="utf-8"))["items"]:
        uid, proj = it["upload_id"], it["project"]
        if not it.get("approved") or already_uploaded("instagram", proj, uid):
            continue
        prev = entries_for(uid, proj)
        if any("skipped" in e for e in prev) or len(real_errors(prev)) >= MAX_ERRORS:
            continue
        by = ts(it.get("post_by_at"))
        if by and t > by:
            continue
        out.append((proj, ts(it["publish_at"])))
    return out


def next_wait(t):
    if os.path.isfile(BLOCK_MARK):
        return BLOCK_RETRY_SEC
    p = pending(t)
    if not p:
        return -1
    first = {}
    for proj, at in sorted(p, key=lambda x: x[1]):  # 계정마다 가장 앞 편
        first.setdefault(proj, at)
    nxt = min(ready_at(proj, at) for proj, at in first.items())
    return max(int((nxt - t).total_seconds()), 0) + 60


def main():
    if len(sys.argv) > 1 and sys.argv[1] in ("--next-wait", "--pending"):
        t = now()
        print(len(pending(t)) if sys.argv[1] == "--pending" else next_wait(t))
        return
    dry = os.environ.get("SCHEDULE_DRY_RUN") == "true"
    t = now()
    if os.path.isfile(BLOCK_MARK):
        os.remove(BLOCK_MARK)
    sched = sorted(json.load(open(SCHEDULE, encoding="utf-8"))["items"], key=lambda x: x["publish_at"])
    say(f"{'[시험] ' if dry else ''}지금 {t.isoformat()} · 시간표 {len(sched)}편 · 간격 {GAP_MIN}분")
    connected, failed, made_test_container, posted, blocked = {}, False, False, set(), set()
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
        errs = real_errors(prev)
        if len(errs) >= MAX_ERRORS:
            say(f"- {uid}: {len(errs)}번 실패해서 멈춤, 사람이 확인해야 함")
            continue
        if proj in blocked:
            say(f"- {uid}: 메타가 접속을 막고 있어 기다림")
            continue
        if proj in posted:
            say(f"- {uid}: 이번엔 한 편만 올리고, {GAP_MIN}분 뒤에 올림")
            continue
        ra = ready_at(proj, at)
        if not dry and t < ra:
            say(f"- {uid}: 앞 편과 {GAP_MIN}분 간격을 두려고 기다림 ({ra.isoformat()})")
            posted.add(proj)
            continue
        try:
            dest = resolve(proj, "instagram")[0]
            if dest.get("dry_run_only") and not dry:
                raise SystemExit(f"'{dest['label']}'은 아직 시험만 되는 계정이라 올리지 않아요")
            token = os.environ.get(f"IG_TOKEN_{proj}", "").strip()
            if not token:
                raise SystemExit(f"GitHub Secrets에 IG_TOKEN_{proj}가 없어요")
            if proj not in connected:
                try:
                    connected[proj] = ig_connect(dest, token)
                except BaseException as e:
                    if is_block(e):  # 계정이 막힌 것은 편 실패로 세지 않고 기록도 남기지 않아요
                        blocked.add(proj)
                        open(BLOCK_MARK, "w").close()
                        say(f"- {uid}: 메타가 접속을 막고 있어(계정 확인 필요) 이번엔 올리지 않음")
                        failed = True
                        continue
                    raise
            base, iuid, got = connected[proj]
            # 기록을 못 남긴 때도 두 번 올리지 않게, 올리기 직전에 항상 계정의 최근 게시물을 확인해요.
            try:
                found = already_on_account(base, iuid, token, it["caption"])
            except BaseException as e:  # 확인이 안 되면 이번에는 올리지 않아요
                say(f"- {uid}: 이미 올라갔는지 확인하지 못해 이번엔 올리지 않음 ({str(e)[:120]})")
                failed = True
                if is_block(e):
                    blocked.add(proj)
                    open(BLOCK_MARK, "w").close()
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
            posted.add(proj)
        except (BaseException) as e:  # 한 편이 실패해도 다음 편은 계속
            if isinstance(e, KeyboardInterrupt):
                raise
            msg = str(e)[:300]
            say(f"- {uid}: 실패 {msg}")
            failed = True
            if is_block(msg):
                blocked.add(proj)
                open(BLOCK_MARK, "w").close()
            elif not dry:
                record({"platform": "instagram", "account": proj, "upload_id": uid, "error": msg})
    if dry and os.environ.get("RESULT_FILE"):
        with open(os.environ["RESULT_FILE"], "w", encoding="utf-8") as f:
            f.write("\n".join(OUT) + "\n")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
