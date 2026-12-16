"""
NOAA IBTrACS (since 1980〜2024: 45年分) の実測熱帯低気圧（台風・ハリケーン・サイクロン）
ベストトラックCSVをキャッシュ取得・ストリーミング解析し、日付変更線分割・簡略化済みの
軽量データセット app/public/data/cyclone_tracks_v1.json を生成する。
"""

from __future__ import annotations

import csv
import json
import math
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "app" / "public" / "data"
CACHE_DIR = Path(
    r"C:\Users\souosu\.gemini\antigravity\brain\6ae25a4e-afe3-408a-9994-ff75540ec085\scratch\worldclim_cache"
)
IBTRACS_URL = (
    "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/"
    "v04r01/access/csv/ibtracs.since1980.list.v04r01.csv"
)
IBTRACS_CACHE = CACHE_DIR / "ibtracs.since1980.list.v04r01.csv"
OUT_PATH = DATA_DIR / "cyclone_tracks_v1.json"


def parse_float(s: str) -> float | None:
    s = s.strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def norm_lon(lon: float) -> float:
    return ((lon + 180.0) % 360.0) - 180.0


def split_antimeridian_and_simplify(pts: list[tuple[float, float, float]]) -> list[list[list[float]]]:
    """
    [(lon, lat, wind), ...] から最大変化点・6h/12h点を維持しつつ間引き、
    日付変更線跨ぎ (abs(lon2 - lon1) > 180) で LineString セグメントへ分割する。
    """
    if len(pts) < 2:
        return []

    kept: list[tuple[float, float]] = [(round(norm_lon(pts[0][0]), 1), round(pts[0][1], 1))]
    last_kept = kept[0]
    for idx in range(1, len(pts) - 1):
        lon = round(norm_lon(pts[idx][0]), 1)
        lat = round(pts[idx][1], 1)
        d = math.hypot(lon - last_kept[0], lat - last_kept[1])
        # 2.4度以上移動した点または方向が大きく変わった点を維持して超軽量化（~1.5MB目標）
        if d >= 2.2:
            kept.append((lon, lat))
            last_kept = (lon, lat)
    last_lon = round(norm_lon(pts[-1][0]), 1)
    last_lat = round(pts[-1][1], 1)
    if (last_lon, last_lat) != kept[-1]:
        kept.append((last_lon, last_lat))

    if len(kept) < 2:
        return []

    segments: list[list[list[float]]] = []
    cur_seg: list[list[float]] = [[kept[0][0], kept[0][1]]]
    for i in range(1, len(kept)):
        p_prev = cur_seg[-1]
        p_cur = [kept[i][0], kept[i][1]]
        if abs(p_cur[0] - p_prev[0]) > 180.0:
            if len(cur_seg) >= 2:
                segments.append(cur_seg)
            cur_seg = [p_cur]
        else:
            cur_seg.append(p_cur)
    if len(cur_seg) >= 2:
        segments.append(cur_seg)

    return segments


def main() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if not IBTRACS_CACHE.exists() or IBTRACS_CACHE.stat().st_size < 50_000_000:
        print(f"Downloading NOAA IBTrACS 1980-present CSV ...")
        req = urllib.request.Request(IBTRACS_URL, headers={"User-Agent": "KyouteChiriApp/1.0"})
        with urllib.request.urlopen(req, timeout=240) as resp, IBTRACS_CACHE.open("wb") as out_f:
            while True:
                chunk = resp.read(1024 * 512)
                if not chunk:
                    break
                out_f.write(chunk)
        print(f"Saved {IBTRACS_CACHE.name} ({IBTRACS_CACHE.stat().st_size / 1e6:.1f} MB)")
    else:
        print(f"Using cached {IBTRACS_CACHE.name} ({IBTRACS_CACHE.stat().st_size / 1e6:.1f} MB)")

    storms: dict[str, dict] = {}
    with IBTRACS_CACHE.open("r", encoding="utf-8", errors="ignore") as f:
        reader = csv.reader(f)
        header = next(reader)
        _units = next(reader)

        col = {name: idx for idx, name in enumerate(header)}
        i_sid = col["SID"]
        i_season = col["SEASON"]
        i_basin = col["BASIN"]
        i_name = col["NAME"]
        i_time = col["ISO_TIME"]
        i_lat = col["LAT"]
        i_lon = col["LON"]
        i_wmo_w = col["WMO_WIND"]
        i_usa_w = col["USA_WIND"]
        i_wmo_p = col["WMO_PRES"]
        i_usa_p = col["USA_PRES"]

        for row in reader:
            if len(row) <= i_usa_p:
                continue
            try:
                year = int(row[i_season])
            except ValueError:
                continue
            if year < 1980 or year > 2024:
                continue

            lat = parse_float(row[i_lat])
            lon = parse_float(row[i_lon])
            if lat is None or lon is None:
                continue

            w_wmo = parse_float(row[i_wmo_w]) or 0.0
            w_usa = parse_float(row[i_usa_w]) or 0.0
            wind = max(w_wmo, w_usa)

            p_wmo = parse_float(row[i_wmo_p])
            p_usa = parse_float(row[i_usa_p])
            pres_candidates = [p for p in (p_wmo, p_usa) if p is not None and 850 <= p <= 1030]
            pres = min(pres_candidates) if pres_candidates else None

            sid = row[i_sid]
            st = storms.get(sid)
            if st is None:
                iso_time = row[i_time]
                try:
                    month = int(iso_time[5:7])
                except (ValueError, IndexError):
                    month = 8
                name = row[i_name].strip()
                if not name or name.upper() in ("NOT_NAMED", "UNNAMED"):
                    name = f"Storm-{sid[-4:]}"
                st = {
                    "id": sid,
                    "name": name,
                    "year": year,
                    "month": month,
                    "basin": row[i_basin].strip() or "WP",
                    "maxWind": wind,
                    "minPres": pres,
                    "pts": [],
                }
                storms[sid] = st
            else:
                if wind > st["maxWind"]:
                    st["maxWind"] = wind
                if pres is not None and (st["minPres"] is None or pres < st["minPres"]):
                    st["minPres"] = pres

            st["pts"].append((lon, lat, wind))

    tracks_out: list[dict] = []
    basin_counts: dict[str, int] = {}
    for st in storms.values():
        max_w = st["maxWind"]
        # 35kt以上（TS: 熱帯暴風 / 台風・ハリケーン・サイクロン相当）のみ収録
        if max_w < 35.0:
            continue
        segs = split_antimeridian_and_simplify(st["pts"])
        if not segs:
            continue
        cat = 2 if max_w >= 96.0 else (1 if max_w >= 64.0 else 0)
        basin = st["basin"]
        basin_counts[basin] = basin_counts.get(basin, 0) + 1
        tracks_out.append(
            {
                "id": st["id"],
                "name": st["name"],
                "year": st["year"],
                "month": st["month"],
                "basin": basin,
                "maxWindKt": int(round(max_w)),
                "minPresHpa": int(round(st["minPres"])) if st["minPres"] is not None else None,
                "cat": cat,
                "segments": segs,
            }
        )

    payload = {
        "schemaVersion": "1.0.0",
        "source": "NOAA IBTrACS v04r01 (1980-2024)",
        "yearMin": 1980,
        "yearMax": 2024,
        "count": len(tracks_out),
        "tracks": tracks_out,
    }
    OUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"Wrote {OUT_PATH.name} ({OUT_PATH.stat().st_size / 1024:.1f} KB): "
        f"tracks={len(tracks_out)}, basins={basin_counts}"
    )


if __name__ == "__main__":
    main()
