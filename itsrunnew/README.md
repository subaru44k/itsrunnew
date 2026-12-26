# ItsRun

ItsRun の静的Webサイトです。Vue 3、TypeScript、Vite、Pinia、Vuetify 4で構成し、Firebase・schedule backendには接続しません。匿名の現地レポートのみ独立したAWS APIへ接続します。個人利用予定は公式情報から生成した静的な日別・施設別availabilityを読み込み、取得できない日は要確認として扱います。旧schedule componentはローカル生成の情報なし表示を維持します。

ホーム `/`（英語版 `/en/`）では、東京・埼玉・神奈川・千葉・大阪・兵庫・京都・広島・山口・愛知・福岡の検証済み陸上トラック133施設をOpenStreetMap上から探せます。従来の `/tracks` と `/en/tracks` は日付queryを維持してホームへ移動します。各施設には共有可能な `/tracks/:trackId`（英語版 `/en/tracks/:trackId`）詳細ページがあり、織田フィールドは `/tracks/yoyogi-park-athletic-track` に統合しています。旧 `/oda-field` と英語版は、日付queryを維持して対応する施設詳細へ転送します。PC・スマホのメニューとホームの利用情報リンクも統合先へ案内します。施設詳細には工事案内、アクセス、工事前の使用感を保持します。夢の島・駒沢・等々力の旧ページも対応するtrack詳細へ統合し、アクセス・地図、旧連絡先と過去の使用感を保持します。旧日英URLと駒沢の古い別名は末尾スラッシュにも対応してqueryを保つ301転送になり、メニュー・sitemapはtrack詳細へ統一しています。現在地または地図上で指定した地点からの直線距離、今日から31日分の日付指定availability、利用不可表示switch、公式情報、API key不要のGoogle Maps経路リンクを提供します。陸上トラックの通常表示は利用可能・一部利用可能・要確認を残し、選択日に明示的な利用不可だけを除外します。施設データと日付別availabilityは分離し、ブラウザからJAAF・Overpass・施設サイトへ検索リクエストは送りません。

ホームには陸上トラックに加え、ランニングコース5施設（和光樹林・駒沢・所沢航空記念・越谷・みさと）を掲載します。場所の種類で絞り込み、地図と直線距離順で比較できます。一周距離filterはありません。`/courses/:courseId`（英語`/en/courses/:courseId`）には距離・路面・通常の利用条件・公式コース図と可否を表示し、近隣のトラック/コースへ移動できます。既存の133 track ID・日別partition・現地レポートAPIへコースIDを追加しません。Productionの既存CloudFrontでは`/courses/`も静的shellへrewriteします。

ランニングコースの可否は`/availability/running-courses.json`を取得します。`npm run collect:courses`で通常開放案内・公式告知を確認し、公開snapshotが同じ設定で次回確認前なら再利用します。通常は週1回、unknownがあれば翌日に再確認し、確認から8日で期限切れになります。新規/変更告知、取得失敗、未確認の再開は要確認。判定は「利用可・一部利用可・利用不可・要確認」で、確認日と制限の公式リンクを表示します。通常案内だけで無期限に利用可としません。`npm run collect:courses -- --force`で再取得、`npm run validate:courses`で検証できます（OpenAIキー不要）。Preview/Productionの既存データ更新処理に組み込み、アプリ再buildや新しいscheduleは使いません。2026-11-12にProductionへ公開済みです。公開revisionと検証結果は[`DEPLOYMENT_MODERNIZATION.md`](../docs/DEPLOYMENT_MODERNIZATION.md)に記録しています。調査・review手順は[`availability-20261111.md`](../research/running-courses/availability-20261111.md)を参照してください。

施設詳細では、公開範囲（最大31日）の明日以降を日付順に連続表示し、利用可否が不明な日は「要確認」とします。選択日・次回・日程一覧に確認済みの利用時間を全枠表示します。今日の終了済み枠は選択日で区別し、次回からは除きます。初期一覧は明日以降の最大4件（PCは2列、スマートフォンは1列）で、残りは展開できます。織田フィールドは通常の一般開放曜日・時間・料金も案内します。全日が要確認の施設では電話確認や公式予定・問い合わせ先を優先します。一覧直後の日付入力は詳細を展開せずに使えます。今日・明日の重複ボタンは置かず、日付を選ぶと上部の利用状況カードに移動し、全時間帯・利用条件・情報源の種類を確認できます。「詳細を見る」で公式資料・補足投稿・取得日時を確認できます。要確認の日は理由と確認先を示します。manifest再確認で既存の一覧を消さず、同じ生成世代なら一覧を再取得しません。同じ条件の連続時間帯は統合し、内部の機械的な値は表示しません。近隣候補は利用可能・一部利用可能では折りたたみ、利用不可なら開いて強調します。要確認でも候補を開きますが、利用不可とは違う見出しと説明を表示し、通常の外観を保ちます。利用不可または要確認の日には、選択日を保ったまま施設周辺をホームの地図で探せます。「要確認」は利用不可を意味しません。施設詳細の注意書きでは、収集・PDF解析・空欄判定などの内部説明を表示時に除外します（元データには保持）。受付締切、資格、レーン・用具制限、予定変更など利用者に必要な注意は残し、必要な時間帯の確認案内は平易な表現へ置き換えます。未掲載日は利用不可と扱わず、公式情報への確認案内を表示します。

地図の初期表示は新宿周辺の表示例（zoom 13）です。「掲載エリア全体を見る」で全掲載施設が収まる範囲を画面幅から自動計算します。検索の基準地点は「現在地」と「地図上で指定」を同じUI・markerで扱います。基準地点がない一覧は都道府県別、設定後は距離順で12件ずつ表示し、広域地図では近接markerをcluster化します。単一markerの選択時は地図を施設へ寄せたうえで、固定headerに隠れない位置へ詳細cardをscroll表示します。`lat` / `lng` queryの共有URLは指定地点をzoom 13で中央表示します。施設詳細の「この施設と周辺を地図で見る」は、選択日を維持し、`track` queryで対象施設を選択するとともに、施設座標を`lat` / `lng`検索基準として渡します。`#track-map-section`へ直接scroll・focusし、施設の位置と周辺検索を一度に確認できます。`track`で明示された施設は、選択日に利用不可で通常filterから外れる場合も位置と詳細を表示します。検索専用ガイドは `/tracks/guide`（英語版 `/en/tracks/guide`）です。

正式URLは `https://itsrun.info` です。sitemap、canonical、日英hreflang、OGP、About、Privacyを備え、PreviewとProduction CloudFront default domainはnoindexにします。記録集には田中希実選手と三浦龍司選手の2020年以降の大会結果を掲載しています。日本からは解析の拒否がなければGA4が自動で開始し、その他の地域・判定不能では同意後に開始します。現在地座標は送信しません。AdSenseはProductionで日本から接続した田中希実記録集の閲覧に使用します。公開後の管理画面・配信層の確認は [`../docs/PUBLIC_LAUNCH.md`](../docs/PUBLIC_LAUNCH.md) を参照してください。

アプリの構造と作業別の参照先は [サイト構造](../docs/SITE_STRUCTURE.md) にあります。変更に応じたテストと公開の判断は [検証ポリシー](../docs/VALIDATION_POLICY.md)、移行の完了記録と費用条件は [デプロイ・検証の見直し](../docs/DEPLOYMENT_MODERNIZATION.md) を参照してください。

## ローカル実行

Node.js 22.13.0 以上とnpmが必要です。AI資料のPDFを画像化するcollectorにはPopplerの `pdfinfo` / `pdftoppm` が必要です（macOS: `brew install poppler`、Ubuntu: `sudo apt-get install poppler-utils`）。Nodeの接続タイムアウト時に公式資料を代替取得するため、range CLIと監視にはcurlも必要です（macOS・Actions Ubuntuの標準環境に付属）。HTTPS・証明書検証を維持し、curlでも取得できない場合はunknownを保ちます。通常のbuildは外部sourceを取得しません。

```sh
npm install
npm run collect:availability:range
npm run dev
```

品質確認:

```sh
npm test
npm run build
npm run validate:track-batches
npm run validate:tracks
npm run test:smoke
npm run test:smoke:preview
npm run test:pace
```

`master`向けPRとpushの必須checkは `Node 24 validation` です。[検証policy](../docs/VALIDATION_POLICY.md) に従い、Markdownだけはdiff/リンク/whitespace、独立pace/記録集/現地レポートは関連unit/browser、known monitor/schedulerだけは関連unit・実CLI反復・SMTP mock・型検査を行います。共通・availability・tooling・未知/構造差分は全unit/all features/mixed統合/unknown専用を実行します。production appを1回buildし、JSONだけを差し込んだ隔離copyの全file hash（availability以外）を照合します。現地レポートの通信はmockし、実投稿しません。fixture copyは公開せず、成功masterの元artifactだけを公開します。PRでは実収集せず、data公開jobの鮮度/全partition gateと公開監視へ分担します。同じrevisionのbuildとlintは重複させません。ローカルの`test:features`はprebuilt指定なしなら隔離buildします。

`collect:availability:range` は東京の当日から31日分を `src/data/availability/manifest.json` と互換日別JSON、世代付き日別JSON、施設別31日bundleへ生成します。施設詳細の一覧はbundle 1リクエストで取得し、旧manifestの場合だけ日別取得へ戻ります。同じ収集結果から全partitionを作り、鮮度検証時に一致を検査します。配備は世代JSONを先に配置し、公開manifestを最後に切り替えます。manifestはCloudFrontでもcacheせず、世代URLはimmutableです。旧世代は7日保持します。`public/availability` を通じて安定したJSON URLで公開し、日次更新だけではアプリJSや全ページのHTML shellを変えません。ブラウザはmanifestを待たずに画面を起動し、選択日のJSONを並行取得します。同じ日付のデータは画面間で短時間再利用し、開いたままのタブでも後の画面操作でmanifestを再確認し、更新分を取り直します。同一HTML/PDF、月次JSON、WordPress noticeをcacheし、日数分の重複fetchやPDF抽出を避けます。単日debug用 `npm run collect:availability -- --date YYYY-MM-DD` も維持しています。133施設を掲載し、そのうちlegacy 33施設＋夢の島HTML 1施設＋追加10施設（Luna AI 5施設、確認済み有限判定2施設、決定論的HTML表1施設、個人利用ICS 2施設）＋公式日程・休場23施設＋公式Xの久留米1施設の計68施設を日付判定対象とします。これは毎日のpositive件数ではなく、対象日を判定できる実装数です。取得不能・予定未公開・期限切れ・形式変更・AIのkeyless cache missは利用不可にせず「要確認」へ降格します。AIは知多・荻野を`gpt-6-luna` `low`、等々力を`gpt-6-luna` `medium`、広島補助・世田谷を`gpt-5.6-luna` `none`で読み、博多・維新は確認済みhashの有限判定、平塚は更新日・曜日・凡例を検証する公式HTML表の直接判定を使い、時刻付き開放も当該枠内の開始から既定終了までに限定します。施設ごとに公式資料一式を1回入力します。公式資料は順番に取得し、AI読取は最大3件まで同時に実行して結果を施設順に戻します。読取結果は`.cache/availability-ai`（`ITSRUN_AI_CACHE_DIR`で変更）へcacheします。source/prompt/model/effort/schema/対象月全日付がcache keyに含まれ、runtimeにAstraはありません。比較根拠は [`../research/availability/luna-feasibility/gpt6-effort-and-routing-2026-09-24.md`](../research/availability/luna-feasibility/gpt6-effort-and-routing-2026-09-24.md)、内訳と各sourceの意味は [`../docs/AVAILABILITY.md`](../docs/AVAILABILITY.md)、[`../research/availability/ai-adoption-2026-09.json`](../research/availability/ai-adoption-2026-09.json)、[`../research/availability/ai-collector-integration-2026-09.md`](../research/availability/ai-collector-integration-2026-09.md) を参照してください。通常のbuild/devは外部sourceへアクセスしません。

#### 織田フィールドのInstagram補足

MacにインストールされたChromeで、最初の1回だけ `npm run capture:oda-instagram -- --login` を実行し、専用ウィンドウでInstagramにログインして閉じます。通常のブラウザプロファイルとは分かれています。その後は `npm run capture:oda-instagram` で直近75日分の画像・本文（プロフィール先頭の最大24投稿を確認）、`OPENAI_API_KEY` を設定した子プロセスから `npm run draft:oda-instagram` で判定候補を取得できます。既定の保存場所は `~/.local/share/itsrun/oda-instagram` です。必要に応じて `ITSRUN_ODA_INSTAGRAM_DIR` で変更できます。この場所にプロファイル、原画像、`snapshot.json` と `draft.json` が残ります。

`draft.json` の項目は画像と本文で照合し、確認済みの必要な項目だけを `scripts/availability/reviewed-yoyogi-posts.json` に追加してPRで検証します。日次収集は読み込み時に、公式資料の照合済み月であることも確認します。空欄・確定待ちを一般開放として登録しません。自動取得を定時起動する前に、専用プロファイルからの取得と下書き生成を通して確認してください。


`npm run build` はsitemapと日英の全固定ページ・施設詳細ページ用の静的HTML shellも生成します。`test:smoke` は `npm run preview` が `http://127.0.0.1:4173` で起動していることを前提にします。Track Datasetのschema、raw OSM (`../data/osm/tracks.json`、`expansion-candidates.json`、`coverage-followup-2026-08.json`) と公開データの役割、調査・更新手順、既知の制限、ODbL/JAAF/OSM tileの注意点は [`../docs/TRACK_DATA.md`](../docs/TRACK_DATA.md) を参照してください。33施設時点の調査は [`dataset-expansion-report.md`](../research/track-expansion/dataset-expansion-report.md)、51候補への品質優先の追補は [`phase2-expansion-report.md`](../research/track-expansion/phase2-expansion-report.md)、全候補の遡及監査と50施設への補正は [`current-51-audit.md`](../research/track-expansion/current-51-audit.md)、以後の追加判断は [`batches/`](../research/track-expansion/batches/) にあります。

施設を追加・再調査するときは、候補発見、公式source、属性別evidence、個人利用status、availability分類、collector判定、review手順を定めた [`../docs/TRACK_EXPANSION_PLAYBOOK.md`](../docs/TRACK_EXPANSION_PLAYBOOK.md) に従ってください。初期施設も例外にせず、確認できない値は推測せずunknownを維持します。

## 地図のローカル確認

検索地図はLeaflet + OpenStreetMapを使用します。APIキーや地図配信方式の環境設定は不要です。任意で`.env.example`をGit管理外の`.env.local`へコピーし、`VITE_ADSENSE_ENABLED=false`でローカル広告を無効化できます。本番workflowの広告設定は独立しています。

従来の背景・縮尺・クラスタリングを維持し、検索後も使える全域表示、44pxのmarker buttonとkeyboard操作、地図読み込み失敗時の再試行を提供します。地図が失敗しても施設一覧・日付検索・距離順を使えます。OSMの帰属表示を維持してください。

`src/components/TrackMap.vue`が地図の初期化・再試行・resizeを、`src/components/map/leaflet.ts`が描画を担当します。Leafletは遅延loadし、日付・言語変更では地図を再生成しません。

`npm run build`後に`npm run preview -- --host 127.0.0.1 --port 4173`で確認します。`npm run test:smoke`で公開機能を、`npm run test:visual`で従来ページの表示を検証します。検索地図は`npm run test:map`で旧版4172・新版4173を比較します（`ITSRUN_OLD_URL` / `ITSRUN_NEW_URL`で変更可）。帰属、keyboard操作、日付・言語切替、tile通信403からの復帰を確認し、画像と計測JSONを`/tmp/itsrun-map-comparison`（`ITSRUN_MAP_OUTPUT`で変更可）へ出力します。初期表示時間は800msの待機を含む単発の参考値で、厳密な速度比較には使いません。

## マラソンペース表のローカル確認

全施設の日英詳細ページの施設情報直後から、同じ言語のペース表の入力欄（`#pace-detail`）へ移動できます。ペース表の冒頭にも入力欄への案内があり、入力後は `#pace-training` で400m・1kmなどの練習時間を確認できます。施設詳細の初期HTMLにもリンクを含めます。`test:pace` は施設からの遷移・練習時間への移動と設定保持も日英・PC/スマホで確認します。

`/pace/marathon`（英語版 `/en/pace/marathon`）で、目標タイムまたは1kmペースから個人用の通過表と200m・250m・300m・400m・800m・1km・2km・5km・10kmの練習時間を計算できます。ページ冒頭では2:00〜6:30の目標を15分刻みで比較できます。時間台別リンクから移動し、目標の行を選ぶとその詳細へ進みます。スマートフォンでは表内を横スクロールでき、目標列を左端に固定します。比較・詳細とも一定ペースで走った場合の目安です。最後の設定はブラウザ内に保存し、共有リンクの有効な `goal` / `pace` query（秒）があれば優先します。「設定をリセット」で保存値と計算用queryを削除します。画像保存はブラウザ内でPNGを生成し、サーバーや追加依存を使いません。

`VITE_ADSENSE_ENABLED=false npm run build` 後、`npm run preview -- --host 127.0.0.1 --port 4173` を起動し、`npm run test:pace` で比較表の範囲・数値一致・選択とフォーカス・横スクロールに加え、入力・復元・共有・画像保存・日英PC/スマホを確認します。`ITSRUN_BASE_URL` / `CHROME_PATH`で接続先・Chromeを変更できます。スクリーンショットとPNGは `/tmp/itsrun-pace-check` に保存します（`ITSRUN_PACE_OUTPUT`で変更可）。この手順はローカル確認のみでデプロイしません。CIでは影響範囲に応じて `test:features` のpace suiteを実行します。

## AWSプレビュー環境

AWS CDKが、公開アクセスを遮断したS3バケットとOrigin Access Control付きCloudFront Distributionを作成します。独自ドメインやRoute 53は構成しません。

本番domain `itsrun.info` はRoute 53のA/AAAA Aliasから、Previewとは別のProduction CloudFrontで配信します。旧Firebase HostingはDNS rollback確認期間のため残しています。DNS、certificate、CloudFront、移行記録とrollback項目は [`../docs/PRODUCTION_DOMAIN.md`](../docs/PRODUCTION_DOMAIN.md) を参照してください。

```sh
npm run infra:synth
npm run infra:deploy
```

デプロイ後のURLは `cdk-outputs.json` の `VerificationUrl` で確認できます。プレビュー環境を削除する場合は `npm run infra:destroy` を実行します。

PreviewのGitHub Actionsは必要時に `master` から手動実行し、fresh availabilityを生成して既存Previewへcontent-only deployします。push・日次scheduleでの自動実行はありません。`gh workflow run deploy-preview.yml --repo subaru44k/itsrunnew --ref master` で起動でき、別branchはjobをskipします。前回成功時の生成物SHA-256との差分だけをmetadataごとの一括CLI転送でS3へ反映し、変更URLだけをCloudFrontで無効化します。差分なしなら無効化せず、公開ページとService Workerの本文を配備後に照合します。GitHub OIDCの専用role、cache metadata、concurrency、failure handlingは [`../docs/PREVIEW_DEPLOYMENT.md`](../docs/PREVIEW_DEPLOYMENT.md) を参照してください。`infra:deploy`はhosting基盤のみ更新し、contentは別途deployします。

Preview workflowは `VITE_DEPLOY_TARGET=preview` と `VITE_ADSENSE_ENABLED=false` を使用します。広告有効のProduction buildはCloudFrontの `/privacy-region` で日本からの接続と確認できた場合に、クエリなしの日英田中希実記録集でAdSenseを読み込みます。解析設定は共通フッターから変更できます。

## AWS本番環境

ProductionはPreviewとは別の、versioning・retain有効のprivate S3 + CloudFrontとして段階的に構築します。最初はCloudFront default domainでnoindex・GA4無効の確認を行い、Route 53へ既存DNS recordを複製・委任してから`us-east-1` ACM certificateとCloudFrontの`itsrun.info` alternate domainを追加します。最後に旧Firebase Aを先に削除せず、Route 53のA/AAAAをCloudFront Aliasへ原子的に切り替えます。

Productionは成功master validationのexact app artifactを再buildせずに配備します。app変更では収集せず、毎日05:30 JSTと08:15 JSTおよび通常の手動実行はavailabilityだけを収集・検証・配備します。app/data両方の変更はdata成功後にappを公開します。公開後はbyte照合と短い`test:release`を実行し、詳細なfeatureシナリオはCIで確認します。trusted collection stepだけがrepository secret `OPENAI_API_KEY`を使用し、キャッシュがない場合や資料・指示などの入力が変わった場合にLunaへ再推論します。コマンド、OIDC role、GitHub variables、DNS切替、旧Firebaseへのrollbackは [`../docs/PRODUCTION_DEPLOYMENT.md`](../docs/PRODUCTION_DEPLOYMENT.md) を参照してください。

GA4は正式domainに限定し、日本以外・地域判定不能ではアクセス解析の許可後だけ読み込みます。Track Searchの操作event、privacy boundary、GA4管理画面で登録するcustom dimension/key event候補は [`../docs/ANALYTICS.md`](../docs/ANALYTICS.md) を参照してください。緯度・経度、住所、自由入力文字列は送信しません。

`public/service-worker.js`は旧Firebase版のoffline cacheを削除して登録解除する移行専用ファイルです。新サイトのoffline cacheではありません。既存利用者を旧画面に残さないため、移行期間中は`no-cache`で配備します。

## 現地確認レポート

7日間の表示と任意の訪問時間帯を有効にする際は独立APIの `days=7` と `visitSlot` 対応をアプリより先に配備してください。監査とコメント削除の手順は[現地レポートの運用](../docs/FIELD_REPORTS.md)を参照してください。

施設詳細に匿名の利用結果3択＋任意200文字コメントを追加しています。公式availabilityを変更せず、日本時間の今日だけ投稿できます。共有データのため、静的フロントエンドとは別にAPI Gateway / Lambda / DynamoDBを使います。

`npm run reports:install`でAPI依存を準備し、`npm run reports:synth -- -c environment=preview`、`npm run reports:deploy -- -c environment=preview`で独立stackを配備します。出力API URLを`VITE_FIELD_REPORTS_API`へ設定してbuildします。未設定では投稿を無効化します。Productionは別stack・別データです。既存schedule backendは追加しません。

単体テストは`npm test`、起動済みPreviewの機能検証は`npm run test:reports`。制限、保存期間、モデレーション、GitHub変数と配備手順は[FIELD_REPORTS.md](../docs/FIELD_REPORTS.md)を参照してください。

## AvailabilityのAI読解調査

availabilityのAI読解を人手で評価するローカル入力画面は、リポジトリルートから `python3 research/availability/luna-feasibility/annotator.py` で起動します。`http://127.0.0.1:8766` で保存資料を見ながら判定を入力し、既存の判定表へ保存できます。Python 3標準ライブラリのみで動き、APIキーは不要です。公開アプリのbuild・配備対象には含みません。使い方と検証は[調査README](../research/availability/luna-feasibility/README.md)を参照してください。

## availabilityに関わる変更時のdaily更新検証

変更に対応するgateは[VALIDATION_POLICY.md](../docs/VALIDATION_POLICY.md)で選択します。共通/availability変更は `npm run test:daily:fixtures` で当日mixed 4statusの統合smokeと全unknown専用を実行します。PR CIの通常gateは外部収集を含みません。collectorや新しい配備境界の調査が必要な場合だけ、配備なしの `npm run test:daily` を使い、実収集・鮮度/全施設・buildまたはprebuilt copy・PC/スマホ統合を確認します。両診断は隔離workspaceを使い、checkoutやAWSへ配備しません。同じPR revisionの成功CIを理由なくローカルで繰り返しません。Chrome/Poppler/API test依存は対象検証に必要なときだけ準備します。

日次deployは`validate:availability:fresh`を収集直後に実行し、古い・不完全なデータや合成fixtureの公開を拒否します。失敗調査と公開後の確認手順は[DAILY_VERIFICATION.md](../docs/DAILY_VERIFICATION.md)を参照してください。

### 正規URLの検証

日付未指定のホームURLはそのまま今日を表示します。通常の施設リンクはqueryなしのhrefを持ち、通常クリックでは選択済みの日付・地点を引き継ぎます。条件込みの共有は遷移後のアドレスバーURLで行えます。`test:smoke`は日英・PC/スマホで正規href、日付自動付与なし、未来日・地点の引継ぎと再読込を検証します。

固定ページのmetadataは`src/data/page-metadata.json`からrouterと全固定ページのHTML shellへ供給します。Productionの固定ページrewriteを変更する場合は、contentを先に配備してから、既存domain・certificateを維持したRouteFunctionのみのCDK更新を行います。詳細は[`PRODUCTION_DEPLOYMENT.md`](../docs/PRODUCTION_DEPLOYMENT.md)を参照してください。

## Availabilityの公開方式変更を検知する監視

`npm run monitor:availability -- --published-url https://itsrun.info` で公開generationの31日分を読み、施設別状態を比較します。通常monitorは再収集・AI呼び出しをせず、利用者へ実際に公開されている結果を監視します。監視時刻とデータ生成時刻を分け、同じ公開世代の繰り返し確認も安全に扱います。外部Schedulerの09:15 JST起動と10:15 JSTのGitHub cron fallbackを使い、異常/復旧通知と履歴を維持します。引数なしのCLIだけは手元のcollector診断用に独立収集します。外部Schedulerの認証・実起動・公開を検証し、定時データ更新を05:30 / 08:15 JSTで有効化しました。09:00 JSTの通常公開完了を目標にします。設定は [監視](../docs/AVAILABILITY_MONITORING.md) と [定時起動](../docs/AVAILABILITY_SCHEDULER.md) を参照してください。

GitHub Actionsの `Availability monitor` は外部Schedulerで09:15 JST、GitHub fallbackで10:15 JSTに公開データの取得/解析異常、判定日数の減少、Production更新停止を検知し、新規・変化・復旧だけGmailから通知します。Secrets `AVAILABILITY_SMTP_USER`、`AVAILABILITY_SMTP_APP_PASSWORD`、`AVAILABILITY_ALERT_TO` とvariable `AVAILABILITY_MONITOR_ENABLED=true` が必要です。状態はメール成功後にartifactへ保存し、同じ施設障害の繰り返し通知を抑えます。Python 3標準ライブラリとGitHub CLIを使用し、`npm run test:monitor:email` は実送信なしで送信処理を検証します。設定・監視範囲・障害復旧と残る制限は [AVAILABILITY_MONITORING.md](../docs/AVAILABILITY_MONITORING.md) を参照してください。

## 静的施設情報の自動再確認

`Facility reverification` workflowは毎週日曜11:15 JSTに登録済みの公式施設・個人利用資料を取得し、本文変更、redirect、期限到来を確認します。新しい公式資料の検索は各施設につき365日ごとに行い、1回の実行では最大20施設です。確認には `gpt-6-luna` の `xhigh` を使います。本文を読めた公式sourceは値が変わらなくても `verifiedAt` を更新します。この日付は公式資料の読取日であり、全属性を確定した日ではありません。確認日だけのpushはS3に配置し、施設ページのCloudFront invalidationは省略して通常のcache期限を待ちます。確定値を変更する場合は原文引用・属性型・独立した再判定を通過した差分だけをPRへ入れ、`Node 24 validation`成功後に自動マージします。全ての既知資料を28日間読めない場合は個人利用statusを `unknown` に下げます。facility ID、名称、座標、日別availabilityはこのworkflowで自動変更しません。

workflowには既存の `OPENAI_API_KEY` に加え、このrepositoryだけにインストールしたGitHub Appの `REVERIFICATION_APP_CLIENT_ID` と `REVERIFICATION_APP_PRIVATE_KEY` secrets、およびrepositoryのauto-merge設定が必要です。GitHub Appへはrepository Contents・Pull requestsのwriteだけを付与します。source fingerprintと暦年の保守的なAPI費推計は `automation/facility-reverification-state` branchで保持し、推計$4.80に達した年は新たなAI確認を止めて未処理対象を繰り越します。reportはActions summaryと90日保持のartifactに残します。2026-09-26の133施設試走、検索料の実測と年間見積もりは[初回試走レポート](../research/track-expansion/reverification-initial-trial-2026-09-26.md)を参照してください。

外部APIを使わないローカルの回帰検証は `npm run test:reverification`。APIキーを環境変数へ設定した上で `python3 scripts/reverification/trial.py --output .cache/reverification/new-trial.json` を実行すると、公開データを変更せず133施設を再試走できます。既存のoutputを指定すると完了分は再利用されます。

AI availabilityのcacheは施設ID・全対象日・内容を検証して再利用します。不完全な回答は不足日だけ再読解（1施設最大2回のrequest）し、完全な結果のみ保存します。残る欠落・検証落ちは「公開期間外」ではなく解析失敗としてunknownを維持します。詳細は[AVAILABILITY.md](../docs/AVAILABILITY.md#ai-official-packet-collector)を参照してください。

博多の森補助競技場は現在、資料hashで照合する確認済み2026年10月日程を使用します。資料変更時は要確認へ落とし、[確認資料](scripts/availability/fixtures/hakata-reviewed-provenance.md)に従って新しい月表をレビューします。

PDF collectorは `pdfjs-dist` 同梱CMap・標準font・wasmをローカルで使用します。練馬の画像形式の週間表は[確認済み資料と更新手順](scripts/availability/fixtures/nerima-20261013-provenance.md)に従い、資料hashを照合して公開範囲だけを判定します。

公式サイトがHTTP 200で全面メンテナンス画面を返す場合も、収集時にfetch_failedとして要確認を維持します。AIの公式資料取得失敗と読取失敗を区別し、停止中の予定を古いcacheだけで再公開しません。2026-10-23の調査根拠は[施設別記録](scripts/availability/fixtures/outages-20261023-provenance.md)、練馬の最新確認表は[10月30日版](scripts/availability/fixtures/nerima-20261030-provenance.md)を参照してください。

Availabilityの原資料変更対応は `scripts/availability/recovery-20261026.test.ts` と同fixture provenanceを参照してください。戸田の冬季表は専用利用枠・休場だけを採用し、夏季個人開放を外挿しません。国府台の10月画像表と博多の10月21日版（10・11月）は確認済みhashだけを採用します。維新は公式お知らせ一覧と修繕条件画像も確認します。公開後smokeは初回route完了後にメニューを操作します。

維新補助は公開後にAI回答の揺れが判明したため、`reviewed-ishin.ts` の確認済み2026年10・11月の有限判定へ切り替えました。明示開放17日・明示休場2日・11/26〜28修繕条件を全原本のURL/hash一致時だけ採用し、空欄・大会時間しかない日はunknownです。芝生部分の制限だけでトラックを一部利用扱いにせず、11/26の直線レーン制限は保持します。未知資料をAI/cacheへ戻さず、月またぎでも必要月と全共通条件を照合し、12月へ外挿しません。原本4画像・metadata fixtureと `reviewed-ishin.test.ts` で判定・guard・API非呼出を検証します。

GA4の送信リクエスト生成確認は `node scripts/analytics-smoke.mjs`（既定 `https://itsrun.info`）。実際のgtag.jsを読み、collectを送信前に遮断して日本の初回・海外の同意・遷移・再訪・拒否、利用根拠と要確認理由の展開、公式資料と補足投稿のクリックを確認します。日本の実際のCloudFront判定は `ITSRUN_USE_LIVE_REGION=true`、ローカルのproduction buildは `ITSRUN_ASSET_URL=http://127.0.0.1:4173` で検証できます。Previewは `ITSRUN_BASE_URL=https://... ITSRUN_EXPECT_ANALYTICS=false node scripts/analytics-smoke.mjs`。GA4取り込みの検証ではありません。Chrome指定は既存smokeと同じ`CHROME_PATH`です。

`test:smoke`と`test:pace`はPC・スマホを別プロセスで2並列実行します。各workerの検証項目は維持し、両方の完了を待って失敗を集約します。低リソース環境や速度比較には`ITSRUN_BROWSER_WORKERS=1 npm run test:smoke`（または`test:pace`）で直列実行できます。dailyと配備前後のsmokeにも適用されます。

公式サイトの実収集をせず、古いavailability snapshotにも依存せず公開画面を確認する場合は、`npm run test:smoke:fixtures`を使います。当日基準のmixed 4statusを一時workspaceで生成・buildして全smokeを行い、checkoutのデータ・distは変更しません。

国府台の現行確認資料は[10/30取得の10月版](scripts/availability/fixtures/kohnodai-20261030-provenance.md)と[10/31取得の11月改訂版](scripts/availability/fixtures/kohnodai-20261031-provenance.md)です。11/15の予備予約削除を原本で確認し9〜21時開放とします。対象月・年・hash一致時だけ判定し、未知PDFは再確認までsource_changedを保持して文字parserへfallbackしません。

平塚の[10/31更新表](scripts/availability/fixtures/hiratsuka-20261031-provenance.md)は10/30開始のまま11/2午前・昼の予約が解除されています。表の月・先頭日と更新年から開始日を求め、更新日が表の範囲内にあることと全行の連続日・曜日を確認します。更新日を先頭日と同一視せず、掲載外や不整合はunknownを維持します。


2026-11-01の知多は11月PDFの代わりに改修告知を掲載しており、`reviewed-chita.ts` が公式本文のURL/hash・施設identity一致時だけ11/1専用利用と11/3〜2027/3/31改修を利用不可にします。11/2と再開後はunknownを維持します。text-onlyの改修資料は未知hashでsource_changed、AI fallbackなし。通常の月間PDFのAI経路は維持します。和田堀の12月原本はA3で旧固定座標から日付欄が外れるため、`reviewed-wadabori.ts` が確認済み2PDFのhashと2026年12月だけを有限判定します。全124枠、第二の空欄トラック限定・昼の閉鎖条件、12/29以降の年末休みを保持し、未知12月PDFは停止します。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/availability-20261101-provenance.md`、回帰は `chita-20261101.test.ts` と `wadabori-202612.test.ts` に保持します。

## 追加選手の記録集

記録集メニューから本田桜二郎（`/ojiro-honda/index`）、増子陽太（`/yota-mashiko/index`）、新妻遼己（`/haruki-niizuma/index`）のページへ進めます。各ページに `/en/` 版のURLもあり、本文は日本語です。年度・種類・大会名／種目／区間／所属の検索、公式結果へのリンクを提供します。駅伝は45出走を追加し、区間・距離・所属・区間記録・区間順位、同順位と公式の区間新記録を表示します。詳細は[駅伝の収集報告](../research/athlete-archives/ekiden-report.md)を参照してください。静的JSONの更新範囲と出典は [収集報告](../research/athlete-archives/2026-11-01-report.md) を参照してください。`npm run build`（型検査込み）、`npm test`、`npm run test:smoke` でデータ・ルート・検索を検証します。

追加URLを既存のProductionへ公開する際は、content配備に加え、`page-metadata.json`を読み込むCloudFront Functionの既知route定義も反映する必要があります。content-only配備だけでは追加URLのHTML shellへrewriteされません。

2026-11-02は公式原本を再確認し、知多の期限切れ11/1告知・10月PDF削除後の改修告知、博多の11月単独PDF、維新補助の新11・12月画像、国府台の12月60729.pdfを有限判定へ追加しました。知多11/2はunknown、博多12月は掲載外、維新の空欄・大会時間のみ・12/29〜31はunknownを維持します。維新11/26〜28の逆走5〜8レーン制限、国府台12/12の13〜14時一般開放と休場21・28〜31日を保持します。旧資料の判定は変更せず、新資料はURL/hash・年月・既存の公式利用方針一致時だけ採用し、未知資料へfallbackしません。原本・全日程の確認根拠と回帰は `scripts/availability/fixtures/availability-20261102-provenance.md`、`recovery-20261102.test.ts`、`kohnodai-202612.test.ts` に保持します。

記録集の県総体・地区予選・新人大会等の補足は`src/data/regional-results.json`、駅伝は`ekiden-results.json`に保存し、出典と原本hashは`research/athlete-archives/`で管理します。2026年11月2日確認分は本田61件・増子43件・新妻72件（DNSを含む）。5選手共通の大会名表示は`competition-label.ts`と`competition-names-ja.json`で日本語・カタカナに統一し、元の大会名でも検索できます。

練馬の2026-11-02更新表は祝日前倒しで11/2〜11/9の8日24枠を掲載しています。原本・凡例を照合し、11/6朝の陸上トラック優先、11/5・6・9昼の緑レーン限定、11/6・9午後の半面開放を保持して有限判定します。冬季9〜17時で、掲載外・未知資料はunknownのままです。原本・確認根拠は `scripts/availability/fixtures/nerima-20261102-provenance.md`、全24枠・境界・変更guardの回帰は `nerima-20261102.test.ts` に保持します。

上柚木の10/23更新PDFに重ねた公認更新工事の休場告知を、`reviewed-kamiyugi.ts`で原本hash一致時だけ判定します。2026/11/2〜2027/2/28（予定）の119日は利用不可で、表の「ー」を閉鎖と解釈したものではありません。2026年URLの年またぎ発見は当該URLと告知期間だけ許し、取得後のhashで検証します。休場前の表は既存判定を保持し、11/2以降の未知資料はsource_changed、再開後の利用可は推測しません。原本・確認根拠は `scripts/availability/fixtures/kamiyugi-20261102-provenance.md`、全119日と境界・差替えguardは `kamiyugi-20261102.test.ts` に保持します。

公開後の`npm run test:release`はトラックに加え、配備した成果物に含まれるランニングコースの件数・日英route・起動も検証します。共有TypeScriptの可否判定には既存依存のtsx loaderを使います。

平塚の[12/18更新表](scripts/availability/fixtures/hiratsuka-20261218-provenance.md)は改修工事の要約表と公式告知を照合し、告知に明記された2026/12/14〜2027/2/19を利用不可とします。期間外の利用可否は要確認です。

### 本番の利用予定が急減したとき

Productionのデータ公開前に前回と同じ日付を比較します。停止・急減通知を受けたら、該当runのsummaryと `availability-drops` を確認し、[判定条件と復旧手順](../docs/AVAILABILITY_MONITORING.md#各データ公開時の急減通知)に沿って公式資料と照合してください。

公式日程の更新候補と服部緑地の公開投稿の確認は[公式日程の追加照合](../docs/AVAILABILITY.md#公式日程の追加照合)を参照してください。投稿取得にはローカルのGoogle Chromeが必要です。

## 公式Xによる個人利用情報の補足

MacのChromeで `itsrunnew/` から `npm run capture:track-x` を実行する。朝7時に織田Instagramと同じ日次処理で秋留台・舎人・久留米・浦安を取得し、8時30分発表の久留米は10時30分にも `npm run capture:track-x -- kurumea7` で確認する。専用プロファイルと実行ごとの投稿・画像は `~/.local/share/itsrun/track-x/` にだけ保存する。表示された投稿は一部で、最新順とは限らない。投稿なし・画像欠落・取得失敗から利用可否を推測しない。

`scripts/availability/capture-track-x.mjs` の今回のsnapshotと原画像を照合し、投稿別のURL・日時・ハッシュを `reviewed-x-posts.json`、明示された日付・時間・制限を `reviewed-x.ts` に記録し、テストとともにPRで更新する。クラウドの `range.ts` は公式サイトからアカウントへのリンクを再確認し、休場・当日の個別判定を保護して適用する。秋留台は月表、舎人は週表、久留米は本場当日、浦安は変更告知を照合する。Mac停止中も公開済みの確認済み日程と通常のWeb収集は有効。新規投稿・訂正は反映されず、対象日を過ぎた投稿を延長しない。

## 公式資料の定期巡回

Macの既存ジョブで7時に織田、服部緑地のInstagramと公式Xを確認し、10時30分と17時30分に公式資料の変更・公開異常を調べます。[巡回と自動復旧の手順](../docs/AVAILABILITY_MONITORING.md#資料の更新と自動復旧)に従います。ChromeとPython 3.11を使用します。Xと服部緑地の画像認識にはmacOS Visionを使います。初回だけ以下で専用環境を用意します。

```sh
python3 -m venv ~/.local/share/itsrun/vision-env
~/.local/share/itsrun/vision-env/bin/python -m pip install --only-binary=:all: pyobjc-framework-Vision==13.1
```

`npm run capture:track-x` または `node scripts/availability/capture-hattori-instagram.mjs --recent` が出力した今回のディレクトリを `node scripts/availability/social-review.mjs RUN_DIRECTORY` に渡します。1時間以内のsnapshot、アカウント・URL・投稿時刻・画像ハッシュを確認し、review.jsonに文字・位置・日付・時間・注意事項の候補を保存します。不完全な取得、OCRエラー、8時45分以降の久留米の当日投稿欠落は再確認します。表示順やOCRだけで枠を確定せず、必ず原本を照合します。取得物は私有ディレクトリに残り、リポジトリや公開物には含めません。

公式巡回から更新した三郷の月替わり・瑞穂北の資料差し替えは[照合記録](../docs/AVAILABILITY.md#巡回からの修正例)を参照。検索・詳細の共用枠には三郷の1レーン使用禁止も表示します。

織田フィールドの1月の承認枠（一般開放・利用不可・要確認）は [承認・本番管理画面・配信手順](../docs/ODA_APPROVAL_RELEASE.md)を参照。ローカルで `node_modules/.bin/vitest run infra/oda/api.test.mjs scripts/availability/oda-release.test.mjs` を実行すると、定期開放の変更、公式休場の保護、取消、承認PRと配信確認を外部書き込みなしで検証できます。

織田の承認だけの変更は `node --test scripts/availability/oda-boundary.node.mjs` で検証します。公開ボタンで処理を起動し、公開中の親世代が新鮮なら対象月の織田だけを再取得します。再利用・取消・期限切れは `node_modules/.bin/vitest run scripts/availability/oda-refresh.test.mjs` で検証できます。

差分配信で使用するS3転送の並列数はGitHub Actions上の一時設定です。ローカルのAWSプロファイルは変更しません。

織田フィールドの写真投稿試験は管理者限定。審査済みの複数月・複数出典と日次照合は [織田の配信手順](../docs/ODA_APPROVAL_RELEASE.md) を参照してください。

織田フィールドの施設詳細の写真投稿は本番オリジンから専用の受付 API に送信します。ローカルの表示確認では通信をモックし、テストで一般受付や AI を呼び出さないでください。写真だけで投稿でき、撮影日は任意です。X の DM は手動で取り込みます。

公開フォームのモック検証はビルド後に `node_modules/.bin/vite preview --port 4189` を起動し、別端末から `node scripts/check-oda-photo.mjs` を実行します。
