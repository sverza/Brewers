"""Confirm an ambiguous GitHub Pages build using its deployment and served bytes.

Only called for an errored legacy build of the exact checkout SHA. Failure to
prove publication is inconclusive; the caller retains its bounded recovery.
"""
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

REQUIRED = (
    "index.html",
    "partite/manifest.json",
    "articoli_per_news/manifest.json",
    "kit/media.js",
    "kit/media/fonti.json",
    "kit/media/fonti-proof.json",
)
OPTIONAL = (
    "sports/v1/current.json",
    "roster/multiseason/identities.json",
    "roster/multiseason/roster.json",
    "roster/multiseason/categories.json",
)
MAX_FILES = 40
MAX_BYTES = 32 * 1024 * 1024


class Unconfirmed(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Unconfirmed(reason)


def api(endpoint):
    return json.loads(subprocess.check_output(
        ["gh", "api", endpoint], timeout=12, stderr=subprocess.DEVNULL
    ))


def git(*args):
    return subprocess.check_output(
        ["git", *args], timeout=8, stderr=subprocess.DEVNULL
    )


def published_path(name):
    parts = name.split("/")
    require(not any(p in ("", ".", "..") for p in parts) and
            not any(c in name for c in ("\\", "\x00", "\r", "\n")), "invalid file path")
    return not (
        any(p.startswith(".") for p in parts)
        or name.startswith(("scripts/", "tools/", "kit/strumenti/"))
        or name in ("README.md", "LICENSE")
    )


def probes(target, commit):
    files = commit["files"]
    require(commit["sha"] == target and len(files) < 100, "commit diff unavailable or too large")
    present = set(REQUIRED)
    absent = set()
    for name in OPTIONAL:
        if subprocess.run(["git", "cat-file", "-e", f"{target}:{name}"],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          timeout=8).returncode == 0:
            present.add(name)
    for entry in files:
        name, status = entry["filename"], entry["status"]
        if published_path(name):
            if status == "removed":
                absent.add(name)
            else:
                require(status in ("added", "modified", "renamed", "copied", "changed"),
                        "unrecognized file change")
                present.add(name)
        if status == "renamed" and published_path(entry["previous_filename"]):
            absent.add(entry["previous_filename"])
    require(not present & absent and len(present | absent) <= MAX_FILES, "probe limit or conflicting paths")
    return sorted(present), sorted(absent)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def verify_bytes(base, target, present, absent):
    parsed = urllib.parse.urlsplit(base)
    require(parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username
            and not parsed.password and not parsed.query and not parsed.fragment,
            "unexpected Pages URL")
    require(parsed.port in (None, 443), "unexpected Pages port")
    # La metadata Pages può riportare http per un dominio personalizzato anche se HTTPS funziona.
    # La verifica usa sempre TLS e non segue redirect.
    base = parsed._replace(scheme="https").geturl()
    opener = urllib.request.build_opener(NoRedirect())
    total = 0

    def request(name):
        # The Pages host is obtained from the repository's API. Never forward GH_TOKEN.
        url = base.rstrip("/") + "/" + urllib.parse.quote(name, safe="/") + "?qa-sha=" + target
        return opener.open(urllib.request.Request(url, headers={
            "Cache-Control": "no-cache", "Accept-Encoding": "identity",
            "User-Agent": "Brewers Pages reconciliation",
        }), timeout=8)

    for name in present:
        size = int(git("cat-file", "-s", f"{target}:{name}"))
        total += size
        require(total <= MAX_BYTES, "byte verification limit")
        expected = git("show", f"{target}:{name}")
        require(len(expected) == size, "unexpected blob size")
        with request(name) as response:
            require(response.status == 200 and response.read(size + 1) == expected,
                    f"served bytes differ: {name}")
    for name in absent:
        try:
            with request(name):
                raise Unconfirmed(f"removed file still served: {name}")
        except urllib.error.HTTPError as error:
            require(error.code == 404, f"removed file not verified: {name}")
    return len(present) + len(absent)


def latest_success(root, target):
    # Latest deployment for the environment, not any older success for the SHA.
    deployments = api(root + "/deployments?environment=github-pages&per_page=1")
    require(len(deployments) == 1, "no Pages deployment")
    dep = deployments[0]
    require(dep["sha"] == target and dep["environment"] == "github-pages"
            and dep["ref"] == "main" and dep["task"] == "deploy"
            and isinstance(dep["id"], int), "latest Pages deployment does not match")
    statuses = api(root + f"/deployments/{dep['id']}/statuses?per_page=1")
    require(len(statuses) == 1 and statuses[0]["state"] == "success"
            and statuses[0]["environment"] == "github-pages"
            and isinstance(statuses[0]["id"], int),
            "latest deployment status is not success")
    return dep["id"], statuses[0]["id"], statuses[0]["target_url"]


def verify_pages_job(root, repo, target, url):
    # Pages may attribute human pushes to the user rather than to github-pages[bot].
    # Verify the actual platform-generated workflow and deploy job instead.
    match = re.fullmatch(r"https://github\.com/" + re.escape(repo) + r"/actions/runs/(\d+)/job/(\d+)", url)
    require(match, "unexpected Pages deployment job URL")
    run_id, job_id = map(int, match.groups())
    run = api(root + f"/actions/runs/{run_id}")
    require(run["id"] == run_id and run["head_sha"] == target
            and run["head_branch"] == "main"
            and run["path"] == "dynamic/pages/pages-build-deployment"
            and run["event"] == "dynamic"
            and (run["status"], run["conclusion"]) in (("completed", "success"), ("in_progress", None)),
            "Pages workflow not verified")
    job = api(root + f"/actions/jobs/{job_id}")
    require(job["id"] == job_id and job["run_id"] == run_id and job["head_sha"] == target
            and job["name"] == "deploy" and job["status"] == "completed"
            and job["conclusion"] == "success", "Pages deploy job not verified")
    return run_id


def confirm(repo, target):
    require(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo)
            and re.fullmatch(r"[a-f0-9]{40}", target), "invalid repository or SHA")
    root = f"repos/{repo}"
    deployment = latest_success(root, target)
    run_id = verify_pages_job(root, repo, target, deployment[2])
    pages = api(root + "/pages")
    require(pages["build_type"] == "legacy" and pages["source"] == {"branch": "main", "path": "/"},
            "unexpected Pages source")
    present, absent = probes(target, api(root + f"/commits/{target}?per_page=100"))
    count = verify_bytes(pages["html_url"], target, present, absent)
    require(latest_success(root, target) == deployment, "deployment changed during verification")
    print(f"Pages deployment {deployment[0]}, run {run_id} verified, {count} public paths checked")


def main():
    try:
        require(len(sys.argv) == 2, "missing SHA")
        confirm(os.environ["GITHUB_REPOSITORY"], sys.argv[1])
    except Unconfirmed as error:
        print(f"Pages deployment unconfirmed: {error}")
        return 1
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
        print("Pages deployment unconfirmed: API, HTTP or Git read failed")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
