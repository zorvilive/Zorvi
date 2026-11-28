"""Read-only live HTTP smoke test. No account creation, login, room writes or video requests."""
import json
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(NoRedirect())
ORIGINS = ("https://zorvi.live", "https://zorvi.onrender.com")
failures = []

def get(url):
    request = urllib.request.Request(url, headers={
        "User-Agent": "Zorvi-ReadOnly-QA/1.0",
        "Accept": "*/*",
        "Cache-Control": "no-cache",
    })
    for attempt in range(2):
        try:
            response = opener.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            response = error
        except (urllib.error.URLError, TimeoutError, OSError):
            if attempt == 0:
                time.sleep(1)
                continue
            raise
        with response:
            return response.status, response.headers, response.read(3_000_000)

def fail(origin, path, reason):
    failures.append((origin, path, reason))
    print("FAIL", origin + path, reason, flush=True)

def check(origin, path, expected=200, marker=None, redirect=None, json_key=None):
    try:
        code, headers, raw = get(origin + path)
        if code != expected:
            fail(origin, path, f"HTTP {code}, expected {expected}")
            return None
        if marker and marker.encode() not in raw:
            fail(origin, path, "required page marker missing: " + marker)
        if redirect and urlparse(urljoin(origin, headers.get("Location", ""))).path != redirect:
            fail(origin, path, "unexpected redirect")
        if json_key:
            name, value = json_key
            obj = json.loads(raw)
            if obj.get(name) != value:
                fail(origin, path, "unexpected readiness response")
        print("PASS", origin + path, code, flush=True)
        return raw
    except Exception as error:
        fail(origin, path, type(error).__name__ + ": " + str(error))
        return None

class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = set()
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.refs.add(a["src"])
        elif tag == "link" and a.get("href") and "stylesheet" in a.get("rel", "").lower().split():
            self.refs.add(a["href"])

room = "0" * 32
pages = [
    ("/", "zorvi-main-styles"),
    ("/movies", "zorvi-main-styles"),
    ("/series", "zorvi-main-styles"),
    ("/anime", "zorvi-main-styles"),
    ("/coming-soon", "zorvi-main-styles"),
    ("/login", "authForm"),
    ("/register", "authForm"),
    ("/tv", "tvStartup"),
    ("/tv/live", "zflApp"),
    ("/livetv", "zwltApp"),
    ("/get-app", "pvDevices"),
    ("/report-issue", "reportForm"),
    ("/party/" + room, "partyQuickControls"),
    ("/help", "Zorvi"),
    ("/profile", "Zorvi"),
    ("/viewing-profiles", "Zorvi"),
]
for origin in ORIGINS:
    check(origin, "/healthz", json_key=("status", "ready"))
    check(origin, "/api/health", json_key=("database", "connected"))
    assets = set()
    for path, marker in pages:
        body = check(origin, path, marker=marker)
        if body:
            parser = Assets()
            parser.feed(body.decode("utf-8", errors="replace"))
            for ref in parser.refs:
                absolute = urlparse(urljoin(origin + path, ref))
                if absolute.netloc == urlparse(origin).netloc and absolute.path.endswith((".js", ".css")):
                    assets.add(absolute.path)
    for path in sorted(assets):
        try:
            status, headers, body = get(origin + path)
            content_type = headers.get("Content-Type", "").lower()
            valid_type = "javascript" in content_type if path.endswith(".js") else "text/css" in content_type
            if status != 200 or not body or not valid_type:
                fail(origin, path, f"asset status={status} content-type={content_type}")
            else:
                print("PASS asset", origin + path, status, flush=True)
        except Exception as error:
            fail(origin, path, type(error).__name__)
    for path, dest in [
        ("/sports", "/livetv"),
        ("/livetv/replays", "/livetv"),
        ("/tv/live/replays", "/tv/live"),
        ("/assets/tv.html", "/get-app"),
        ("/assets/zorvi-tv.html", "/tv"),
        ("/staff", "/login"),
        ("/friends", "/login"),
        ("/profile/security", "/login"),
    ]:
        check(origin, path, expected=302, redirect=dest)
    for path in [
        "/api/staff/me", "/api/staff/dashboard",
        "/api/web-live/countries", "/api/social/overview",
        "/api/admin/backend-health", "/api/party/" + room,
    ]:
        check(origin, path, expected=401)
    print("Checked", len(assets), "distinct first-party script/stylesheet URLs on", origin, flush=True)

if failures:
    print("FAILURES:", json.dumps(failures))
    sys.exit(1)
print("PASS: both live hostnames, database readiness, page markers, first-party assets, redirects and anonymous authorization boundaries.")
