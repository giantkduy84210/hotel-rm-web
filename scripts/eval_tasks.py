"""
EV3 -- the hotel tasks, done in the browser the way a person would.

Each task is written in hotel words. A browser opens the app signed out, signs in as
the person who does the job, clicks and types only what a person would, and
reads the answer off the screen. Measured per task: finished or not, the
number of steps (each click or each typed field), the time, and whether the
answer on screen equals the reference answer computed through the API.

Run (API on :8000, web on :3000):
    python3 scripts/eval_tasks.py            # writes scripts/eval_tasks.json
"""

import json
import re
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

API = "http://localhost:8000"
WEB = "http://localhost:3000"


def api_run(model: str, params: dict) -> dict:
    req = urllib.request.Request(f"{API}/api/run/{model}", method="POST",
                                 data=json.dumps({"params": params}).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode())


def euro(x: float, decimals: int = 2) -> str:
    return f"€{x:,.{decimals}f}"


class Session:
    """Counts what a person does: one click, or one field typed, is a step."""

    def __init__(self, page):
        self.page, self.steps = page, 0

    def click(self, locator):
        locator.click()
        self.steps += 1

    def type(self, locator, value: str):
        locator.fill(value)
        self.steps += 1


TASKS = [
    {
        "id": "T1", "role": "res",
        "words": "A group asks for 25 rooms for 3 nights from 12 October 2017 and offers "
                 "EUR 70. What is the lowest rate to quote, and how many rooms can it have at EUR 70?",
        "params": {"hotel": "H1", "arrival_date": "2017-10-12", "nights": 3, "rooms": 25, "rate": 70},
    },
    {
        "id": "T2", "role": "rm",
        "words": "Four groups want the week of 9 October 2017: 40 rooms x 4 nights from 9 Oct at "
                 "EUR 60 (type A); 30 x 3 from 10 Oct at EUR 45 (type A); 50 x 3 from 11 Oct at EUR 55 "
                 "(type D); 25 x 2 from 9 Oct at EUR 20 (type E). Which groups go first, and what "
                 "must the others pay?",
        "offers": [{"arrival": "2017-10-09", "nights": 4, "rooms": 40, "room_type": "A", "rate": 60},
                   {"arrival": "2017-10-10", "nights": 3, "rooms": 30, "room_type": "A", "rate": 45},
                   {"arrival": "2017-10-11", "nights": 3, "rooms": 50, "room_type": "D", "rate": 55},
                   {"arrival": "2017-10-09", "nights": 2, "rooms": 25, "room_type": "E", "rate": 20}],
    },
    {
        "id": "T3", "role": "rm",
        "words": "How many bookings should we take each night in September 2017, and what does "
                 "that bring in over the month?",
        "params": {"hotel": "H1", "month": 9, "year": 2017},
    },
    {
        "id": "T4", "role": "rm",
        "words": "We want revenue per room in October 2017 to be 15% above October last year. "
                 "What average rate does that take?",
        "params": {"hotel": "H1", "month": 10, "year": 2017, "target_uplift": 0.15},
    },
    {
        "id": "T5", "role": "fo",
        "words": "For the night of 7 September 2017: when do we stop taking bookings?",
        "params": {"hotel": "H1", "month": 9, "cutoff": 7, "walk_cost_multiple": 1.5},
    },
]


ACCOUNTS = {"rm": ("linh@rm.com", "linh123"), "res": ("minh@reservations.com", "minh123"), "fo": ("an@frontoffice.com", "an123")}


def start(page, role: str, menu: str | None = None) -> Session:
    """Open the app signed out, sign in as the person who does the job, then
    open their screen from the menu (not needed when it is their home)."""
    page.goto(WEB + "/login", wait_until="domcontentloaded")
    page.evaluate("localStorage.removeItem('hotel-rm.user');"
                  "localStorage.setItem('hotel-rm.selected-hotel','H1')")
    page.goto(WEB + "/login", wait_until="domcontentloaded")
    page.wait_for_selector("#username", timeout=60_000)
    page.wait_for_timeout(1000)
    s = Session(page)
    user, password = ACCOUNTS[role]
    s.type(page.locator("#username"), user)
    s.type(page.locator("#password"), password)
    s.click(page.get_by_role("button", name="Sign in"))
    page.wait_for_selector("main", timeout=60_000)
    page.wait_for_timeout(1500)
    if menu:
        s.click(page.locator("nav[aria-label=Primary]").get_by_role("link", name=menu))
        page.wait_for_timeout(1500)
    return s


def t1(page, task):
    ref = api_run("M2", task["params"])
    s = start(page, task["role"])
    p = task["params"]
    s.type(page.locator("#gq-arrival"), p["arrival_date"])
    s.type(page.get_by_label("Nights", exact=True), str(p["nights"]))
    s.type(page.get_by_label("Rooms asked for", exact=True), str(p["rooms"]))
    s.type(page.locator("#gq-asking"), str(p["rate"]))
    s.click(page.get_by_role("button", name="Work out the quote"))
    page.wait_for_selector("text=worth giving", timeout=120_000)
    page.wait_for_timeout(1500)
    text = page.inner_text("main")
    want = [euro(ref["reference_rate"] if ref.get("quiet_stay") else ref["floor_rate"])]
    fit = ref["max_rooms_at_rate"]
    want.append(f"{fit} rooms" if fit != p["rooms"] else f"all {p['rooms']} rooms")
    return s, text, want, {"floor_rate": ref["floor_rate"], "max_rooms_at_rate": fit,
                           "decisive_night": ref["decisive_night"]}


def t2(page, task):
    """The groups' requests were kept from Group quote when each one asked
    (task T1's screen), so here they are picked from the kept list."""
    offers = task["offers"]
    ref = api_run("M3", {"hotel": "H1", "start_date": "2017-10-09", "end_date": "2017-10-15",
                         "offers": offers})
    kept = []
    for i, o in enumerate(offers, start=1):
        req = urllib.request.Request(
            API + "/api/requests", method="POST", headers={"Content-Type": "application/json"},
            data=json.dumps({"hotel": "H1", "name": f"Group {i}", "arrival": o["arrival"],
                             "nights": o["nights"], "rooms": o["rooms"], "rate": o["rate"],
                             "room_type": o.get("room_type", "A")}).encode())
        kept.append(json.loads(urllib.request.urlopen(req).read())["id"])
    try:
        s = start(page, task["role"], "Groups this week")
        page.wait_for_timeout(1500)
        for i in range(1, len(offers) + 1):
            s.click(page.get_by_role("button", name=f"+ Group {i}"))
    finally:
        for k in kept:
            urllib.request.urlopen(urllib.request.Request(f"{API}/api/requests/{k}", method="DELETE"))
    s.click(page.get_by_role("button", name="Compare the groups"))
    page.wait_for_selector("text=Put first", timeout=120_000)
    page.wait_for_timeout(1500)
    text = page.inner_text("main")
    want = [f"Needs at least {euro(r['min_rate'])}" for r in ref["offers"]
            if not r["accepted"] and r["min_rate"] is not None]
    put_first = len([r for r in ref["offers"] if r["accepted"]])
    ok_first = text.count("Put first") >= put_first
    return s, text, want + (["Put first"] if ok_first else ["<Put first count>"]), {
        "put_first": ref["accepted_ids"],
        "others_need": {i: r["min_rate"] for i, r in enumerate(ref["offers"]) if not r["accepted"]}}


def t3(page, task):
    ref = api_run("M4", task["params"])
    s = start(page, task["role"], "Booking limits")
    page.wait_for_timeout(800)
    s.click(page.get_by_role("radio", name="Sep"))
    page.wait_for_selector("text=A week before each night of September 2017", timeout=60_000)
    page.wait_for_timeout(1500)
    text = " ".join(page.inner_text("main").split())
    me = ref["month_effect"]
    # the screen scales the month to the nights that filled last year
    import json as _json, urllib.request as _u
    ov = _json.load(_u.urlopen("http://localhost:8000/api/overview/H1"))
    full = next(m["full_nights_last_year"] for m in ov["months_ahead"] if m["month"].endswith("-09"))
    extra = me["extra_revenue"] / me["days"] * full
    want = [f"{ref['B_star']} bookings", f"+€{extra:,.0f}"]
    return s, text, want, {"limit": ref["B_star"], "extra_revenue_on_full_nights": round(extra)}


def t4(page, task):
    ref = api_run("M5", task["params"])
    usual = next(x for x in ref["scenarios"] if x["key"] == "normal")
    s = start(page, task["role"], "Rate for a month")
    page.wait_for_timeout(800)
    s.click(page.get_by_role("radio", name="Oct"))
    s.type(page.locator("#m5-uplift"), "15")
    page.wait_for_selector("text=Average rate to set in October 2017", timeout=60_000)
    page.wait_for_timeout(2000)
    text = page.inner_text("main")
    want = [euro(usual["required_adr"]), euro(ref["target_revpar"])]
    return s, text, want, {"rate_needed_usual": usual["required_adr"],
                           "all_three": [x.get("required_adr") for x in ref["scenarios"]]}


def t5(page, task):
    ref = api_run("M4", task["params"])
    s = start(page, task["role"])
    page.wait_for_selector("text=Thu 7 Sept", timeout=60_000)
    s.click(page.get_by_role("button", name="Thu 7 Sept"))
    page.wait_for_timeout(2500)
    page.wait_for_selector("#night-detail >> text=Stop taking bookings at", timeout=60_000)
    text = " ".join(page.inner_text("#night-detail").split())
    want = ["Thu 7 Sept", "Stop taking bookings at", f"{ref['B_star']} bookings"]
    return s, text, want, {"limit": ref["B_star"]}


RUNNERS = {"T1": t1, "T2": t2, "T3": t3, "T4": t4, "T5": t5}


def main() -> int:
    out = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for task in TASKS:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            t0 = time.time()
            row = {"id": task["id"], "role": task["role"], "task": task["words"]}
            try:
                s, text, want, reference = RUNNERS[task["id"]](page, task)
                missing = [w for w in want if w not in text]
                row.update(finished=True, steps=s.steps, seconds=round(time.time() - t0, 1),
                           answer_matches=not missing, missing=missing, reference=reference)
            except Exception as e:  # noqa: BLE001
                row.update(finished=False, error=str(e)[:200], seconds=round(time.time() - t0, 1))
            page.close()
            out.append(row)
            print(f"{row['id']} [{row['role']}] finished={row['finished']} steps={row.get('steps')} "
                  f"matches={row.get('answer_matches')} {row.get('missing') or row.get('error') or ''}")
        browser.close()
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=1))
    ok = all(r["finished"] and r["answer_matches"] for r in out)
    print(f"\n{sum(r['finished'] and r.get('answer_matches', False) for r in out)}/{len(out)} tasks done with the right answer")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
