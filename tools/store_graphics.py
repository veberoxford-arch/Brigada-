"""Makes Google Play screenshots (1080x1920, with captions) and feature graphics (1024x500) for ru/uk/sk/en
from the real web app filled with fictional sample data."""
import json, asyncio, os, sys, base64
sys.path.insert(0, os.path.dirname(__file__)); from sample_data import make
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WEB = "file://" + ROOT + "/web/index.html"
OUT = ROOT + "/store/graphics"
CAP = {
 "week":  {"ru": "Все бригады недели в одном месте", "uk": "Усі бригади тижня в одному місці", "sk": "Všetky brigády týždňa na jednom mieste", "en": "All your shifts for the week in one place"},
 "form":  {"ru": "Запиши смену за пару секунд", "uk": "Запиши зміну за пару секунд", "sk": "Zmenu zapíšeš za pár sekúnd", "en": "Log a shift in seconds"},
 "earn":  {"ru": "Видно, сколько уйдёт на налоги, а сколько на руки", "uk": "Видно, скільки піде на податки, а скільки на руки", "sk": "Vidíš, koľko ide na odvody a koľko dostaneš", "en": "See what goes to taxes and what you take home"},
 "stats": {"ru": "Где и сколько ты заработал", "uk": "Де і скільки ти заробив", "sk": "Kde a koľko si zarobil", "en": "Where and how much you earned"},
 "tax":   {"ru": "Налоги Словакии и Чехии или свои правила", "uk": "Податки Словаччини й Чехії або власні правила", "sk": "Dane Slovenska a Česka alebo vlastné pravidlá", "en": "Slovak and Czech taxes, or your own rules"},
 "notes": {"ru": "Отзывы и звёзды для каждого места", "uk": "Відгуки й зірки для кожного місця", "sk": "Recenzie a hviezdičky pre každé miesto", "en": "Reviews and stars for every workplace"},
 "calc":  {"ru": "Сравни две смены и выбери выгодную", "uk": "Порівняй дві зміни й обери вигіднішу", "sk": "Porovnaj dve zmeny a vyber výhodnejšiu", "en": "Compare two shifts and pick the better one"},
}
TAG = {"ru": "Смены, зарплата и налоги студента в Словакии", "uk": "Зміни, зарплата й податки студента у Словаччині",
       "sk": "Brigády, výplata a odvody študenta na jednom mieste", "en": "Student shifts, pay and taxes in Slovakia"}
NAME = {"ru": "Мои бригады", "uk": "Мої бригади", "sk": "Moje brigády", "en": "Brigády"}
CALC = {"A": {"place": "Market Sever", "date": "2026-12-16", "from": "12:00", "to": "20:15", "brk": "", "rate": "6.5"},
        "B": {"place": "Sklad Logistik", "date": "2026-12-16", "from": "07:00", "to": "15:30", "brk": "30", "rate": "7.2"}}
FONT = "@font-face{font-family:Inter;font-weight:100 900;src:url(file://%s/web/fonts/inter-cyrillic-wght-normal.woff2);unicode-range:U+0400-045F,U+0490-0491}@font-face{font-family:Inter;font-weight:100 900;src:url(file://%s/web/fonts/inter-latin-ext-wght-normal.woff2);unicode-range:U+0100-02BA}@font-face{font-family:Inter;font-weight:100 900;src:url(file://%s/web/fonts/inter-latin-wght-normal.woff2);unicode-range:U+0000-00FF,U+2000-206F,U+20AC}" % (ROOT, ROOT, ROOT)
def b64(p): return "data:image/png;base64," + base64.b64encode(open(p, "rb").read()).decode()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for lang in ["ru", "uk", "sk", "en"]:
            c = await b.new_context(viewport={"width": 360, "height": 720}, device_scale_factor=3, has_touch=True, is_mobile=True, color_scheme="dark")
            pg = await c.new_page()
            await pg.clock.install(time="2026-12-10T10:00:00")
            await pg.add_init_script("localStorage.setItem('brigady-v1',%s);localStorage.setItem('brigady-calc',%s)" % (json.dumps(json.dumps(make(lang))), json.dumps(json.dumps(CALC))))
            await pg.goto(WEB); await pg.wait_for_timeout(900)
            raw = {}
            for tab in ["week", "earn", "stats", "notes", "calc"]:
                await pg.evaluate(f"location.hash='{tab}'"); await pg.wait_for_timeout(800)
                raw[tab] = f"/tmp/raw_{lang}_{tab}.png"; await pg.screenshot(path=raw[tab])
            await pg.evaluate("location.hash='week'"); await pg.wait_for_timeout(800)
            await pg.click("#menuBtn"); await pg.wait_for_timeout(400)
            await pg.click("[data-page=tax]"); await pg.wait_for_timeout(800)
            raw["tax"] = f"/tmp/raw_{lang}_tax.png"; await pg.screenshot(path=raw["tax"])
            await pg.evaluate("window.appBack()"); await pg.wait_for_timeout(700)
            await pg.click(".sh[data-id='s14']"); await pg.wait_for_timeout(900)
            raw["form"] = f"/tmp/raw_{lang}_form.png"; await pg.screenshot(path=raw["form"])
            await c.close()
            # framed screenshots
            fc = await b.new_context(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
            fp = await fc.new_page()
            for i, tab in enumerate(["week", "form", "earn", "stats", "tax", "notes", "calc"], 1):
                html = f"""<html><head><style>{FONT}body{{margin:0;width:1080px;height:1920px;background:linear-gradient(160deg,#2F62F0,#7A4DF2);font-family:Inter;overflow:hidden;position:relative}}
                h1{{color:#fff;font-size:74px;line-height:1.08;font-weight:800;margin:0;padding:120px 90px 0;letter-spacing:-.5px}}
                .ph{{position:absolute;left:150px;top:470px;width:780px;height:1560px;border-radius:72px;background:#000;padding:22px;box-shadow:0 30px 80px rgba(0,0,0,.35)}}
                .ph img{{width:736px;height:1472px;border-radius:52px;display:block;object-fit:cover;object-position:top}}</style></head>
                <body><h1>{CAP[tab][lang]}</h1><div class="ph"><img src="{b64(raw[tab])}"></div></body></html>"""
                await fp.set_content(html); await fp.wait_for_timeout(250)
                await fp.screenshot(path=f"{OUT}/screenshot-{lang}-{i}-{tab}.png")
            # feature graphic
            await fp.set_viewport_size({"width": 1024, "height": 500})
            html = f"""<html><head><style>{FONT}body{{margin:0;width:1024px;height:500px;background:linear-gradient(120deg,#2F62F0,#7A4DF2);font-family:Inter;overflow:hidden;position:relative;color:#fff}}
            .ic{{position:absolute;left:64px;top:88px;width:120px;height:120px;border-radius:28px;box-shadow:0 10px 30px rgba(0,0,0,.25)}}
            h1{{position:absolute;left:64px;top:236px;margin:0;font-size:64px;font-weight:800;letter-spacing:-1px;width:540px;line-height:1}}
            p{{position:absolute;left:64px;top:322px;margin:0;font-size:28px;font-weight:600;width:500px;line-height:1.25;opacity:.92}}
            .ph{{position:absolute;left:640px;top:46px;width:330px;height:660px;border-radius:40px;background:#000;padding:12px;transform:rotate(-6deg);box-shadow:0 20px 60px rgba(0,0,0,.35)}}
            .ph img{{width:306px;height:612px;border-radius:30px;object-fit:cover;object-position:top;display:block}}</style></head>
            <body><img class="ic" src="{b64(ROOT + '/store/graphics/icon-512.png')}"><h1>{NAME[lang]}</h1><p>{TAG[lang]}</p><div class="ph"><img src="{b64(raw['week'])}"></div></body></html>"""
            await fp.set_content(html); await fp.wait_for_timeout(250)
            await fp.screenshot(path=f"{OUT}/feature-{lang}.png")
            await fc.close()
            print("done", lang)
        await b.close()
asyncio.run(main())
