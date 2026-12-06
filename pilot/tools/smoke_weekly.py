import json
import os
from pathlib import Path
import socket
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
import urllib.request
from playwright.sync_api import sync_playwright


with TemporaryDirectory() as directory, socket.socket() as chooser:
    chooser.bind(("127.0.0.1", 0))
    port = chooser.getsockname()[1]
    chooser.close()
    url = f"http://127.0.0.1:{port}"
    env = dict(os.environ, GREEN_GUIDE_WEEKLY_DB=str(Path(directory) / "test.sqlite"),
               PYTHONPATH=os.environ.get("PYTHONPATH", "."))
    server = subprocess.Popen([sys.executable, "-m", "gunicorn", "--bind", f"127.0.0.1:{port}",
                               "green_guide.app:create_app()"], env=env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        for _ in range(30):
            try:
                urllib.request.urlopen(url + "/health", timeout=1).close()
                break
            except OSError:
                if server.poll() is not None:
                    raise RuntimeError(server.stderr.read().decode())
                time.sleep(.1)
        else:
            raise RuntimeError("Pilot did not start")
        with sync_playwright() as browser_api:
            browser = browser_api.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or shutil.which("chromium"), headless=True,
                                                  args=["--disable-dev-shm-usage"])
            owner = browser.new_page(viewport={"width": 390, "height": 844})
            errors = []
            owner.on("pageerror", lambda error: errors.append(str(error)))
            owner.goto(url + "/weekly")
            owner.locator("#households option").first.wait_for(state="attached")
            owner.locator("#bulk").fill("3229820792132\n3229820804217")
            owner.get_by_role("button", name="Add items", exact=True).click()
            owner.get_by_role("button", name="Share public comparison").first.wait_for()
            owner.get_by_role("button", name="Share public comparison").first.click()
            share = owner.locator("#private-link input").input_value()
            viewer = browser.new_page()
            viewer.goto(share)
            viewer.get_by_role("heading", name="Shared product comparison").wait_for()
            assert not viewer.get_by_text("Proposed basket").count()
            owner.get_by_role("button", name="Create invite link").click()
            owner.wait_for_function("document.querySelector('#private-link input').value.includes('#invite=')")
            invite = owner.locator("#private-link input").input_value()
            member = browser.new_page()
            member.on("pageerror", lambda error: errors.append(str(error)))
            member.goto(invite)
            member.get_by_role("button", name="Join this list").click()
            member.get_by_role("button", name="Share public comparison").first.wait_for()
            owner.locator("#pantry input[name=code]").fill("3229820792132")
            owner.locator("#pantry input[name=ml]").fill("1000")
            owner.get_by_role("button", name="Update pantry").click()
            owner.get_by_text("1000 mL at home", exact=False).wait_for()
            vanilla = owner.locator("#items article").filter(has_text="vanille")
            vanilla.get_by_role("button", name="Lock", exact=True).click()
            vanilla.get_by_role("button", name="Unlock", exact=True).wait_for()
            owner.get_by_role("button", name="Propose plan").click()
            owner.get_by_text("Waiting for another household member to approve.").wait_for()
            member.get_by_role("button", name="Refresh", exact=True).click()
            member.get_by_role("button", name="Approve proposal").click()
            member.get_by_role("button", name="Mark bought").click()
            member.get_by_text("bought · ", exact=False).wait_for()
            member.get_by_role("button", name="Suggest repeat items").click()
            member.get_by_text("last 1 recorded shops", exact=False).wait_for()
            owner.get_by_role("button", name="Generate recovery key").click()
            recovery = owner.locator("#account-key input").input_value()
            viewer.locator("#restore input").fill(recovery)
            viewer.get_by_role("button", name="Restore", exact=True).click()
            viewer.get_by_role("button", name="Share public comparison").first.wait_for()
            assert not errors, errors
            browser.close()
        print(json.dumps({"guest_list": True, "shared_comparison": True, "invite_and_second_member_approval": True,
                          "pantry_skip": True, "private_purchase_and_reorder": True, "recovery": True,
                          "tested_with_mobile_viewport": True}))
    finally:
        server.terminate()
        server.wait(timeout=10)
