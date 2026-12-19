"""Runs the web app with a fake window.AndroidBridge to test the app-only code paths:
storage, back button, bars, backup, PDF save/share, reminders and the passcode lock."""
import json, asyncio, os, sys, tempfile, base64
sys.path.insert(0, os.path.dirname(__file__)); from sample_data import make
from playwright.async_api import async_playwright
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
FAKE = """
window.__saved=null;window.__bars=[];window.__exports=[];window.__files=[];window.__notifs=null;window.__pin=window.__pin||null;window.__perm=window.__perm||'ask';window.__asked=0;window.__wiped=0;
window.AndroidBridge={load:()=>window.__init,save:j=>{window.__saved=j;return true},
 exportFile:(n,c)=>{window.__exports.push([n,c]);setTimeout(()=>window.onNative('exported',true),10)},
 saveFile:(n,m,b)=>{window.__files.push(['save',n,m,b]);setTimeout(()=>window.onNative('saved',true),10)},
 shareFile:(n,m,b)=>{window.__files.push(['share',n,m,b])},
 setDarkBars:d=>window.__bars.push(d),ready:()=>{window.__ready=true},
 scheduleNotifications:j=>{window.__notifs=JSON.parse(j)},notifState:()=>window.__perm,
 requestNotif:()=>{window.__asked++;window.__perm='granted';setTimeout(()=>window.onNative('notif',true),10)},
 openNotifSettings:()=>{},canExact:()=>false,openExactSettings:()=>{},testNotif:()=>{window.__test=1},
 hasPin:()=>!!window.__pin,pinSet:p=>{window.__pin=p},pinCheck:p=>p===window.__pin,pinClear:()=>{window.__pin=null},
 bioAvailable:()=>true,bioAuth:()=>{window.__bio=(window.__bio||0)+1},wipeAll:()=>{window.__wiped++}};
"""
async def main():
    ok = True
    def check(cond, msg):
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + msg); ok = ok and cond
    async def pin(pg, code):
        for d in code: await pg.click(f"#pad [data-k='{d}']"); await pg.wait_for_timeout(30)
        await pg.wait_for_timeout(200)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        c = await b.new_context(viewport={"width": 390, "height": 800}, color_scheme="dark")
        pg = await c.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.clock.install(time="2026-12-10T10:00:00")
        await pg.add_init_script("window.__init=%s;" % json.dumps(json.dumps(make("sk"))) + FAKE)
        await pg.goto(WEB); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("window.__ready===true"), "page calls ready()")
        check(await pg.evaluate("window.__bars.at(-1)===true"), "dark system theme reported to the bars")
        check("Moje brigády" in await pg.text_content("#topTitle"), "Slovak chosen from saved setting")
        n = await pg.evaluate("window.__notifs")
        check(isinstance(n, list) and any(x["id"].startswith("s:") for x in n) and any(x["id"].startswith("w:") for x in n), "shift and weekly reminders handed to Android")
        check(all(x["at"] > 1765360800000 for x in n), "only future reminders")
        # add a shift through the form
        await pg.click("[data-add='2026-12-09']"); await pg.wait_for_timeout(500)
        await pg.fill("#fPlace", "Test Shop"); await pg.click("#frm button[type=submit]"); await pg.wait_for_timeout(300)
        saved = json.loads(await pg.evaluate("window.__saved") or "{}")
        check(any(s.get("place") == "Test Shop" for s in saved.get("shifts", {}).values()), "new shift written through save()")
        # back button
        await pg.click("[data-add='2026-12-09']"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("window.appBack()") is True, "back closes the sheet")
        await pg.wait_for_timeout(500)
        check(not await pg.evaluate("document.getElementById('dlg').classList.contains('on')"), "sheet is closed")
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300)
        await pg.click("[data-page=look]"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("window.appBack()") is True, "back closes a menu page")
        await pg.wait_for_timeout(500)
        await pg.click("#nav a[data-t-nav=stats]"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.appBack()") is True, "back from another tab goes to the week")
        await pg.wait_for_timeout(300)
        check(await pg.evaluate("location.hash") == "#week", "now on the week tab")
        check(await pg.evaluate("window.appBack()") is False, "back on the week lets Android leave the app")
        # theme and language on the look page
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=look]"); await pg.wait_for_timeout(400)
        await pg.click("[data-theme-opt=light]"); await pg.wait_for_timeout(100)
        check(await pg.evaluate("window.__bars.at(-1)===false"), "manual light theme reported to the bars")
        await pg.click("[data-lang=uk]"); await pg.wait_for_timeout(100)
        check("Мова і тема" in await pg.text_content("#p-look"), "language switches to Ukrainian live")
        await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(400)
        # tax preset
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=tax]"); await pg.wait_for_timeout(400)
        await pg.click("[data-preset=cz_dpp]"); await pg.wait_for_timeout(200)
        s = json.loads(await pg.evaluate("window.__saved"))
        check(s["set"]["tax"]["pid"] == "cz_dpp" and s["set"]["tax"]["cur"] == "CZK", "Czech DPP preset saved with CZK")
        check("Kč" in await pg.text_content("#tx_rateL"), "rate shown in Kč")
        await pg.click("[data-preset=sk_dbps]"); await pg.wait_for_timeout(200)
        await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(400)
        # reminders page
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=notif]"); await pg.wait_for_timeout(400)
        check(await pg.is_visible("#nPermBox") and await pg.is_visible("#nExactBox"), "permission and exact-time prompts shown")
        await pg.click("[data-off='3d']"); await pg.wait_for_timeout(2000)
        check(await pg.evaluate("window.__asked") == 1, "turning on a reminder asks for the permission")
        n = await pg.evaluate("window.__notifs")
        check(any(x["id"].endswith(":3d") for x in n), "new 3-day reminders scheduled " + str(sorted(set(x["id"].split(":")[-1] for x in n))))
        check(not await pg.is_visible("#nPermBox"), "permission box hidden once granted")
        await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(400)
        # PDF
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=export]"); await pg.wait_for_timeout(400)
        await pg.click("#xSave"); await pg.wait_for_timeout(3000)
        f = await pg.evaluate("window.__files")
        check(len(f) == 1 and f[0][1].endswith(".pdf") and base64.b64decode(f[0][3])[:5] == b"%PDF-", "PDF handed to Android for saving")
        check(await pg.is_visible("#xShare"), "share button shown in the app")
        await pg.click("#xShare"); await pg.wait_for_timeout(2500)
        check(len(await pg.evaluate("window.__files")) == 2, "PDF handed to Android for sharing")
        await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(400)
        # export backup
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=backup]"); await pg.wait_for_timeout(400)
        await pg.click("#bExp"); await pg.wait_for_timeout(100)
        ex = await pg.evaluate("window.__exports")
        check(len(ex) == 1 and ex[0][0].startswith("brigady-2026-12-10") and json.loads(ex[0][1])["app"] == "brigady", "export hands a JSON backup to Android")
        backup = ex[0][1]
        await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(400)
        # passcode
        await pg.click("#menuBtn"); await pg.wait_for_timeout(300); await pg.click("[data-page=pin]"); await pg.wait_for_timeout(400)
        await pg.click("[data-pin=set]"); await pg.wait_for_timeout(200)
        await pin(pg, "1234"); await pin(pg, "1243")
        check(await pg.evaluate("window.__pin") is None, "mismatched repeat is not saved")
        await pin(pg, "1234"); await pin(pg, "1234")
        check(await pg.evaluate("window.__pin") == "1234", "passcode saved after repeating it")
        await pg.wait_for_timeout(600)
        check(await pg.is_visible("#pinOpts") and await pg.is_visible("#bioRow"), "lock options and fingerprint shown")
        await pg.evaluate("window.appPaused(); window.appResumed(30000)"); await pg.wait_for_timeout(200)
        check(not await pg.evaluate("document.getElementById('lock').classList.contains('on')"), "short absence does not lock (1 min delay)")
        await pg.evaluate("window.appPaused(); window.appResumed(120000)"); await pg.wait_for_timeout(200)
        check(await pg.evaluate("document.getElementById('lock').classList.contains('on')"), "longer absence locks the app")
        check(await pg.evaluate("window.appBack()") is False, "back cannot dismiss the lock")
        await pin(pg, "0000")
        check(await pg.evaluate("document.getElementById('lock').classList.contains('on')"), "wrong code keeps it locked")
        await pin(pg, "1234"); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("document.getElementById('lock').classList.contains('on')"), "right code unlocks")
        await pg.evaluate("window.appPaused(); window.appResumed(400000)"); await pg.wait_for_timeout(200)
        await pg.evaluate("window.onNative('bio',true)"); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("document.getElementById('lock').classList.contains('on')"), "fingerprint unlocks")
        # reload with passcode: the lock comes first
        c3 = await b.new_context(viewport={"width": 390, "height": 800})
        p3 = await c3.new_page(); p3.on("pageerror", lambda e: errs.append(str(e)))
        await p3.add_init_script("window.__init=%s;window.__pin='1234';" % json.dumps(backup) + FAKE)
        await p3.goto(WEB); await p3.wait_for_timeout(400)
        check(await p3.evaluate("document.getElementById('lock').classList.contains('on')"), "app opens locked when a passcode is set")
        # import into an empty app through the file picker
        c2 = await b.new_context(viewport={"width": 390, "height": 800})
        p2 = await c2.new_page(); p2.on("pageerror", lambda e: errs.append(str(e)))
        await p2.add_init_script("window.__init=null;" + FAKE)
        await p2.goto(WEB); await p2.wait_for_timeout(400)
        tf = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False); tf.write(backup); tf.close()
        await p2.set_input_files("#bFile", tf.name); await p2.wait_for_timeout(400)
        s2 = json.loads(await p2.evaluate("window.__saved") or "{}")
        check(len(s2.get("shifts", {})) == len(json.loads(backup)["shifts"]) and len(s2.get("notes", {})) == 3, "import restores all shifts and notes")
        check(s2.get("set", {}).get("lang") == "uk", "import restores settings")
        await p2.evaluate("document.getElementById('bPaste').value='not json';document.getElementById('bLoad').click()"); await p2.wait_for_timeout(50)
        check(len(await p2.text_content("#toast")) > 5, "bad text is refused with a message")
        check(not errs, "no script errors " + str(errs[:2]))
        await b.close()
    print("ALL PASS" if ok else "SOME FAILED")
asyncio.run(main())
