# デプロイ・検証の段階的見直し

2026-11-05に合意した改善の引継ぎ資料です。現在の実装の正本は [SITE_STRUCTURE.md](SITE_STRUCTURE.md)、個別PRの完了証拠はそのrevisionのCIとProduction deployです。完了状態を冒頭へまとめ、当時の計画・途中チェックポイントは履歴として残します。

## 完了状態（2026-11-05）

全段階と最終のsmoke計測修正をmasterへ反映。本番コードの配備revisionは `3911b5c0fdb2848c5cb35e40ae15c809cc05b758`（PR #150）。資料の追記はdocs-onlyで、app/dataを再配備しません。

- Previewは必要時のmaster手動配備だけ。通常公開の待ち条件にしない。
- CIは独立feature・known ops・共有/未知のmatrixで選択。production buildは1回、JSONだけを変える隔離copyを検証し、元artifactを公開する。PRでのlive再収集を廃止し、原本fixture・mixed統合・unknown専用・未知diffの広いgateを維持。
- app/dataは所有prefix・state・concurrencyを分離。appは再build/再収集なし、日次dataはapp buildなし。SHA/run/hash・schema/IDs・旧job・個別rollbackをguardする。
- 日別と施設別31日bundleを同じ収集から生成。詳細は1 request、世代URLと公開manifest最後の切替、旧URL互換と7日保持。SHA差分だけをmetadata別の一括CLIで転送し、未指定/allのProduction writeを拒否。
- 外部Schedulerの05:30/08:15 JST更新・09:15 JST公開監視は3つともENABLED。Productionの旧GitHub cronは削除済み。monitorの10:15 JST fallbackは維持。実Scheduler→収集→公開/byte確認、同世代monitor反復を確認した。
- `AGENTS.md`、構造/README、[検証policy](VALIDATION_POLICY.md)、[配備](PRODUCTION_DEPLOYMENT.md)、[定時起動](AVAILABILITY_SCHEDULER.md)、[監視](AVAILABILITY_MONITORING.md) を同期。

通常09:00 JST公開完了が目標。次の定時実行は将来の11/6朝であり、翌朝09:00までの実測を成功済みとは扱わない。臨時scheduleの全経路は検証済み。

追加月額は保守的に約150円の予測（150円/USDの仮定。180円/USD+税10%でも約200円）。合意した200円目標・500円上限内。実測請求ではない。内訳・traffic/release回数・価格資料は [費用予測](AVAILABILITY_SCHEDULER.md) と本書の各段階を参照。

### 最終の確認証拠

- [PR #150 CI](https://github.com/subaru44k/itsrunnew/actions/runs/41997998436) と [master CI](https://github.com/subaru44k/itsrunnew/actions/runs/41998641532) が成功。全unit/all features/mixed/unknown専用とartifact保存を確認。
- [本番 41999056912](https://github.com/subaru44k/itsrunnew/actions/runs/41999056912) のplan/data/appがすべて成功。再buildなし・全partition/freshness・公開byte・release smokeを確認。正式manifestはgeneration `5e97735e94b89f771cb06189`、source commit `3911b5c0fdb2848c5cb35e40ae15c809cc05b758`、11/5〜12/5、生成18:03:02 JST。
- [実Schedulerのdata試験 41997761880](https://github.com/subaru44k/itsrunnew/actions/runs/41997761880) は17:51:49 JST予定から17:51:56 JSTに作成（7秒差）。data-only公開・公開byte確認まで成功し、appはskip。試験scheduleは自動削除済み。
- 修正後の [monitor 41995832951](https://github.com/subaru44k/itsrunnew/actions/runs/41995832951) と [実Schedulerの反復monitor 41996275932](https://github.com/subaru44k/itsrunnew/actions/runs/41996275932) が成功。同世代を新規収集と誤認した問題を解決した。
- localではscope/署名/CLI/所有prefix、型検査込みbuild、mixed/unknown・keyless live互換、公開data rollback再構築、同世代monitor反復が成功。最終CIで同じ機能・shared境界を再検証した。

### 所要時間の観測

連続runの例で、広いCIは旧 [41995817234](https://github.com/subaru44k/itsrunnew/actions/runs/41995817234) の432秒から最終の179秒。旧live step 174秒をPRから外し、fixture stepは130秒から67秒へ短縮。data jobは初回分離時246秒から最終191秒、配備stepは103秒から40秒。最終app jobは50秒（CI済みartifact復元、同じapp bytesの配備確認）。外部応答・変更量・CloudFront完了時間も変動するため、同条件benchmarkや全リリースの保証時間ではない。

## 合意した条件

- 利用者へ提供する価値、外観、日英の公開URLと主要操作を維持する。
- Vueの静的アプリとS3 + CloudFrontを維持し、アプリ・availability・インフラの変更単位を分ける。
- 取得不能・期限切れ・未確認資料はunknownとし、利用可にも利用不可にも捏造しない。原本fixtureと判定guardを残す。
- 新規運用費から廃止・削減分を差し引いた月額増分は、予測で200円以内を目標、500円を上限とする。1ドル未満のOpenAI費用はこの比較から除く。費用の発生しない改善から進める。
- 各段階を小さなPRで検証・公開し、途中でセッションが止まっても、この文書とGitHubの結果から再開できるようにする。
- 通常の当日データ更新完了は09:00 JSTを目標にする（2026-11-05に合意）。外部Schedulerから05:30 / 08:15 JSTに更新を起動し、cron起動遅延と処理時間を分けて改善する。

以下は段階当時の計画・実装・検証記録です。「現在」「実装中」は各チェックポイント当時の状態を指します。最新状態は冒頭の完了表を優先してください。

## 第1段階：Previewの必要時利用と型検査重複の解消（完了）

- `deploy-preview.yml` はmasterからの手動実行だけにする。push・日次scheduleを削除し、他branchは収集・secret参照前にjobをskipする。
- 既存のPreview基盤と現地レポートAPIは保持する。通常のProductionリリースにPreview成功を要求しない。
- Node validationと両deployから、build直前の `npm run lint` を外す。buildの `vue-tsc --noEmit` を必須として維持する。`npm run lint` は型だけ確認する開発用コマンドとして残す。
- `Node 24 validation` のcheck名、既存のunit・daily fixtures/live・配備前後smoke、Productionのtriggerと配備先guardを維持する。
- AGENTS.mdの旧scheduleとPreview限定の記述を、現在の静的availability・独立した本番/Preview配備に合わせる。

予測追加費用は0円。Preview自動更新停止によるS3/AI等の減少はあり得るが、GitHub Actionsの標準runner実行は無料で、保持するAPIのsecret保管料も残るため、大きな削減額を計上しない。

必要時の手動Previewは [PREVIEW_DEPLOYMENT.md](PREVIEW_DEPLOYMENT.md) の手順を使う。

### 2026-11-05の完了証拠

- [PR #143](https://github.com/subaru44k/itsrunnew/pull/143) をmerge。本段階の本番配備revisionは `cdcaa16acbd653f46942e2d329f4d5aaae59984c`。
- ローカルの型検査込みbuild、deployment/deploy-content/validation-scopeの36テスト（1 worker）、変更文書のローカルリンク72件、`git diff --check` が成功。
- [PRのNode validation](https://github.com/subaru44k/itsrunnew/actions/runs/41976821020) で全unit・型検査込みbuild・pace検証・mixed/全unknownのdaily fixtures・実収集dailyまで成功。
- [master以外からの手動Preview](https://github.com/subaru44k/itsrunnew/actions/runs/41977206974) はjob全体がskipされ、収集・配備を開始しないことを確認。
- merge後はNode validationとProductionだけがpushで起動し、Previewの自動runは作成されなかった。
- [Production deploy](https://github.com/subaru44k/itsrunnew/actions/runs/41977698081) の収集・鮮度検証・unit・型検査込みbuild・local smoke・差分配備・公開本文照合・公開smokeが成功。正式URLのmanifestでも2026-11-05〜12-05、生成時刻2026-11-05T06:02:11.443Zを確認。
- 今回のProduction jobは377秒（収集93秒、build10秒、local smoke76秒、配備71秒、公開smoke87秒）。収集・配信・ブラウザの所要時間も変わるため、変更前との差全体を型検査削減の効果とは扱わない。

各段階の再開時は最新masterと直前のProduction/Node validationの結果を確認する。失敗したrunが残っていれば先に原因を解決し、完了済みの同じrevisionの検証を理由なく再実行しない。

## 第2段階：機能ごとのブラウザ検証（完了）

- 既存smokeから記録集と施設予定のシナリオを独立させ、pace / archives / reports / scheduleを個別実行する。
- `test:features` は隔離workspaceで当日mixed fixtureを生成し、1回buildした同じ成果物へ必要なsuiteを実行する。現地レポートはテスト専用の架空APIだけをmockし、実APIへ投稿しない。
- 新しい3選手のView、共通記録集component・registry・大会名・駅伝/地域大会データ、現地レポートを独立機能の判定へ追加する。未知・共有・削除/renameは従来のfull dailyを維持する。
- 施設予定の期限切れ・失敗・品質差・世代切替・フォーカス競合はschedule suiteで1回検証し、mixed/unknown/liveごとの全smokeでは重複実行しない。
- 現地レポートの古い日付入力selectorを現行DOMへ合わせる。

予測追加費用は0円。必須check名とfull dailyの適用境界は維持する。[PR #145](https://github.com/subaru44k/itsrunnew/pull/145) をmergeし、revision `f446dc67140f23b588c8da5f0c6d37ec852af6e6` の [Production](https://github.com/subaru44k/itsrunnew/actions/runs/41981677635) と [master検証](https://github.com/subaru44k/itsrunnew/actions/runs/41981677636) が成功。[PR検証](https://github.com/subaru44k/itsrunnew/actions/runs/41980642123) でも全feature・daily fixtures/liveが成功した。schedule suiteの詳細を閉じた後の競合はDOMの消失を待つことで修正し、固定sleepは追加していない。

## 第5段階の配信基盤（依存順に先行して完了）

配備の担当prefixと世代互換性を先に確立するため、依存関係に従って第5段階の基盤を先行する。1回の収集から日別・施設別31日bundle・世代manifestを生成し、全partitionを公開前に照合する。新アプリの施設予定は1リクエストになり、検索は日別JSONを維持する。旧アプリには従来のURLを残す。immutableファイルを先行配置し、全成功後に公開manifestを最後に送る。旧世代は7日保持し、通常deployでは削除しない。manifestだけCloudFront cacheを無効にし、ドメイン・証明書・DNSは変えない。

このPRでは既存の一括deployとdaily gateを維持する。アプリ/データ配備分離・成果物固定・rollback操作は次段階。公開・インフラ適用・ブラウザ検証の証拠は完了時に追記する。

費用予測（2026-11-05、1 USD=150円の比較用仮定）：1日2回、31日/133施設、追加immutable object約166個/回、7日保持、月10万回のmanifest参照を仮定。追加PUT約10,300回/月、保持データ約0.2GB以下、manifestのS3 GETを見込み、S3のstorage/request単価を保守的に切り上げて月40円以内の増分と予測する。施設詳細の転送量減少は削減額へ計上しない。Scheduler等は未導入で別途合算し、純増200円目標・500円上限を維持する。基準：[S3料金](https://aws.amazon.com/s3/pricing/)、[CloudFront cache policy](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html)。実測値ではなく、trafficが仮定を超えれば再計算する。

## 段階構成と完了条件（全段階反映済み）

| 順序 | 変更 | 完了条件 |
|---|---|---|
| 2（完了） | ブラウザ検証を機能ごとに分割し、影響範囲を判定する | 新しい記録集も独立機能として扱う。現地レポートの専用smokeを現行DOMに修復し、関連変更時に実行する。unknown・期限・日付・世代・競合の回帰を固定データで再現する |
| 3 | アプリとavailabilityの配備を分離する | アプリ変更で実収集を待たず、日次データ更新でアプリをbuildしない。書込み/削除の担当prefix、schemaと施設ID互換性、同時更新、個別rollbackを検証する |
| 4 | 検証済み成果物を配備する | 公開対象SHA・成果物hash・必須検証成功を結び付け、配備側で再buildしない。古いjobによる上書きを防ぎ、公開済み/公開確認失敗を区別する |
| 5（完了） | データ配信を用途と世代で分ける | ホーム向け日別と詳細向け施設別31日を同じ収集結果から生成。世代付きURLとmanifest切替、旧アプリとの移行、旧世代保持、キャッシュ、rollbackを検証する |
| 6 | 定時起動と監視を整理する | 目標更新時刻を確認し、起動遅延と処理時間を分けて評価。新規方式の認証情報・ログ・無料枠を含む月額純増予測を記録して費用条件を守る |

各段階で構造資料・README・AGENTS.mdの現在形を更新する。既存のdaily gateは、安全な代替検証を実装してその変更自体を検証するまで省略しない。未知pathは広い検証へ倒し、失敗をcontinue-on-errorで隠さない。

## 評価する数値

PR検証時間、master反映から公開確認まで、収集からデータ公開まで、定時起動遅延、再実行率を区別する。変更前の例は2026-11-04のProduction run [41756550053](https://github.com/subaru44k/itsrunnew/actions/runs/41756550053)（job 538秒、収集134秒、unit17秒、lint12秒、build16秒、local smoke108秒、配備94秒、公開smoke118秒）。Preview削除で並行するProductionの時間がそのまま短縮されるとは見積もらない。

運用費の基準は2026年10月のProject=ItsRun付きAWS利用料1.460849 USD（税別）とドメイン年2,055円。タグなし旧環境・共有費用の帰属は未確定であり、AWSアカウント全体をサイトの費用と扱わない。新規基盤の費用予測は具体的な実行回数・時間・保存量と価格確認日を添え、予算を使い切るためのサービス追加は行わない。

## 2026-11-05 再開チェックポイント（配備分離の実装中）

第5段階の基盤は [PR #146](https://github.com/subaru44k/itsrunnew/pull/146) / `a79794126e0832d5d3e9434c15128dcf1b0d4b18` にmerge済み。[PR検証](https://github.com/subaru44k/itsrunnew/actions/runs/41983609215) は全feature・mixed/unknown・実収集dailyまで成功。ローカルのmixed PC/スマホsmokeでも施設bundle 1 requestと日別取得数の上限を確認。Production/Previewのmanifest cache無効化と7日lifecycleは適用済み。Previewに残っていた旧BucketDeploymentの実Lambdaコードでretain-on-delete既定trueを確認してから削除し、contentを保持した。

merge後の [Production](https://github.com/subaru44k/itsrunnew/actions/runs/41985346320) と [master検証](https://github.com/subaru44k/itsrunnew/actions/runs/41985346294) はこの記録時点で実行中。まず結果と公開generationを確認する。

第3・4段階は別worktree `/Users/yamadashinya/work/itsrunnew-modernization` / `codex/split-production-publication` で実装中。CIでproduction設定のappを1回buildし、コピーへfixture JSONだけを差し替えて検証し、元の成果物のSHA/hash/validation run IDを固定する。Productionは成功したmaster push検証を受け、data-only収集/配備とapp-only成果物配備へ分離する。prefix別stateとscopeを使い、相手のファイルを削除しない。app/dataそれぞれのconcurrency groupを使い、無関係なdataやdocsのrunが待機中appを取り消さないようにする。古いSHAでも後続差分がその配備scopeへ影響しない場合は公開可能とし、関係する差分・比較不明は拒否する。

rollbackは7日保持の成功master artifact（app）と、同じJST日・6時間以内でschema/施設IDが一致する既存generation（data）を手動選択する設計。公開済み/部分更新失敗/公開後確認失敗をsummaryで区別する。既存daily fixtures/live gateはこの段階では維持し、CI・本番で新しい経路を検証してから次のPRで重複を削減する。作業途中のコードを現行の運用手順として使わないこと。

配備分離のローカル検証：production設定の1 buildをコピーした4 feature suite（日英PC/スマホ）が成功。scope別deployerの実CLIテストで、旧v1 stateから移行しても相手prefixのupload/deleteがないことを確認。artifact破損・run/SHA違い・PR/fork由来・schema/施設ID不一致を拒否する。新しいrelease smokeは正式サイトの世代 `40e221cbe1bf7e9d8b5b7b51` で日英PC/スマホ、301/404、entry asset、日別/施設bundleを確認済み。第5段階merge後のmaster検証も成功。Production runの最終結果は継続確認する。

費用予測追補：app artifactは7日保持し、日次データだけのrunではapp artifactを増やさない。1日10回・1成果物10MBを仮定すると最大約0.7GB保持で、仮にGitHubのstorage無料分を使い切っていても保守的に月30円程度を見込む（公開repositoryの標準runner計算費は無料）。第5段階と合算で月70円以内の増分予測。実際のrelease回数と圧縮サイズに依存するため、Scheduler導入時に再合算する。[GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) を参照。

定時起動の観測：既存monitorの [run 41985579040](https://github.com/subaru44k/itsrunnew/actions/runs/41985579040) はscheduleで作成され、`created_at` と `run_started_at` はともに2026-11-05T07:12:20Z（16:12 JST）。定義の09:30 JSTと約6時間42分離れており、job開始後の処理時間とcron起動自体の遅延を分けて扱う。新しい外部起動方式は実運用の起動遅延改善として検証する。

## 第3・4段階のmergeと第6段階の実装チェックポイント

[PR #147](https://github.com/subaru44k/itsrunnew/pull/147) をmerge。revision `e1603753681d69796e70a2e3bf3987abbc5ac7f5` の [master検証](https://github.com/subaru44k/itsrunnew/actions/runs/41988186100) が進行中。成功後にexact artifactを使う最初のProductionが起動するため、そのplan/data/appの結果を先に確認する。PR検証 [41987233291](https://github.com/subaru44k/itsrunnew/actions/runs/41987233291) は全gate成功。旧方式のpush・配備job内広告設定を文字列で要求する重複テスト2件を、現行のartifact/production-build policy検証へ統合した。安全境界とguardは維持した。

第5段階の [Production 41985346320](https://github.com/subaru44k/itsrunnew/actions/runs/41985346320) は全step成功。公開generation `40e221cbe1bf7e9d8b5b7b51`、source revision `a79794126e0832d5d3e9434c15128dcf1b0d4b18` を確認。隔離ディレクトリでこのgenerationのdata rollbackを実行し、公開manifestと完全一致する再構築を確認した（配備なし）。

現在の作業branchは `codex/scheduled-data-monitoring`、worktreeは `/Users/yamadashinya/work/itsrunnew-modernization`。PR #147の旧head `0376e20924a8ccedbb891ea56de159719b0828ee` に依存して始めたため、作業をcommit後、同じ内容のmerge revisionをbaseにrebaseしてからPRを作る。root worktreeはmasterに同期済み。

第6段階の実装は独立Scheduler/Lambda/App secretと、公開generationを再収集せず読むmonitor。09:00 JST目標、05:30/08:15更新・09:15監視、10:15 GitHub cron fallback、初回DISABLEDを実装中。公開前6時間gateは変更せず、遅延monitorは当日公開済みデータを30時間上限・全record期限で読む。App認証と実Scheduler→GitHub→data公開を確認後にenableし、その後Productionの旧cronを削除する。手順・純増月150円程度の予測は [AVAILABILITY_SCHEDULER.md](AVAILABILITY_SCHEDULER.md)。現在は未配備・未有効化。

ローカルで署名/token scope/拒否・公開content identity・監視履歴・CDKのJST/disabled/権限/timeoutを検証し、型検査込みbuildも成功。公開generationを読むmonitor CLIは再収集/AIなし、状態変化0件で成功。CDK初回synthには約8秒必要で、既存infra検証と同じ20秒のtest timeoutを使う。


## Scheduler実起動で見つかった監視stateの修正

第6段階は [PR #148](https://github.com/subaru44k/itsrunnew/pull/148) / `29b759480be80949faca526d02b1d7bd389d0c78` にmerge。Scheduler stackはDISABLEDで作成し、3 variablesを設定。[configure 41990607040](https://github.com/subaru44k/itsrunnew/actions/runs/41990607040) の既存App認証登録とLambda invoke、そこからの [monitor 41990666744](https://github.com/subaru44k/itsrunnew/actions/runs/41990666744) は成功した。secret値は取得・表示していない。

一時的な実Scheduler scheduleは17:00:17 JSTを指定し、[monitor 41991290972](https://github.com/subaru44k/itsrunnew/actions/runs/41991290972) が17:01:01 JSTに作成された（44秒差、Schedulerの分単位実行内）。AWS IAM/非同期Lambda/dispatch経路を通ったが、同じ公開世代の2回目を旧「毎回新しい収集」前提のstate時刻guardが拒否した。jobを失敗させ、既存の失敗通知経路が動いた。定時3 schedulesはまだDISABLEDのまま。一時scheduleは完了後自動削除済み。

修正は監視時刻と元データ生成時刻の分離。`HealthState.generatedAt`を公開monitorの観測時刻とし、任意の`collectionGeneratedAt`へ収集時刻を保持する。旧stateをそのまま読み、parsed-slot復旧の新しさは収集時刻同士で比較する。同じ世代の再監視、前のgenerationへの明示的rollback、収集より遅い前回観測からの復旧を回帰検証する。修正のPR/CI/実再起動の成功を確認してからscheduleを有効化する。

配備分離の [Production 41989003737](https://github.com/subaru44k/itsrunnew/actions/runs/41989003737) はplan/data/appすべて成功。data 246秒（収集95秒、配備103秒）、app 54秒で再buildなし。 [同じartifactのapp-only実行 41989777672](https://github.com/subaru44k/itsrunnew/actions/runs/41989777672) も成功し、data jobはskip、収集なしを確認した。これは同じ成果物の再配備であり、実機能変更の所要時間比較ではない。


第6段階の修正は [PR #149](https://github.com/subaru44k/itsrunnew/pull/149) / `c542ada433f30c7f9bbb84ff88a0a45aa5542e32` にmerge。 [PR検証 41992107628](https://github.com/subaru44k/itsrunnew/actions/runs/41992107628) と [master検証 41995817234](https://github.com/subaru44k/itsrunnew/actions/runs/41995817234)、[Production 41996746029](https://github.com/subaru44k/itsrunnew/actions/runs/41996746029) は成功した。修正後の [manual dispatch monitor 41995832951](https://github.com/subaru44k/itsrunnew/actions/runs/41995832951)、[実Schedulerからの反復monitor 41996275932](https://github.com/subaru44k/itsrunnew/actions/runs/41996275932) も成功。前の同世代失敗は放置せず解決済み。Schedulerの一時data試験は17:51:49 JST予定 `itsrun-refresh-proof-20261105085149`（完了後自動削除）を作成した。


### 必要時Previewでの計測境界修正

共通転送処理を改修したため、[手動Preview 41998877082](https://github.com/subaru44k/itsrunnew/actions/runs/41998877082) を実行。収集・unit・build・local smoke・一括配備・公開byte照合は成功し、公開smokeで「日別request最大2」が3となった。検索画面と同じpageの通信logを切り取っており、前の日付の進行中通信/引継ぎを含むため、施設一覧の通信量と区別できていなかった。cold pageで実Previewを測定するとmanifest 1・互換日別1・世代日別1・施設bundle1だった。

通信数の検証だけ独立したcold pageへ移し、bundle 1・日別最大2という基準は維持する。元の再利用pageでcanonical・日付引継ぎの検証も維持する。アプリ変更や閾値緩和ではなく計測範囲の修正。PR #151のCIと再Previewで公開smoke成功を確認した。通常リリースにPreview依存は戻していない。


## 最終補足確認（2026-11-05）

- [PR #151](https://github.com/subaru44k/itsrunnew/pull/151) / `d41b0461e52b2ef1042c9e4b16da4831e7f66581` の [PR CI 42001120033](https://github.com/subaru44k/itsrunnew/actions/runs/42001120033) と [master CI 42001721491](https://github.com/subaru44k/itsrunnew/actions/runs/42001721491) が成功。
- [再手動Preview 42001732135](https://github.com/subaru44k/itsrunnew/actions/runs/42001732135) は収集・unit/build・local smoke・一括配備・公開byte・修正版の公開smokeまで成功。通信数の閾値を緩めずに失敗を解決した。Previewを本番の待ち条件にはしていない。
- [本番の最新公開generation監視 41999891349](https://github.com/subaru44k/itsrunnew/actions/runs/41999891349) が成功。再収集なしで最終公開データを確認。
- [test/docs-only変更後のProduction plan 42002128050](https://github.com/subaru44k/itsrunnew/actions/runs/42002128050) は成功し、app/dataは両方skip。最後の本番app/data配備は冒頭の `3911b5c...` のままで、単なるテスト/文書変更を公開更新と誤認していない。
- `itsrun-morning` / `itsrun-same-day` / `itsrun-monitor` はENABLED、JST timezoneと05:30 / 08:15 / 09:15を確認。一時の試験scheduleは自動削除済み。翌朝の実測達成は未観測であり、09:00は通常更新目標。
- 補助worktreeはtracked/untracked変更がないことと、残るものが今回生成したdist/CDK outputs/node_modulesだけであることを確認して削除。元の `/Users/yamadashinya/work/itsrunnew` へ集約し、この資料のdocs-only追記merge後にmasterとorigin/masterの一致を確認する。他の既存worktreeは保持した。

未完の実装・権限設定・本番配備はない。将来の定時実行・traffic・請求は運用上の観測事項で、未実施の結果を成功とは記録しない。今後は [VALIDATION_POLICY.md](VALIDATION_POLICY.md) のscopeと、source/manifestの公開revisionを確認して作業する。


## ランニングコースの週次確認を追加（2026-11-11、ローカルのみ）

実装revision `aed091f`（`codex/training-courses`、追加5施設の土台は`c331d29`）。Production/Previewの既存データ準備へ`collect:courses`と専用snapshot検証を追加した。通常7日、unknownは翌日が次回確認で、公開snapshotのconfig/全ID/期限を検証して再利用する。新しいAWSサービス・scheduleやアプリ再buildは追加しない。既存のapp/data所有prefix、正確なmaster artifactの公開、31日分のpartition/freshness gateを保持する。data rollbackでも現在のコース情報を再確認し、過去の可否へ戻さない。

- ローカルのProduction設定build、広告なしテスト設定build、全unit71ファイル430件が成功。既存PDF原本回帰はMacで5秒を超えるためCLIのtest timeoutは60秒、testの条件は変更していない。
- 日英PC/スマホの全feature、mixed統合smoke、all-unknown、SMTP mock5件、再確認runner mock9件が成功。新コースの不可filter、全4status、期限切れ/取得失敗、告知一覧落ちと添付byte差替えの境界も検証。
- 5施設の公式実取得を実行。snapshot `4f6d90de86437240658029bf`、確認日2026-11-11。当日は4利用可、みさとは照明故障による夜間立入制限で一部利用可。configHash/generation/期限をCLI検証し、ローカル画面を1440/390pxで確認した。詳細は[調査メモ](../research/running-courses/availability-20261111.md)。
- 既存published-generation monitorはトラックのみ。コースの外部専用アラートは追加しておらず、専用validator/クライアントが期限切れをunknownにする。解釈できない新規告知はreviewが必要。
- 本番/Previewへの公開・PR・pushは未実施。稼働済みScheduler設定も変更していない。本番経路でのコースファイル公開/byte照合・週次再利用の実運用確認は公開後の検証事項。ローカル成功を公開成功と扱わない。


## ランニングコースのProduction公開（2026-11-12）

[PR #159](https://github.com/subaru44k/itsrunnew/pull/159)を`1419fb369a3767c11c3561b886971980bd68b4a6`でmasterへ統合。[master validation 43206224229](https://github.com/subaru44k/itsrunnew/actions/runs/43206224229)は73ファイル433unit・既存SMTP mock5件・再確認mock9件・全feature・mixed統合・all-unknownが成功しました。

[Production 43206613749](https://github.com/subaru44k/itsrunnew/actions/runs/43206613749)はplan/data/appすべて成功。同じ成功masterの`production-release-1419fb369a3767c11c3561b886971980bd68b4a6` artifactをhash照合して復元し、appを再buildせず公開しています。dataの198 URLとappの594 URL（公開route含む）の本文照合、日英PC/スマホの公開後release smokeも成功しました。release smokeは成果物のコースIDと共有の可否判定を使い、旧artifact rollback・コース閉鎖・情報取得失敗も扱います。後二者はローカルの合成データで公開せず検証しました。

CloudFormationの差分をRouteFunctionのcodeだけに限定して既存hosting stackを更新。LIVE codeのSHA256は`1de035dddd53a71332e2348618a06b964d7fe8cccf4bc176a6cbbeeb7135b35c`。配信alias・certificate ARN・origin・function associationの集合一致を確認し、DNS・証明書・配信元は変更していません。CloudFront default domainの新コースURLも`noindex, nofollow`を保持しています。

公式の再取得によるコースsnapshotは`5637cdd75d674dc4a05d7f3d`、確認時刻は2026-11-12 20:11 JST、次回確認は11/19、期限は11/20です。当日は4施設が利用可、みさとは照明故障による夜間立入制限のため一部利用可。未review告知は0でした。新しいbackend/外部scheduleは追加していません。

本番の新しい日英10 URLすべてでHTTP 200・静的shell・自己canonical・index可・sitemap収録を確認し、各ページを1440/390pxで起動して施設名・利用状況・SVG・横幅を検証しました。sitemapは296 URLです。スクリーンショットとログは作業端末の`/tmp/itsrun-course-release-20261112/`に保持しています。通常の次回週次収集の実測は将来の運用観測事項です。

Search Consoleの`https://itsrun.info/`プロパティで、新しい日英10 URLすべての個別インデックス登録を申請し、「インデックス登録をリクエスト済み」（優先クロールキューへ追加）を確認しました。実際のクロール・インデックス採否はGoogle側の処理待ちです。申請一覧と画面は上記端末の作業記録に保存し、認証済み管理画面の画像は公開リポジトリへ含めません。

`sitemap.xml`の再送信も受理されました。ただしSearch Consoleの最終読み込み日2026/11/12の表示は「サイトマップを読み込めませんでした」、検出0のままです。公開URLは通常/Googlebot User-AgentともHTTP 200、`application/xml`、整形式XML・重複なし296 URL（新コース10 URLを含む）で、robots.txtはAllowと正しいSitemap URLを返しています。Google側の取得失敗の原因はこの確認では特定できておらず、サイトマップの取得成功やインデックス完了とは記録しません。個別10 URLの登録申請はすべて受理済みです。

### 2026-12-25　織田Instagramの承認済み貸切データ（ローカル検証）

716ae22 を基点に feature/oda-approved-release で[事前検証](ODA_APPROVAL_RELEASE.md)。承認ファイルのみの変更は既存の全体検証を維持し data だけが配信対象。保護設定は strict な Node 24 validation で管理者にも適用、自動マージ有効を読み取り確認。検証用承認版 8c06cd1 の1月分（8日間・貸切14枠）で133施設31日分を生成し、検索・詳細のスマホ幅で照合した。取消時に元の世代 8527550d3803a7a872983825 と一致。ローカルのGit履歴で承認・取消とも対象が1ファイルであることを確認した。PR・配信イベントは模擬。実際の権限付与、PR、デプロイ、再試行の起動は未実施。

### 2026-12-25　織田Instagramの本番接続

[PR #257](https://github.com/subaru44k/itsrunnew/pull/257) の d092c38 は master 検証 51749368441 と配信 51749873795 に成功。承認なしの世代 6fe8beb0e765ccfe7ceff84f を照合した。審査済みの版10を登録し、GitHub App が[PR #258](https://github.com/subaru44k/itsrunnew/pull/258) を作成。必須検証 51750953022 後に 8aeb6f7 へ自動マージ。master 検証 51751428952 と[データ配信](https://github.com/subaru44k/itsrunnew/actions/runs/51751969504)に成功した。PR作成16:54:53、マージ16:58:45、配信ジョブ終了17:07:51（JST）。アプリの再配信なし。

公開世代 fc12ced2af1780709abd2ca4 は31日分の公式時間帯を維持。2027年1月7・9・10・11・14・17・21・23日の14枠を照合し、本番の検索・詳細を360px幅で確認した。専用管理APIの未認証GET・POSTは401。認証後の操作は模擬環境で検証し、本番での初回登録は運用者が行った。公開照合後に3分間隔の処理を有効化。取消は手元のみで検証。本番の失敗通知は未送信。[管理・復旧手順](ODA_APPROVAL_RELEASE.md)を参照。

### 2026-12-25　織田の承認差分の短縮

f8b3c04 と管理基盤 #259 を基に feature/oda-fast-publish で専用検証・即時起動・公式データ再利用を追加。公開世代 1630eb0053f78bb3b6ae6997 を用いたローカル再生成は約3秒で同じ世代に一致。固定原本で取消後の完全一致、旧版・破損・期限切れの拒否を確認。初回の通常配信12分58秒と比較する。1〜2分は目標であり待ち時間の保証はない。

### 2026-12-25　承認差分の本番計測

#259 (7f7f1fe) はマージ後検証 51761526622 と配信 51761986876 に成功。#261 (b1b5fc1) で版10の内容を変えず日付順に整形。専用検証 51762734328、51762786195、[配信 51762873915](https://github.com/subaru44k/itsrunnew/actions/runs/51762873915) を確認した。PR作成18:25:53、マージ18:26:18、公開切替の観測18:28:12、配信完了18:28:59 JST。公開世代 d69da7a226fa56cde28e91b2 で8日14枠・16画面を確認。取得時刻は親と同一。実際の管理画面での新規承認は含まない。追加短縮のため承認専用CIのnpmキャッシュを省き、AWSのメタデータ照会を集約。承認記録の変更枠を出典情報より先に表示する。

### 織田の時間帯別の例外（2026-12-25、cbce538b ベース）

1月の検証済み原本を維持し、日次と差分配信で同じ優先順位を使用。変更のない既存の承認は移行不要。oda-release、oda-refresh、validation-scope、管理APIのローカル検証で定期枠の一部変更、翌日再生成、取消、公開世代の整合を確認。6月の変更は回帰試験専用。実際の承認を変更する公開試験は行わない。

### 2026-12-26 織田フィールドの時刻表示（基点 234d4e7）

検索と施設詳細で承認済みの予定にも通常の開放時刻表示を適用。予定データと配信方法は変更なし。ローカルで施設予定の単体テスト20件と本番ビルドに成功。

### 織田の非公開パイロット（基点 facc4fb）

複数月の承認、匿名掲示板の出典、日次照合を追加。ビルド、境界検査2件、配信関連17件をローカル確認。管理者による実投稿の公開操作は別途検証。
