"""
app/public/data/countries_v1.json の全240カ国・地域のうち、無人氷河係争地 (KAS) を除く
239カ国・地域について、各国の国旗法・憲法規定に準拠したベクターSVG国旗を Wikimedia Commons から
取得・正規化し、app/public/data/flags/{ISO3}.svg および app/src/utils/countryFlagsMeta.ts を生成する。

注意事項:
- XMLツリー再シリアライズ（ET.tostring）は xlink:href 等の名前空間や記述を破壊するため使用しない。
- ルート <svg ...> 開始タグのみを非破壊で検査し、viewBox 欠落時のみ MediaWiki 取得サイズで補完する。
"""

from __future__ import annotations

import argparse
import http.client
import json
import math
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
COUNTRIES_JSON = ROOT_DIR / "app" / "public" / "data" / "countries_v1.json"
FLAGS_DIR = ROOT_DIR / "app" / "public" / "data" / "flags"
META_TS_PATH = ROOT_DIR / "app" / "src" / "utils" / "countryFlagsMeta.ts"

USER_AGENT = (
    "KyouteChiriApp/1.0 "
    "(https://github.com/Heysoup256/kyoute_chiri; educational-geography-app)"
)

EXCLUDED_ISO3 = {"KAS"}

EXPLICIT_FLAG_OVERRIDES: dict[str, str] = {
    "GBR": "Flag of the United Kingdom (1-2).svg",
    "TGO": "Flag of Togo.svg",
    "CPV": "Flag of Cape Verde.svg",
    "PRK": "Flag of North Korea.svg",
    "KOS": "Flag of Kosovo.svg",
    "CYN": "Flag of the Turkish Republic of Northern Cyprus.svg",
    "ESH": "Flag of the Sahrawi Arab Democratic Republic.svg",
    "SOL": "Flag of Somaliland.svg",
    "ATA": "Flag of the Antarctic Treaty.svg",
}

EXPLICIT_RATIO_MAP: dict[str, tuple[str, bool]] = {
    "TGO": ("1:1.618（黄金比）", False),
    "NPL": ("非矩形（約1.22:1）", True),
    "DNK": ("28:37", False),
    "SLV": ("189:335", False),
}

SVG_OPEN_TAG_RE = re.compile(r"<svg\b[^>]*>", re.IGNORECASE | re.DOTALL)
ATTR_VIEWBOX_RE = re.compile(r"\bviewBox\s*=", re.IGNORECASE)
ATTR_WIDTH_RE = re.compile(r"""\bwidth\s*=\s*(["'])([^"']*)\1""", re.IGNORECASE)
ATTR_HEIGHT_RE = re.compile(r"""\bheight\s*=\s*(["'])([^"']*)\1""", re.IGNORECASE)
EXTERNAL_REF_RE = re.compile(r"<image\b[^>]*\b(?:xlink:)?href\s*=\s*['\"]https?:", re.IGNORECASE)


def fetch_wikidata_flag_map(valid_iso3s: set[str]) -> dict[str, str]:
    sparql = "SELECT ?iso3 ?flag WHERE { ?item wdt:P298 ?iso3 ; wdt:P41 ?flag . }"
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(sparql)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    by_iso: dict[str, str] = {}
    for row in data["results"]["bindings"]:
        iso3 = row["iso3"]["value"]
        if iso3 in valid_iso3s and iso3 not in EXCLUDED_ISO3:
            raw_name = row["flag"]["value"].split("/")[-1]
            by_iso[iso3] = urllib.parse.unquote(raw_name)
    by_iso.update(EXPLICIT_FLAG_OVERRIDES)
    return by_iso


def fetch_commons_imageinfo(
    iso_to_filename: dict[str, str],
) -> dict[str, tuple[str, int, int, str]]:
    """
    45件ずつ MediaWiki API を呼び出し、(url, width, height, resolved_title) を返す。
    """
    result: dict[str, tuple[str, int, int, str]] = {}
    isos = sorted(iso_to_filename.keys())

    for i in range(0, len(isos), 45):
        batch = isos[i : i + 45]
        titles = "|".join("File:" + iso_to_filename[k] for k in batch)
        api = (
            "https://commons.wikimedia.org/w/api.php"
            "?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url|size&titles="
            + urllib.parse.quote(titles)
        )
        req = urllib.request.Request(api, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=30) as resp:
            query = json.loads(resp.read().decode("utf-8"))["query"]

        title_to_isos: dict[str, list[str]] = {}
        for iso3 in batch:
            t = "File:" + iso_to_filename[iso3]
            title_to_isos.setdefault(t, []).append(iso3)

        for norm in query.get("normalized", []):
            src, dst = norm["from"], norm["to"]
            if src in title_to_isos:
                title_to_isos.setdefault(dst, []).extend(title_to_isos.pop(src))

        for redir in query.get("redirects", []):
            src, dst = redir["from"], redir["to"]
            if src in title_to_isos:
                title_to_isos.setdefault(dst, []).extend(title_to_isos.pop(src))

        for page in query["pages"].values():
            title = page.get("title", "")
            targets = title_to_isos.get(title, [])
            if not targets:
                continue
            imageinfo = page.get("imageinfo")
            if not imageinfo:
                raise RuntimeError(f"Wikimedia Commons に imageinfo が存在しません: {title} ({targets})")
            ii = imageinfo[0]
            url = str(ii["url"])
            w = int(ii["width"])
            h = int(ii["height"])
            for iso3 in targets:
                result[iso3] = (url, w, h, title)

    missing = set(iso_to_filename.keys()) - set(result.keys())
    if missing:
        raise RuntimeError(f"Commons解決失敗のISO3: {sorted(missing)}")
    return result


def is_numeric_dimension(val: str) -> bool:
    v = val.strip()
    return bool(v) and "%" not in v


def normalize_svg_root(svg_text: str, mw_w: int, mw_h: int) -> tuple[str, int, int]:
    """
    ルート <svg ...> 開始タグのみを非破壊で検査し、
    viewBox 未設定なら "0 0 {mw_w} {mw_h}" を補完し、width/height が欠落または % 指定なら補完する。
    """
    match = SVG_OPEN_TAG_RE.search(svg_text)
    if not match:
        raise ValueError("ルート <svg> タグが見つかりません")

    open_tag = match.group(0)
    insertions: list[str] = []

    if not ATTR_VIEWBOX_RE.search(open_tag):
        insertions.append(f'viewBox="0 0 {mw_w} {mw_h}"')

    w_match = ATTR_WIDTH_RE.search(open_tag)
    if not w_match:
        insertions.append(f'width="{mw_w}"')
    elif not is_numeric_dimension(w_match.group(2)):
        open_tag = (
            open_tag[: w_match.start(2)] + str(mw_w) + open_tag[w_match.end(2) :]
        )

    h_match = ATTR_HEIGHT_RE.search(open_tag)
    if not h_match:
        insertions.append(f'height="{mw_h}"')
    elif not is_numeric_dimension(h_match.group(2)):
        open_tag = (
            open_tag[: h_match.start(2)] + str(mw_h) + open_tag[h_match.end(2) :]
        )

    if insertions:
        attr_str = " " + " ".join(insertions)
        if open_tag.endswith("/>"):
            open_tag = open_tag[:-2] + attr_str + "/>"
        else:
            open_tag = open_tag[:-1] + attr_str + ">"

    if open_tag != match.group(0):
        svg_text = svg_text[: match.start()] + open_tag + svg_text[match.end() :]

    return svg_text, mw_w, mw_h


def download_svg_keepalive(
    conn_holder: list[http.client.HTTPSConnection],
    url: str,
) -> bytes:
    parsed = urllib.parse.urlparse(url)
    host = parsed.netloc
    path = parsed.path + (f"?{parsed.query}" if parsed.query else "")

    backoff = 1.0
    for attempt in range(6):
        try:
            conn = conn_holder[0]
            if conn.host != host:
                conn.close()
                conn = http.client.HTTPSConnection(host, timeout=20)
                conn_holder[0] = conn

            conn.request("GET", path, headers={"User-Agent": USER_AGENT})
            resp = conn.getresponse()
            body = resp.read()
            if resp.status == 200:
                return body
            if resp.status in (429, 500, 502, 503, 504):
                retry_after = resp.getheader("Retry-After")
                wait_sec = float(retry_after) if retry_after and retry_after.isdigit() else backoff
                time.sleep(min(wait_sec, 15.0))
                backoff *= 2
                continue
            raise RuntimeError(f"HTTP {resp.status} while fetching {url}")
        except (http.client.HTTPException, OSError, TimeoutError):
            try:
                conn_holder[0].close()
            except Exception:
                pass
            conn_holder[0] = http.client.HTTPSConnection(host, timeout=20)
            if attempt == 5:
                raise
            time.sleep(backoff)
            backoff *= 2

    raise RuntimeError(f"ダウンロードリトライ上限到達: {url}")


def compute_ratio_label(iso3: str, w: int, h: int) -> tuple[str, bool]:
    if iso3 in EXPLICIT_RATIO_MAP:
        return EXPLICIT_RATIO_MAP[iso3]
    g = math.gcd(h, w)
    rh = h // g
    rw = w // g
    if rh <= 60 and rw <= 60:
        return f"{rh}:{rw}", False
    return f"1:{w / h:.2f}", False


def write_meta_ts(meta_entries: dict[str, tuple[int, int, str, bool]]) -> None:
    lines: list[str] = [
        "/**",
        " * data_pipeline/scripts/build_country_flags.py により自動生成された国旗メタデータ。",
        " * w / h は Wikimedia Commons 公式SVGの実寸ピクセル比率（縦横比計算の基準）。",
        " * ratio は各国の国旗法に基づく縦:横の表記。",
        " */",
        "",
        "export interface CountryFlagMeta {",
        "  readonly w: number;",
        "  readonly h: number;",
        "  readonly ratio: string;",
        "  readonly nonRect?: boolean;",
        "}",
        "",
        "export const COUNTRY_FLAG_META: Record<string, CountryFlagMeta> = {",
    ]
    for iso3 in sorted(meta_entries.keys()):
        w, h, ratio, non_rect = meta_entries[iso3]
        if non_rect:
            lines.append(
                f"  {iso3}: {{ w: {w}, h: {h}, ratio: '{ratio}', nonRect: true }},"
            )
        else:
            lines.append(f"  {iso3}: {{ w: {w}, h: {h}, ratio: '{ratio}' }},")
    lines.append("};")
    lines.append("")
    META_TS_PATH.parent.mkdir(parents=True, exist_ok=True)
    META_TS_PATH.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="全239カ国・地域の公式SVG国旗を取得・正規化する")
    parser.add_argument("--force", action="store_true", help="既存SVGも強制的に再ダウンロードする")
    args = parser.parse_args()

    countries_data = json.loads(COUNTRIES_JSON.read_text(encoding="utf-8"))["countries"]
    valid_iso3s = set(countries_data.keys())
    expected_iso3s = sorted(valid_iso3s - EXCLUDED_ISO3)

    print(f"対象国・地域数: {len(expected_iso3s)} 件（除外: {sorted(EXCLUDED_ISO3)}）")
    iso_to_filename = fetch_wikidata_flag_map(valid_iso3s)
    missing_from_wikidata = sorted(set(expected_iso3s) - set(iso_to_filename.keys()))
    if missing_from_wikidata:
        raise RuntimeError(f"Wikidata/オーバーライド未定義: {missing_from_wikidata}")

    commons_info = fetch_commons_imageinfo(iso_to_filename)
    FLAGS_DIR.mkdir(parents=True, exist_ok=True)

    conn_holder = [http.client.HTTPSConnection("upload.wikimedia.org", timeout=20)]
    meta_entries: dict[str, tuple[int, int, str, bool]] = {}
    fetched_count = 0
    reused_count = 0
    external_ref_warnings: list[str] = []

    try:
        for iso3 in expected_iso3s:
            url, mw_w, mw_h, _title = commons_info[iso3]
            out_path = FLAGS_DIR / f"{iso3}.svg"

            svg_text: str | None = None
            if not args.force and out_path.exists() and out_path.stat().st_size > 0:
                try:
                    existing_bytes = out_path.read_bytes()
                    ET.fromstring(existing_bytes)
                    candidate = existing_bytes.decode("utf-8")
                    if SVG_OPEN_TAG_RE.search(candidate) and ATTR_VIEWBOX_RE.search(
                        SVG_OPEN_TAG_RE.search(candidate).group(0)  # type: ignore[union-attr]
                    ):
                        svg_text = candidate
                        reused_count += 1
                except Exception:
                    svg_text = None

            if svg_text is None:
                raw_bytes = download_svg_keepalive(conn_holder, url)
                raw_text = raw_bytes.decode("utf-8")
                svg_text, mw_w, mw_h = normalize_svg_root(raw_text, mw_w, mw_h)
                normalized_bytes = svg_text.encode("utf-8")
                ET.fromstring(normalized_bytes)
                out_path.write_bytes(normalized_bytes)
                fetched_count += 1
                time.sleep(0.12)
            else:
                svg_text, mw_w, mw_h = normalize_svg_root(svg_text, mw_w, mw_h)

            if EXTERNAL_REF_RE.search(svg_text):
                external_ref_warnings.append(iso3)

            ratio_label, is_non_rect = compute_ratio_label(iso3, mw_w, mw_h)
            meta_entries[iso3] = (mw_w, mw_h, ratio_label, is_non_rect)
    finally:
        try:
            conn_holder[0].close()
        except Exception:
            pass

    write_meta_ts(meta_entries)

    print(
        f"完了: 計 {len(meta_entries)} 件 (新規取得/更新: {fetched_count}, 既存再利用: {reused_count})"
    )
    print(f"メタデータ生成: {META_TS_PATH}")
    if external_ref_warnings:
        print(f"警告: 外部http画像参照を含むSVG: {external_ref_warnings}")


if __name__ == "__main__":
    main()
