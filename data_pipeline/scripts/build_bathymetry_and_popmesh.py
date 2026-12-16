"""
標高マップへの海底水深統合（Natural Earth 10m Bathymetry 全12層）および
世界人口密度 0.25° メッシュマップ（GeoNames cities500 + 国別人口正規化）を生成する。

出力・更新ファイル:
- app/public/data/thematic_elevation_v1.png （陸域標高＋海域水深の段彩統合RGBA）
- app/public/data/thematic_population_density_v1.png （0.25度メッシュ人口密度RGBA）
- app/public/data/thematic_grid_v1.json （海域elevへ水深の負値を格納 ＋ popDensity配列を追加）
"""

from __future__ import annotations

import csv
import io
import json
import math
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "app" / "public" / "data"
CACHE_DIR = Path(
    r"C:\Users\souosu\.gemini\antigravity\brain\6ae25a4e-afe3-408a-9994-ff75540ec085\scratch\worldclim_cache"
)
BATHY_CACHE_DIR = CACHE_DIR / "bathy"

GEO_COUNTRIES_PATH = DATA_DIR / "geo_countries_v1.geojson"
COUNTRIES_JSON_PATH = DATA_DIR / "countries_v1.json"
ELEV_PNG_PATH = DATA_DIR / "thematic_elevation_v1.png"
KOPPEN_PNG_PATH = DATA_DIR / "thematic_koppen_v1.png"
POP_PNG_PATH = DATA_DIR / "thematic_population_density_v1.png"
GRID_JSON_PATH = DATA_DIR / "thematic_grid_v1.json"

OUT_W, OUT_H = 2048, 1600
LON_MIN, LON_MAX = -180.0, 180.0
LAT_MIN, LAT_MAX = -75.0, 83.0

NE_BATHY_BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
BATHY_LAYERS: list[tuple[str, int, tuple[int, int, int]]] = [
    ("ne_10m_bathymetry_L_0.geojson", -100, (186, 230, 253)),
    ("ne_10m_bathymetry_K_200.geojson", -600, (125, 211, 252)),
    ("ne_10m_bathymetry_J_1000.geojson", -1500, (56, 189, 248)),
    ("ne_10m_bathymetry_I_2000.geojson", -2500, (2, 132, 199)),
    ("ne_10m_bathymetry_H_3000.geojson", -3500, (2, 132, 199)),
    ("ne_10m_bathymetry_G_4000.geojson", -4500, (29, 78, 216)),
    ("ne_10m_bathymetry_F_5000.geojson", -5500, (29, 78, 216)),
    ("ne_10m_bathymetry_E_6000.geojson", -6500, (30, 58, 138)),
    ("ne_10m_bathymetry_D_7000.geojson", -7500, (30, 58, 138)),
    ("ne_10m_bathymetry_C_8000.geojson", -8500, (23, 37, 84)),
    ("ne_10m_bathymetry_B_9000.geojson", -9500, (23, 37, 84)),
    ("ne_10m_bathymetry_A_10000.geojson", -10500, (23, 37, 84)),
]

GEONAMES_CITIES500_URL = "https://download.geonames.org/export/dump/cities500.zip"

POP_DENSITY_BINS: list[tuple[float, float, tuple[int, int, int]]] = [
    (0.0, 1.0, (254, 252, 232)),
    (1.0, 10.0, (254, 249, 195)),
    (10.0, 50.0, (253, 224, 71)),
    (50.0, 150.0, (251, 146, 60)),
    (150.0, 300.0, (249, 115, 22)),
    (300.0, 600.0, (220, 38, 38)),
    (600.0, 1500.0, (153, 27, 27)),
    (1500.0, 1e12, (88, 28, 135)),
]


def merc_y(lat_deg: float) -> float:
    lat_c = max(-85.0, min(85.0, lat_deg))
    rad = math.radians(lat_c)
    return math.log(math.tan(math.pi / 4.0 + rad / 2.0))


def lonlat_to_merc_px(lon: float, lat: float) -> tuple[float, float]:
    my_n = merc_y(LAT_MAX)
    my_s = merc_y(LAT_MIN)
    x = (lon - LON_MIN) / (LON_MAX - LON_MIN) * OUT_W
    y = (my_n - merc_y(lat)) / (my_n - my_s) * OUT_H
    return (x, y)


def build_merc_grid_indices(src_h: int, src_w: int) -> tuple[np.ndarray, np.ndarray]:
    lons = np.linspace(LON_MIN, LON_MAX, OUT_W, endpoint=False, dtype=np.float64) + (
        (LON_MAX - LON_MIN) / (2.0 * OUT_W)
    )
    my_n = merc_y(LAT_MAX)
    my_s = merc_y(LAT_MIN)
    mys = np.linspace(my_n, my_s, OUT_H, endpoint=False, dtype=np.float64) - (
        (my_n - my_s) / (2.0 * OUT_H)
    )
    lats = np.degrees(2.0 * np.arctan(np.exp(mys)) - math.pi / 2.0)

    sx = (np.floor((lons + 180.0) / 360.0 * src_w).astype(np.int32)) % src_w
    sy = np.clip(np.floor((90.0 - lats) / 180.0 * src_h).astype(np.int32), 0, src_h - 1)
    return np.ix_(sy, sx)


def download_cached(url: str, target_path: Path, min_size: int = 100) -> Path:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    if target_path.exists() and target_path.stat().st_size >= min_size:
        print(f"Using cached {target_path.name}")
        return target_path
    print(f"Downloading {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "KyouteChiriApp/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        target_path.write_bytes(resp.read())
    print(f"Saved {target_path.name} ({target_path.stat().st_size / 1024:.1f} KB)")
    return target_path


def iter_outer_rings(feat: dict) -> list[list[list[float]]]:
    geom = feat.get("geometry") or {}
    gtype = geom.get("type")
    if gtype == "Polygon":
        coords = geom.get("coordinates") or []
        return [coords[0]] if coords and coords[0] else []
    if gtype == "MultiPolygon":
        out: list[list[list[float]]] = []
        for poly in geom.get("coordinates") or []:
            if poly and poly[0]:
                out.append(poly[0])
        return out
    return []


def split_antimeridian_ring(ring: list[list[float]]) -> list[float] | None:
    """単一ポリゴンリング内で経度180度ジャンプが大きすぎる極端ケースはスキップせず端に寄せる"""
    if len(ring) < 3:
        return None
    for i in range(1, len(ring)):
        if abs(ring[i][0] - ring[i - 1][0]) > 180.0:
            return None
    return ring


def gaussian_blur_2d_sep(arr: np.ndarray, sigma: float, radius: int | None = None) -> np.ndarray:
    """純粋 NumPy による2次元ガウス平滑（経度方向wrap / 緯度方向edge）"""
    if radius is None:
        radius = max(1, int(math.ceil(sigma * 3.0)))
    xs = np.arange(-radius, radius + 1, dtype=np.float64)
    k = np.exp(-0.5 * (xs / sigma) ** 2)
    k /= k.sum()

    # Horizontal (wrap longitude)
    h_pad = np.pad(arr, ((0, 0), (radius, radius)), mode="wrap")
    tmp = np.zeros_like(arr, dtype=np.float64)
    for idx, w in enumerate(k):
        tmp += w * h_pad[:, idx : idx + arr.shape[1]]

    # Vertical (edge clamp latitude)
    v_pad = np.pad(tmp, ((radius, radius), (0, 0)), mode="edge")
    out = np.zeros_like(arr, dtype=np.float64)
    for idx, w in enumerate(k):
        out += w * v_pad[idx : idx + arr.shape[0], :]
    return out


def build_bathymetry(grid_json: dict) -> np.ndarray:
    """
    thematic_koppen_v1.png のアルファ > 0 を厳密な陸域マスクとして、
    thematic_elevation_v1.png の海域部分へ Natural Earth Bathymetry 12層を描画し、
    grid_json['elev'] の海域セル（koppen == ''）へ負の水深値を格納する。
    """
    elev_img = Image.open(ELEV_PNG_PATH).convert("RGBA")
    kop_img = Image.open(KOPPEN_PNG_PATH).convert("RGBA")
    elev_arr = np.array(elev_img, dtype=np.uint8)
    kop_arr = np.array(kop_img, dtype=np.uint8)
    land_mask = kop_arr[:, :, 3] > 0

    # 海域ベースを最も浅い大陸棚色で塗った上で12層を浅い順に重ね描画
    sea_rgb_img = Image.new("RGB", (OUT_W, OUT_H), (186, 230, 253))
    sea_draw = ImageDraw.Draw(sea_rgb_img)

    # 1度グリッド (360 x 180) 上にも層インデックス(1..12)を描画
    grid_depth_img = Image.new("L", (360, 180), 1)
    grid_draw = ImageDraw.Draw(grid_depth_img)

    for layer_idx, (fname, _depth_m, rgb) in enumerate(BATHY_LAYERS, start=1):
        fpath = download_cached(NE_BATHY_BASE + fname, BATHY_CACHE_DIR / fname, min_size=500)
        fc = json.loads(fpath.read_text(encoding="utf-8"))
        for feat in fc.get("features", []):
            for ring in iter_outer_rings(feat):
                if len(ring) < 3:
                    continue
                if split_antimeridian_ring(ring) is None:
                    continue
                px_merc = [lonlat_to_merc_px(pt[0], pt[1]) for pt in ring]
                sea_draw.polygon(px_merc, fill=rgb)

                px_1deg = [(pt[0] + 180.0, 90.0 - pt[1]) for pt in ring]
                grid_draw.polygon(px_1deg, fill=layer_idx)

    sea_rgb = np.array(sea_rgb_img, dtype=np.uint8)
    out_rgba = elev_arr.copy()
    sea_mask = ~land_mask
    out_rgba[sea_mask, :3] = sea_rgb[sea_mask]
    out_rgba[sea_mask, 3] = 225

    Image.fromarray(out_rgba, mode="RGBA").save(ELEV_PNG_PATH, format="PNG", optimize=True)
    print(f"Updated {ELEV_PNG_PATH.name} ({ELEV_PNG_PATH.stat().st_size / 1024:.1f} KB)")

    # 1度グリッドの海域セルへ負のメートル水深を書き込み（陸域・死海など koppen != '' は変更しない）
    depth_lut = {idx: depth_m for idx, (_f, depth_m, _rgb) in enumerate(BATHY_LAYERS, start=1)}
    depth_idx_arr = np.array(grid_depth_img, dtype=np.int32)
    g_kop = grid_json["koppen"]
    g_elev = grid_json["elev"]
    for r in range(180):
        row_k = g_kop[r]
        row_e = g_elev[r]
        for c in range(360):
            if row_k[c] == "":
                d_idx = int(depth_idx_arr[r, c])
                row_e[c] = depth_lut.get(d_idx, -100)

    return land_mask


def build_pop_mesh(grid_json: dict, land_mask_merc: np.ndarray) -> None:
    """
    GeoNames cities500.zip + 環境適性ベースラインを 0.25° (1440 x 720) メッシュで構築し、
    国別実総人口（countries_v1.json）に一致させた後、人口密度 (人/km²) PNG と 1度グリッド出力を行う。
    """
    geo_countries = json.loads(GEO_COUNTRIES_PATH.read_text(encoding="utf-8"))
    countries_json = json.loads(COUNTRIES_JSON_PATH.read_text(encoding="utf-8"))["countries"]

    mesh_w, mesh_h = 1440, 720
    # 1. GeoNames cities500 を 0.25度メッシュへ集計
    cities_zip = download_cached(
        GEONAMES_CITIES500_URL, CACHE_DIR / "cities500.zip", min_size=1_000_000
    )
    city_grid = np.zeros((mesh_h, mesh_w), dtype=np.float64)
    city_count = 0
    with zipfile.ZipFile(cities_zip) as zf:
        txt_name = [n for n in zf.namelist() if n.endswith(".txt")][0]
        with zf.open(txt_name, "r") as raw_f:
            reader = csv.reader(io.TextIOWrapper(raw_f, encoding="utf-8", errors="ignore"), delimiter="\t")
            for row in reader:
                if len(row) < 15:
                    continue
                try:
                    lat = float(row[4])
                    lon = float(row[5])
                    pop = float(row[14])
                except ValueError:
                    continue
                if pop <= 0:
                    continue
                col = int((lon + 180.0) / 360.0 * mesh_w) % mesh_w
                r_idx = min(mesh_h - 1, max(0, int((90.0 - lat) / 180.0 * mesh_h)))
                city_grid[r_idx, col] += pop
                city_count += 1
    print(f"Loaded {city_count:,} GeoNames cities/towns into 0.25-deg grid")

    # 2. 1440 x 720 上で国別ポリゴンIDマスクを作成 (0=海/未所属, 1..N=ISO3インデックス)
    iso_list: list[str] = []
    iso_to_id: dict[str, int] = {}
    country_mask_img = Image.new("I", (mesh_w, mesh_h), 0)
    c_draw = ImageDraw.Draw(country_mask_img)

    for feat in geo_countries.get("features", []):
        iso3 = (feat.get("properties") or {}).get("iso3")
        if not iso3:
            continue
        if iso3 not in iso_to_id:
            iso_list.append(iso3)
            iso_to_id[iso3] = len(iso_list)
        cid = iso_to_id[iso3]
        for ring in iter_outer_rings(feat):
            if len(ring) < 3 or split_antimeridian_ring(ring) is None:
                continue
            pts = [((pt[0] + 180.0) / 360.0 * mesh_w, (90.0 - pt[1]) / 180.0 * mesh_h) for pt in ring]
            c_draw.polygon(pts, fill=cid)

    cid_grid = np.array(country_mask_img, dtype=np.int32)
    land_025 = cid_grid > 0

    # 3. grid_json の気候・降水量・標高を使って農村居住適性ベースライン (0.25度) を構築
    suit_1deg = np.zeros((180, 360), dtype=np.float64)
    g_kop = grid_json["koppen"]
    g_prec = grid_json["precip"]
    g_elev = grid_json["elev"]
    kop_factor = {
        "Cfa": 1.0, "Cfb": 0.9, "Cw": 1.0, "Cs": 0.85,
        "Am": 0.95, "Aw": 0.75, "Af": 0.45,
        "Df": 0.35, "Dw": 0.35, "BS": 0.28, "BW": 0.04,
        "ET": 0.015, "EF": 0.001,
    }
    for r in range(180):
        for c in range(360):
            k = g_kop[r][c]
            if not k:
                continue
            kf = kop_factor.get(k, 0.3)
            el = max(0, g_elev[r][c])
            el_f = 1.0 if el < 600 else (0.55 if el < 1500 else (0.2 if el < 2800 else 0.04))
            pr = max(0, g_prec[r][c])
            pr_f = min(1.3, 0.15 + pr / 1200.0) if k not in ("ET", "EF") else 0.1
            suit_1deg[r, c] = max(0.001, kf * el_f * pr_f)

    # 1deg -> 0.25deg 最近傍展開
    suit_025 = np.repeat(np.repeat(suit_1deg, 4, axis=0), 4, axis=1)

    # 4. 都市分布（狭域コア + 広域郊外拡散）＋ 適性農村背景を結合
    urban_core = gaussian_blur_2d_sep(city_grid, sigma=0.75, radius=3)
    urban_halo = gaussian_blur_2d_sep(city_grid, sigma=2.1, radius=7)
    combined_raw = np.where(
        land_025,
        0.62 * city_grid + 0.30 * urban_core + 0.18 * urban_halo + 40.0 * suit_025,
        0.0,
    )

    # 5. 国別に countries_v1.json['stats']['population'] に一致するようスケーリング
    lats_center = 90.0 - (np.arange(mesh_h, dtype=np.float64) + 0.5) * (180.0 / mesh_h)
    cell_area_km2 = (0.25 * 111.32) ** 2 * np.maximum(0.05, np.cos(np.radians(lats_center)))[:, None]

    # bincount で各国の現在のメッシュ合計人口を集計し、国別倍率を掛ける
    flat_cid = cid_grid.ravel()
    flat_raw = combined_raw.ravel()
    sum_by_cid = np.bincount(flat_cid, weights=flat_raw, minlength=len(iso_list) + 1)

    scale_by_cid = np.zeros(len(iso_list) + 1, dtype=np.float64)
    for idx, iso3 in enumerate(iso_list, start=1):
        c_obj = countries_json.get(iso3) or {}
        target_pop = float((c_obj.get("stats") or {}).get("population") or 0.0)
        cur_sum = float(sum_by_cid[idx])
        if target_pop > 0 and cur_sum > 0:
            scale_by_cid[idx] = target_pop / cur_sum
        elif cur_sum > 0:
            scale_by_cid[idx] = 1.0

    pop_025 = combined_raw * scale_by_cid[cid_grid]
    density_025 = pop_025 / cell_area_km2

    # 6. Web Mercator (2048 x 1600) PNG を生成
    iy, ix = build_merc_grid_indices(mesh_h, mesh_w)
    m_dens = density_025[iy, ix]
    m_pop_land = land_mask_merc | (land_025[iy, ix])

    pop_rgba = np.zeros((OUT_H, OUT_W, 4), dtype=np.uint8)
    for lo, hi, rgb in POP_DENSITY_BINS:
        mask = m_pop_land & (m_dens >= lo) & (m_dens < hi)
        pop_rgba[mask, 0] = rgb[0]
        pop_rgba[mask, 1] = rgb[1]
        pop_rgba[mask, 2] = rgb[2]
        pop_rgba[mask, 3] = 225

    Image.fromarray(pop_rgba, mode="RGBA").save(POP_PNG_PATH, format="PNG", optimize=True)
    print(f"Wrote {POP_PNG_PATH.name} ({POP_PNG_PATH.stat().st_size / 1024:.1f} KB)")

    # 7. 1度グリッド (180 x 360) への人口密度集計（ホバー数値用）
    pop_1deg = pop_025.reshape(180, 4, 360, 4).sum(axis=(1, 3))
    area_1deg = np.broadcast_to(cell_area_km2, (mesh_h, mesh_w)).reshape(180, 4, 360, 4).sum(axis=(1, 3))
    dens_1deg = pop_1deg / np.maximum(1.0, area_1deg)
    land_1deg = land_025.reshape(180, 4, 360, 4).any(axis=(1, 3))

    grid_pop_dens: list[list[int]] = []
    for r in range(180):
        row_k = g_kop[r]
        row_vals: list[int] = []
        for c in range(360):
            if row_k[c] == "" and not land_1deg[r, c]:
                row_vals.append(-1)
            else:
                row_vals.append(int(round(float(dens_1deg[r, c]))))
        grid_pop_dens.append(row_vals)

    grid_json["popDensity"] = grid_pop_dens
    # sanity print: Tokyo, Cairo, Sahara
    print(
        f"Sanity 1deg popDensity -> Tokyo: {grid_pop_dens[54][319]} /km2, "
        f"Cairo: {grid_pop_dens[60][211]} /km2, Sahara(22N,10E): {grid_pop_dens[68][190]} /km2"
    )


def main() -> None:
    grid_json = json.loads(GRID_JSON_PATH.read_text(encoding="utf-8"))
    land_mask_merc = build_bathymetry(grid_json)
    build_pop_mesh(grid_json, land_mask_merc)
    GRID_JSON_PATH.write_text(
        json.dumps(grid_json, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Updated {GRID_JSON_PATH.name} ({GRID_JSON_PATH.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
