"""Fictional sample data for tests and store screenshots (no real people or brands)."""
import json, random
def make(lang="ru"):
    random.seed(7)
    places = [("Market Sever", "Lahôdky", "Hlavná 12", 6.5), ("Sklad Logistik", "Expedícia", "Priemyselná 4", 7.2), ("Kaviareň Jas", "Bar", "Obchodná 30", 6.8)]
    days = ["2026-11-%02d" % d for d in (3, 6, 7, 13, 14, 20, 21, 27, 28)] + ["2026-12-%02d" % d for d in (1, 4, 5, 8, 11, 12, 15, 18, 19)]
    times = [("09:00", "17:30", 30), ("12:00", "20:15", 0), ("07:00", "15:00", 30), ("14:00", "22:00", 30)]
    shifts = {}
    for i, d in enumerate(days):
        p = places[i % 3 if i % 4 else 0]
        f, t, b = times[i % 4]
        paid = d < "2026-12-05"
        shifts["s%d" % i] = {"id": "s%d" % i, "date": d, "place": p[0], "dept": p[1], "addr": p[2], "from": f, "to": t, "brk": b,
                             "rate": p[3], "note": "", "paid": paid, "paidOn": ("2026-12-%02d" % (8 if d < "2026-12-01" else 9)) if paid else "", "ts": i}
    texts = {
        "ru": ["Нормальная бригада, платят вовремя. Под вечер много людей.", "Тяжело физически, но ставка выше.", "Спокойно, хороший коллектив."],
        "uk": ["Нормальна бригада, платять вчасно. Під вечір багато людей.", "Фізично важко, але ставка вища.", "Спокійно, хороший колектив."],
        "sk": ["Dobrá brigáda, platia načas. Večer veľa ľudí.", "Fyzicky náročné, ale vyššia sadzba.", "Pokojné, dobrý kolektív."],
        "en": ["Good gig, they pay on time. Busy in the evenings.", "Physically hard, but the rate is higher.", "Calm, nice team."],
    }[lang]
    notes = {"n1": {"id": "n1", "place": "Market Sever", "stars": 4, "text": texts[0], "date": "2026-11-14"},
             "n2": {"id": "n2", "place": "Sklad Logistik", "stars": 3, "text": texts[1], "date": "2026-11-21"},
             "n3": {"id": "n3", "place": "Kaviareň Jas", "stars": 5, "text": texts[2], "date": "2026-12-05"}}
    return {"shifts": shifts, "months": {"2026-11": {"amount": 431.2, "paid": True}}, "notes": notes, "set": {"lang": lang}}
if __name__ == "__main__":
    print(json.dumps(make(), ensure_ascii=False)[:300])
