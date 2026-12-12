#!/usr/bin/env python3
"""
Application smoke verification -- drives the RUNNING app end to end.

The web repo deliberately carries no test framework: this script is the
minimal robust option. It adds no dependency to package.json -- it uses the
Python interpreter that already has Playwright installed (Chromium comes
from the ms-playwright cache), so the Node build is untouched.

Two layers are verified against each other:

  1. API level (stdlib HTTP, no browser): health, hotels, the dashboard KPIs,
     the five models (canonical numbers where stable, month fields where the
     demand period is an input), plus one fail-loudly check (a typo'd M3
     offer key must come back 422, not 500).
  2. DOM level (headless Chromium through Playwright): all five routes
     render; the dashboard shows the canonical KPI figures; charts have a
     non-zero rendered size; the dark-mode toggle flips the .dark class;
     a what-if run through the interface agrees with a direct API call; a
     forecast run through the interface agrees with the API's total.

Usage (both servers running):

    python scripts/verify_app.py            # from the hotel-rm-web root

Requires: a Python with `playwright` importable and its Chromium downloaded
(`playwright install chromium`). Exits 0 when every check passes, 1 with a
failure list otherwise.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request

API = os.environ.get("API_BASE", "http://localhost:8000")
WEB = os.environ.get("WEB_BASE", "http://localhost:3000")

ROUTES = ["/", "/forecast", "/olap", "/pricing", "/booking-limits", "/group-quote", "/groups-week"]
ACCOUNTS = {"rm": ("linh@rm.com", "linh123"), "dr": ("hoa@rooms.com", "hoa123")}
MENUS = {
    "rm": ["Overview", "Forecast", "Rate for a month", "Booking limits", "Group quote",
           "Groups this week", "Coming nights", "Reports", "Settings"],
    "dr": ["Today", "Group quote", "Groups this week", "Coming nights", "Settings"],
}
HOMES = {"rm": "/", "dr": "/today"}


def sign_in(page, role: str) -> None:
    page.goto(WEB + "/login", wait_until="domcontentloaded")
    page.evaluate("localStorage.removeItem('hotel-rm.user')")
    page.goto(WEB + "/login", wait_until="domcontentloaded")
    page.wait_for_selector("#username")
    page.wait_for_timeout(800)
    user, password = ACCOUNTS[role]
    page.fill("#username", user)
    page.fill("#password", password)
    page.get_by_role("button", name="Sign in").click()
    page.wait_for_selector("main", timeout=60_000)

# The canonical published numbers (report + current verified API responses).
CANONICAL = {
    "dashboard_h1": {"nights": 793, "occupancy_pct": 80.5, "adr": 96.60,
                    "revenue": 11_524_246.0, "revpar": 77.71},
    "m1_h1_28d": {"first_date": "2017-09-01", "total_rooms": 4827.0,
                  "method": "holt_winters"},
    # the group quote's worked example (H1, 15 rooms, 4 nights from 9 Oct 2017,
    # asking EUR 60, quoted on 31 Aug 2017)
    "m2_h1": {"floor": 1.63, "max_rooms": 15, "reference": 67.12},
}

RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append((name, ok, detail))
    print(f"  {'PASS' if ok else 'FAIL'}  {name}" + (f" -- {detail}" if detail else ""))
    return ok


# ----------------------------------------------------------------------
# Part 1 -- API level (stdlib HTTP)
# ----------------------------------------------------------------------
def api(method: str, path: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {}


def approx(a, b, tol):
    return a is not None and abs(a - b) <= tol


def verify_api() -> dict:
    """Returns the canonical M2/M1 responses for the DOM parity checks."""
    print("\n== API level ==")

    status, health = api("GET", "/api/health")
    check("health endpoint", status == 200 and health.get("status") == "ok")

    status, hotels = api("GET", "/api/hotels")
    codes = sorted(h.get("code") for h in hotels) if status == 200 else []
    check("hotels endpoint", status == 200 and codes == ["H1", "H2"],
          f"codes={codes}")

    status, dash = api("GET", "/api/dashboard/H1")
    k = dash.get("kpis", {}) if status == 200 else {}
    c = CANONICAL["dashboard_h1"]
    ok = (status == 200
          and k.get("nights") == c["nights"]
          and approx(k.get("occupancy_pct"), c["occupancy_pct"], 0.05)
          and approx(k.get("adr"), c["adr"], 0.005)
          and approx(k.get("revenue"), c["revenue"], 1.0))
    check("dashboard H1 canonical KPIs",
          ok and approx(k.get("revenue") / (k.get("capacity", 1) * k.get("nights", 1)),
                        c["revpar"], 0.005),
          f"nights={k.get('nights')} occ={k.get('occupancy_pct')} "
          f"adr={k.get('adr')} revpar={k.get('revenue', 0) / (k.get('capacity', 1) * k.get('nights', 1)):.2f}")

    status, m1 = api("POST", "/api/run/M1",
                     {"params": {"hotel": "H1", "horizon": 28}})
    c1 = CANONICAL["m1_h1_28d"]
    ok = (status == 200 and len(m1.get("forecast", [])) == 28
          and m1.get("forecast", [{}])[0].get("date") == c1["first_date"]
          and approx(m1.get("total_rooms"), c1["total_rooms"], 1.0)
          and m1.get("method") == c1["method"])
    check("M1 H1 28d canonical", ok,
          f"first={m1.get('forecast', [{}])[0:1]} total={m1.get('total_rooms')} "
          f"method={m1.get('method')}")

    status, ov = api("GET", "/api/overview/H1")
    ok = (status == 200 and ov["last_month"]["month"] == "2017-08"
          and len(ov["months_ahead"]) == 4 and ov["coming"]["nights"] == 28
          and approx(ov["last_month"]["now"]["revpar"], 190.57, 0.01))
    check("overview H1: August 2017 against August 2016, 28 nights, 4 months", ok,
          f"month={ov.get('last_month', {}).get('month')} coming={ov.get('coming')}")

    status, m2 = api("POST", "/api/run/M2", {"params": {
        "hotel": "H1", "arrival_date": "2017-10-09", "nights": 4,
        "rooms": 15, "rate": 60.0}})
    c2 = CANONICAL["m2_h1"]
    ok = (status == 200
          and approx(m2.get("floor_rate"), c2["floor"], 0.01)
          and m2.get("max_rooms_at_rate") == c2["max_rooms"]
          and approx(m2.get("reference_rate"), c2["reference"], 0.01)
          and "accept" not in m2)
    check("M2 H1 worked example", ok,
          f"floor={m2.get('floor_rate')} max_rooms={m2.get('max_rooms_at_rate')} "
          f"reference={m2.get('reference_rate')}")

    # fail-loudly through HTTP: a typo'd offer key is a 422 parameter error,
    # never a 500 server error
    status, err = api("POST", "/api/run/M3", {"params": {
        "hotel": "H1", "start_date": "2017-08-07", "end_date": "2017-08-13",
        "offers": [{"arrival": "2017-08-08", "nights": 2, "rooms": 10, "roms": 10,
                    "room_type": "A", "rate": 90.0}]}})
    check("M3 typo'd offer key rejected with 422",
          status == 422 and "unknown field" in str(err.get("detail", "")),
          f"status={status} detail={err.get('detail')}")

    status, m4 = api("POST", "/api/run/M4",
                     {"params": {"hotel": "H1", "month": 8}})
    check("M4 H1 August returns a booking limit", status == 200
          and m4.get("month") == 8 and m4.get("month_name") == "August"
          and isinstance(m4.get("B_star"), (int, float))
          and isinstance(m4.get("overbooking_level"), (int, float)),
          f"month={m4.get('month')}/{m4.get('month_name')} "
          f"B*={m4.get('B_star')} over={m4.get('overbooking_level')}")

    status, m5 = api("POST", "/api/run/M5", {"params": {
        "hotel": "H1", "month": 1, "elasticity": -0.8,
        "target_uplift": 0.20}})
    check("M5 H1 January is reachable", status == 200
          and m5.get("month") == 1 and m5.get("month_name") == "January"
          and m5.get("reachable") is True
          and isinstance(m5.get("required_adr"), (int, float)),
          f"month={m5.get('month')}/{m5.get('month_name')} "
          f"required_adr={m5.get('required_adr')}")

    return {"m2": m2, "m1": m1, "overview": ov}


# ----------------------------------------------------------------------
# Part 2 -- DOM level (Playwright / headless Chromium)
# ----------------------------------------------------------------------
def chart_sizes_ok(page) -> tuple[bool, str]:
    """Every rendered recharts surface must have a non-zero client size."""
    sizes = page.eval_on_selector_all(
        "svg.recharts-surface",
        "els => els.map(e => ({w: e.clientWidth, h: e.clientHeight}))")
    bad = [s for s in sizes if s["w"] <= 0 or s["h"] <= 0]
    return (len(sizes) > 0 and not bad,
            f"{len(sizes)} charts, {len(bad)} degenerate")


def verify_web(api_refs: dict) -> None:
    print("\n== DOM level (headless Chromium) ==")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        check("playwright available", False,
              "install playwright (python -m pip install playwright; "
              "playwright install chromium)")
        return

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.set_default_timeout(60_000)

        # -- signed out: every page sends you to sign-in ---------------------
        page.goto(WEB + "/pricing", wait_until="domcontentloaded")
        page.wait_for_url("**/login", timeout=30_000)
        page.fill("#username", "linh@rm.com")
        page.fill("#password", "nope")
        page.get_by_role("button", name="Sign in").click()
        page.wait_for_selector("[role=alert]")
        check("signed out goes to sign-in; a wrong password is refused", "/login" in page.url)

        sign_in(page, "rm")
        # -- the revenue manager's pages render ----------------------------
        for route in ROUTES:
            try:
                resp = page.goto(WEB + route, wait_until="domcontentloaded")
                page.wait_for_selector("main", state="attached")
                body_len = len(page.inner_text("body"))
                check(f"route {route} renders",
                      resp is not None and resp.status == 200 and body_len > 50,
                      f"status={resp.status if resp else '?'} text={body_len} chars")
            except Exception as e:  # noqa: BLE001
                check(f"route {route} renders", False, str(e)[:120])

        # -- overview: last month against the same month a year before ----
        ov = api_refs["overview"]
        page.goto(WEB + "/", wait_until="domcontentloaded")
        page.wait_for_selector("text=Revenue per room", timeout=60_000)
        now = ov["last_month"]["now"]
        page.wait_for_selector(f"text=€{now['revpar']:.2f}", timeout=15_000)
        page.mouse.wheel(0, 3000)          # the year chart draws when it comes into view
        page.wait_for_timeout(2500)
        text = " ".join(page.inner_text("body").split())
        first = ov["months_ahead"][0]
        ok = (f"€{now['adr']:.2f}" in text and f"{now['occupancy_pct']:.1f}%" in text
              and f"{ov['coming']['full']} full nights" in text
              and f"{first['arrive_per_100']} of 100" in text)
        check("overview matches the API (last month, coming weeks, months ahead)", ok,
              f"expect €{now['revpar']:.2f}, €{now['adr']:.2f}, {ov['coming']['full']} full nights")
        ok, detail = chart_sizes_ok(page)
        check("overview chart has non-zero size", ok, detail)

        # -- dark-mode toggle ----------------------------------------------
        toggle = page.locator("button[aria-label^='Switch to']")
        toggle.click()
        page.wait_for_function("() => document.documentElement.classList.contains('dark')")
        toggle.click()
        page.wait_for_function("() => !document.documentElement.classList.contains('dark')")
        check("dark-mode toggle flips the .dark class both ways", True)

        # -- what-if M2: interface run agrees with the API ------------------
        m2 = api_refs["m2"]
        page.goto(WEB + "/group-quote", wait_until="domcontentloaded")
        # the form opens empty; type the request, then press the button
        page.wait_for_selector("#gq-arrival")
        page.wait_for_timeout(2000)      # let the page hydrate before typing
        page.fill("#gq-arrival", "2017-10-09")
        page.fill("#gq-nights", str(m2.get("nights", 4)))
        page.fill("#gq-rooms", "15")
        page.fill("#gq-asking", "60")
        page.wait_for_timeout(500)
        page.get_by_role("button", name="Work out the quote").click()
        page.wait_for_selector("text=/Start the talk at|Do not go below/", timeout=120_000)
        page.wait_for_timeout(1500)
        text = page.inner_text("body")
        # a quiet stay leads with what individual guests pay, a busy one with the floor
        expected_floor = f"€{(m2['reference_rate'] if m2.get('quiet_stay') else m2['floor_rate']):.2f}"
        # the suggestion box says what the offer means for the rooms
        expected_rooms = "stay empty" if m2.get("quiet_stay") else f"all {m2['rooms']} rooms are worth giving"
        ok = expected_floor in text and expected_rooms in text
        check("group quote matches the API", ok,
              f"expect {expected_floor}, '{expected_rooms}'")
        if m2.get("quiet_stay") or m2.get("all_rooms_fit"):
            # when any size fits there is no size chart to read
            n = page.locator("svg.recharts-surface").count()
            check("no group-size chart when every room fits", n == 0, f"{n} charts")
        else:
            ok, detail = chart_sizes_ok(page)
            check("group quote charts have non-zero size", ok, detail)

        # -- forecast: interface run agrees with the API ---------------------
        m1 = api_refs["m1"]
        page.goto(WEB + "/forecast", wait_until="domcontentloaded")
        # the forecast runs by itself when the page opens
        page.wait_for_selector("text=Full nights", timeout=120_000)
        page.wait_for_timeout(2000)
        text = page.inner_text("body")
        cap = 187
        full = sum(1 for p in m1["forecast"] if p["rooms"] >= 0.95 * cap)
        expected = f"{full} of {len(m1['forecast'])}"            # nights nearly full
        ok, detail = chart_sizes_ok(page)
        check("forecast run matches the API (nights nearly full)",
              expected in text, f"expected {expected}")
        check("forecast charts have non-zero size", ok, detail)

        # -- OLAP + history pages carry charts/rows -------------------------
        page.goto(WEB + "/olap", wait_until="domcontentloaded")
        page.wait_for_selector("main", timeout=60_000)
        try:
            page.wait_for_selector("svg.recharts-surface", timeout=30_000)
            ok, detail = chart_sizes_ok(page)
        except Exception:  # noqa: BLE001
            ok, detail = False, "no charts rendered"
        check("OLAP charts render non-zero", ok, detail)

        # -- EV4: no statistics words on the main screens --------------------
        hits = forbidden_hits(page)
        check("no forbidden words on main screens (EV4)", not hits, "; ".join(hits[:6]))

        # -- each person gets their own menu and home; other pages are closed
        for role in ("dr", "rm"):
            sign_in(page, role)
            page.wait_for_url(WEB + HOMES[role], timeout=30_000)
            page.wait_for_timeout(800)
            menu = page.evaluate(
                "Array.from(document.querySelectorAll('nav[aria-label=Primary] a'))"
                ".map(a => a.textContent.trim())")
            ok = menu == MENUS[role]
            if role != "rm":
                page.goto(WEB + "/pricing", wait_until="domcontentloaded")
                page.wait_for_url(WEB + HOMES[role], timeout=30_000)
                ok = ok and page.url.rstrip("/") == (WEB + HOMES[role]).rstrip("/")
            check(f"{role}: own home, own menu, other pages closed", ok, f"menu={menu} url={page.url}")
        sign_in(page, "dr")
        page.goto(WEB + "/nights", wait_until="domcontentloaded")
        page.wait_for_selector("text=Stop taking bookings at", timeout=120_000)
        dr_hits = forbidden_hits(page, [("/today", "text=The next three nights"), ("/nights", "text=Stop taking bookings at")])
        check("director of rooms: Coming nights has no forbidden words", not dr_hits, "; ".join(dr_hits[:6]))

        browser.close()


FORBIDDEN = ["probability", "likelihood", "distribution", "standard deviation", "σ", "sigma",
             "variance", "confidence", "interval", "percentile", "quantile", "simulation",
             "monte carlo", "draws", "wape", "mae", "rmse", "mape", "backtest", "elasticity",
             "coefficient", "littlewood", "holt-winters", "holt–winters", "linear program",
             "milp", "dual", "bid price", "newsvendor", "critical ratio", "binomial", "normal",
             "show-up", "μ", "Δ", "delta", "accept", "reject", "analyst", "analysts", "model",
             "models", "not included", "last day of data", "data connected", "warehouse",
             "holt", "snaive", "method"]
FORBIDDEN_CASE = ["M1", "M2", "M3", "M4", "M5", "LP", "mu"]
MAIN_SCREENS = [("/", None), ("/forecast", "text=Full nights"), ("/olap", None),
                ("/pricing", "text=Revenue per room goal"), ("/booking-limits", "text=bookings"),
                ("/group-quote", "Work out the quote"), ("/groups-week", "+ Add group")]


def forbidden_hits(page, screens=None) -> list[str]:
    """Visible text of every main screen (For analysts sections removed),
    checked against the list in EXECUTION_PROMPT section 8."""
    import re
    hits = []
    for route, ready in screens or MAIN_SCREENS:
        page.goto(WEB + route, wait_until="domcontentloaded")
        page.wait_for_selector("main", timeout=60_000)
        page.wait_for_timeout(2500)
        if ready and not ready.startswith("text="):
            if route == "/group-quote":          # the form opens empty
                page.fill("#gq-nights", "3")
                page.fill("#gq-rooms", "20")
                page.fill("#gq-asking", "60")
            page.get_by_role("button", name=ready).click()
            page.wait_for_timeout(4000)
        elif ready:
            try:
                page.wait_for_selector(ready, timeout=30_000)
            except Exception:  # noqa: BLE001
                hits.append(f"{route}: '{ready[5:]}' never appeared")
        text = page.evaluate("""() => { const m = document.querySelector('main').cloneNode(true);
            m.querySelectorAll('details').forEach(d => {
              if (/analysts/i.test(d.querySelector('summary')?.textContent || '')) d.remove(); });
            return m.innerText; }""")
        low = text.lower()
        hits += [f"{route}: {w}" for w in FORBIDDEN if re.search(r"\b" + re.escape(w.lower()), low)]
        hits += [f"{route}: {w}" for w in FORBIDDEN_CASE if re.search(r"\b" + w + r"\b", text)]
    return hits


def main() -> int:
    print(f"Verifying app  (api: {API}, web: {WEB})")
    api_refs = verify_api()
    verify_web(api_refs)

    failed = [(n, d) for n, ok, d in RESULTS if not ok]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    if failed:
        print("\nFAILURES:")
        for name, detail in failed:
            print(f"  - {name}" + (f" -- {detail}" if detail else ""))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
