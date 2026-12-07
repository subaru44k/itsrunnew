# 2026-12-07 ランニングコースの公式告知確認

[朝のProduction公開](https://github.com/subaru44k/itsrunnew/actions/runs/47716601647)のコースsnapshotでは、4コースに新規・改訂告知が計20件ありました。再取得した公式HTML 20件と添付34件を、collectorが取得した本文と添付バイトのSHA-256に照合しました。全20件の告知hashが朝の公開データと一致しています。告知ごとの公式URL、本文と添付を合わせたhash、判定理由は [sources.json](../../itsrunnew/scripts/course-availability/sources.json) に記録しています。

| コース | 告知件数 | 確認した範囲 |
|---|---:|---|
| 和光樹林 | 5 | 球根販売、散歩会中止、12/9の親子催事と1/9〜11のたき火カフェのBBQ広場、12/12の少人数ウォーキング。添付図に走路の閉鎖範囲なし。 |
| 駒沢 | 3 | 12/20の貸切はストリートスポーツ広場で、残り1件は外部申込サイトの停止。 |
| 所沢航空記念 | 10 | 茶室、少人数催事、園内クイズ、トイレ・テニスコート・南駐車場工事、12/14〜15の設備の停電・断水。添付の工事範囲を[公式走路図](https://www.parks.or.jp/tokorozawa-kokuu/guide/009/009146.html)と照合。停電・断水で水飲み場・トイレ等は使用不可。 |
| みさと | 2 | 断水は吉川公園。12/12〜13の犬の催事は自由広場内で、会場図と[公式園内図](https://www.seibu-la.co.jp/misato-yoshikawa/facility/misato.html)を照合。照明故障による日没〜日の出の立入不可は継続。 |

所沢の南駐車場の [公式本文](https://www.parks.or.jp/tokorozawa-kokuu/important/009/009462.html) と工事図を回帰fixtureとして保存しました。本文の行末空白を除いても告知hashは同じです。同じURLの工事図が変わると要確認に戻ることを検証します。

越谷公園は [重要告知一覧](https://www.parks.or.jp/exis/c_jsdata/important.json) に再整備のアンケートが残っています。[公式本文](https://www.parks.or.jp/koshigaya/important/009/009464.html) が404を返すため走路への影響は未確認です。本文が取得できるようになった時点で、対象範囲と制限の有無を確認します。

最初の公開では駒沢だけが最初の告知の本文・添付を照合し終える前に停止し、`source_changed` になりました。[本番収集](https://github.com/subaru44k/itsrunnew/actions/runs/47731263088) の出力に失敗段階の詳細はなく、同じ公式資料は複数回の再取得で確認できました。添付の本文受信がtimeoutした場合に同じ結果になるため、取得を1回だけ再試行し、再試行も失敗した場合は取得失敗として要確認を維持します。URLや資料hashの照合は変更しません。
