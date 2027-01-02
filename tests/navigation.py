"""Chromium control integration tests. Stub GPU rendering and tree placement only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":390,"height":844}, has_touch=True, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("https://**", lambda r: r.abort())
    page.add_init_script("window.__dev = true")
    page.set_default_timeout(60000)
    source = Path("js/main.js").read_text()
    prefix = """
World.prototype.load = async function() {
  await this.land.load();
  this.top = new V(0,45,0);
  this.forest = {C:128,chunk:()=>({m:[]}),detail:()=>{}};
  this.life = new Proxy({}, {get:()=>Array(100).fill({p:new V()})});
};
frame = function() {
  cam.position.copy(S.pos);
  cam.lookAt(S.pos.x + Math.sin(S.yaw)*Math.cos(S.pitch), S.pos.y+Math.sin(S.pitch), S.pos.z+Math.cos(S.yaw)*Math.cos(S.pitch));
  cam.updateMatrixWorld();
  if (dirty) dirty--;
};
"""
    source = source.replace("if (window.claude?.hot?.ready)",prefix+"if (window.claude?.hot?.ready)")
    page.route("**/js/main.js",lambda r:r.fulfill(content_type="text/javascript",body=source))
    page.goto(os.getenv("SITE","http://127.0.0.1:8021/"))
    page.wait_for_function("window.ready")
    assert page.is_visible("#height") and not page.is_visible("#ruler")
    assert not page.is_visible("#quality")
    page.click("#welcome")
    assert page.is_visible("#quality")
    page.click("#nc")
    page.locator("#height").fill("700")
    page.wait_for_function("S.pos.y < 105")
    page.keyboard.press("r")
    page.wait_for_function("S.pos.y > 150")
    stick = page.locator("#stick").bounding_box()
    page.mouse.move(stick['x']+53,stick['y']+14)
    page.mouse.down()
    page.wait_for_function("S.pos.z > -99")
    page.mouse.up()
    page.keyboard.press("r")
    page.wait_for_function("S.pos.z === -100")
    page.click("#view",position={"x":100,"y":240})
    page.keyboard.down("w")
    page.wait_for_function("S.pos.z > -99")
    page.keyboard.up("w")
    page.keyboard.press("f")
    page.wait_for_function("S.walk")
    page.keyboard.press("f")
    page.click("#mb")
    page.click("#pin")
    page.locator("#destinations button").nth(2).click()
    page.wait_for_function("S.place.id==='river'")
    page.click("#mb")
    page.click("#return")
    page.wait_for_function("S.place.id==='explore'")
    pos = page.evaluate("S.pos.toArray()")
    page.click("#science")
    page.wait_for_function("performance.getEntriesByName(location.origin+'/assets/lhcii.bin').length")
    for stage in page.locator("#stage option").evaluate_all("els=>els.map(e=>e.value)"):
        page.select_option("#stage",stage)
        page.wait_for_function("id=>location.hash==='#'+id && S.x===S.tx",arg=stage)
    page.click("#explore")
    page.wait_for_function("S.mode==='place'")
    assert page.evaluate("S.pos.toArray()")==pos
    for width in [320,390,768,1280]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.querySelector('#tools').getBoundingClientRect().right <= innerWidth")
    page.wait_for_function("document.querySelector('#quality').parentNode.id==='tools'")
    for place in ["understorey","river","swamp","underwater","mangrove","mudflat","estuary","explore"]:
        page.locator(f'[data-p="{place}"]').click()
        page.wait_for_function("id=>S.place.id===id",arg=place)
    page.click("#leaf")
    page.click("#inside")
    page.wait_for_function("location.hash==='#leaf' && S.x===S.tx")
    page.click("#explore")
    page.keyboard.press("h")
    page.click("#restore")
    assert not errors, errors
    print("Navigation passed")
