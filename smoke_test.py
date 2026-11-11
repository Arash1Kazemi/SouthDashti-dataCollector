"""End-to-end smoke test against a running server. Usage: python smoke_test.py [base_url]"""
import json
import sys
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"


def call(path, body=None, token=None):
    req = urllib.request.Request(
        BASE + "/api/" + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json", **({"X-Token": token} if token else {})},
        method="POST" if body is not None else "GET",
    )
    with urllib.request.urlopen(req) as r:
        raw = r.read().decode()
        return json.loads(raw) if r.headers.get_content_type() == "application/json" else raw


def join(name):
    return call("join", {"nickname": name, "region": "bordkhun", "native": True,
                         "age_range": "18-30", "consent": True})["token"]


a, b = join("test-A"), join("test-B")
seen = {"statement": 0, "qa": 0, "review": 0}

# A translates 6 tasks (skips one), then B works through a mix that should include reviews of A.
for who, tok, n in (("A", a, 6), ("B", b, 12)):
    for i in range(n):
        t = call("task", token=tok)
        seen[t["type"]] = seen.get(t["type"], 0) + 1
        if t["type"] == "review":
            call("reviews", {"translation_id": t["translation_id"], "verdict": "edit" if i % 2 else "up",
                             "edited_text": "اصلاح تستی" if i % 2 else None}, tok)
        elif who == "A" and i == 0:
            call("skip", {"sentence_ids": [it["sentence_id"] for it in t["items"]], "reason": "unnatural"}, tok)
        else:
            call("translations", {"items": [{"sentence_id": it["sentence_id"], "dashti_text": f"تست {who}{i}"}
                                            for it in t["items"]]}, tok)

print("task types served:", seen)
print("me A:", call("me", token=a), "| me B:", call("me", token=b))
print("stats:", call("stats"))
pairs = call("export?key=dev-admin-key&format=pairs").strip().splitlines()
chat = call("export?key=dev-admin-key&format=chat").strip().splitlines()
print(f"export pairs: {len(pairs)} lines | chat: {len(chat)} lines")
print("sample pair:", pairs[0] if pairs else None)
print("sample chat:", chat[0] if chat else None)
try:
    call("export?key=wrong")
    print("!! export not protected")
except urllib.error.HTTPError as e:
    print("export with wrong key ->", e.code)
