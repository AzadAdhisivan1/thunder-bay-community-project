"""Typed-address location for US-06, used when the browser's location is denied. Owner: Dhara.

GET /api/geocode?q=<address> -> {lat, lng, display_name}

Nominatim's usage policy: at most 1 request per second, a User-Agent that names the
application, and cache results. Searches are limited to the Thunder Bay area.
"""

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

router = APIRouter(prefix="/geocode", tags=["location"])

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "ThunderLink/1.0 (Lakehead University COMP 3415 student project)"
# left, top, right, bottom: Thunder Bay and the surrounding area
THUNDER_BAY_VIEWBOX = "-89.60,48.60,-88.95,48.20"
MIN_SECONDS_BETWEEN_CALLS = 1.0
CACHE_SIZE = 500

_cache: dict[str, dict | None] = {}
_lock = threading.Lock()
_last_call = 0.0


class GeocodeOut(BaseModel):
    lat: float
    lng: float
    display_name: str


def _cache_key(text: str) -> str:
    return " ".join(text.lower().split())


def _fetch(text: str) -> list[dict]:
    """One Nominatim search. Separate so tests can replace it."""
    params = urllib.parse.urlencode({
        "q": text, "format": "jsonv2", "limit": 1,
        "viewbox": THUNDER_BAY_VIEWBOX, "bounded": 1, "countrycodes": "ca",
    })
    request = urllib.request.Request(f"{NOMINATIM_URL}?{params}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=8) as response:
        return json.loads(response.read().decode())


def lookup(text: str) -> dict | None:
    """The first match for an address near Thunder Bay, or None. Raises on network errors."""
    global _last_call
    key = _cache_key(text)
    with _lock:
        if key in _cache:
            return _cache[key]
        wait = MIN_SECONDS_BETWEEN_CALLS - (time.monotonic() - _last_call)
        if wait > 0:
            time.sleep(wait)
        try:
            results = _fetch(text)
        finally:
            _last_call = time.monotonic()
        found = None
        if results:
            first = results[0]
            found = {"lat": float(first["lat"]), "lng": float(first["lon"]),
                     "display_name": first.get("display_name") or text}
        if len(_cache) >= CACHE_SIZE:
            _cache.pop(next(iter(_cache)))
        _cache[key] = found
        return found


@router.get("", response_model=GeocodeOut)
def geocode(q: str = Query(min_length=1, max_length=200)):
    text = q.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Type an address")
    try:
        found = lookup(text)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError):
        raise HTTPException(status_code=503, detail="Address lookup is unavailable, try again later") from None
    if found is None:
        raise HTTPException(status_code=404, detail="Address not found")
    return found
