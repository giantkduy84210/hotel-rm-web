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

ROUTES = ["/", "/forecast", "/olap", "/what-if", "/history", "/models"]

# The canonical published numbers (report + current verified API responses).
CANONICAL = {
    "dashboard_h1": {"nights": 793, "occupancy_pct": 80.5, "adr": 96.60,
                    "revenue": 11_524_246.0, "revpar": 77.71},
    "m1_h1_28d": {"first_date": "2017-09-01", "total_rooms": 4827.0,
                  "method": "holt_winters"},
    "m2_h1": {"accept": False, "delta": -1017.0, "breakeven": 113.56,
              "y_star": 180.1},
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

    status, m2 = api("POST", "/api/run/M2", {"params": {
        "hotel": "H1", "arrival_date": "2016-08-15", "nights": 3,
        "rooms": 25, "rate": 100.0}})
    c2 = CANONICAL["m2_h1"]
    ok = (status == 200 and m2.get("accept") is c2["accept"]
          and approx(m2.get("delta_revenue"), c2["delta"], 1.0)
          and approx(m2.get("breakeven_rate"), c2["breakeven"], 0.01)
          and approx(m2.get("y_star"), c2["y_star"], 0.1)
          and m2.get("month") == 8 and m2.get("month_name") == "August")
    check("M2 H1 canonical request", ok,
          f"accept={m2.get('accept')} delta={m2.get('delta_revenue')} "
          f"breakeven={m2.get('breakeven_rate')} y*={m2.get('y_star')} "
          f"month={m2.get('month')}/{m2.get('month_name')}")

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

    return {"m2": m2, "m1": m1}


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

        # -- all six routes render ---------------------------------------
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

        # -- dashboard: canonical KPI figures + non-degenerate charts ------
        page.goto(WEB + "/", wait_until="domcontentloaded")
        page.wait_for_selector("text=RevPAR", timeout=60_000)
        page.wait_for_selector("text=€77.71", timeout=15_000)   # figures count up first
        text = page.inner_text("body")
        c = CANONICAL["dashboard_h1"]
        check("dashboard shows canonical KPI figures",
              "€77.71" in text and "€96.60" in text and "80.5%" in text,
              "expected €77.71 (RevPAR), €96.60 (ADR), 80.5% (occupancy)")
        ok, detail = chart_sizes_ok(page)
        check("dashboard charts have non-zero size", ok, detail)

        # -- dark-mode toggle ----------------------------------------------
        toggle = page.locator("button[aria-label^='Switch to']")
        toggle.click()
        page.wait_for_function("() => document.documentElement.classList.contains('dark')")
        toggle.click()
        page.wait_for_function("() => !document.documentElement.classList.contains('dark')")
        check("dark-mode toggle flips the .dark class both ways", True)

        # -- what-if M2: interface run agrees with the API ------------------
        m2 = api_refs["m2"]
        verdict = ("Accept this group" if m2["accept"] else "Reject at this rate")
        page.goto(WEB + "/what-if", wait_until="domcontentloaded")
        # the screen opens on the last day of the data; the canonical request
        # (the golden number) arrives on 15 August 2016
        page.wait_for_selector("#m2-arrival")
        page.wait_for_timeout(2000)      # let the page hydrate before typing
        page.fill("#m2-arrival", "2016-08-15")
        page.wait_for_timeout(500)
        # the group is evaluated by itself after a short pause
        page.wait_for_selector(f"text={verdict}", timeout=120_000)
        text = page.inner_text("body")
        expected_delta = f"€{abs(m2['delta_revenue']):,.0f}"     # -€1,017 -> €1,017 in prose
        expected_breakeven = f"€{m2['breakeven_rate']:.2f}"       # €113.55
        ok = (verdict in text and expected_delta in text
              and expected_breakeven in text)
        check("what-if group decision matches the API", ok,
              f"expect {verdict}, {expected_delta}, {expected_breakeven}")
        ok, detail = chart_sizes_ok(page)
        check("what-if charts have non-zero size", ok, detail)

        # -- forecast: interface run agrees with the API ---------------------
        m1 = api_refs["m1"]
        page.goto(WEB + "/forecast", wait_until="domcontentloaded")
        # the forecast runs by itself when the page opens
        page.wait_for_selector("text=Total room-nights", timeout=120_000)
        page.wait_for_selector(f"text={m1['total_rooms']:,.0f}", timeout=15_000)
        text = page.inner_text("body")
        expected_total = f"{m1['total_rooms']:,.0f}"              # 4,827
        ok, detail = chart_sizes_ok(page)
        check("forecast run matches the API total",
              expected_total in text, f"expected {expected_total}")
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

        browser.close()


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
