import json
import os
import re
import urllib.request

BASE = "https://api.open5e.com/v1"
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "src", "data", "open5eCatalog.json")


def fetch_all(endpoint: str, max_pages: int = 35):
    items = []
    url = f"{BASE}/{endpoint}/?limit=100&format=json"
    page = 0
    while url and page < max_pages:
        page += 1
        req = urllib.request.Request(url, headers={"User-Agent": "DumatCharacterCodex/1.0"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        items.extend(data.get("results", []))
        url = data.get("next")
    return items


def clean_text(s: str, limit: int = 500) -> str:
    if not s:
        return ""
    text = re.sub(r"\s+", " ", s).strip()
    return text[:limit] + ("..." if len(text) > limit else "")


def infer_attack_type(desc: str) -> str:
    d = (desc or "").lower()
    if "ranged spell attack" in d:
        return "ranged"
    if "melee spell attack" in d:
        return "melee"
    if "saving throw" in d:
        return "save"
    return "none"


def infer_damage_dice(desc: str) -> str:
    if not desc:
        return ""
    m = re.search(r"\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b", desc)
    return m.group(1).replace(" ", "") if m else ""


def main():
    print("Fetching classes...")
    raw_classes = fetch_all("classes")
    print(f"  classes: {len(raw_classes)}")

    print("Fetching races...")
    raw_races = fetch_all("races")
    print(f"  races: {len(raw_races)}")

    print("Fetching spells...")
    raw_spells = fetch_all("spells")
    print(f"  spells: {len(raw_spells)}")

    print("Fetching weapons...")
    raw_weapons = fetch_all("weapons")
    print(f"  weapons: {len(raw_weapons)}")

    print("Fetching armor...")
    raw_armor = fetch_all("armor")
    print(f"  armor: {len(raw_armor)}")

    print("Fetching feats...")
    raw_feats = fetch_all("feats")
    print(f"  feats: {len(raw_feats)}")

    print("Fetching magicitems...")
    raw_items = fetch_all("magicitems")
    print(f"  magicitems: {len(raw_items)}")

    classes = []
    for c in raw_classes:
        classes.append({
            "slug": c.get("slug"),
            "name": c.get("name"),
            "source": c.get("document__title") or "5e Core Rules",
            "hitDie": f"d{str(c.get('hit_dice', '1d8')).replace('1d', '').strip()}",
            "savingThrows": [s.strip().lower()[:3] for s in (c.get("prof_saving_throws") or "").split(",") if s.strip()],
            "spellcastingAbility": (c.get("spellcasting_ability") or "").strip().lower()[:3] or None,
            "armorProf": c.get("prof_armor") or "",
            "weaponProf": c.get("prof_weapons") or "",
            "skillChoices": c.get("prof_skills") or "",
            "subclasses": [
                {"name": a.get("name"), "desc": clean_text(a.get("desc", ""), 260)}
                for a in (c.get("archetypes") or [])
            ],
            "summary": clean_text(c.get("desc", ""), 320),
        })

    races = []
    for r in raw_races:
        asi_list = []
        for a in (r.get("asi") or []):
            attrs = a.get("attributes") or []
            val = a.get("value", 0)
            for attr in attrs:
                key = attr.strip().lower()[:3]
                if key in {"str", "dex", "con", "int", "wis", "cha"}:
                    asi_list.append({"ability": key, "value": int(val)})
        spd = 30
        if isinstance(r.get("speed"), dict) and isinstance(r["speed"].get("walk"), (int, float)):
            spd = int(r["speed"]["walk"])
        races.append({
            "slug": r.get("slug"),
            "name": r.get("name"),
            "source": r.get("document__title") or "5e Core Rules",
            "size": r.get("size_raw") or "Medium",
            "speed": spd,
            "vision": clean_text(r.get("vision", ""), 140),
            "asi": asi_list,
            "asiDesc": clean_text(r.get("asi_desc", ""), 180),
            "traits": clean_text(r.get("traits", ""), 500),
            "subraces": [
                {"name": sr.get("name"), "asiDesc": clean_text(sr.get("asi_desc", ""), 120), "traits": clean_text(sr.get("traits", ""), 260)}
                for sr in (r.get("subraces") or [])
            ],
        })

    spells = []
    seen_spells = set()
    for s in raw_spells:
        key = (s.get("name") or "").strip().lower()
        if not key or key in seen_spells:
            continue
        seen_spells.add(key)
        spells.append({
            "slug": s.get("slug"),
            "name": s.get("name"),
            "source": s.get("document__title") or "5e Core Rules",
            "level": int(s.get("level_int") or 0),
            "school": s.get("school") or "Evocation",
            "castingTime": s.get("casting_time") or "1 action",
            "range": s.get("range") or "Self",
            "duration": s.get("duration") or "Instantaneous",
            "concentration": bool(s.get("requires_concentration")),
            "ritual": bool(s.get("can_be_cast_as_ritual")),
            "classes": [x.strip() for x in (s.get("dnd_class") or "").split(",") if x.strip()],
            "attackType": infer_attack_type(s.get("desc", "")),
            "damageOrEffect": infer_damage_dice(s.get("desc", "")),
            "desc": clean_text(s.get("desc", ""), 420),
        })

    weapons = []
    seen_weapons = set()
    for w in raw_weapons:
        key = (w.get("name") or "").strip().lower()
        if not key or key in seen_weapons:
            continue
        seen_weapons.add(key)
        weapons.append({
            "slug": w.get("slug"),
            "name": w.get("name"),
            "source": w.get("document__title") or "5e Core Rules",
            "category": w.get("category") or "Simple Melee",
            "cost": w.get("cost") or "",
            "damageDice": w.get("damage_dice") or "1d4",
            "damageType": w.get("damage_type") or "Bludgeoning",
            "weight": float(re.sub(r"[^\d.]", "", str(w.get("weight") or "1")) or 1),
            "properties": w.get("properties") or [],
        })

    armors = []
    seen_armor = set()
    for a in raw_armor:
        key = (a.get("name") or "").strip().lower()
        if not key or key in seen_armor:
            continue
        seen_armor.add(key)
        armors.append({
            "slug": a.get("slug"),
            "name": a.get("name"),
            "source": a.get("document__title") or "5e Core Rules",
            "category": a.get("category") or "Armor",
            "baseAc": int(a.get("base_ac") or 10),
            "plusDex": bool(a.get("plus_dex_mod")),
            "plusMax": a.get("plus_max"),
            "acString": a.get("ac_string") or "",
            "strReq": a.get("strength_requirement"),
            "stealthDisadvantage": bool(a.get("stealth_disadvantage")),
            "cost": a.get("cost") or "",
            "weight": float(re.sub(r"[^\d.]", "", str(a.get("weight") or "10")) or 10),
        })

    feats = []
    seen_feats = set()
    for f in raw_feats:
        key = (f.get("name") or "").strip().lower()
        if not key or key in seen_feats:
            continue
        seen_feats.add(key)
        feats.append({
            "slug": f.get("slug"),
            "name": f.get("name"),
            "source": f.get("document__title") or "5e Open Content",
            "prerequisite": f.get("prerequisite") or "",
            "desc": clean_text(f.get("desc", ""), 400),
        })

    items = []
    seen_items = set()
    for it in raw_items:
        key = (it.get("name") or "").strip().lower()
        if not key or key in seen_items:
            continue
        seen_items.add(key)
        items.append({
            "slug": it.get("slug"),
            "name": it.get("name"),
            "source": it.get("document__title") or "5e Core Rules",
            "itemType": it.get("type") or "Wondrous Item",
            "rarity": it.get("rarity") or "Uncommon",
            "requiresAttunement": bool(it.get("requires_attunement")),
            "desc": clean_text(it.get("desc", ""), 340),
        })

    payload = {
        "classes": classes,
        "races": races,
        "spells": spells,
        "weapons": weapons,
        "armors": armors,
        "feats": feats,
        "magicItems": items,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Wrote {OUT_PATH} ({size_kb:.1f} KB)")
    for k, v in payload.items():
        print(f"  {k}: {len(v)}")


if __name__ == "__main__":
    main()
