"""With Playwright and Chromium installed, run PYTHONPATH=. python tests/browser/touch-journey.py from game-app after building the frontend."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from highway import create_app

ORIGIN = "http://highway.test"


def route_to_flask(context, client):
    """Exercise the real Flask endpoints without a listening socket."""
    def respond(route):
        request = route.request
        parsed = urlsplit(request.url)
        response = client.open(
            parsed.path, query_string=parsed.query, method=request.method,
            base_url=ORIGIN, headers=request.all_headers(), data=request.post_data_buffer,
        )
        response.direct_passthrough = False
        headers = dict(response.headers)
        status = response.status_code
        if 300 <= status < 400:
            # Handle redirects in the test so Chromium never tries the external network.
            headers["X-Fixture-Redirect"] = headers.pop("Location")
            status = 200
        route.fulfill(status=status, headers=headers, body=response.get_data())

    context.route(f"{ORIGIN}/**", respond)


def sign_in(page):
    for path in ("register", "login"):
        page.goto(f"{ORIGIN}/{path}")
        page.locator("#username").fill("mobile_test")
        page.locator("#password").fill("touch-journey-test-password")
        with page.expect_response(lambda response: response.request.method == "POST") as submission:
            page.locator("form button").click()
        assert submission.value.header_value("x-fixture-redirect"), submission.value.status


def center(locator, finger):
    box = locator.bounding_box()
    assert box
    return {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2, "id": finger}


def check_layout(page):
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    for button in page.locator("[data-drive]").all():
        box = button.bounding_box()
        assert box and min(box["width"], box["height"]) >= 44, box
        assert box["y"] > page.locator("header").bounding_box()["height"]
        assert 0 <= box["x"] <= page.viewport_size["width"] - box["width"]
        assert box["y"] + box["height"] <= page.viewport_size["height"]


def mobile_run(context, page):
    controls = page.locator("#touch-driving")
    left, brake, gas = (page.locator(f'[data-drive="{name}"]') for name in ("left", "brake", "accelerate"))
    pause, action, toggle = (page.locator(f"#{name}") for name in ("pause", "action", "toggle-touch"))
    held = page.locator(".is-held")
    cdp = context.new_cdp_session(page)

    def touch(kind, *points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": list(points)})

    sign_in(page)
    page.goto(f"{ORIGIN}/play/")
    expect(page.locator("#touch-help")).to_be_visible()
    page.locator("#traffic").select_option("light")
    expect(action).to_be_visible()
    expect(toggle).to_be_visible()
    assert page.evaluate("""() => {
        const primary = document.querySelector('#action');
        const toggle = document.querySelector('#toggle-touch');
        const gap = toggle.getBoundingClientRect().top - primary.getBoundingClientRect().bottom;
        return gap >= 12 && getComputedStyle(toggle).backgroundColor !== getComputedStyle(primary).backgroundColor;
    }"""), "Touch toggle needs spacing and a secondary style"
    action.tap()
    expect(controls).to_be_visible()
    check_layout(page)
    print("PASS: test account and 320×568 gameplay layout")

    left_point, gas_point = center(left, 1), center(gas, 2)
    touch("touchStart", left_point, gas_point)
    expect(held).to_have_count(2)
    expect(page.locator("#speed")).not_to_have_text("0")
    touch("touchMove", {"id": 1, "x": 125, "y": 400}, gas_point)
    expect(left).to_have_class("is-held")
    touch("touchEnd")
    expect(held).to_have_count(0)

    touch("touchStart", left_point, gas_point)
    expect(held).to_have_count(2)
    page.set_viewport_size({"width": 568, "height": 320})
    expect(held).to_have_count(0)
    touch("touchEnd")
    check_layout(page)
    touch("touchStart", center(left, 1), center(brake, 2))
    expect(held).to_have_count(2)
    expect(page.locator("#speed")).to_have_text("0")
    pause.evaluate("button => button.click()")
    expect(controls).to_be_hidden()
    expect(held).to_have_count(0)
    touch("touchEnd")

    toggle.tap()
    expect(toggle).to_have_text("Show touch controls")
    action.tap()
    expect(controls).to_be_hidden()
    pause.tap()
    toggle.tap()
    action.tap()
    expect(controls).to_be_visible()
    print("PASS: 568×320 layout, multitouch, rotation, pause, and hide/show")
    touch("touchStart", center(gas, 2))
    expect(page.locator("#save-status")).to_contain_text("Saved to your account", timeout=100_000)
    expect(controls).to_be_hidden()
    expect(held).to_have_count(0)
    touch("touchEnd")
    page.get_by_role("link", name="My Results").click()
    expect(page.locator("#recent-heading")).to_be_visible()
    expect(page.locator(".history .score")).to_have_count(1)
    print("PASS: portrait/landscape fit, multitouch, rotation, pause, hide/show, and one saved result")


def desktop_run(page):
    page.goto(f"{ORIGIN}/play/")
    expect(page.locator("#toggle-touch")).to_be_hidden()
    page.locator("#action").click()
    expect(page.locator("#pause")).to_be_enabled()
    expect(page.locator("#touch-driving")).to_be_hidden()
    page.keyboard.down("w")
    expect(page.locator("#speed")).not_to_have_text("0")
    page.keyboard.up("w")
    page.keyboard.press("Escape")
    expect(page.locator("#action")).to_have_text("Resume Driving")
    print("PASS: desktop overlay hidden, mouse start, keyboard acceleration and pause")


def main():
    with TemporaryDirectory() as data, sync_playwright() as pw:
        app = create_app({"DATABASE": str(Path(data) / "touch.sqlite3"), "SECRET_KEY": "browser-test-only"})
        args = ["--use-angle=swiftshader-webgl", "--enable-unsafe-swiftshader"]
        if os.environ.get("CHROMIUM_SINGLE_PROCESS") == "1":
            args.extend(["--single-process", "--in-process-gpu"])
        launch = {"executable_path": os.environ.get("CHROMIUM_EXECUTABLE"), "args": args}
        browser = pw.chromium.launch(**launch)
        try:
            mobile = browser.new_context(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True)
            route_to_flask(mobile, app.test_client(use_cookies=False))
            mobile_run(mobile, mobile.new_page())
            session = mobile.storage_state()
        finally:
            browser.close()

        browser = pw.chromium.launch(**launch)
        try:
            desktop = browser.new_context(storage_state=session)
            route_to_flask(desktop, app.test_client(use_cookies=False))
            desktop_run(desktop.new_page())
        finally:
            browser.close()


if __name__ == "__main__":
    main()
