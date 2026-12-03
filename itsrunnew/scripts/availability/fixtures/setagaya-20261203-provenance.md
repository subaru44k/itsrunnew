# 世田谷区立総合運動場の2026年12月3日個人開放

- [公式施設トップ](https://www.se-sports.or.jp/facility/sougou/) が案内する [公式当日告知23658](https://www.se-sports.or.jp/news/23658/) を12月3日10:27 JSTに取得。告知の見出しと掲載日（2026/12/03）、総合運動場カテゴリを照合した。本文抽出のSHA-256は `59cda2a832bec485b860435ee685aac122d11ab2d7fdc6512f59edd7dba90b51`、原本byteのSHA-256は `5dabba025de57dbf675b5e946e44fced97c4bfc4741d67807e701569f8e1b0f3`。
- 個人利用可能時間帯は第1武道場15–18時、第2武道場12–15時、弓道場9–12時、エアーライフル場・洋弓場9–21時の5室場。直後に「上記以外の室場および時間帯は個人利用はできません」と明記。陸上競技場の個人利用は終日不可。ほかの室場の時間・窓口予約条件は陸上競技場に適用しない。[陸上競技場の公式施設案内](https://www.se-sports.or.jp/facilityinfo/sougou-athletics-stadium/)
- [8:15 JSTの本番収集](https://github.com/subaru44k/itsrunnew/actions/runs/46992919645) は当日資料を取得し、実推論が1日の行を返したが、公開値は確認済み時間枠なしの `insufficient_information`。公式告知が対象外の室場を明示的に除外しているため、確認した日付・URL・本文hashの組み合わせでのみ利用不可として採用する。
- 付属の原本は `setagaya-20261203-facility.html.gz` と `setagaya-20261203-notice.html.gz`。既存の `setagaya-20261122.test.ts` に本資料を追加し、当日判定、翌日への外挿防止、原文の変更、APIを呼ばないことを確認する。
