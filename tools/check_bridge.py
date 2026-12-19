"""Runs the web app with a fake window.AndroidBridge to test the app-only code paths."""
import json, asyncio, os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__)); from sample_data import make
from playwright.async_api import async_playwright
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
FAKE = """
window.__saved=null;window.__bars=[];window.__exports=[];
window.AndroidBridge={load:()=>window.__init,save:j=>{window.__saved=j;return true},
 exportFile:(n,c)=>{window.__exports.push([n,c]);setTimeout(()=>window.onNative('exported',true),10)},
 setDarkBars:d=>window.__bars.push(d),ready:()=>{window.__ready=true}};
"""
async def main():
    ok = True
    def check(cond, msg):
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + msg); ok = ok and cond
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        c = await b.new_context(viewport={"width": 390, "height": 800}, color_scheme="dark")
        pg = await c.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.clock.install(time="2026-12-10T10:00:00")
        await pg.add_init_script("window.__init=%s;" % json.dumps(json.dumps(make("sk"))) + FAKE)
        await pg.goto(WEB); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__ready===true"), "page calls ready()")
        check(await pg.evaluate("window.__bars.at(-1)===true"), "dark system theme reported to the bars")
        check("Moje brigády" in await pg.text_content("h1"), "Slovak chosen from saved setting")
        # add a shift through the form
        await pg.click("[data-add='2026-12-09']"); await pg.wait_for_timeout(100)
        await pg.fill("#fPlace", "Test Shop"); await pg.click("#frm button[type=submit]"); await pg.wait_for_timeout(100)
        saved = json.loads(await pg.evaluate("window.__saved") or "{}")
        check(any(s.get("place") == "Test Shop" for s in saved.get("shifts", {}).values()), "new shift written through save()")
        # back button: dialog closes first, then tab returns to week, then app may exit
        await pg.click("[data-add='2026-12-09']"); await pg.wait_for_timeout(50)
        check(await pg.evaluate("window.appBack()") is True and not await pg.is_visible("#dlg"), "back closes the dialog")
        await pg.click("#nav a[data-t-nav=stats]"); await pg.wait_for_timeout(100)
        check(await pg.evaluate("window.appBack()") is True, "back from another tab goes to the week")
        await pg.wait_for_timeout(100)
        check(await pg.evaluate("location.hash") == "#week", "now on the week tab")
        check(await pg.evaluate("window.appBack()") is False, "back on the week lets Android leave the app")
        # theme switch reported to native bars
        await pg.click("#nav a[data-t-nav=earn]"); await pg.wait_for_timeout(100)
        await pg.select_option("#sTheme", "light"); await pg.wait_for_timeout(50)
        check(await pg.evaluate("window.__bars.at(-1)===false"), "manual light theme reported to the bars")
        # language switch
        await pg.select_option("#sLang", "uk"); await pg.wait_for_timeout(50)
        check("Заробіток" in await pg.text_content("#t-earn h1"), "language switches to Ukrainian live")
        # export
        await pg.click("#bExp"); await pg.wait_for_timeout(100)
        ex = await pg.evaluate("window.__exports")
        check(len(ex) == 1 and ex[0][0].startswith("brigady-2026-12-10") and json.loads(ex[0][1])["app"] == "brigady", "export hands a JSON backup to Android")
        check("збережено" in (await pg.text_content("#toast")).lower(), "toast after the file was written")
        backup = ex[0][1]
        # import into an empty app through the file picker
        c2 = await b.new_context(viewport={"width": 390, "height": 800})
        p2 = await c2.new_page(); p2.on("pageerror", lambda e: errs.append(str(e)))
        await p2.add_init_script("window.__init=null;" + FAKE)
        await p2.goto(WEB + "#earn"); await p2.wait_for_timeout(200)
        f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False); f.write(backup); f.close()
        await p2.set_input_files("#bFile", f.name); await p2.wait_for_timeout(300)
        s2 = json.loads(await p2.evaluate("window.__saved") or "{}")
        check(len(s2.get("shifts", {})) == len(json.loads(backup)["shifts"]) and len(s2.get("notes", {})) == 3, "import restores all shifts and notes")
        check(s2.get("set", {}).get("lang") == "uk", "import restores settings")
        await p2.fill("#bPaste", "not json"); await p2.click("#bLoad"); await p2.wait_for_timeout(50)
        check(len(await p2.text_content("#toast")) > 5, "bad text is refused with a message")
        check(not errs, "no script errors " + str(errs[:2]))
        await b.close()
    print("ALL PASS" if ok else "SOME FAILED")
asyncio.run(main())
