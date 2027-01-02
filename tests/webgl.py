"""One real, low-detail frame with Chromium software WebGL. No FPS claims."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    page.route('https://fonts.**',lambda r:r.abort())
    page.add_init_script('window.__dev="still"')
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if 'THREE.WebGLProgram' in m.text else None)
    page.goto(os.getenv('SITE','http://127.0.0.1:8021/'))
    page.wait_for_function('window.ready || document.querySelector("#msg").textContent.includes("could not")',timeout=360000)
    assert page.evaluate('window.ready'),page.evaluate('document.querySelector("#msg").textContent')
    assert page.evaluate("S.mode==='place' && !window.micro")
    page.screenshot(path=os.getenv('SHOT','/tmp/rainforest.png'),timeout=300000)
    assert not errors,errors
    print('WebGL opening frame passed')
