"""告知動画の場面（時系列順）。なっちゃんの衣装をネタバレなしで全部出す（2026-12-14）
(名前, 秒数, ターン, 再開するシナリオ, その変数, 止めるセリフ, 選択肢で選ぶ文字, 録画中の台本)"""
BASE = {"oshi": "なっちゃん", "playerName": "あなた", "money": 90000, "hp": 90,
        "natsu": {"知名度": 40, "パフォーマンス": 40, "自信": 40, "モチベーション": 40, "好感度": 50},
        "tokuten": {"なっちゃん": 8}, "flags": {"firstNatsu": True, "dokiHint": True, "rival": True, "offevent": True, "taiwan": "go"},
        "crowdfunding": 100000}
LIVE_VARS = {"oshi": "なっちゃん", "ticket": "前方", "price": -3000, "natsu": True, "song": "らぶこれLIVE", "songBgm": "らぶこれLIVE",
             "halloween": False, "hpCost": -25, "gain": {}, "gainSuccess": {}, "lossFail": {}, "successRate": 0, "failRate": 0, "normalRate": 1}
TOKUTEN = {"id": "tokutenkai", "vars": {"pick": "なっちゃん", "pickCall": "なっちゃん"}, "bg": "stage2"}
CUTS = [
    ("c01_tokuten", 1.4, 0, TOKUTEN, "ありがと", "", ""),                         # なっちゃんLIVE（特典会）
    ("c02_live", 1.4, 2, {"id": "live", "vars": LIVE_VARS}, "キュンしちゃう", "", ""),  # ステージ１（ライブ）
    ("c03_halloween", 1.2, 12, TOKUTEN, "ありがと", "", ""),                       # ハロウィン
    ("c04_taiwan", 1.4, 21, {"id": "event_taiwan", "vars": {"oshi": "なっちゃん"}}, "来てくれてありがと", "", ""),  # 台湾（私服）
    ("c05_bday1", 1.2, 26, {"id": "event_birthday", "vars": {"oshi": "なっちゃん"}}, "あ、やっほー", "買わない", ""),  # 生誕衣装
    ("c06_summer1", 1.0, 26, {"id": "event_birthday", "vars": {"oshi": "なっちゃん"}}, "じゃーん", "買わない", ""),
    ("c07_summer2", 1.0, 26, {"id": "event_birthday", "vars": {"oshi": "なっちゃん"}}, "おまたせ！今度は", "買わない", ""),
    ("c08_summer3", 1.0, 26, {"id": "event_birthday", "vars": {"oshi": "なっちゃん"}}, "……ねえ。", "買わない", ""),
    ("c09_bdaylive", 1.6, 28, {"id": "event_birthday_live", "vars": {"oshi": "なっちゃん"}}, "いよいよ始まる", "SS", "tap();"),  # 生誕祭LIVE
    ("c10_xmas", 1.3, 28, {"id": "event_christmas", "vars": {"oshi": "なっちゃん", "price": -5000}}, "今日もニコニコ", "", "tap();"),  # クリスマス
    ("c11_offevent", 1.5, 29, {"id": "event_offevent", "vars": {"oshi": "なっちゃん"}}, "どう？おいしい", "", ""),  # オフイベの私服
]
