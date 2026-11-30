"""Weekly: turn BuyMe's business addresses into coordinates for the "near me" list.
Writes geo.json = {brandId: [lat, lng]} (a third value 1 means "city only, approximate").
Uses OpenStreetMap Nominatim at <= 1 request/second, and caches earlier lookups."""
import json, os, re, time, urllib.parse, urllib.request

UA = "buyme-tracker-geocoder (github.com/buymetracker/buyme-tracker)"
def get(url, headers):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        return json.load(r)

brands = get("https://buyme.co.il/siteapi/brands/13438757", {"Accept": "application/json", "User-Agent": "Mozilla/5.0"})["brands"]
cache = json.load(open("tools/geo-cache.json")) if os.path.exists("tools/geo-cache.json") else {}

def look(q):
    if q in cache: return cache[q]
    time.sleep(1.1)
    try:
        d = get("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=il&q=" + urllib.parse.quote(q), {"User-Agent": UA})
        cache[q] = [round(float(d[0]["lat"]), 5), round(float(d[0]["lon"]), 5)] if d else None
    except Exception as e:
        print("err", q, e); return None
    return cache[q]

out = {}
for b in brands:
    a = re.sub(r"https?://\S+", "", (b.get("googleMapAddr") or "")).strip()
    if not a: continue
    parts = [p.strip() for p in a.split(",") if p.strip()]
    tries = [a]
    if len(parts) > 2: tries.append(", ".join(parts[-2:]))                    # drop a leading venue name
    if len(parts) > 1 and not re.search(r"\d", parts[0]): tries.append(", ".join(parts[1:]))
    hit = next((p for q in tries if (p := look(q))), None)
    if hit: out[str(b["id"])] = hit; continue
    city = look(parts[-1]) if parts else None                                  # last resort: the town
    if city: out[str(b["id"])] = city + [1]

json.dump(out, open("geo.json", "w"), separators=(",", ":"))
json.dump(cache, open("tools/geo-cache.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(f"{len(out)} placed ({sum(len(v) == 3 for v in out.values())} approximate)")
