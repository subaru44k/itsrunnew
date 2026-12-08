# 越谷公園のジョギングコース公式告知確認（2026-12-08）

朝の公開snapshotでは重要告知の取得失敗で要確認だった。12/7にHTTP 404だった[再整備アンケート](https://www.parks.or.jp/koshigaya/important/009/009464.html)を12/8に取得できた。本文・添付のチラシ画像と1ページPDFを照合し、12/13は意見募集の回答期限と確認した。コースの閉鎖や利用制限は記載されていない。

[ソフトボール場工事](https://www.parks.or.jp/koshigaya/important/009/009075.html)の告知も更新されている。工期は2026/7/21〜2027/1/29、車両横断と敷鉄板の注意はサイクリングコース。9/2・3・4・7の使用中止を告知するチラシと現地図の赤枠は直線スケートエリアで、図中のジョギングコースは枠外だった。[共通の表示テスト](https://www.parks.or.jp/koshigaya/important/009/009473.html)と[越谷公園の表示テスト](https://www.parks.or.jp/koshigaya/important/009/009474.html)は本文と添付の有無を照合し、利用制限の記載がないことを確認した。

4告知の原本HTMLと添付4ファイルを `itsrunnew/scripts/course-availability/fixtures/koshigaya-20261208-*` に保存した。既存の施設案内・重要告知確認を維持し、今回確認した本文と添付の組み合わせのみ採用する。回帰は `review-20261208.test.ts` に保持する。
