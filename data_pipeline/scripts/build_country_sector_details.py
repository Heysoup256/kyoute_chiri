"""
観光・発電・農業の国別詳細プロフィール（powerProfile / agricultureProfile / tourismProfile）を
実測オープンデータ（OWID Energy / FAO・OWID Agriculture / UNWTO・OWID Tourism）および
world_rankings_v1.json から統合構築し、app/public/data/countries_v1.json に追加する。
"""

from __future__ import annotations

import csv
import io
import json
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT_DIR / "data_pipeline" / "raw"
DATA_DIR = ROOT_DIR / "app" / "public" / "data"
CACHE_DIR = Path(
    r"C:\Users\souosu\.gemini\antigravity\brain\6ae25a4e-afe3-408a-9994-ff75540ec085\scratch\worldclim_cache"
)

COUNTRIES_PATH = DATA_DIR / "countries_v1.json"
POWER_MIX_PATH = RAW_DIR / "country_power_mix_v1.json"
RANKINGS_PATH = DATA_DIR / "world_rankings_v1.json"
OWID_ENERGY_CACHE = CACHE_DIR / "owid-energy-data.csv"

OWID_URLS = {
    "owid_energy": ("owid-energy-data.csv", "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv"),
    "ag_land": ("owid-ag-land.csv", "https://ourworldindata.org/grapher/share-of-land-area-used-for-agriculture.csv"),
    "arable_pc": ("owid-arable-pc.csv", "https://ourworldindata.org/grapher/arable-land-use-per-person.csv"),
    "tourism": ("owid-tourism-arrivals.csv", "https://ourworldindata.org/grapher/international-tourist-arrivals.csv"),
}

# 代表国の観光資源・世界遺産・インバウンド背景
CURATED_TOURISM: dict[str, tuple[list[str], str]] = {
    "FRA": (["エッフェル塔・ルーヴル美術館", "モン・サン＝ミシェル", "コート・ダジュール・プロヴァンス"], "世界最多級の国際観光客数。EU圏内からの陸路越境旅行に加え、都市文化・ワイン街道・アルプス・地中海リゾートが多様に集積。"),
    "ESP": (["サグラダ・ファミリア（バルセロナ）", "アルハンブラ宮殿（グラナダ）", "コスタ・デル・ソル地中海沿岸"], "夏季少雨で日照に恵まれた地中海性気候(Cs)のビーチリゾートを目当てに、北西欧（英・独など）からバカンス客が集中。"),
    "USA": (["ニューヨーク・タイムズスクエア", "グランドキャニオン・イエローストーン国立公園", "フロリダ＆カリフォルニアのテーマパーク群"], "観光収入では世界1位。国立公園の大自然とエンターテインメント都市・MICE需要の双方を取り込む。"),
    "ITA": (["ローマ歴史地区（コロッセオ）", "ヴェネツィアとその潟", "フィレンツェ・トスカーナ丘陵"], "世界遺産登録数が世界最多級。古代ローマ・ルネサンス遺産と地中海性気候・食文化（スローフード）が観光資源の中核。"),
    "TUR": (["イスタンブール歴史地域（アヤソフィア）", "カッパドキア（凝灰岩の奇岩群）", "アンタルヤ地中海リゾート"], "ヨーロッパと西アジアの十字路に位置し、ビザンツ・オスマン遺産と石灰華段丘（パムッカレ）・地中海リゾートで近年急成長。"),
    "MEX": (["カンクン（カリブ海リゾート）", "チチェン＝イッツァ（マヤ遺跡）", "テオティワカン・メキシコシティ"], "米国からの近接性（国境・短時間航空便）に支えられたラテンアメリカ最大の観光大国。カリブ海海岸と先住民文明遺跡を併有。"),
    "GBR": (["ロンドン（大英博物館・ウェストミンスター）", "エディンバラ・コッツウォルズ", "ストーンヘンジ"], "英語圏・ハブ空港（ヒースロー）の国際結節性を背景に欧州・北米・アジアから都市文化・歴史遺産目当ての来訪が多い。"),
    "DEU": (["ノイシュヴァンシュタイン城", "ベルリン・ケルン大聖堂", "ロマンチック街道・ミュンヘン"], "欧州中央の交通十字路にあり、ビジネス渡航・見本市（メッセ）需要と中世都市群・アルプス景観が結合。"),
    "GRC": (["パルテノン神殿（アクロポリス）", "サントリーニ島・エーゲ海諸島", "メテオラの修道院群"], "夏季の紺碧のエーゲ海（Cs気候）と古代ギリシア文明遺産が柱。近年はクルーズ観光とオーバーツーリズム対策が課題。"),
    "JPN": (["京都・奈良の古都文化財", "富士山・アルペンルート", "北海道（ニセコ等）・沖縄の自然観光"], "円安効果やアジア諸国の所得向上を背景に訪日客が急増。四季の自然・食文化・伝統建築が魅力で、特定観光地への集中分散が課題。"),
    "CHN": (["万里の長城・故宮博物院", "秦始皇兵馬俑（西安）", "桂林のカルスト（タワーカルスト）・九寨溝"], "広大な国土に歴史帝国遺産と大規模カルスト地形・高山景観を併せ持つ。国内観光市場も世界最大級。"),
    "THA": (["バンコク王宮・ワット・ポー", "アユタヤ遺跡・チェンマイ", "プーケット・サムイ島リゾート"], "東南アジア最大の観光ハブ。仏教寺院・屋台食文化と熱帯ビーチ、欧米・東アジアからの長期滞在需要に支えられる。"),
    "AUT": (["ウィーン歴史地区（シェーンブルン宮殿）", "ザルツブルク・音楽文化", "チロル・アルプススキー場"], "人口比・国土比での観光客受入密度が欧州屈指。夏は音楽祭・都市文化、冬はアルプス冬季スポーツで通年集客。"),
    "CHE": (["ユングフラウ・マッターホルン（氷河地形）", "ジュネーブ・チューリッヒ", "レーティッシュ鉄道山岳景観"], "氷河が刻んだU字谷・ホルン地形と山岳鉄道網を活かしたエコツーリズムと高付加価値リゾートが確立。"),
    "NLD": (["アムステルダム運河地区", "キンデルダイクの風車群", "チューリップ畑（キューケンホフ）"], "低地干拓（ポルダー）や運河網・歴史的絵画美術館が都心に高密度集積し、欧州域内からの短期滞在が極めて多い。"),
    "PRT": (["リスボン歴史地区・シントラ", "ポルト（ポートワイン産地）", "アルガルヴェ大西洋岸リゾート"], "大航海時代の遺産と大西洋岸リゾートが柱。西欧圏内で物価が比較的抑えられており長期滞在・ノマド需要も増加。"),
    "POL": (["クラクフ歴史地区・ヴィエリチカ岩塩坑", "アウシュヴィッツ＝ビルケナウ", "ワルシャワ歴史地区"], "中欧の歴史都市群とシェンゲン圏内の陸路アクセス改善により、欧州域内観光客が増加。"),
    "SAU": (["マッカ・マディーナ（イスラム二大聖地巡礼）", "アル・ウラー（マダイン・サーレハ遺跡）", "紅海沿岸リゾート開発"], "全世界のムスリムが目指すハッジ（大巡礼）・ウムラ巡礼を軸に、脱石油計画（ビジョン2030）で非宗教観光も強化。"),
    "ARE": (["ドバイ（ブルジュ・ハリファ・人工島）", "アブダビ（シェイク・ザイード・グランドモスク）", "エミレーツ航空ハブ乗継観光"], "欧州とアジア・豪州を結ぶ長距離航空ハブを活かし、トランジット客・免税ショッピング・近未来建築で観光収入を拡大。"),
    "EGY": (["ギザのピラミッド群・大エジプト博物館", "ルクソール（カルナック神殿・王家の谷）", "シャルム・エル・シェイク（紅海ダイビング）"], "ナイル川沿いの古代エジプト文明遺跡群と紅海サンゴ礁リゾートの2本柱。雇用・外貨獲得の重要産業。"),
    "MAR": (["マラケシュ・フェズ旧市街（メディナ）", "アイット＝ベン＝ハドゥ集落・サハラ砂丘", "シャウエン"], "欧州（スペイン）からジブラルタル海峡を挟んで近く、イスラム都市景観とアトラス山脈・砂漠ツアーが人気。"),
    "KOR": (["ソウル（景福宮・韓流ポップカルチャー）", "慶州歴史遺跡地区", "済州火山島・溶岩洞窟"], "K-POP・ドラマ等の韓流コンテンツ観光と東アジア圏からの医療・美容・ショッピング需要が牽引。"),
    "VNM": (["ハロン湾（沈水カルスト島嶼）", "ホイアン古い町並み・フエ", "ダナン・フーコック島リゾート"], "東南アジアで急成長する観光市場。沈水海岸のハロン湾・メコンデルタ・フランス植民地建築が残る都市が人気。"),
    "IDN": (["バリ島リゾート＆棚田景観", "ボロブドゥール・プランバナン寺院遺跡群", "コモド国立公園"], "熱帯ビーチリゾートとヒンドゥー・仏教遺跡、多様な民族文化と火山景観を併せ持ち、豪州やアジアからの訪問者が多い。"),
    "IND": (["タージ・マハル（アーグラ）", "ジャイプル・ラージャスターンの宮殿群", "バラナシ（ガンジス河畔）"], "イスラム・ムガル建築とヒンドゥー聖地、ヒマラヤ山麓やヨガ文化など多様な宗教・歴史資源を有する。"),
    "CAN": (["バンフ・カナディアンロッキー山岳国立公園", "ナイアガラの滝・メープル街道", "ケベック旧市街（フランス語圏）"], "米国からの自動車・航空来訪が中心。氷河湖や落葉紅葉、都市の多文化共生の魅力で四季を通じて人気。"),
    "BRA": (["リオデジャネイロ（キリスト像・コパカバーナ）", "イグアスの滝", "アマゾンエコツーリズム"], "熱帯自然景観とカーニバル文化を誇り、南米諸国および欧米からの長距離リゾート需要を抱える。"),
    "PER": (["マチュ・ピチュ（アンデス高地遺跡）", "クスコ市街・インカ帝国石組建築", "ナスカの地上絵・チチカカ湖"], "アンデス山脈の標高約2,400mにあるインカ遺跡を筆頭に、南米随一の遺跡・高地エコツーリズム大国。"),
    "ARG": (["パタゴニア氷河国立公園（ペリト・モレノ）", "イグアスの滝", "ブエノスアイレス（タンゴ文化）"], "南極クルーズの拠点（ウシュアイア）から氷河・アンデス最高峰アコンカグアまで多彩な南半球自然資源を誇る。"),
    "AUS": (["グレートバリアリーフ（世界最大のサンゴ礁）", "ウルル＝カタ・ジュタ（一枚岩）", "シドニー・オペラハウス"], "アジア太平洋・欧米から自然遺産目当ての来訪が多く、治安の良さと英語環境からワーキングホリデー・教育観光も盛ん。"),
    "NZL": (["フィヨルドランド国立公園（ミルフォード・サウンド）", "トンガリロ火山群・地熱地帯", "クイーンズタウン（アウトドア）"], "氷河のU字谷・火山・温帯雨林など多様な地形が狭い国土に凝縮し、グリーン・アドベンチャーツーリズムの先進地。"),
    "ISL": (["ブルーラグーン・間欠泉（ゲイシール）", "ヴァトナヨークトル氷河・氷洞", "オーロラ・海嶺割れ目（ギャウ）"], "人口約39万人に対して年間200万人超が来訪する極端なインバウンド集中国。プレート拡大境界の火山・氷河景観が唯一無二。"),
    "NOR": (["ソグネ・ガイランゲルフィヨルド", "ロフォーテン諸島・オーロラ圏", "ベルゲン（ブリッゲン木造建築）"], "氷河侵食のフィヨルドを巡るクルーズ船・電気フェリー観光と夏至前後の白夜・冬のオーロラ観賞が世界的名所。"),
    "HRV": (["ドブロヴニク旧市街（アドリア海沿岸）", "プリトヴィツェ湖群国立公園（石灰岩）", "スプリト"], "アドリア海に面する地中海性気候の港湾都市群とカルスト地形の湖群が魅力で、GDPに占める観光産業比率が欧州最高水準。"),
    "KEN": (["マサイマラ国立保護区（サファリ）", "アンボセリ（キリマンジャロ遠望）", "モンバサ・インド洋沿岸"], "サバナ気候(Aw)の大草原で野生動物（ビッグファイブ）を観賞するサファリ観光とエコツーリズムの代名詞。"),
    "ZAF": (["テーブルマウンテン・ケープタウン", "クルーガー国立公園サファリ", "喜望峰"], "アフリカ南部随一の観光インフラを備え、野生動物サファリ・ワイン産地・歴史遺産を一度に巡れる。"),
    "MDV": (["環礁サンゴ島の水上ヴィラ群", "透明度の高いインド洋ラグーン"], "海抜2m前後の低平サンゴ礁群島。外貨収入とGDPの過半を高級リゾート観光に依存し、海面上昇の影響が最も深刻。"),
    "SGP": (["マリーナベイ・サンズ周辺", "ガーデンズ・バイ・ザ・ベイ", "多民族街区（チャイナタウン等）"], "東南アジアの航空・クルーズ・金融ハブとしてMICE（国際会議・展示会）や都市型観光が高密度に集積。"),
    "HKG": (["ビクトリア・ピーク夜景", "国際トランジット＆免税商業集積"], "アジアの金融・航空結節点として都市観光と中国本土からの短期来訪者が大きな割合を占める。"),
    "MAC": (["マカオ歴史市街地区（世界遺産）", "コタイ地区統合型リゾート"], "旧ポルトガル領の東西融合建築と大型統合型リゾートにより、面積約33km²ながら世界トップクラスの来訪密度を記録。"),
    "CZE": (["プラハ歴史地区（カレル橋）", "チェスキー・クルムロフ"], "戦災を免れた中世・バロック建築群が旧市街に良好に残り、欧州域内からの週末文化観光が盛ん。"),
    "HUN": (["ブダペスト（ドナウ河畔・国会議事堂）", "温泉文化（セーチェーニ温泉）"], "ドナウ川の真珠と称される歴史都市景観と地熱帯の温泉文化を組み合わせた都市観光地。"),
    "RUS": (["モスクワ（クレムリン・赤の広場）", "サンクトペテルブルク（エルミタージュ）", "バイカル湖・シベリア鉄道"], "欧州風の帝都建築群から世界最深の断層湖バイカル湖まで広大な文化・自然資源を有する。"),
    "CHL": (["イースター島（モアイ像）", "アタカマ砂漠・天体観測観光", "トーレス・デル・パイネ氷河国立公園"], "極端な砂漠から氷河・南太平洋離島まで、南北4,300kmの気候帯横断そのものが独自観光資源。"),
    "CRI": (["モンテベルデ雲霧林・アレナル火山", "国立公園群のエコツーリズム"], "軍隊非保有・国土の約25%を自然保護区に指定した「エコツーリズム発祥地」の一つとして欧米客に人気。"),
    "DOM": (["プンタカナ（カリブ海リゾート）", "サントドミンゴ植民地都市"], "カリブ海最大のビーチリゾート受け入れ国。ハイチと同じイスパニョーラ島ながら観光・経済構造が大きく異なる。"),
}

# 主要電源特性コメント（該当しない国は割合データから地理的成因コメントを自動生成）
CURATED_POWER_NOTES: dict[str, str] = {
    "NOR": "急峻な氷食地形・フィヨルド・偏西風多雨を活かした水力発電が約9割。産出する石油・天然ガスは主に輸出し、国内電力は水力が担う。",
    "ISL": "大西洋中央海嶺（広がる境界）上の豊富な地熱と氷河融解水の水力で再エネ100%発電を実現。安価な電力を求めてアルミ精錬が立地。",
    "FRA": "資源小国として原子力発電を国策推進し比率が世界最高水準。ドイツ・イタリア等の周辺諸国へ電力純輸出も行う。",
    "BRA": "パラナ川（イタイプ水力発電所）など大河川の水力と、風力・太陽光・バイオマスによりクリーン電力比率が極めて高い。",
    "CAN": "ローレンシア台地の氷食湖群と豊富水資源による水力発電が約6割。安価な電力を求めてケベック・BC州にアルミ精錬が集積。",
    "PRY": "ブラジルとの国境パラナ川のイタイプ水力発電所などにより国内需要を大きく上回る電力を水力で生産し、周辺国へ輸出。",
    "CHN": "世界最大の総発電量。豊富な国内炭鉱に基づく石炭火力が過半を占める一方、三峡ダム等の水力と太陽光・風力の新設量も世界1位。",
    "IND": "デカン高原東縁・ダムダル炭田等の国産石炭に依存する石炭火力が7割超。近年は乾燥地域の太陽光発電導入も急拡大。",
    "USA": "シェールガス革命により石炭から天然ガス火力へ主力移行し、これに原子力・風力・太陽光・水力が加わる分散型構成。",
    "JPN": "石炭・LNG（天然ガス）を中心とする火力発電が約7割（資源の大半を輸入）。2011年以降は太陽光・水力と原子力再稼働で脱炭素を模索。",
    "DEU": "「エネルギー転換（Energiewende）」政策により2023年に脱原発を完了し風力・太陽光が急伸。ただし冬季や無風時の調整電源に石炭・ガスが残る。",
    "POL": "シロンスク炭田など豊富な国内石炭資源を背景にEU内で突出して石炭火力比率が高い（脱炭素と石炭依存縮小が課題）。",
    "ZAF": "ウィットウォーターズランド周辺の豊富な石炭埋蔵を背景に石炭火力が8割超を占め、工業化を支える反面CO2排出が大きい。",
    "AUS": "世界有数の石炭輸出国であり国内電源も石炭火力中心。一方、西部の砂漠日照・沿岸風況を活かした太陽光・風力導入も急速に進む。",
    "RUS": "シベリアの豊富な天然ガス・石炭に加え、シベリア大河川（アンガラ川等）の巨大水力・原子力も15〜20%規模で稼働。",
    "SAU": "世界有数の原油・天然ガス産出国であり、安価な国産天然ガスと石油を燃料とする火力発電がほぼ100%。海水淡水化も兼ねる。",
    "SWE": "北部の豊かな水力と原子力・風力によって脱化石燃料電力を確立。寒冷地でもヒートポンプ電化と電炉製鉄が進展。",
    "CHE": "アルプスの高山地形と融雪水による水力発電と原子力発電の2本柱で、化石燃料火力がほぼゼロ。",
    "NZL": "偏西風帯の多雨急流を活かした水力と環太平洋火山帯の地熱・風力により再生可能エネルギー比率が8〜9割に達する。",
    "KEN": "東アフリカ大地溝帯（広がる境界）に位置する地熱ポテンシャルが極めて大きく、地熱＋水力で再エネ8割超を達成。",
    "ETH": "エチオピア高原の豊富な降水と急峻な河川（大エチオピア・ルネサンスダム等）を活かした水力発電が9割超。",
    "NPL": "ヒマラヤ山脈の急勾配と雪氷融解水を活かした水力発電がほぼ100%で、乾季・雨季を通じインドへの電力輸出も成長。",
    "DNK": "北海沿岸・ユトランド半島の卓越偏西風を活かした風力発電（特に洋上風力）比率が世界最高水準（過半）。",
    "ESP": "イベリア半島の高原地帯・メセタの日照（地中海性・内陸半乾燥）と偏西風の風力を活かし、風力・太陽光の比率が高い。",
    "UKR": "国内電源の過半を原子力発電が担い、石炭・天然ガス火力とドニエプル川水力が補う構成。",
    "IDN": "カリマンタン・スマトラの豊かな国内石炭を背景に石炭火力が急増。環太平洋造山帯の地熱資源開発も世界有数。",
    "KOR": "エネルギー資源のほとんどを輸入に頼りつつ、産業用電力需要を支えるため原子力発電と石炭・LNG火力の併用比率が高い。",
    "TWN": "エネルギー自給率が極めて低く、輸入石炭・LNG火力が約8割を占め、脱原発・洋上風力/太陽光の拡大が議論されている。",
}


def download_cached(filename: str, url: str, min_bytes: int = 10_000) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    target = CACHE_DIR / filename
    if target.exists() and target.stat().st_size >= min_bytes:
        print(f"Using cached {target.name}")
        return target
    print(f"Downloading {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "KyouteChiriApp/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        target.write_bytes(resp.read())
    print(f"Saved {target.name} ({target.stat().st_size / 1024:.1f} KB)")
    return target


def auto_power_note(pm: dict) -> str:
    hydro = float(pm.get("hydroPct") or 0)
    nuc = float(pm.get("nuclearPct") or 0)
    ws = float(pm.get("windSolarPct") or 0)
    other_r = float(pm.get("otherRenewPct") or 0)
    coal = float(pm.get("coalPct") or 0)
    gas = float(pm.get("gasPct") or 0)
    oil = float(pm.get("oilPct") or 0)
    ren = float(pm.get("renewablesPct") or (hydro + ws + other_r))

    parts: list[str] = []
    if hydro >= 50:
        parts.append(f"水力発電が{hydro:.0f}%を占める水力中心型")
    elif nuc >= 30:
        parts.append(f"原子力発電が{nuc:.0f}%を占める原発併用型")
    elif coal >= 45:
        parts.append(f"石炭火力が{coal:.0f}%を占める石炭中心型")
    elif gas >= 45:
        parts.append(f"天然ガス火力が{gas:.0f}%を占めるガス火力中心型")
    elif oil >= 45:
        parts.append(f"島嶼・産油環境等から石油火力が{oil:.0f}%を占める構成")
    elif ren >= 45:
        parts.append(f"再エネ合計が{ren:.0f}%に達する再生可能エネルギー先進型")
    else:
        parts.append(f"火力（化石燃料 {coal + gas + oil:.0f}%）と非化石電源を組み合わせた構成")

    if ws >= 20:
        parts.append(f"風力・太陽光比率も{ws:.0f}%と高い")
    if other_r >= 10:
        parts.append(f"地熱・バイオマス等が{other_r:.0f}%を占める")
    return "。".join(parts) + "。"


def load_owid_energy_metrics(valid_isos: set[str]) -> dict[str, dict]:
    csv_path = download_cached(OWID_URLS["owid_energy"][0], OWID_URLS["owid_energy"][1], 2_000_000)
    out: dict[str, tuple[int, dict]] = {}
    with csv_path.open("r", encoding="utf-8", errors="ignore") as f:
        for row in csv.DictReader(f):
            iso = (row.get("iso_code") or "").strip()
            if iso not in valid_isos:
                continue
            try:
                yr = int(row.get("year") or "0")
            except ValueError:
                continue
            if yr < 2018 or yr > 2026:
                continue
            twh_s = row.get("electricity_generation") or ""
            pc_s = row.get("per_capita_electricity") or ""
            if not twh_s and not pc_s:
                continue
            prev = out.get(iso)
            if not prev or yr >= prev[0]:
                out[iso] = (
                    yr,
                    {
                        "year": str(yr),
                        "totalGenTwh": round(float(twh_s), 2) if twh_s else None,
                        "perCapitaKwh": round(float(pc_s)) if pc_s else None,
                    },
                )
    return {k: v[1] for k, v in out.items()}


def load_owid_single_series(
    cache_name: str, url: str, value_col: str, valid_isos: set[str], prefer_post_covid: bool = False
) -> dict[str, tuple[int, float]]:
    csv_path = download_cached(cache_name, url, 10_000)
    by_iso_years: dict[str, dict[int, float]] = {}
    with csv_path.open("r", encoding="utf-8", errors="ignore") as f:
        for row in csv.DictReader(f):
            iso = (row.get("Code") or "").strip()
            if iso not in valid_isos:
                continue
            val_s = (row.get(value_col) or "").strip()
            if not val_s:
                continue
            try:
                yr = int(row.get("Year") or "0")
                val = float(val_s)
            except ValueError:
                continue
            by_iso_years.setdefault(iso, {})[yr] = val

    selected: dict[str, tuple[int, float]] = {}
    for iso, ym in by_iso_years.items():
        if prefer_post_covid:
            post = [y for y in ym if y >= 2022]
            if post:
                y = max(post)
            elif 2019 in ym:
                y = 2019
            else:
                non_covid = [y for y in ym if y <= 2019]
                y = max(non_covid) if non_covid else max(ym.keys())
        else:
            y = max(ym.keys())
        selected[iso] = (y, ym[y])
    return selected


def main() -> None:
    countries_root = json.loads(COUNTRIES_PATH.read_text(encoding="utf-8"))
    countries: dict[str, dict] = countries_root["countries"]
    valid_isos = set(countries.keys())

    power_mix_raw: dict[str, dict] = json.loads(POWER_MIX_PATH.read_text(encoding="utf-8"))
    rankings_raw: dict = json.loads(RANKINGS_PATH.read_text(encoding="utf-8"))

    # 1. 発電詳細 (powerProfile)
    energy_extra = load_owid_energy_metrics(valid_isos)
    power_count = 0
    for iso, c in countries.items():
        pm = power_mix_raw.get(iso)
        ex = energy_extra.get(iso) or {}
        if not pm and not ex:
            continue
        pm = pm or {}
        coal = round(float(pm.get("coalPct") or 0.0), 1)
        gas = round(float(pm.get("gasPct") or 0.0), 1)
        oil = round(float(pm.get("oilPct") or 0.0), 1)
        hydro = round(float(pm.get("hydroPct") or 0.0), 1)
        nuclear = round(float(pm.get("nuclearPct") or 0.0), 1)
        ws = round(float(pm.get("windSolarPct") or 0.0), 1)
        other_r = round(float(pm.get("otherRenewPct") or 0.0), 1)
        fossil = round(float(pm.get("fossilPct") or (coal + gas + oil)), 1)
        renew = round(float(pm.get("renewablesPct") or (hydro + ws + other_r)), 1)
        note = CURATED_POWER_NOTES.get(iso) or (auto_power_note(pm) if pm else None)

        c["powerProfile"] = {
            "year": str(pm.get("year") or ex.get("year") or "2024"),
            "totalGenTwh": ex.get("totalGenTwh"),
            "perCapitaKwh": ex.get("perCapitaKwh"),
            "coalPct": coal,
            "gasPct": gas,
            "oilPct": oil,
            "hydroPct": hydro,
            "nuclearPct": nuclear,
            "windSolarPct": ws,
            "otherRenewPct": other_r,
            "fossilPct": fossil,
            "renewablesPct": renew,
            "summaryNote": note,
        }
        power_count += 1

    # 2. 農業詳細 (agricultureProfile)
    ag_land_map = load_owid_single_series(
        OWID_URLS["ag_land"][0],
        OWID_URLS["ag_land"][1],
        "Agricultural land (% of land area)",
        valid_isos,
    )
    arable_map = load_owid_single_series(
        OWID_URLS["arable_pc"][0],
        OWID_URLS["arable_pc"][1],
        "Arable land (hectares per person)",
        valid_isos,
    )

    # world_rankings_v1.json 全47農林水産項目から世界順位を逆引き
    ag_ranks_by_iso: dict[str, list[dict]] = {}
    for item in rankings_raw.get("items", []):
        if item.get("category") != "agriculture":
            continue
        short_title = item["title"].split("（")[0].strip()
        pairs = [
            (item.get("primaryLabel") or "生産", item.get("primaryTop") or []),
            (item.get("secondaryLabel") or "輸出", item.get("secondaryTop") or []),
        ]
        for sub_lbl, entries in pairs:
            if not entries:
                continue
            tag = "輸出" if "輸出" in sub_lbl else ("輸入" if "輸入" in sub_lbl else "生産")
            for idx, ent in enumerate(entries, start=1):
                iso = ent.get("iso3")
                if not iso or iso not in valid_isos:
                    continue
                ag_ranks_by_iso.setdefault(iso, []).append(
                    {
                        "item": f"{short_title}（{tag}）",
                        "rank": idx,
                        "sharePct": round(float(ent["sharePct"]), 1)
                        if ent.get("sharePct") is not None
                        else None,
                    }
                )

    ag_count = 0
    for iso, c in countries.items():
        al = ag_land_map.get(iso)
        ar = arable_map.get(iso)
        ranks = sorted(
            ag_ranks_by_iso.get(iso, []),
            key=lambda x: (x["rank"], -(x["sharePct"] or 0.0)),
        )[:6]
        if not al and not ar and not ranks:
            continue
        ag_pct = round(al[1], 1) if al else None
        arable_ha = round(ar[1], 2) if ar else None
        yr = str((al or ar or ("2023",))[0])

        main_ag = (c.get("thematic") or {}).get("agricultureMain") or "複合的農牧業"
        note_parts: list[str] = []
        if ag_pct is not None:
            if ag_pct >= 60:
                note_parts.append(f"国土の{ag_pct}%が農用地として高度利用される農業適地")
            elif ag_pct >= 30:
                note_parts.append(f"農用地率は国土の{ag_pct}%")
            else:
                note_parts.append(f"山岳・森林・乾燥等の地形気候制約により農用地率は{ag_pct}%に留まる")
        if arable_ha is not None and arable_ha >= 0.6:
            note_parts.append(f"1人あたり耕地面積 {arable_ha}ha と広く粗放的・機械化農業が有利")
        elif arable_ha is not None and arable_ha <= 0.08:
            note_parts.append(f"1人あたり耕地 {arable_ha}ha と狭く集約的農業や輸入依存になりやすい")
        if not note_parts:
            note_parts.append(f"主要区分は「{main_ag}」")

        c["agricultureProfile"] = {
            "year": yr,
            "agriculturalLandPct": ag_pct,
            "arableHaPerPerson": arable_ha,
            "worldRanks": ranks,
            "summaryNote": "。".join(note_parts) + "。",
        }
        ag_count += 1

    # 3. 観光詳細 (tourismProfile)
    tourism_owid = load_owid_single_series(
        OWID_URLS["tourism"][0],
        OWID_URLS["tourism"][1],
        "Arrivals of tourists from abroad",
        valid_isos,
        prefer_post_covid=True,
    )
    # world_rankings の ind_tourism (2023年 UNWTO 万人) で主要国を優先補完
    unwto_override: dict[str, tuple[int, float]] = {}
    for item in rankings_raw.get("items", []):
        if item.get("id") == "ind_tourism":
            yr = int(item.get("dataYear") or 2023)
            for ent in item.get("primaryTop") or []:
                iso = ent.get("iso3")
                val_man = ent.get("value")
                if iso and val_man is not None:
                    unwto_override[iso] = (yr, float(val_man))

    merged_arrivals: dict[str, tuple[int, float]] = {}
    for iso in valid_isos:
        if iso in unwto_override:
            merged_arrivals[iso] = unwto_override[iso]
        elif iso in tourism_owid:
            yr, raw_cnt = tourism_owid[iso]
            merged_arrivals[iso] = (yr, round(raw_cnt / 10_000.0, 1))

    # 世界順位算出
    sorted_tour = sorted(merged_arrivals.items(), key=lambda kv: kv[1][1], reverse=True)
    rank_by_iso = {iso: idx + 1 for idx, (iso, _) in enumerate(sorted_tour)}

    tour_count = 0
    for iso, c in countries.items():
        arr = merged_arrivals.get(iso)
        curated = CURATED_TOURISM.get(iso)
        if not arr and not curated:
            continue
        arr_man = round(arr[1], 1) if arr else None
        yr_str = str(arr[0]) if arr else "2023"
        wrank = rank_by_iso.get(iso)

        if curated:
            highlights, note = curated
        else:
            cap = c.get("capital") or ""
            reg = c.get("region") or ""
            highlights = [f"首都 {cap}・伝統文化街区", f"{reg}の自然・固有景観"] if cap and cap != "-" else [f"{reg}の自然・歴史観光地"]
            note = (
                f"{c['nameJa'].split('（')[0]}では首都や地域固有の自然・歴史遺産を活かした観光交流を展開。"
                if arr_man is None
                else f"年間約{int(round(arr_man)):,}万人の国際観光客を迎え、{c.get('subRegion') or reg}地域の都市・自然資源が主要誘因。"
            )

        c["tourismProfile"] = {
            "year": yr_str,
            "arrivalsMan": arr_man,
            "worldRank": wrank,
            "highlights": highlights,
            "note": note,
        }
        tour_count += 1

    COUNTRIES_PATH.write_text(
        json.dumps(countries_root, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"Updated countries_v1.json: powerProfile={power_count}, "
        f"agricultureProfile={ag_count}, tourismProfile={tour_count}"
    )
    for sample_iso in ["JPN", "USA", "FRA", "NOR", "ISL", "IND", "ETH"]:
        sc = countries[sample_iso]
        print(
            sample_iso,
            "power:", sc.get("powerProfile", {}).get("totalGenTwh"),
            "| ag:", sc.get("agricultureProfile", {}).get("agriculturalLandPct"), sc.get("agricultureProfile", {}).get("worldRanks")[:2],
            "| tour:", sc.get("tourismProfile", {}).get("arrivalsMan"), "rank=", sc.get("tourismProfile", {}).get("worldRank"),
        )


if __name__ == "__main__":
    main()
