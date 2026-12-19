"""Opens the web app in headless Chrome for each language and phone width, checks for errors and horizontal overflow."""
import json, asyncio, sys, os
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__)); from sample_data import make
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/check"
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        bad = 0
        for lang in ["ru", "uk", "sk", "en"]:
            for w, theme in [(360, "light"), (412, "dark")]:
                c = await b.new_context(viewport={"width": w, "height": 800}, has_touch=True, is_mobile=True, color_scheme=theme)
                pg = await c.new_page()
                errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                await pg.clock.install(time="2026-12-10T10:00:00")
                await pg.add_init_script("localStorage.setItem('brigady-v1',%s)" % json.dumps(json.dumps(make(lang))))
                await pg.goto(WEB); await pg.wait_for_timeout(200)
                for tab in ["week", "earn", "stats", "notes", "calc"]:
                    await pg.evaluate(f"location.hash='{tab}'"); await pg.wait_for_timeout(120)
                    sw = await pg.evaluate("document.documentElement.scrollWidth")
                    over = await pg.evaluate("""()=>{const W=innerWidth;return [...document.querySelectorAll('.tab.on *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>W+1&&getComputedStyle(e).position!=='fixed'&&!e.closest('[style*=overflow]')}).slice(0,4).map(e=>e.tagName+'.'+e.className+':'+(e.textContent||'').slice(0,30))}""")
                    if sw > w or over:
                        bad += 1; print("OVERFLOW", lang, w, tab, sw, over)
                    if w == 360 and theme == "light":
                        await pg.screenshot(path=f"{OUT}/{lang}_{tab}.png", full_page=True)
                if errs: bad += 1; print("ERRORS", lang, w, errs[:3])
                await c.close()
        await b.close()
        print("problems:", bad)
asyncio.run(main())
