"""Opens the web app in headless Chrome for each language, phone width and theme.
Checks for script errors and content wider than the screen on every tab, menu page and sheet,
saves screenshots, and builds a test PDF."""
import json, asyncio, sys, os, base64
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__)); from sample_data import make
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/check"
os.makedirs(OUT, exist_ok=True)
OVER = """(sel)=>{const W=innerWidth;return [...document.querySelectorAll(sel+' *')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||r.right<=W+1)return false;for(let p=e.parentElement;p;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden')return false}return true}).slice(0,4).map(e=>e.tagName+'.'+e.className+':'+(e.textContent||'').slice(0,30))}"""
PAGES = ["tax", "notif", "pin", "export", "backup", "look", "about"]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        bad = 0
        for lang in ["ru", "uk", "sk", "en"]:
            for w, theme in [(360, "light"), (412, "dark")]:
                shots = lang == "ru" or (lang == "en" and theme == "dark")
                c = await b.new_context(viewport={"width": w, "height": 800}, has_touch=True, is_mobile=True, color_scheme=theme, device_scale_factor=2 if shots else 1)
                pg = await c.new_page()
                errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                await pg.clock.install(time="2026-12-10T10:00:00")
                await pg.add_init_script("localStorage.setItem('brigady-v1',%s)" % json.dumps(json.dumps(make(lang))))
                await pg.goto(WEB); await pg.wait_for_timeout(400)
                tag = f"{lang}_{theme}"
                for tab in ["week", "earn", "stats", "notes", "calc"]:
                    await pg.evaluate(f"location.hash='{tab}'"); await pg.wait_for_timeout(500)
                    sw = await pg.evaluate("document.documentElement.scrollWidth")
                    over = await pg.evaluate(OVER, ".tab.on")
                    if sw > w or over: bad += 1; print("OVERFLOW", lang, w, tab, sw, over)
                    if shots:
                        await pg.screenshot(path=f"{OUT}/{tag}_{tab}.png")
                        if tab in ("week", "earn"):
                            await pg.evaluate("document.getElementById('scroll').scrollTop=700"); await pg.wait_for_timeout(150)
                            await pg.screenshot(path=f"{OUT}/{tag}_{tab}_2.png")
                            await pg.evaluate("document.getElementById('scroll').scrollTop=0")
                await pg.evaluate("location.hash='week'"); await pg.wait_for_timeout(400)
                await pg.click("#menuBtn"); await pg.wait_for_timeout(700)
                if shots: await pg.screenshot(path=f"{OUT}/{tag}_drawer.png")
                for pname in PAGES:
                    await pg.evaluate(f"document.querySelector('[data-page={pname}]').click()"); await pg.wait_for_timeout(600)
                    over = await pg.evaluate(OVER, f"#p-{pname}")
                    if over: bad += 1; print("OVERFLOW page", lang, w, pname, over)
                    if shots: await pg.screenshot(path=f"{OUT}/{tag}_p_{pname}.png")
                    await pg.evaluate(f"document.querySelector('#p-{pname} [data-back]').click()"); await pg.wait_for_timeout(450)
                await pg.evaluate("document.querySelector('#days [data-id]').click()"); await pg.wait_for_timeout(700)
                over = await pg.evaluate(OVER, "#dlg")
                if over: bad += 1; print("OVERFLOW sheet", lang, w, over)
                if shots: await pg.screenshot(path=f"{OUT}/{tag}_sheet.png")
                await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(500)
                if lang in ("ru", "sk") and theme == "light":
                    b64 = await pg.evaluate("window.__makePdf().then(r=>r.doc.output('datauristring').split(',')[1])")
                    open(f"{OUT}/{lang}.pdf", "wb").write(base64.b64decode(b64))
                if errs: bad += 1; print("ERRORS", lang, w, errs[:3])
                await c.close()
        await b.close()
        print("problems:", bad)
asyncio.run(main())
