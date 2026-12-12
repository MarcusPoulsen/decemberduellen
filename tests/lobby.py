"""Run against the local Wrangler server. See README for browser setup."""
from io import BytesIO
from pathlib import Path
import sys

from PIL import Image
from playwright.sync_api import expect, sync_playwright
import zxingcpp


def check(browser):
    errors = []

    def watch(page):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(7000)
        return page

    host = watch(browser.new_page(viewport={"width": 1280, "height": 720}))
    host.on("dialog", lambda dialog: dialog.accept())
    host.goto("http://localhost:8787/", wait_until="networkidle")
    with host.expect_popup() as popup:
        host.click("[data-tv-link]")
    tv = watch(popup.value)
    tv.wait_for_selector("#tv-lobby")
    host.select_option("[name=players]", "2")
    host.click("[data-action=room-create]")
    qr = tv.locator("[data-room-qr]")
    qr.wait_for()
    expect(host.locator("[data-room-qr]")).to_have_count(0)
    link = host.locator("[data-player-link]").get_attribute("href")
    for width, height in [(1280, 720), (1920, 1080), (1024, 768)]:
        tv.set_viewport_size({"width": width, "height": height})
        scan = zxingcpp.read_barcode(Image.open(BytesIO(tv.screenshot())))
        assert scan and scan.text == link, (width, height)
    tv.set_viewport_size({"width": 1280, "height": 720})
    tv.reload()
    qr.wait_for()
    host.click("[data-action=room-lock]")
    qr.wait_for(state="hidden")
    host.click("[data-action=room-lock]")
    qr.wait_for()

    def join(name):
        phone = watch(browser.new_page(viewport={"width": 320, "height": 568},
                                       has_touch=True, is_mobile=True))
        phone.goto(link, wait_until="networkidle")
        phone.fill("[name=name]", name)
        phone.click("button[type=submit]")
        phone.wait_for_selector("#player-controls")
        assert phone.evaluate("document.documentElement.scrollWidth <= innerWidth")
        return phone

    first = join("Alma")
    expect(host.locator("[name=player-0]")).to_have_value("Alma")
    host.click("[data-tab=guide]")
    host.click("[data-tab=setup]")
    expect(host.locator("[name=player-0]")).to_have_value("Alma")
    second = join("Birk")
    qr.wait_for(state="hidden")
    first.reload()
    first.wait_for_selector("#player-controls")
    first.click("summary")
    photo = Path(__file__).resolve().parents[1] / "app/assets/buzz-buzzer.jpg"
    first.set_input_files("#pick-photo", photo)
    expect(first.locator("#photo-status")).to_contain_text("sendt")
    host.fill("[name=team-0]", "Rød")
    host.fill("[name=team-1]", "Grøn")
    host.click("button[type=submit]")
    host.click("[data-action=start]")
    first.click(".phone-buzz")
    expect(tv.locator(".buzz-status")).to_contain_text("Alma")
    second.reload()
    second.wait_for_selector("#player-controls")
    expect(second.locator(".phone-buzz")).to_be_disabled()
    host.reload()
    jump = host.locator("[data-select=jump]")
    question = jump.locator("option", has_text="Lillejuleaften")
    jump.select_option(question.get_attribute("value"))
    first.click('[data-choice="1"]')
    expect(first.locator("#player-status")).to_contain_text("registreret")
    second.click('[data-choice="2"]')
    expect(tv.locator(".quiz-winners")).to_contain_text("Alma +2")
    expect(first.locator(".phone-buzz")).to_be_disabled()
    host.click("[data-tab=setup]")
    host.click("[data-action=room-close]")
    first.wait_for_selector("#player-join")
    assert first.locator("#photo-preview").get_attribute("src") is None
    assert tv.evaluate("document.documentElement.scrollHeight <= innerHeight")

    # Open a second room before its TV, and check a full manual lineup.
    host.click("[data-action=reset]")
    host.select_option("[name=players]", "8")
    host.select_option("[name=count]", "4")
    host.click("[data-action=room-create]")
    host.wait_for_selector("[data-player-link]")
    tv.close()
    with host.expect_popup() as popup:
        host.click("[data-tv-link]")
    tv = watch(popup.value)
    tv.set_viewport_size({"width": 1280, "height": 720})
    tv.wait_for_selector("[data-room-qr]")
    for index in range(4):
        host.fill(f"[name=team-{index}]", f"Hold {index + 1}")
    host.click("button[type=submit]")
    host.click("[data-action=start]")
    tv.wait_for_selector("[data-room-qr]", state="hidden")
    for topic in ["Curling med chokoladekugler", "Nøddeknækkeren"]:
        option = jump.locator("option", has_text=topic)
        jump.select_option(option.get_attribute("value"))
        expect(tv.locator(".eyebrow")).to_contain_text(topic)
        assert tv.evaluate("document.documentElement.scrollHeight <= innerHeight")
    for slot in range(1, 9):
        host.click(f'[data-slot="{slot}"][data-choice="2"]')
    tv.wait_for_selector(".quiz-winners")
    assert tv.evaluate("document.documentElement.scrollHeight <= innerHeight")
    host.click("[data-tab=setup]")
    host.click("[data-action=room-close]")
    host.wait_for_selector("[data-action=room-create]")
    assert not errors, errors


with sync_playwright() as playwright:
    engine = sys.argv[1] if len(sys.argv) > 1 else "webkit"
    browser = (playwright.webkit.launch() if engine == "webkit"
               else playwright.chromium.launch(channel="chrome"))
    try:
        check(browser)
        print(engine, "OK")
    finally:
        browser.close()
