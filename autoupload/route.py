"""어느 프로젝트의 영상이 어느 계정으로 가는지 정하는 곳.

accounts.json에 적힌 곳으로만 보내요. 없는 프로젝트·플랫폼이면 멈춰요.
미리 보기:  python autoupload/route.py ISSUEHT youtube,instagram,tiktok
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KNOWN = ("youtube", "instagram", "tiktok")


class RouteError(Exception):
    pass


def load():
    with open(os.path.join(HERE, "accounts.json"), encoding="utf-8") as f:
        return json.load(f)["projects"]


def resolve(project, platforms):
    projects = load()
    key = (project or "").strip().upper()
    if key not in projects:
        raise RouteError(f"'{project}' 프로젝트가 accounts.json에 없어요. 있는 것: {', '.join(projects)}")
    proj = projects[key]
    wanted = [p.strip().lower() for p in platforms.split(",") if p.strip()]
    if not wanted:
        raise RouteError("올릴 플랫폼이 비어 있어요")
    out = []
    for p in wanted:
        if p not in KNOWN:
            raise RouteError(f"모르는 플랫폼이에요: {p}")
        if p not in proj:
            raise RouteError(f"{proj['name']}에는 {p} 계정이 정해져 있지 않아요. accounts.json에 먼저 적어 주세요.")
        out.append({"platform": p, "project": key, "project_name": proj["name"], **proj[p]})
    return out


def preview_line(dests):
    names = {"youtube": "유튜브", "instagram": "인스타", "tiktok": "틱톡"}
    parts = [f"{names[d['platform']]} {d['label']}" for d in dests]
    return f"{dests[0]['project_name']} → " + " · ".join(parts)


if __name__ == "__main__":
    try:
        d = resolve(sys.argv[1], sys.argv[2])
    except (RouteError, IndexError) as e:
        print("멈춤:", e if not isinstance(e, IndexError) else "사용법: route.py <프로젝트> <플랫폼들>")
        sys.exit(1)
    print(preview_line(d))
    print(json.dumps(d, ensure_ascii=False, indent=1))
