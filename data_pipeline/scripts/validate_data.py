"""
app/public/data/ 配下の完成版データセット全体（countries_v1.json, past_exams_v1.json,
geo_countries_v1.geojson, geo_layers_v1.geojson, clips/*.png）の厳密な整合性検証スクリプト。
"""

import json
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "app" / "public" / "data"


def main() -> None:
    errors: list[str] = []

    countries_json = json.loads((DATA_DIR / "countries_v1.json").read_text(encoding="utf-8"))
    past_exams_json = json.loads((DATA_DIR / "past_exams_v1.json").read_text(encoding="utf-8"))
    geo_countries = json.loads((DATA_DIR / "geo_countries_v1.geojson").read_text(encoding="utf-8"))
    geo_layers = json.loads((DATA_DIR / "geo_layers_v1.geojson").read_text(encoding="utf-8"))
    plate_boundaries = json.loads(
        (DATA_DIR / "plate_boundaries_v1.geojson").read_text(encoding="utf-8")
    )

    geo_iso3_set = set()
    required_thematic = (
        "koppenGroup",
        "koppenMain",
        "annualPrecipMm",
        "agricultureMain",
        "meanElevationM",
        "religionMain",
        "languageFamilyMain",
    )
    for f in geo_countries.get("features", []):
        props = f.get("properties", {})
        g_iso = props.get("iso3")
        if not g_iso:
            errors.append("GeoJSONにiso3欠落フィーチャがあります")
            continue
        geo_iso3_set.add(g_iso)
        for tk in required_thematic:
            if tk not in props or props[tk] is None or props[tk] == "":
                errors.append(f"GeoJSON {g_iso}: 主題図属性 {tk} が未設定です")
        if props.get("koppenGroup") not in ("A", "B", "C", "D", "E"):
            errors.append(f"GeoJSON {g_iso}: 不正な koppenGroup={props.get('koppenGroup')}")

    countries = countries_json.get("countries", {})
    if len(countries) < len(geo_iso3_set):
        errors.append(
            f"全GeoJSON国数({len(geo_iso3_set)})に対して収録国数({len(countries)})が不足しています"
        )

    koppen_13 = {"Af", "Am", "Aw", "BW", "BS", "Cs", "Cw", "Cfa", "Cfb", "Df", "Dw", "ET", "EF"}
    for req_iso, min_pop in (("JPN", 100_000_000), ("IND", 1_000_000_000), ("USA", 300_000_000)):
        pop_v = (countries.get(req_iso, {}).get("stats") or {}).get("population", 0)
        if pop_v < min_pop:
            errors.append(f"{req_iso}: population={pop_v} が想定下限({min_pop})未満です")

    detailed_count = 0
    basic_count = 0
    total_cities = 0
    for iso3, c in countries.items():
        if iso3 != c.get("iso3"):
            errors.append(f"ISO3キー不一致: {iso3} != {c.get('iso3')}")
        if iso3 not in geo_iso3_set:
            errors.append(f"国境GeoJSONに {iso3} ({c.get('nameJa')}) が見つかりません")
        rank = c.get("examSummary", {}).get("rank")
        if rank not in ("S", "A", "B", "C"):
            errors.append(f"{iso3}: 不正なランク {rank}")

        is_basic = bool(c.get("isBasicEntry"))
        if is_basic:
            basic_count += 1
        else:
            detailed_count += 1

        cities = c.get("climate", {}).get("cities", [])
        if not is_basic and not cities:
            errors.append(f"{iso3}: 詳細収録国に気候都市がありません")
        for city in cities:
            total_cities += 1
            if len(city.get("monthlyTempC", [])) != 12:
                errors.append(f"{iso3}/{city.get('cityId')}: monthlyTempC が12要素ではありません")
            precips = city.get("monthlyPrecipMm", [])
            if len(precips) != 12 or any(p < 0 for p in precips):
                errors.append(f"{iso3}/{city.get('cityId')}: monthlyPrecipMm が不正です")
            if city.get("koppenCode") not in koppen_13:
                errors.append(f"{iso3}/{city.get('cityId')}: 非13区分 koppenCode={city.get('koppenCode')}")

        for kc in c.get("climate", {}).get("koppenCodes", []):
            if kc not in koppen_13:
                errors.append(f"{iso3}: climate.koppenCodes に非13区分 {kc}")

        qo = c.get("quickOverview") or {}
        if not qo.get("headline") or not qo.get("summary") or len(qo.get("keyPoints", [])) < 2:
            errors.append(f"{iso3}: quickOverview が不完全です")
        if not is_basic:
            dl = c.get("dailyLife") or {}
            if not dl.get("summary") or not dl.get("food") or not dl.get("housing"):
                errors.append(f"{iso3}: dailyLife テキストが不完全です")
            photos = dl.get("photos") or []
            if len(photos) < 1 or any(not str(ph.get("url", "")).startswith("https://") for ph in photos):
                errors.append(f"{iso3}: dailyLife.photos が不正または不足しています")
        th = c.get("thematic") or {}
        if th.get("koppenGroup") not in ("A", "B", "C", "D", "E"):
            errors.append(f"{iso3}: thematic.koppenGroup が不正です")
        if th.get("koppenMain") not in koppen_13:
            errors.append(f"{iso3}: thematic.koppenMain={th.get('koppenMain')} が13区分外です")

        for rel in c.get("relations", []):
            if not rel.get("partnerIso3") or not rel.get("summary") or rel.get("category") not in ("trade", "migration", "history", "tourism"):
                errors.append(f"{iso3}: 不正な relation {rel}")
        for hv in c.get("highlightVisuals", []):
            if hv.get("kind") not in ("donut", "line", "bar", "table") or not hv.get("title"):
                errors.append(f"{iso3}: 不正な highlightVisual {hv.get('id')}")

        st = c.get("stats") or {}
        if st.get("population") is None or st.get("areaKm2") is None or st.get("gdpBillionUsd") is None:
            errors.append(f"{iso3}: stats（人口・面積・GDP）が欠落しています")
        sec = st.get("sectorShare") or {}
        sec_sum = (sec.get("primaryPct", 0) + sec.get("secondaryPct", 0) + sec.get("tertiaryPct", 0))
        if abs(sec_sum - 100.0) > 1.0:
            errors.append(f"{iso3}: sectorShare 合計が100%ではありません ({sec_sum})")
        if len(st.get("agePyramid", [])) != 9:
            errors.append(f"{iso3}: agePyramid が9階級ではありません")
        if not is_basic:
            if len(c.get("topCities", [])) < 1:
                errors.append(f"{iso3}: topCities が未登録です")
            if not c.get("highlightVisuals"):
                errors.append(f"{iso3}: highlightVisuals が未登録です")
            if not c.get("specialRegions"):
                errors.append(f"{iso3}: specialRegions が未登録です")

    raw_past_exams_dir = ROOT_DIR / "data_pipeline" / "raw" / "past_exams"
    raw_exam_files = list(raw_past_exams_dir.glob("*_v1.json"))
    expected_q_count = sum(
        len(json.loads(ep.read_text(encoding="utf-8")).get("questions", []))
        for ep in raw_exam_files
    )

    questions = past_exams_json.get("questions", [])
    if len(questions) != expected_q_count or len(questions) < 700:
        errors.append(
            f"過去問設問数が期待値({expected_q_count})または最低700問と一致しません: {len(questions)}"
        )
    if len(countries_json.get("examCoverage", [])) < 22:
        errors.append(f"収録試験回数が22回未満です: {len(countries_json.get('examCoverage', []))}")

    seen_qids = set()
    for q in questions:
        qid = q.get("questionId")
        if qid in seen_qids:
            errors.append(f"重複 questionId: {qid}")
        seen_qids.add(qid)

        choices = q.get("choicesCount", 0)
        ans = q.get("correctAnswer", 0)
        if not (1 <= ans <= choices):
            errors.append(f"{qid}: 正解番号 {ans} が選択肢数 {choices} の範囲外です")

        clip_rel = q.get("clipImagePath")
        if not clip_rel:
            errors.append(f"{qid}: clipImagePath が未設定です")
        else:
            clip_abs = ROOT_DIR / "app" / "public" / clip_rel.lstrip("/")
            if not clip_abs.exists() or clip_abs.stat().st_size == 0:
                errors.append(f"{qid}: 画像ファイルが存在しません ({clip_abs})")

    layer_feats = geo_layers.get("features", [])
    if len(layer_feats) < 40:
        errors.append(f"地形レイヤー数が少なすぎます: {len(layer_feats)}")
    plate_feats = plate_boundaries.get("features", [])
    if len(plate_feats) < 150:
        errors.append(f"プレート境界フィーチャ数が不足しています: {len(plate_feats)}")
    for pf in plate_feats:
        if pf.get("properties", {}).get("boundaryType") not in ("convergent", "divergent", "transform"):
            errors.append(f"不正なプレート boundaryType: {pf.get('properties', {}).get('id')}")

    # 追加主題図PNG・グリッド・首都・火山・気象現象・地名ガゼッティア検証
    for png_name in (
        "thematic_elevation_v1.png",
        "thematic_precipitation_v1.png",
        "thematic_koppen_v1.png",
        "thematic_soil_v1.png",
        "thematic_agriculture_v1.png",
        "thematic_religion_v1.png",
        "thematic_language_v1.png",
    ):
        pp = DATA_DIR / png_name
        if not pp.exists() or pp.stat().st_size < 20_000:
            errors.append(f"主題図画像が不正または不足: {png_name}")

    grid_json = json.loads((DATA_DIR / "thematic_grid_v1.json").read_text(encoding="utf-8"))
    if grid_json.get("width") != 360 or grid_json.get("height") != 180 or not grid_json.get("soil"):
        errors.append("thematic_grid_v1.json のサイズまたは soil グリッドが不正です")

    capitals_json = json.loads((DATA_DIR / "capitals_v1.geojson").read_text(encoding="utf-8"))
    volcanoes_json = json.loads((DATA_DIR / "volcanoes_v1.geojson").read_text(encoding="utf-8"))
    phenom_json = json.loads((DATA_DIR / "climate_phenomena_v1.geojson").read_text(encoding="utf-8"))
    places_json = json.loads((DATA_DIR / "places_v1.json").read_text(encoding="utf-8"))

    if len(capitals_json.get("features", [])) < 100:
        errors.append("capitals_v1.geojson の首都数が不足しています")
    if len(volcanoes_json.get("features", [])) < 20:
        errors.append("volcanoes_v1.geojson の火山数が不足しています")
    if len(phenom_json.get("features", [])) < 50:
        errors.append("climate_phenomena_v1.geojson の現象数が不足しています")
    if len(places_json.get("places", [])) < 300:
        errors.append("places_v1.json の登録地名数が不足しています")

    bad_photo_re = re.compile(
        r"(?:^|[_\-/])(map|locator|chart|relief)(?:[_\-.]|$)|topographic|topo_map|watershed|gyres|\.png|\.svg|landsat|modis"
    )
    for feat in layer_feats:
        purl = str(feat.get("properties", {}).get("photoUrl") or "").lower().split("?")[0]
        if purl and bad_photo_re.search(purl):
            errors.append(f"geo_layers {feat['properties'].get('id')}: 地図・非写真URLが混入 ({purl})")
    for pl in places_json.get("places", []):
        purl = str(pl.get("photoUrl") or "").lower().split("?")[0]
        if purl and bad_photo_re.search(purl):
            errors.append(f"places {pl.get('id')}: 地図・非写真URLが混入 ({purl})")

    subcode_re = re.compile(
        r"(?<![A-Za-z])(BWh|BWk|BSh|BSk|Csa|Csb|Csc|Cwa|Cwb|Cwc|Cfc|Dfa|Dfb|Dfc|Dfd|Dwa|Dwb|Dwc|Dwd|Dsa|Dsb|Dsc|Dsd)(?![A-Za-z])"
    )
    hype_re = re.compile(
        r"(受験必勝|必勝|完全攻略|超鉄板|鉄板|爆伸び|大化け|最強|超頻出|絶対ルール|決定打)"
    )
    for fname in (
        "countries_v1.json",
        "places_v1.json",
        "geo_countries_v1.geojson",
        "time_series_sliders_v1.json",
        "photo_encyclopedia_v1.json",
        "mock_questions_v1.json",
    ):
        fpath = DATA_DIR / fname
        if not fpath.exists():
            continue
        raw_text = fpath.read_text(encoding="utf-8")
        hits = subcode_re.findall(raw_text)
        if hits:
            errors.append(f"{fname}: 13区分以外のケッペンコードが残存しています: {sorted(set(hits))}")
        hype_hits = hype_re.findall(raw_text)
        if hype_hits:
            errors.append(f"{fname}: 誇大・不適切表現が残存しています: {sorted(set(hype_hits))}")

    # 学習図鑑・統計データブックの検証
    for guide_name in (
        "world_rankings_v1.json",
        "systematic_geography_v1.json",
        "japan_geography_v1.json",
        "time_series_sliders_v1.json",
        "photo_encyclopedia_v1.json",
        "mock_questions_v1.json",
    ):
        gp = DATA_DIR / guide_name
        if not gp.exists() or gp.stat().st_size < 5_000:
            errors.append(f"学習データファイルが不足または空です: {guide_name}")
    wr = json.loads((DATA_DIR / "world_rankings_v1.json").read_text(encoding="utf-8"))
    sg = json.loads((DATA_DIR / "systematic_geography_v1.json").read_text(encoding="utf-8"))
    jg = json.loads((DATA_DIR / "japan_geography_v1.json").read_text(encoding="utf-8"))
    subnational_count = sum(1 for c in countries.values() if c.get("subnational"))
    cheat_sheet_count = sum(
        1 for c in countries.values() if not c.get("isBasicEntry") and c.get("examCheatSheet")
    )
    if detailed_count < 130 or total_cities < 158:
        errors.append(f"詳細収録国数({detailed_count}<130)または気候都市数({total_cities}<158)が不足しています")
    if subnational_count < 20:
        errors.append(f"国内地域区分データ保有国数({subnational_count}<20)が不足しています")
    if cheat_sheet_count < 130:
        errors.append(f"国別要点カード保有国数({cheat_sheet_count}<130)が不足しています")
    for guard_iso, max_cnt in (("MAC", 5), ("MDV", 5)):
        cnt = countries.get(guard_iso, {}).get("examSummary", {}).get("appearanceCount", 0)
        if cnt > max_cnt:
            errors.append(f"過去問誤爆回帰エラー: {guard_iso} appearanceCount={cnt} > {max_cnt}")
    if len(wr.get("items", [])) < 130 or len(wr.get("scatters", [])) < 9 or len(wr.get("comparisonCharts", [])) < 24 or len(wr.get("flowMaps", [])) < 10:
        errors.append("world_rankings_v1.json の品目(130以上)・散布図(9以上)・比較グラフ(24以上)またはフロー地図数(10以上)が不足しています")
    if len(sg.get("categories", [])) < 7 or len(sg.get("topics", [])) < 45:
        errors.append("systematic_geography_v1.json のカテゴリ数(7以上)またはトピック数(45以上)が不足しています")
    for tp in sg.get("topics", []):
        for req_k in ("title", "summary", "keyPoints", "examTraps", "tags"):
            if not tp.get(req_k):
                errors.append(f"systematic {tp.get('id')}: 必須項目 {req_k} が空または欠落しています")
    dom = jg.get("domesticStats") or {}
    if len(jg.get("regions", [])) < 9 or len(jg.get("mapSkills", [])) < 7 or len(dom.get("charts", [])) < 10 or len(dom.get("prefRankings", [])) < 26:
        errors.append("japan_geography_v1.json の地方・地形図スキル・国内統計データ(グラフ10以上・県ランキング26以上)が不足しています")
    for sk in jg.get("mapSkills", []):
        if not sk.get("checkPoints"):
            errors.append(f"japan mapSkill {sk.get('id')}: checkPoints が空または欠落しています")

    # 造山帯テーマレイヤーの検証
    orogenic_png = DATA_DIR / "thematic_orogenic_v1.png"
    if not orogenic_png.exists() or orogenic_png.stat().st_size < 10_000:
        errors.append("thematic_orogenic_v1.png が存在しないか小さすぎます")
    thematic_reg_path = DATA_DIR / "thematic_regions_v1.geojson"
    thematic_grid_path = DATA_DIR / "thematic_grid_v1.json"
    orogenic_zones = 0
    if thematic_reg_path.exists():
        reg_feats = json.loads(thematic_reg_path.read_text(encoding="utf-8")).get("features", [])
        orogenic_zones = sum(1 for f in reg_feats if f.get("properties", {}).get("mode") == "orogenic")
        if orogenic_zones < 30:
            errors.append(f"thematic_regions_v1.geojson の orogenic 領域数が不足しています ({orogenic_zones}<30)")
    else:
        errors.append("thematic_regions_v1.geojson が存在しません")
    if thematic_grid_path.exists():
        tgrid = json.loads(thematic_grid_path.read_text(encoding="utf-8"))
        if not tgrid.get("orogenic"):
            errors.append("thematic_grid_v1.json に 'orogenic' グリッドが含まれていません")
    else:
        errors.append("thematic_grid_v1.json が存在しません")

    # 時代変化スライダーの検証
    time_sliders = []
    ts_path = DATA_DIR / "time_series_sliders_v1.json"
    if ts_path.exists():
        ts_data = json.loads(ts_path.read_text(encoding="utf-8"))
        time_sliders = ts_data.get("sliders", [])
        if len(time_sliders) < 24:
            errors.append(f"time_series_sliders_v1.json のテーマ数が不足しています ({len(time_sliders)}<24)")
        for sl in time_sliders:
            if len(sl.get("frames", [])) < 4 or not sl.get("shiftSummary"):
                errors.append(f"time_slider {sl.get('id')}: frames(4以上) または shiftSummary が不足しています")

    # 写真・景観推論図鑑の検証
    photo_entries = []
    pe_path = DATA_DIR / "photo_encyclopedia_v1.json"
    if pe_path.exists():
        pe_data = json.loads(pe_path.read_text(encoding="utf-8"))
        photo_entries = pe_data.get("entries", [])
        if len(photo_entries) < 40:
            errors.append(f"photo_encyclopedia_v1.json の収録数が不足しています ({len(photo_entries)}<40)")
        for pe in photo_entries:
            purl = str(pe.get("photoUrl") or "")
            if not purl.startswith("http") or not pe.get("visualClues") or not pe.get("relatedIso3s"):
                errors.append(f"photo_encyclopedia {pe.get('id')}: photoUrl / visualClues / relatedIso3s が不備です")

    # 共テ風演習問題の検証
    mock_questions = []
    mq_path = DATA_DIR / "mock_questions_v1.json"
    if mq_path.exists():
        mq_data = json.loads(mq_path.read_text(encoding="utf-8"))
        mock_questions = mq_data.get("questions", [])
        if len(mock_questions) < 42:
            errors.append(f"mock_questions_v1.json の問題数が不足しています ({len(mock_questions)}<42)")
        idx_set = set()
        for mq in mock_questions:
            choices = mq.get("choices", [])
            cidx = mq.get("correctIndex", -1)
            idx_set.add(cidx)
            if len(choices) < 4 or not (0 <= cidx < len(choices)) or not mq.get("explanation") or not mq.get("keyTakeaway"):
                errors.append(f"mock_question {mq.get('id')}: 選択肢数・correctIndex・解説・要点に不備があります")
        if not {0, 1, 2, 3}.issubset(idx_set):
            errors.append(f"mock_questions_v1.json の正解インデックスが分散していません: {sorted(idx_set)}")

    # 国旗SVG（KAS を除く全239カ国・地域）の検証
    flags_dir = DATA_DIR / "flags"
    flag_ok_count = 0
    expected_flag_isos = sorted(set(countries.keys()) - {"KAS"})
    svg_tag_re = re.compile(r"<svg\b[^>]*>", re.IGNORECASE | re.DOTALL)
    for f_iso in expected_flag_isos:
        f_path = flags_dir / f"{f_iso}.svg"
        if not f_path.exists() or f_path.stat().st_size == 0:
            errors.append(f"国旗SVG欠落または空ファイル: {f_path.name}")
            continue
        txt = f_path.read_text(encoding="utf-8", errors="ignore")
        m_svg = svg_tag_re.search(txt)
        if not m_svg or "viewBox=" not in m_svg.group(0):
            errors.append(f"国旗SVGに viewBox 属性がありません: {f_path.name}")
            continue
        flag_ok_count += 1

    # 海底水深・人口密度メッシュ・発電/農業/観光プロフィール・日本図形表現図・米国50州・台風45年データ検証
    pop_png = DATA_DIR / "thematic_population_density_v1.png"
    if not pop_png.exists() or pop_png.stat().st_size < 20_000:
        errors.append("thematic_population_density_v1.png が存在しないか小さすぎます")
    sea_depth_cells = 0
    if thematic_grid_path.exists():
        tgrid2 = json.loads(thematic_grid_path.read_text(encoding="utf-8"))
        if not tgrid2.get("popDensity") or len(tgrid2["popDensity"]) != 180:
            errors.append("thematic_grid_v1.json に popDensity (180行) が含まれていません")
        sea_depth_cells = sum(
            1
            for r_idx, row_e in enumerate(tgrid2.get("elev", []))
            for c_idx, v in enumerate(row_e)
            if tgrid2.get("koppen", [[]])[r_idx][c_idx] == "" and v < 0 and v > -9999
        )
        if sea_depth_cells < 20_000:
            errors.append(f"thematic_grid_v1.json の海域水深セル数が不足しています ({sea_depth_cells}<20000)")

    power_cnt = sum(1 for c in countries.values() if c.get("powerProfile"))
    ag_cnt = sum(1 for c in countries.values() if c.get("agricultureProfile"))
    tour_cnt = sum(1 for c in countries.values() if c.get("tourismProfile"))
    if power_cnt < 200 or ag_cnt < 200 or tour_cnt < 190:
        errors.append(f"国別詳細プロフィールが不足しています (power={power_cnt}, ag={ag_cnt}, tour={tour_cnt})")

    jp_map_path = DATA_DIR / "japan_pref_map_v1.json"
    jp_pref_ind_cnt = 0
    if jp_map_path.exists():
        jpm = json.loads(jp_map_path.read_text(encoding="utf-8"))
        jp_pref_ind_cnt = len(jpm.get("indicators", []))
        if len(jpm.get("prefectures", [])) != 47 or jp_pref_ind_cnt < 25:
            errors.append("japan_pref_map_v1.json の47都道府県または指標数(25以上)が不足しています")
    else:
        errors.append("japan_pref_map_v1.json が存在しません")

    us_states_path = DATA_DIR / "us_states_v1.json"
    us_states_cnt = 0
    if us_states_path.exists():
        uss = json.loads(us_states_path.read_text(encoding="utf-8"))
        us_states_cnt = len(uss.get("states", []))
        if us_states_cnt != 51:
            errors.append(f"us_states_v1.json の州数が51ではありません ({us_states_cnt})")
    else:
        errors.append("us_states_v1.json が存在しません")

    cyc_path = DATA_DIR / "cyclone_tracks_v1.json"
    cyc_cnt = 0
    if cyc_path.exists():
        cyc = json.loads(cyc_path.read_text(encoding="utf-8"))
        cyc_cnt = len(cyc.get("tracks", []))
        if cyc_cnt < 3000:
            errors.append(f"cyclone_tracks_v1.json のトラック数が不足しています ({cyc_cnt}<3000)")
    else:
        errors.append("cyclone_tracks_v1.json が存在しません")

    phenom_fc = json.loads((DATA_DIR / "climate_phenomena_v1.geojson").read_text(encoding="utf-8"))
    local_wind_cnt = sum(
        1 for f in phenom_fc.get("features", []) if f.get("properties", {}).get("phenomGroup") == "local_wind"
    )
    if local_wind_cnt < 8:
        errors.append(f"climate_phenomena_v1.geojson の局地風(local_wind)数が不足しています ({local_wind_cnt}<8)")

    # 旧宗主国属性・16品目資源産地GeoJSON・国際機関JSONの検証
    valid_colonial_masters = {
        "イギリス", "フランス", "スペイン", "ポルトガル", "オランダ", "ベルギー",
        "ドイツ", "イタリア", "ロシア・ソ連圏", "アメリカ・日本・他", "宗主国（本国）", "独立維持・非植民地",
    }
    for f in geo_countries.get("features", []):
        props = f.get("properties", {})
        g_iso = props.get("iso3")
        cm = props.get("colonialMaster")
        cn = props.get("colonialNote")
        if cm not in valid_colonial_masters:
            errors.append(f"geo_countries {g_iso}: 不正な colonialMaster={cm}")
        if not cn or not str(cn).strip():
            errors.append(f"geo_countries {g_iso}: colonialNote が空です")
    for iso3, c in countries.items():
        th = c.get("thematic") or {}
        if th.get("colonialMaster") not in valid_colonial_masters or not th.get("colonialNote"):
            errors.append(f"countries_v1 {iso3}: thematic.colonialMaster / colonialNote が不備です")

    expected_res_types = {
        "oil", "natural_gas", "coal", "uranium",
        "iron", "copper", "bauxite", "tin", "zinc", "lead",
        "lithium", "cobalt", "nickel", "rare_earth", "graphite", "tungsten", "titanium",
        "manganese", "chromium", "molybdenum", "phosphate", "potash",
        "gold", "diamond", "silver", "platinum",
    }
    valid_res_cats = {"energy", "base_metal", "rare_metal", "alloy_fertilizer", "precious"}
    res_path = DATA_DIR / "resources_v1.geojson"
    res_feats = []
    if res_path.exists():
        res_doc = json.loads(res_path.read_text(encoding="utf-8"))
        res_feats = res_doc.get("features", [])
        if len(res_feats) < 350:
            errors.append(f"resources_v1.geojson の産地数が不足しています ({len(res_feats)}<350)")
        seen_res_types = set()
        seen_res_ids = set()
        for rf in res_feats:
            rp = rf.get("properties", {})
            coords = (rf.get("geometry") or {}).get("coordinates") or []
            rid = rp.get("id")
            rt = rp.get("resourceType")
            rc = rp.get("resourceCategory")
            if rid in seen_res_ids:
                errors.append(f"resources_v1 重複ID={rid}")
            seen_res_ids.add(rid)
            seen_res_types.add(rt)
            if rt not in expected_res_types:
                errors.append(f"resources_v1 {rid}: 未知の resourceType={rt}")
            if rc not in valid_res_cats:
                errors.append(f"resources_v1 {rid}: 不正な resourceCategory={rc}")
            if rp.get("countryIso3") not in countries:
                errors.append(f"resources_v1 {rid}: 不正な countryIso3={rp.get('countryIso3')}")
            if len(coords) != 2 or not (-180 <= coords[0] <= 180 and -90 <= coords[1] <= 90):
                errors.append(f"resources_v1 {rid}: 座標が範囲外です {coords}")
        if seen_res_types != expected_res_types:
            errors.append(f"resources_v1.geojson の欠落品目: {sorted(expected_res_types - seen_res_types)}")
    else:
        errors.append("resources_v1.geojson が存在しません")

    orgs_path = DATA_DIR / "intl_orgs_v1.json"
    orgs_list = []
    if orgs_path.exists():
        orgs_doc = json.loads(orgs_path.read_text(encoding="utf-8"))
        orgs_list = orgs_doc.get("orgs", [])
        if len(orgs_list) != 9:
            errors.append(f"intl_orgs_v1.json の組織数が9ではありません ({len(orgs_list)})")
        for org in orgs_list:
            tier_ids = {t.get("id") for t in org.get("tiers", [])}
            for m_iso, m_info in (org.get("members") or {}).items():
                if m_iso not in countries:
                    errors.append(f"intl_orgs {org.get('id')}: 不明な国コード {m_iso}")
                if m_info.get("tier") not in tier_ids:
                    errors.append(f"intl_orgs {org.get('id')}/{m_iso}: 不正な tier={m_info.get('tier')}")
    else:
        errors.append("intl_orgs_v1.json が存在しません")

    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print(
        f"VALIDATION PASSED! countries={len(countries)} (detailed={detailed_count}, basic={basic_count}, "
        f"subnational={subnational_count}, cheatSheet={cheat_sheet_count}, power={power_cnt}, ag={ag_cnt}, tour={tour_cnt}), "
        f"cities={total_cities}, questions={len(questions)}, geo_countries={len(geo_iso3_set)}, "
        f"geo_layers={len(layer_feats)}, plate_boundaries={len(plate_feats)}, "
        f"capitals={len(capitals_json['features'])}, volcanoes={len(volcanoes_json['features'])}, "
        f"places={len(places_json['places'])}, orogenic_zones={orogenic_zones}, "
        f"time_sliders={len(time_sliders)}, photo_entries={len(photo_entries)}, mock_questions={len(mock_questions)}, "
        f"flags={flag_ok_count}, sea_depth_cells={sea_depth_cells}, jp_pref_ind={jp_pref_ind_cnt}, "
        f"us_states={us_states_cnt}, cyclone_tracks={cyc_cnt}, local_winds={local_wind_cnt}, "
        f"resources={len(res_feats)}, intl_orgs={len(orgs_list)}"
    )


if __name__ == "__main__":
    main()
