await boot({"oshi": "なっちゃん", "playerName": "あなた", "money": 90000, "hp": 90, "natsu": {"知名度": 40, "パフォーマンス": 40, "自信": 40, "モチベーション": 40, "好感度": 50}, "tokuten": {"なっちゃん": 8}, "flags": {"firstNatsu": true, "dokiHint": true, "rival": true, "offevent": true, "taiwan": "go"}, "crowdfunding": 100000, "turn": 28, "homeSeen": 28}, {"id": "event_christmas", "vars": {"oshi": "なっちゃん", "price": -5000}});
await until("今日もニコニコ", "");
await sl(1500);
//---RECORD---
tap();
