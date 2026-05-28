import json
import time
from urllib.parse import quote

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE = "https://ben10.fandom.com"
API = f"{BASE}/api.php"
HEADERS = {"User-Agent": "Ben10APIBot/1.0"}

CATEGORIES = {
    "Classic": "Category:Classic_Transformations",
    "Alien_Force": "Category:Alien_Force_Transformations",
    "Ultimate_Alien": "Category:Ultimate_Alien_Transformations",
    "Omniverse": "Category:Omniverse_Transformations",
}


def build_session():
    retry = Retry(
        total=5,
        connect=5,
        read=5,
        backoff_factor=1,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=frozenset(["GET"]),
    )
    adapter = HTTPAdapter(max_retries=retry)
    s = requests.Session()
    s.headers.update(HEADERS)
    s.mount("https://", adapter)
    s.mount("http://", adapter)
    return s


SESSION = build_session()


def get_aliens_from_category(series, category_title):
    aliens = []
    cmcontinue = None

    while True:
        params = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": category_title,
            "cmnamespace": "0",
            "cmlimit": "500",
            "format": "json",
        }
        if cmcontinue:
            params["cmcontinue"] = cmcontinue

        r = SESSION.get(API, params=params, timeout=30)
        r.raise_for_status()
        payload = r.json()

        for item in payload.get("query", {}).get("categorymembers", []):
            title = item["title"].strip()
            aliens.append(
                {
                    "name": title,
                    "series": series,
                    "wiki_url": f"{BASE}/wiki/{quote(title.replace(' ', '_'))}",
                    "species": None,
                    "home_planet": None,
                    "image_url": None,
                }
            )

        cmcontinue = payload.get("continue", {}).get("cmcontinue")
        if not cmcontinue:
            break

        time.sleep(0.5)

    return aliens


def get_alien_details(alien):
    params = {
        "action": "parse",
        "page": alien["name"],
        "prop": "text",
        "format": "json",
    }

    r = SESSION.get(API, params=params, timeout=30)
    r.raise_for_status()
    payload = r.json()

    html = payload.get("parse", {}).get("text", {}).get("*", "")
    soup = BeautifulSoup(html, "html.parser")

    # Get infobox image (if present)
    img_tag = soup.select_one(".pi-image-thumbnail")
    if img_tag:
        alien["image_url"] = img_tag.get("src")

    # Get species and home planet from portable infobox rows
    for row in soup.select(".pi-item"):
        label = row.select_one(".pi-data-label")
        value = row.select_one(".pi-data-value")
        if not (label and value):
            continue

        key = label.get_text(" ", strip=True).lower()
        val = value.get_text(" ", strip=True)

        if "species" in key and not alien["species"]:
            alien["species"] = val
        elif ("planet" in key or "home" in key) and not alien["home_planet"]:
            alien["home_planet"] = val

    return alien


# --- Run it ---
all_aliens = []
for series, category_title in CATEGORIES.items():
    print(f"Scraping {series}...")
    aliens = get_aliens_from_category(series, category_title)
    for alien in aliens:
        print(f"  Getting details: {alien['name']}")
        try:
            alien = get_alien_details(alien)
        except Exception as e:
            print(f"    Warning: failed to fetch details for {alien['name']}: {e}")
        all_aliens.append(alien)
        time.sleep(0.5)

with open("aliens.json", "w", encoding="utf-8") as f:
    json.dump(all_aliens, f, indent=2, ensure_ascii=False)

print(f"Done! Saved {len(all_aliens)} aliens.")
