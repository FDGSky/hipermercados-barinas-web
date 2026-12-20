#!/usr/bin/env python3
"""
Auto-syncs live Venezuelan official BCV exchange rate (USD -> VES) and
official TikTok contest/promo clips (@hipermercadoelplacer + @hipermercadofreshmarket)
into static JSON + optimized .webp thumbnails for GitHub Pages.
"""
import io
import json
import os
import re
import urllib.request
from datetime import datetime, timezone
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT, "assets")
DATA_DIR = os.path.join(ASSETS_DIR, "data")
TT_DIR = os.path.join(ASSETS_DIR, "tiktok")
SOCIAL_DIR = os.path.join(ASSETS_DIR, "social")
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(TT_DIR, exist_ok=True)
os.makedirs(SOCIAL_DIR, exist_ok=True)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
    "Accept-Language": "es-VE,es;q=0.9,en;q=0.8",
}


def fetch_bytes(url: str, timeout: int = 18) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def fetch_bcv():
    try:
        data = json.loads(fetch_bytes("https://ve.dolarapi.com/v1/dolares/oficial").decode("utf-8", "ignore"))
        rate = round(float(data.get("promedio") or 0), 2)
        if rate > 10:
            return {
                "rate": rate,
                "source": "BCV Oficial (ve.dolarapi.com)",
                "updatedAt": data.get("fechaActualizacion") or datetime.now(timezone.utc).isoformat(),
            }
    except Exception as e:
        print("Aviso BCV:", e)
    return {
        "rate": 940.77,
        "source": "BCV Oficial (respaldo)",
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }


def fetch_tiktok_profile(handle: str):
    html = fetch_bytes(f"https://www.tiktok.com/embed/@{handle}").decode("utf-8", "ignore")
    m = re.search(r'id="__FRONTITY_CONNECT_STATE__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        return {"followers": None, "likes": None, "videos": []}
    st = json.loads(m.group(1))
    vids = []
    meta = {"followers": None, "likes": None}

    def walk(o):
        if isinstance(o, dict):
            if "followerCount" in o and meta["followers"] is None:
                meta["followers"] = o.get("followerCount")
            if "heartCount" in o and meta["likes"] is None:
                meta["likes"] = o.get("heartCount")
            if "id" in o and "desc" in o and ("originCoverUrl" in o or "coverUrl" in o):
                vid = str(o["id"])
                if vid.isdigit() and len(vid) >= 18:
                    vids.append(o)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(st)
    uniq = {str(v["id"]): v for v in vids}
    ordered = sorted(uniq.values(), key=lambda x: int(x["id"]), reverse=True)
    return {"followers": meta["followers"], "likes": meta["likes"], "videos": ordered}


def fmt_count(val):
    try:
        n = int(val)
    except Exception:
        return ""
    if n >= 1_000_000:
        return f"{n / 1_000_000:.1f}M"
    if n >= 1_000:
        return f"{n / 1_000:.1f}K"
    return str(n)


def save_cover(url: str, dest: str, size=(450, 720)):
    if not url:
        return False
    try:
        im = Image.open(io.BytesIO(fetch_bytes(url))).convert("RGB")
        # Center-crop to target aspect ratio cleanly
        tw, th = size
        src_ratio = im.width / im.height
        tgt_ratio = tw / th
        if src_ratio > tgt_ratio:
            nw = int(im.height * tgt_ratio)
            left = (im.width - nw) // 2
            im = im.crop((left, 0, left + nw, im.height))
        else:
            nh = int(im.width / tgt_ratio)
            top = (im.height - nh) // 2
            im = im.crop((0, top, im.width, top + nh))
        im = im.resize((tw, th), Image.Resampling.LANCZOS)
        im.save(dest, "WEBP", quality=84)
        return True
    except Exception as e:
        print("Cover warn:", dest, e)
        return False


def main():
    bcv = fetch_bcv()
    print("BCV synced:", bcv)

    el_placer = fetch_tiktok_profile("hipermercadoelplacer")
    fresh = fetch_tiktok_profile("hipermercadofreshmarket")

    # Prioritize contest videos first (Carro/Moto 0KM 7696154399197924629 + 30 Dic 7709199609217699090)
    priority_ids = ["7696154399197924629", "7709199609217699090"]
    ep_by_id = {str(v["id"]): v for v in el_placer["videos"]}
    chosen = []
    for pid in priority_ids:
        if pid in ep_by_id:
            chosen.append(ep_by_id[pid])
    for v in el_placer["videos"]:
        if str(v["id"]) not in {str(x["id"]) for x in chosen}:
            chosen.append(v)
        if len(chosen) >= 5:
            break

    clips = []
    for idx, v in enumerate(chosen, start=1):
        vid = str(v["id"])
        cover_url = v.get("originCoverUrl") or v.get("coverUrl")
        rel_thumb = f"./assets/tiktok/clip_{idx}.webp"
        abs_thumb = os.path.join(TT_DIR, f"clip_{idx}.webp")
        save_cover(cover_url, abs_thumb, (420, 680))
        raw_desc = re.sub(r"#\S+", "", v.get("desc", "") or "")
        raw_desc = re.sub(r"\s+", " ", raw_desc).strip()
        is_contest = vid in priority_ids or "sorteo" in raw_desc.lower() or "carro" in raw_desc.lower()
        title = raw_desc[:92].rsplit(" ", 1)[0].rstrip(".,;:!?") + ("…" if len(raw_desc) > 92 else "")
        clips.append({
            "id": vid,
            "isContest": is_contest,
            "tag": "Concurso Activo" if is_contest else "Hipermercado El Placer",
            "title": title or "Video oficial @hipermercadoelplacer",
            "fullDesc": raw_desc[:360],
            "plays": fmt_count(v.get("playCount")),
            "thumb": rel_thumb,
            "url": f"https://www.tiktok.com/@hipermercadoelplacer/video/{vid}",
            "embedUrl": f"https://www.tiktok.com/player/v1/{vid}?autoplay=1&rel=0",
        })

    # Also save real store aisle covers from their official TikToks for category cards
    social_map = [
        ("frutas.webp", ep_by_id.get("7696128312585817364")),
        ("ofertas.webp", ep_by_id.get("7697368929831882005")),
        ("lacteos.webp", ep_by_id.get("7698738194967235860")),
    ]
    fm_by_id = {str(v["id"]): v for v in fresh["videos"]}
    social_map.extend([
        ("mascotas.webp", fm_by_id.get("7698390587241696532")),
        ("cashea.webp", fm_by_id.get("7700273720706813202")),
    ])
    saved_social = []
    for fname, item in social_map:
        if item:
            ok = save_cover(item.get("originCoverUrl") or item.get("coverUrl"), os.path.join(SOCIAL_DIR, fname), (600, 450))
            if ok:
                saved_social.append(fname)

    payload = {
        "bcv": bcv,
        "tiktok": {
            "handle": "@hipermercadoelplacer",
            "url": "https://www.tiktok.com/@hipermercadoelplacer",
            "followers": fmt_count(el_placer.get("followers")) or "5.0K",
            "likes": fmt_count(el_placer.get("likes")) or "9.9K",
            "clips": clips,
        },
        "socialPhotos": saved_social,
        "syncedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    out_path = os.path.join(DATA_DIR, "live.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"Synced live.json | BCV={bcv['rate']} | clips={len(clips)} | social={saved_social}")


if __name__ == "__main__":
    main()
