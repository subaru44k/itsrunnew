# ItsRun サイト構造

この文書は、新しい作業セッションがコード全体を最初から調査せずに、サイトの構造・責務・制約を把握するための基準資料です。実装を変更したときは、ルートの [`AGENTS.md`](../AGENTS.md) の指示に従ってこの文書も更新してください。

## 1. リポジトリとアプリケーションルート

Gitリポジトリのルートはこの文書の親ディレクトリです。実際のWebアプリとCDKコードは `itsrunnew/` 以下にあります。npm、Vite、テスト、CDKの各コマンドは原則として `itsrunnew/` で実行します。

このリポジトリには、公開後も古いfeature branchや複数のworktreeが残ることがあります。そのため、現在checkoutされているファイルをそのまま「公開中の状態」とみなしません。checkout中の実装を調べる場合はそのrevisionの `itsrunnew/src/data/tracks.json` を正本とし、公開中サービスについて調べる場合はproduction deploymentのrevisionを先に特定します。deploymentの証拠を確認できない場合は少なくとも `origin/master` と比較し、どのrevisionの件数かを明示します。施設数はhistorical report、`33→51` のような拡張履歴、availability生成物から推測せず、対象revisionの `tracks.json` の配列長と住所から算出します。

主要技術は次のとおりです。

- Vue 3.5 + Composition API + TypeScript
- Vite 7
- Vuetify 4 + Material Design Icons
- Vue Router 4
- Pinia 3
- Vue I18n 11
- Day.js
- Leaflet 1.9 + OpenStreetMap tiles
- PDF.js (`pdfjs-dist`) 6（availability collectorの座標付き文字抽出。ブラウザbundleには含めない）
- VitestおよびPlaywright Core
- AWS CDK 2（Production / PreviewのS3 + CloudFront、独立した現地レポートAPI）

開発・build・collector実行には Node.js 22.13.0 以上とnpmを使用します。

フロントエンドと公式availabilityは静的ファイルです。Firebase・ユーザー認証・schedule APIはありません。匿名の現地レポートだけは独立したAPI Gateway / Lambda / DynamoDBを使います。

## 2. 実行時の全体像

```text
index.html
  -> src/main.ts
     -> Pinia / Vue I18n / Vuetify / Vue Routerを登録
     -> src/App.vue（全ページ共通のヘッダー、ナビゲーション、フッター）
        -> src/router.ts
           -> src/views/*.vue
              -> src/components/*
                 -> src/store.ts または src/model/*
```

`src/main.ts` が唯一のブラウザエントリーポイントです。グローバルCSSは `src/styles.css`、VuetifyのテーマとMDI設定は `src/plugins/vuetify.ts`、翻訳初期化は `src/i18n.ts` が担当します。

## 3. ディレクトリと責務

```text
itsrunnew/
├── index.html                 ViteのHTMLエントリー、メタ情報、アクセス解析タグ
├── package.json               依存関係と開発・検証・デプロイコマンド
├── vite.config.ts             Vue/Vuetifyプラグイン、@エイリアス、ビルド対象
├── src/
│   ├── main.ts                Vueアプリの起動
│   ├── App.vue                共通シェル、メニュー、言語切替、フッター
│   ├── router.ts              全ルート、SEOメタ情報、言語、ハッシュスクロール
│   ├── store.ts               Pinia状態、日付生成、情報なしスケジュール、ペース選択
│   ├── data/legacy-facility-guides.json  統合した旧3施設のlocale keyと地図URL
│   ├── data/page-metadata.json 固定ページのpath・日英metadata（routerとHTML shellで共有）
│   ├── data/facility-guidance.json  主要6施設の日英利用条件・公式確認導線・個別metadata
│   ├── data/running-courses.json 公式確認済みのランニングコース（Track Datasetから分離）
│   ├── data/availability/running-courses.json コース可否の週次snapshot
│   ├── model/course-availability.ts コース可否schema・期限/日付判定
│   ├── services/course-availability.ts 静的コース可否取得
│   ├── data/tracks.json       公式情報で検証済みの公開用Track Dataset
│   ├── data/nozomi-results.json 田中希実選手の2020年以降の大会結果
│   ├── data/ryuji-results.json  三浦龍司選手の2020年以降の大会結果
│   ├── data/availability.json 単日debug・後方互換用availability dataset
│   ├── data/availability/    公開manifest、互換日別JSON、世代別の日別/施設別JSON
│   ├── styles.css             全体CSSと旧サイト再現用のVuetify 4補正
│   ├── i18n.ts                日本語・英語のVue I18n設定
│   ├── locales/               ja.json / en.json
│   ├── views/                 ルート単位のページ（TrackSearch / TrackDetail / CourseDetailを含む）
│   ├── components/
│   │   ├── CanonicalLink.vue 通常リンクの正規hrefとクリック時の検索条件引継ぎ
│   │   ├── LinkIcon.vue      外部リンク・内部遷移の自作inline SVG（文字色を継承）
│   │   ├── AdsDisplay.vue     共通広告serviceの準備後に表示するAdSenseスロット
│   │   ├── PrivacyConsent.vue GA4へのアクセス解析同意
│   │   ├── FacilitySchedule.vue 品質別の個人利用予定・判断カード・統合した日付詳細slot
│   │   ├── FieldReports.vue   対象日レポートの閲覧・匿名当日投稿・計測
│   │   ├── CourseFacts.vue   周回距離・路面・利用条件の共通表示
│   │   ├── CourseStatus.vue   コース利用可否・制限・確認日
│   │   ├── NearbyCourses.vue  15km以内の近隣ランニングコース（最大3施設）
│   │   ├── TrackMap.vue       地図の遅延初期化、失敗表示、再試行、resize
│   │   ├── map/               Leafletの描画・クラスタリング、地図の型とmarker button
│   │   ├── schedule/          週間表、ページ送り、状態アイコン
│   │   └── laptime/           マラソン比較表、日英文言、CanvasによるPNG出力
│   ├── model/                 ペース表、トラック型・距離・経路URL、代替候補ranking
│   ├── services/              同意状態、GA4の遅延loadと同意済みevent
│   └── plugins/vuetify.ts     Vuetifyテーマとアイコン設定
├── backend/field-reports/      レポートAPI・DynamoDB保存・入力/連投制限・独立lockfile
├── public/                    favicon、manifest、robots、ads.txt、旧service worker退役用script、状態画像、availability生成先へのsymlink
├── scripts/
│   ├── browser-check.mjs      各feature/統合smokeをPC/スマホで最大2並列実行・成否を集約
│   ├── feature-smoke.mjs      記録集/施設予定の独立ブラウザsuite
│   ├── archive-smoke.mjs      5選手の記録集の検索・年度・駅伝・出典導線
│   ├── test-viewports.mjs     browser workerのviewport選択
│   ├── validation-scope.mjs   Markdown／独立機能／known ops／共有・未知の検証境界
│   ├── validation-unit.mjs    独立機能・opsのunit選択。未知scopeは全unit
│   ├── unknown-availability-smoke.mjs 全unknownの検索・要確認・日付・近隣候補
│   ├── smoke.mjs              公開機能のブラウザスモークテスト
│   ├── facility-schedule-smoke.mjs 日英・品質別予定と情報密度・詳細開閉のブラウザ検証
│   ├── daily-check.mjs        一時workspaceでdaily実収集／合成データのbuild・smokeを検証
│   ├── daily-fixtures.mjs     戸田利用不可・4status／全unknownの回帰データ
│   ├── smoke-preview.mjs      Vite Previewの起動・終了を含むsmoke wrapper
│   ├── pace-smoke.mjs         個人用ペース表の入力・保存・共有・PNG・日英responsive検証
│   ├── generate-public-pages.mjs tracks.jsonから日英URLの標準sitemapを生成（hreflangはHTML metadataで提供）
│   ├── generate-track-route-shells.mjs build後に日英固定ページ・施設詳細HTML shellを生成
│   ├── deploy-preview.sh      Preview対象をguardした差分content配備
│   ├── deploy-production.sh   Production対象をguardした差分content配備
│   ├── deploy-content.mjs     app/data別の所有prefix・hash差分・順序付きS3更新とCloudFront無効化
│   ├── release-scope.mjs      検証範囲と独立したapp/dataの公開要否
│   ├── release-artifact.mjs   検証済みappのSHA/run ID/全file hashを固定・照合
│   ├── production-release.mjs 成功master検証の選択・旧job拒否・artifact復元・schema/施設ID照合
│   ├── release-smoke.mjs      公開後のroute/asset/日英PC・スマホ起動確認（コースも含む）
│   ├── publication-summary.mjs 公開前/部分更新/公開済み・確認失敗の区別
│   ├── facility-date-only.mjs pushの施設source確認日だけの差分を検出し無効化を遅延
│   ├── verify-deployed-content.mjs 公開URLの本文をdistと照合
│   ├── deployment-summary.mjs GitHub Actions run summary生成
│   ├── deployment.test.ts     workflow/deploy contract test
│   ├── validate-tracks.mjs    raw OSMと公開Track Datasetの整合検証
│   ├── validate-track-batches.mjs 候補台帳の全件disposition・件数整合検証
│   ├── scheduler/             LambdaのGitHub App署名・限定repository_dispatch
│   ├── availability/          HTML/calendar/JSON/WordPress notice/fixed/PDF/AI/ICS collector、range/cache、config、fixture、unit test、独立収集監視・Gmail通知
│   ├── reverification/        静的施設資料の初回試走、週次変更検知、Luna xhigh照合、出典探索、保守的な公開差分とPythonテスト
│   ├── map-compare.mjs        地図の旧新PC/スマホ比較・帰属・keyboard操作・障害復帰
│   └── visual-compare.mjs     広告なし旧版との全画面比較
└── infra/
    ├── field-reports-app.ts                独立Preview/ProductionレポートAPI stack
    ├── app.ts                              hosting CDKアプリのエントリー
    ├── itsrun-preview-stack.ts             S3、CloudFront、静的ファイル配備
    ├── scheduler-app.ts / itsrun-scheduler-stack.ts 定時起動専用の独立stack
    ├── automation-app.ts                   deploy role専用CDKエントリー
    ├── itsrun-preview-automation-stack.ts  master限定Preview GitHub OIDC role
    ├── itsrun-production-stack.ts          retained S3、CloudFront、route/404、任意の正式domain
    ├── itsrun-production-dns-stack.ts      Route 53 public Hosted Zone
    ├── itsrun-production-certificate-stack.ts us-east-1 ACM certificate
    └── itsrun-production-automation-stack.ts master限定Production GitHub OIDC role

data/osm/
├── tracks.json                    初期範囲のOverpass raw research data
├── expansion-candidates.json      拡張範囲で選別・clusterしたOSM/Nominatim evidence
└── coverage-followup-2026-08.json 追加漏れ横断再監査で採用したOSM object evidence

research/
├── availability/
│   ├── availability-sources.json  Track Dataset全133施設のavailability source調査データ
│   ├── availability-research.md   「今日利用可能」機能の調査と拡張追補
│   ├── pdf-collector-validation.md PDF collectorのlive比較・format・coverage
│   ├── html-calendar-collector-validation.md HTML/calendar/fixed拡張9施設のlive比較・coverage
│   ├── high-confidence-collector-validation-batch-2-2026-09.md 6施設の追加collector、source、safe semantics、coverage検証
│   ├── ai-adoption-2026-09.json       追加10施設の試行評価と採用基準
│   ├── ai-collector-integration-2026-09.md AI source identity、cache、運用境界
│   └── luna-feasibility/           AI読解の人手判定、試行記録、ローカル入力・採点・shadow試験
├── nozomi-tanaka/
│   ├── 2025-trial-results.json    田中希実選手2025年出走の出典・確度付き試験収集データ
│   └── 2025-trial-report.md       収集結果、情報源、継続更新方式の評価
├── ryuji-miura/
│   └── 2020-onward-report.md      三浦龍司選手2020年以降の収集範囲・出典・制限
└── track-expansion/
    ├── batches/                    batch単位の候補・属性evidenceとreview report
    ├── dataset-expansion-report.md 33施設時点のcoverage・PDF・pipeline評価
    ├── phase2-expansion-report.md  51候補への品質優先拡張（現在50施設）
    ├── current-51-audit.md         全51候補の遡及品質監査
    ├── reverification-luna-evaluation-2026-09-26.md 施設再確認向けLuna各推論設定の公式資料試験と費用試算
    ├── reverification-initial-trial-2026-09-26.md 133施設の初回試走・検索試料・年間運用費と限界
    ├── coverage-gap-followups.*    完了済みbatchで採否記録がない未掲載施設の引継ぎ台帳
    └── track-source-audit.json     施設別のsource監査台帳

docs/TRACK_EXPANSION_PLAYBOOK.md  候補発見から公開・再検証までの施設追加品質ゲート
docs/archive/agent-model-routing-2026-09-23.md  旧モデル設定と委譲方針の退避記録

.github/workflows/
├── node-validation.yml          master向けPRとmaster pushのNode 24検証
├── deploy-preview.yml           masterから必要時だけ手動実行するPreview content deploy
├── deploy-production.yml        成功master検証のartifact公開と手動/定時availability更新
├── availability-monitor.yml     公開データ監視・履歴artifact・異常/復旧メール
├── configure-scheduler.yml      master限定の既存App認証登録と実dispatch確認
└── facility-reverification.yml  週次の静的施設資料監視・出典探索・自動更新PR
```

`dist/`、`cdk.out/`、`cdk-outputs.json`は生成物であり、実装の正本ではありません。

## 4. 共通レイアウトとナビゲーション

`src/App.vue`には次の共通UIがあります。

- PCではアプリバー内のドロップダウンメニュー、スマートフォンでは一時表示のナビゲーションドロワー。
- 東京都の競技場、神奈川県の競技場、ラップタイム、記録集へのメニュー。
- サイト名と「近くの練習場所を探す」はTrack Searchホームへ、東京都・神奈川県メニューの織田・夢の島・駒沢・等々力は対応するtrack詳細へ移動する。「織田フィールド」は `/tracks/yoyogi-park-athletic-track` の施設詳細へ遷移する。PC・スマホで同じ導線を使用し、ホーム本文にも利用情報への直接リンクを置く。
- 日本語と英語を現在のパス・query・hashを維持して切り替えるボタン。
- 本文先頭に、日本以外・地域判定不能で解析設定が未回答の場合だけ表示するアクセス解析同意バナー。フッターから地域にかかわらず解析設定を開ける。
- `router-view`で描画される本文。
- 要望送付先と、2019年からブラウザの現在年までを示す著作権表示を含む2段構成のフッター。

リンク末尾の装飾は`components/LinkIcon.vue`にまとめます。ItsRun用に自作した幾何学的なinline SVGで、外部リンクは別ウィンドウ型（`external`）、内部遷移は右向きシェブロン（`next`）です。文字の矢印や外部リンク用アイコンフォントをこれらの導線には使いません。`currentColor`でボタン/リンクの文字色を継承し、`aria-hidden="true"` / `focusable="false"`で装飾を読み上げ・Tab順へ追加しません。配信画像・外部ライブラリ・フォントへの追加依存はありません。検索の公式導線/詳細リンク、施設詳細の公式案内、コース詳細/制限の出典、施設・ペース表間の内部導線が共通利用します。リンク先・別タブ・選択日/基準地点の引継ぎは従来のままです。週送りなど既存の操作アイコンは引き続きVuetify MDIを使います。

旧Vuetifyサイトとの見た目を維持するため、`src/styles.css`が文字サイズ、行間、段落余白、コンテナ幅、余白ユーティリティ、フッター寸法を補正しています。通常のVuetify 4既定値へ無条件に戻さないでください。

## 5. 公開ルート

固定ページのpath・title・descriptionの正本は `src/data/page-metadata.json`、componentの対応とルーティングは `src/router.ts` です。各ページは日本語パスと、同じ末尾に `/en/` を付けた英語パスを持ちます。

| 日本語 | 英語 | View | 用途 |
|---|---|---|---|
| `/` | `/en/` | `TrackSearch.vue` | 陸上トラック・ランニングコース検索（ホーム） |
| `/tracks` | `/en/tracks` | redirect | queryを維持してTrack Searchホームへ移動する互換URL |
| `/tracks/:trackId` | `/en/tracks/:trackId` | `TrackDetail.vue` | 個人利用予定・確認方法、選択日詳細、施設仕様、公式導線と周辺候補 |
| `/courses/:courseId` | `/en/courses/:courseId` | `CourseDetail.vue` | 周回距離・路面・通常の利用条件、公式コース図、周辺トラック |
| `/tracks/guide` | `/en/tracks/guide` | `TrackGuide.vue` | 検索基準地点、利用状況、トラック条件の読み方 |
| `/oda-field` | `/en/oda-field` | redirect | 同じ言語の `/tracks/yoyogi-park-athletic-track` へ統合。末尾スラッシュにも対応 |
| `/yumenoshima` | `/en/yumenoshima` | redirect | `/tracks/koto-yumenoshima-athletic-stadium`へ統合 |
| `/komazawa` | `/en/komazawa` | redirect | `/tracks/komazawa-olympic-park-track`へ統合 |
| `/todoroki` | `/en/todoroki` | redirect | `/tracks/todoroki-athletic-stadium`へ統合 |
| `/pace/marathon` | `/en/pace/marathon` | `LapTime.vue` | マラソンのペース表 |
| `/nozomiantena/index` | `/en/nozomiantena/index` | `NozomiAntena.vue` | 田中希実選手の記録集 |
| `/ryuji-miura/index` | `/en/ryuji-miura/index` | `RyujiMiura.vue` | 三浦龍司選手の記録集 |
| `/ojiro-honda/index` | `/en/ojiro-honda/index` | `OjiroHonda.vue` | 本田桜二郎選手の記録集 |
| `/yota-mashiko/index` | `/en/yota-mashiko/index` | `YotaMashiko.vue` | 増子陽太選手の記録集 |
| `/haruki-niizuma/index` | `/en/haruki-niizuma/index` | `HarukiNiizuma.vue` | 新妻遼己選手の記録集 |
| `/about` | `/en/about` | `About.vue` | サイト全体のコンテンツ、情報掲載方針、訂正窓口 |
| `/privacy` | `/en/privacy` | `Privacy.vue` | GA4、現在地、広告、外部サービスの取扱い |

`/tracks` と `/en/tracks` は日付queryを維持して `/` と `/en/` へ移動します。互換リダイレクトは `/index.html` → `/`、`/komazawa_olympic`（日英・末尾スラッシュ対応）→ 同じ言語の `/tracks/komazawa-olympic-park-track`、削除済み `/manage` → `/` です。織田・夢の島・駒沢・等々力の旧日英URLは末尾スラッシュの有無を問わず、Production CloudFrontで日付などのqueryを保持したHTTP 301を返します。Vue Routerでも同じ転送先へquery・hashを維持します。それ以外の未知パスは言語に対応した404画面を表示し、robotsをnoindexにします。Productionは実HTTP 404、PreviewのSPA fallbackはHTTP 200です。

ルート遷移時に `router.beforeEach` が言語、`document.title`、description、robots、canonical、日英hreflang、OGP/Twitter metadataを更新します。日本語トップページのtitleは「陸上競技場・ランニングコース検索｜近くの練習場所を探す - いつラン」、descriptionは「陸上トラックとランニングコースを、現在地・任意地点から探せます。トラックの個人利用予定と、ランニングコースの距離・路面・利用条件を比較できます。」です。canonicalは `https://itsrun.info` を正本とし、日付queryを含めません。施設詳細では名称、個人利用スケジュールと確認方法を含む個別metadataへ差し替えます。共通HTMLにはfavicon、apple-touch-icon、theme color、共有OGP画像を持ち、build前に `generate-public-pages.mjs` が固定20 URLと全トラック・ランニングコースの日英詳細URLからUTF-8の標準XML sitemapを生成します。各`url`は絶対`loc`と任意の`changefreq`だけを持ち、日英と`x-default`のhreflangは共通HTML・静的route shellの`<link rel="alternate">`で提供します。sitemapにXHTML拡張を含めないことで、Googleの標準XML処理とブラウザのXMLビューアの両方で扱いやすくしています。build後は `generate-track-route-shells.mjs` が検索エンジン・直接アクセス向けに、日英の全固定ページと全施設詳細のHTML shellを生成します。固定ページは共有metadataからcanonical・title・description・hreflang・OGPを設定し、初期HTMLとruntimeの指定をそろえます。施設詳細shellにはJSON-LDに加え、施設名・住所と日付非依存の近隣5施設への通常のHTML linkを含め、JavaScript実行前にも重要な内部リンクを解釈できるようにします。操作後の候補は選択日のavailabilityを反映するため、shellの距離順linkとは独立してruntimeでrankingします。Production CloudFrontは既知の固定ページと施設詳細をそれぞれのHTML shellへrewriteし、ルート`/`だけを`/index.html`へrewriteします。Preview workflowはbuild時に `VITE_DEPLOY_TARGET=preview` を渡し、初期HTMLとroute遷移後をnoindexにします。記録集は収録データの年度ごとのアンカーを持ち、田中・三浦は `#2026` から `#2020`、追加3選手は各選手の初掲載年までを持ちます。

## 6. ページと機能

### 競技場ページ

夢の島・駒沢・等々力も `TrackDetail.vue` に統合しています。旧Viewは削除し、メニュー・sitemapは日英のtrack詳細へ統一します。旧URLはqueryを保持したProduction HTTP 301とVue Routerのquery・hash維持転送です。`legacy-facility-guides.json` のlocale key・Google Maps iframe URLを使い、旧ページのアクセス、夢の島・駒沢の連絡先、夢の島・等々力の使用感を表示します。使用感は過去の体験談であり、現在の利用状況・設備・混雑を保証しない旨を日英で明示します。初期HTMLにもアクセス・連絡先・使用感を含めます。日付別availability、周辺5施設、公式・経路導線は共通機能で、独立した旧週間表やページ固有広告枠はありません。

織田フィールドの正規ページは `/tracks/yoyogi-park-athletic-track` です。共通の `TrackDetail.vue` に、2026年12月の一般利用再開と12月11〜17日の臨時休場、公式案内、アクセス・地図・連絡先、工事前のランナーの使用感を表示します。日付・availability・周辺5施設のrankingは他施設と共通の機能を使い、独立した旧週間表・近隣4施設の計算・ページ固有広告枠は持ちません。利用日ごとの公式確認と、使用感が現況ではない旨を案内します。日英の旧URLは転送のみとし、sitemapとサイト内リンクは正規ページへ統一します。日英ホームの初期HTMLにも織田フィールドへの通常のリンクを含め、施設詳細の初期HTMLには固有の案内を含めます。

### ランニングコース

`src/data/running-courses.json` はTrack Datasetとは別の静的データです。初期掲載は和光樹林・駒沢・所沢航空記念・越谷（旧県民健康福祉村）・みさとの5施設。1公園に複数の周回路があっても1施設にまとめ、公式の距離、概数か否か、確認できた路面・距離表示・横断箇所・開園時間・利用制限と、属性ごとの出典URL/確認日を保持します。記載のない材質・混雑・夜間の安全性やスピード練習適性は推測しません。和光樹林のスピード走・集団走・スパイク禁止は一覧・選択カード・詳細・静的shellに表示します。候補の採否・根拠・未確認事項は [`../research/running-courses/initial-batch-20261111.md`](../research/running-courses/initial-batch-20261111.md) に記録します。

`model/running-courses.ts` は既存トラックとの共通検索型、施設種別filter、日英canonical pathと近隣コースを担当します。ホームは両種別を同じ地図・一覧・直線距離順に表示し、`kind=track|course` で絞り込みます。一周距離filterはありません（旧`minLap` queryは無視）。日付・利用不可表示switchはコースのみの検索でも使用します。コースは45度回転した角丸四角（ひし形）のmarkerで区別し、検索の凡例も同じ形で「ランニングコース」／「Running course」と表示します。凡例の形状指定は共通の丸形指定より優先し、狭い画面でもアイコンを縮めません。色は利用可・一部利用可・要確認・利用不可に連動します。明示的な利用不可のみ既定で除外し、unknownは残します。

`CourseDetail.vue` / `CourseFacts.vue` は短い事実一覧・利用制限、公式コース図、経路と近くのトラック3施設を表示します。位置は公園の代表地点です。`CourseStatus.vue` は選択日の利用可否、制限理由、公式情報の確認日と告知リンクを表示します。トラック詳細・コース詳細には15km以内の別コースを最大3施設表示し、コースのstatusも示します。既存トラック5候補のavailability ranking、133 track IDと現地レポートAPI allowlistは変更しません。

コースの可否はトラックの日別/施設別partitionとは分け、`src/data/availability/running-courses.json`を`/availability/running-courses.json`として静的配信します。5施設を一つのsnapshotにし、config hash・generation・生成時刻・確認時刻・期限・次回確認予定・根拠hash・未確認告知を保持します。`src/model/course-availability.ts`がschema、全ID、公式URL、fixture拒否、最大8日の期限、選択日を検証します。`services/course-availability.ts`はno-cache取得/10秒timeout/60秒共有・再取得と時計更新を担当し、失敗時に古いpositiveを残しません。bundleへstatusをfallbackしません。

`scripts/course-availability/` の`collect:courses`は通常利用の明示案内と公式news/重要告知を取得します。所沢・越谷は別配信の`/exis/c_jsdata/important.json`（共通10000+施設group）も確認します。HTML本文・添付画像/PDFのbyte hashを確認済み`sources.json`と照合し、新規/変更/取得失敗はunknownです。通常案内の専用ページもhashでguardします。施設名のある告知で、コース全体・終日・完全な西暦年月日期間が明示された限定的なHTML閉鎖だけ自動判定します。それ以外の新規告知・画像/PDF・再開情報は要review。駐車場、トイレ、球技場、別公園の閉鎖をランニングコースの閉鎖と混同しません。閉鎖告知が一覧から消えても元URLを再確認し、終了予定日だけで再開を推測しません。継続制限は終了日nullに対応します。

コースの公式HTMLと添付の取得では、一時的な通信障害・本文timeout・HTTP 408/5xxを元のHTTPS・取得サイズ制限のまま1回再試行します。2回続く通信失敗は取得失敗としてunknownを保持し、404や本文・資料の不一致を回避しません。再試行ログには公式URLのoriginとpathだけを記録します。取得方式が変わった版はsource configのversion更新で既存snapshotを再利用せず確認します。

2026-12-07は和光樹林・駒沢・所沢航空記念・みさとの新規・改訂告知20件と添付を確認し、本文・添付hashが一致する版を登録しました。所沢の12/14〜18予定の囲いは南駐車場の舗装範囲で、みさとの12/12〜13の催事は自由広場です。みさとの日没〜日の出の立入不可は維持します。越谷の再整備アンケートは公式本文が404のため要確認です。根拠は [12月7日のコース告知確認](../research/running-courses/availability-20261207.md)、南駐車場の原資料と添付差し替えの回帰は `scripts/course-availability/review-20261207.test.ts` に保持します。

既存Preview/Production data preparationでトラック収集・rollback復元の後に`collect:courses`を呼びます。公開済みsnapshotが正常・同じconfig・次回確認前ならbyte内容を再利用し、通常7日後、unknownがあれば1日後に再取得します。取得後の期限は8日。新しいcron/backend/AI APIは使わず、data jobはアプリをbuildしません。`--force`で再取得できます。`validate:availability:fresh`は既存partition検証の後に`validate:courses`も実行します。data rollbackでもコースは古い状態へ巻き戻さず、現在の公開snapshot再利用または再収集を行います。既存published-generation health monitorはトラックのgenerationを監視し、コースの期限は専用validatorとクライアントが判定します。運用詳細・初回review根拠は [`../research/running-courses/availability-20261111.md`](../research/running-courses/availability-20261111.md)。

日英 `/courses/:courseId` はmetadata・canonical/hreflang・JSON-LD・sitemap・静的HTML shellに対応します。shellは通常の静的事実のみ持ち、変化する利用可否はruntimeで取得します。2026-11-12に既存Production CloudFront route functionへ`/courses/` rewriteを反映し、保護masterの検証済みapp artifactとdataを公開しました。domain/DNS/certificateの変更はありません。コースの週次確認は既存Production data jobに組み込み済みです。公開revisionと検証結果は[DEPLOYMENT_MODERNIZATION.md](DEPLOYMENT_MODERNIZATION.md)に記録します。

計測が有効な場合はeventへ`course_id` / `place_kind=course`を追加し、種別filterは`place_filter_change`を使います。座標は送信しません。`running-courses.test.ts`は出典・ID分離・種別filter・近隣範囲を、`course-availability/collector.test.ts`は取得・重要告知・添付差替え・期限・週次再利用・閉鎖/再開境界を検証します。共通smoke内の`running-courses-smoke.mjs`は日英PC/スマホの検索・可否と不可filter・距離filter削除・詳細/近隣遷移・canonical/選択条件・横幅/重なり・失敗時unknownを検証します。

### スケジュール

夢の島は公式 `https://www.di-ksp.jp/facility/yumenoshima_k/schedule` のHTMLによる2週間予定表を取得します。結合セルを9–13時・13–17時・17–21時に展開し、「個人」だけ利用可、「団体貸切」「休場日」「休場」「×」は利用不可、特別イベントはunknownとします。2026/12/1の17〜21時に掲載された「休場」の原表・確認根拠・回帰は `yumenoshima-20261118.html`、`yumenoshima-20261118-provenance.md`、`yumenoshima.test.ts` に保持します。日付は収集時のJST年から年またぎを解決し、曜日・連続日・表構造を検証します。当日中に翌日始まりへ切り替わった表は掲載日だけを判定し、消えた当日は要確認とします。2日以上先から始まる表・古い表・掲載期間外・取得／解析失敗はunknownです。11/27に公開された11/28〜12/11の[原本と照合記録](../itsrunnew/scripts/availability/fixtures/yumenoshima-20261127-provenance.md)を保存し、全14日42枠と日付境界を回帰検証します。最終入場は利用終了1時間前という公式注意も保持します。

公開中の施設詳細は前述の静的availabilityを取得します。旧schedule component用の `src/store.ts` は今日を起点に7日間の日付をブラウザ内で生成します。前週・次週ボタンは`weekIndex`だけを変更します。各日には3つの時間帯がありますが、すべて表示値は`00:00`、状態値は`0`（情報なし）です。

この旧schedule componentにはデータ取得処理はありません。`ConditionalStatus.vue`は状態値を公開画像へ変換します。

- `0`: `/img/unknown.svg`（情報なし）
- `1`: 日本語ではcircle、英語ではdone（利用可能）
- `2`: 日本語ではremove、英語ではborder（利用不可）

### マラソンペース表

練習時間は掲載施設の全トラック長（200m・250m・300m・400m）と、800m・1km・2km・5km・10kmを表示します。距離ごとに未丸めの入力値から直接計算し、1秒未満を切り捨てます。施設の周回長やレーンによる実走距離は施設案内で確認します。

全施設の日英詳細ページでは施設・トラック情報の直後に、目標タイム・1kmペースから練習時間を確認する案内を表示します。同じ言語の `/pace/marathon#pace-detail`（英語は `/en/pace/marathon#pace-detail`）へ通常のhrefで移動し、保存済み設定を保持して入力欄を表示します。施設詳細の静的HTML shellにも同じ導線を含めます。施設の距離にかかわらず400mは距離として案内し、全施設を400mトラックと扱いません。

ペース表冒頭から入力欄へのリンク、入力欄から `#pace-training` の練習時間へのリンク、練習時間から入力欄へ戻るリンクを提供します。練習時間は入力ペースを距離ごとに換算した一定ペースの目安である旨を日英で表示します。既存の比較表と計算・保存・共有の挙動は維持します。

ページ冒頭の `components/laptime/PaceComparison.vue` で2:00〜6:30を15分刻み（重複なし19目標）に比較します。既存の対象範囲を維持し、ゴール目標・1km・5km・10km・20km・30kmの6列へ整理しています。日英共通の単一表で、時間台別の見出し・移動リンク、詳細入力への直接リンク、スマートフォンの表内横スクロール・左端の目標固定を提供します。「一定ペースで走った場合の目安」を明記し、行クリックまたは目標buttonのキーボード操作で選んだ値を詳細入力・計算結果・URL・保存値へ反映し、詳細入力へスクロール／フォーカスします。詳細には比較へ戻るリンクを置きます。従来の下部折りたたみ・帯選択・別のプリセットはこの比較表へ統合し、`PcPaceTable.vue` / `PhonePaceTable.vue` は削除しています。

`LapTime.vue`は任意の目標タイム（1〜12時間）または1kmペース（2〜20分、秒単位）から、自分用の5kmごと・ハーフ・ゴール通過表と200m・250m・300m・400m・800m・1km・2km・5km・10kmの練習時間を表示します。初回の目標は4時間、ペース入力の初回値は5分30秒です。モードごとの入力値はページを開いている間保持し、切替で目標タイムを丸め直しません。日本語・英語の文言は `components/laptime/pace-copy.ts` が管理します。比較表の後に任意入力と詳細を配置し、スマートフォンでは単一目標の詳細を縦に表示します。共有URLや保存値の復元は比較表の選択強調にも反映します。既定4時間は詳細計算の初期値として維持し、初期画面では複数目標の比較を優先します。

計算と検証は `src/model/marathon.ts` / `marathon.test.ts` が担当します。フル42,195m・ハーフ21,097.5mを用い、通過時間は未丸めの値から直接計算して秒未満切り捨て、表示1kmペースは四捨五入します。比較表も `marathon.ts` の同じ関数を使い、詳細・PNGとの丸め方を統一します。旧 `LapTimeCalculator.ts` は互換用として残します。空欄・小数・範囲外入力では結果を非表示にし、保存値を上書きしません。

有効な `?goal=14400` または `?pace=330`（秒）の共有URLを、localStorageの `itsrun.marathon.v1`、既定4時間の順で優先します。両方のquery・配列・不正な値は案内付きで保存値または既定へ戻します。編集時はURLをreplaceし、戻る履歴を入力ごとに増やしません。入力・モード切替・リセット時は直前のセクション移動用hashを外し、query更新によるTRAINING・入力欄・比較表への再スクロールを防ぎます。通常のアンカーリンクと直接アクセス時のセクション移動は維持します。共有リンクは現在のorigin・言語pathと計算用queryだけを含めます。canonicalはqueryを除いたページURLです。設定のリセットで保存値と計算用queryを削除し、保存やclipboardが使えない場合も計算と手動リンクコピーを利用できます。Privacyに保存と共有の扱いを日英で記載します。

`components/laptime/pace-image.ts` は画面と同じ値からCanvasでPNGを生成し、外部通信・画像ライブラリなしでダウンロードします。練習時間から同じ言語のトラック検索へのリンクを提供します。ペース表の初期HTMLも日英の専用shellで配信し、canonical・metadataはruntimeと同じ値にします。

`npm run test:pace` は起動済みのローカルPreview（既定4173）で冒頭比較の19目標・15分刻み・詳細との数値一致・行／キーボード選択・詳細focus・時間台リンク・固定列、アンカー移動後の入力/モード切替/リセットでのスクロール位置と入力focus維持、入力・復元・共有優先・不正値・storage/clipboard拒否・画像保存・日英・PC/スマホ表示を検証し、画像とスクリーンショットを `/tmp/itsrun-pace-check`（`ITSRUN_PACE_OUTPUT`で変更可）へ保存します。ブラウザ実行ファイルは既存smokeと同じ `CHROME_PATH` を使います。

### 記録集

`NozomiAntena.vue`は `src/data/nozomi-results.json` を読み、2020年から現在までのトラック、室内、ロードの大会結果を表示します。予選・決勝と同日複数種目は別レコードです。World Athleticsの大会記録を基礎にし、統計DBへ載りにくい駅伝区間、ペースメーカー、ゲスト出走、国内オープン種目をView内の補足レコードとして保持します。年度・種類・大会名／種目で絞り込め、主要国際大会（五輪・世界選手権・アジア大会を含む）、地方大会、ロード・駅伝、役割付き出走をタグで識別できます。本文は現状、日本語で直接記述されています。2026年12月8日確認分では、アジア大会女子5000m、クイーンズ駅伝、日体大長距離競技会、日本選手権10000mを追加しました。

`RyujiMiura.vue`は `src/data/ryuji-results.json` を読み、三浦龍司選手の2020年以降83レースを表示します。3000m障害を中心に、1500m、3000m、5000m、10000m、クロスカントリー、10マイル、ハーフマラソン、箱根・全日本大学・出雲・ニューイヤー駅伝の区間結果を含みます。World Athleticsに掲載された国際大会だけでなく、順天堂大学競技会、関東インカレ、織田幹雄記念、ホクレン、日体大長距離競技会など国内の記録会も同じ時系列に収録し、年度・種類・大会名／種目で絞り込めます。各行の大会名は確認可能な公式結果へのリンクです。収集範囲と更新時の注意点は [`../research/ryuji-miura/2020-onward-report.md`](../research/ryuji-miura/2020-onward-report.md) に記録しています。

2025年分の収集経緯と個別出典、および2026年9月27日までの追加確認は、アプリ外の [`../research/nozomi-tanaka/2025-trial-results.json`](../research/nozomi-tanaka/2025-trial-results.json) と [`../research/nozomi-tanaka/2025-trial-report.md`](../research/nozomi-tanaka/2025-trial-report.md) に残しています。公開ページは非公式アーカイブであり、公開記録のない出走には未収録の可能性があることを明示します。

3選手の記録集は `OjiroHonda.vue`（`/ojiro-honda/index`）、`YotaMashiko.vue`（`/yota-mashiko/index`）、`HarukiNiizuma.vue`（`/haruki-niizuma/index`）と同じ末尾の英語URLです。共通表示は `src/components/AthleteArchive.vue`、選手名・World Athletics IDとデータの対応は `src/data/athlete-archives.ts`、World Athletics結果は選手slug別の `src/data/*-results.json`、駅伝の補足は `src/data/ekiden-results.json`、県総体・地区予選・新人大会等の公式補足は `src/data/regional-results.json` が担当し、registryで日付順に統合します。共通の `ArchiveRace` 型はregistryが公開します。2026年12月8日確認時点で本田77件（2022〜2026年、駅伝17件）、増子65件（2020〜2026年、駅伝19件）、新妻88件（2021〜2026年、駅伝20件）です。DNSを含み、タイムレースの組別・総合結果を二重計上しません。補足31件と駅伝追加9件の出典・原本hash・本人同定・調査範囲は [`../research/athlete-archives/regional-report.md`](../research/athlete-archives/regional-report.md) と `regional-source-evidence.json` に保持します。年度・種類（駅伝専用を含む）・大会名／種目／区間／所属検索、年別アンカー、公式結果へのリンクを提供し、個別結果URLがない行は選手プロフィールへ案内します。日英URLとも本文は既存記録集と同様に日本語です。メニュー・日英metadata・sitemap・静的shell・Productionの既知route判定へ登録しています。既存Productionへの公開時は、content-only配備に加えて、このmetadataを読むCloudFront Functionのroute定義の更新が必要です。駅伝行は所属・区間・距離・区間記録・区間順位・同順位・公式の区間新表記を保持し、総合／通過順位を区間順位に転用しません。収録根拠と調査範囲は [`../research/athlete-archives/ekiden-report.md`](../research/athlete-archives/ekiden-report.md) と `ekiden-source-evidence.json` に残します。取得範囲、本人同定、未収録の制限は [`../research/athlete-archives/2026-11-01-report.md`](../research/athlete-archives/2026-11-01-report.md) が正本です。

5選手の記録集の大会名表示は `src/data/competition-label.ts` と `competition-names-ja.json` に共通化します。201件の元大会名に対して、日本語の大会名・通称・カタカナ表記を完全一致で対応させ、英語の会場suffixが大会名へ残らないようにします。元の大会名・source URL・種目・分類は変更せず、元名と日本語表示名の両方を検索できます。NCGと日体大長距離競技会、予選と決勝、総体と新人を区別します。未知の大会名は推測翻訳せず元名を表示するため、新規データ追加時に対応表を確認します。既存の記録集と同様、英語URLの本文も日本語です。

### 正規URLと検索条件の引継ぎ

日付未指定のホームはURLを書き換えず今日を表示します。明示された不正・範囲外の日付は従来どおり有効な日付へ補正し、日付選択・地点選択・施設focus・共有用queryも維持します。通常の施設詳細リンク（一覧、選択card、織田導線、周辺候補）と詳細からのパンくずは`CanonicalLink.vue`を使用し、HTMLのhrefはqueryなしの正規pathです。通常クリックとEnterによるアプリ内遷移では、明示選択済みの日付と必要な検索基準座標を従来どおりqueryで引き継ぎ、遷移後のアドレスバーURLを共有・再読込できます。日付未指定の通常遷移では日付を追加しません。リンクのアドレスをコピー、修飾キー、新しいタブで開く等のブラウザ標準操作は正規hrefを使用して既定の今日を表示します。条件込みで共有する場合はアドレスバーのURLを使います。施設詳細の地図操作リンクは日付・選択施設・距離起点の座標・focus用anchorを維持します。robots.txtによる遮断やquery URLのnoindex化、hashへの全面移行は行いません。

### 陸上トラック検索

`TrackSearch.vue` は日本語・英語のホームであり、従来の `/tracks` と `/en/tracks` からもaliasとして表示します。Leafletと標準OpenStreetMap tilesで地図を表示し、`src/data/tracks.json` の検証済み施設だけをmarkerと一覧へ描画します。ヒーローには「現在地から探す」を主action、「場所を地図で選ぶ」を代替actionとして配置し、現在地は端末内で距離順計算に使い、背景地図の配信元には表示範囲のリクエストが届くことを許可要求前に明示します。初期地図は検索後の縮尺とmarker密度を理解できるよう、新宿周辺を「表示例」と明記してzoom 13で表示し、現在地点markerや架空の距離順は付けません。「掲載エリア全体を見る」は全掲載施設を余白付きの`fitBounds`で収め、最大zoom 7とするため、PC・スマートフォンの表示幅と掲載地域の拡張へ自動追従します。Leaflet tileは低彩度表示とし、zoom 12以下では従来のgridで近接markerをcluster化します。施設とclusterは44pxのHTML buttonで操作でき、施設名と利用状況の読み上げに対応します。選択施設はclusterから分離して保持します。「掲載エリア全体を見る」は検索後も利用できます。ブラウザのGeolocation APIはユーザー操作時だけ呼び出し、成功時は検索基準地点marker・地図移動・Haversine直線距離順へ切り替えて地図へscroll/focusし、拒否・取得不能・timeout時は現在の地図表示を維持します。「地図から基準地点を選ぶ」も同じmarkerと距離起点を使い、`lat` / `lng` queryで共有でき、共有URLでは指定地点をzoom 13で中央表示します。住所geocodingや座標を外部analyticsへ送る処理はありません。基準地点がない一覧は都道府県別accordion、設定後は12件ずつの距離順です。スマートフォンでは施設名を最大2行で表示します。一覧とmap detailからstable IDの施設詳細へ移動できます。`TrackDetail.vue` は選択日availability、仕様、公式導線に加え、`track-alternatives.ts`で同日の利用状況とHaversine直線距離をscore化した周辺5施設を表示します。statusの距離penaltyは利用可0 km相当、一部利用可6 km相当、要確認30 km相当、利用不可60 km相当で、確認済みの候補を強く優先しつつ、極端に遠い施設より近い要確認を残します。同scoreでは利用可、一部利用可、要確認、利用不可の順、次に距離、stable IDで決定します。候補linkは選択日の`date` queryを維持します。詳細の「この施設と周辺を地図で見る」は`track` queryで対象施設を選択し、同じ施設の座標を`lat` / `lng`検索基準として渡します。選択日も維持して`#track-map-section`へ直接scrollし、programmatic focusも同sectionへ移すため、PC・スマートフォンとも施設の位置と周辺検索を一度に確認できます。`track`で明示focusされた施設は、選択日に利用不可で通常filterから外れる場合もmarkerとdetail cardを保持します。breadcrumbの「トラック検索」は選択日だけを維持する通常のページ遷移で、地図anchorや施設選択を持ちません。対象施設が利用不可なら候補欄を強調し、スマートフォンでもavailability直後・施設諸元より前へ配置します。施設詳細の候補欄は日別JSON読込後に `data-availability-loaded=true` を示し、smokeは候補linkの遷移検証前にこれを待ちます。要確認は候補に残して利用不可と明確に区別し、各status badgeと公式確認の注意を表示します。単一markerを選ぶと施設を地図中央へ移し、固定header分の余白を残して詳細card先頭へscrollします。`?track=:trackId` は施設focus専用で距離起点とは分離します。同一path内の日付・施設・基準地点query更新ではrouterが画面上端へ戻らず、各操作元componentのfocus/scrollを維持します。

施設詳細の冒頭は施設名・住所を示す「利用予定・施設情報」ヘッダーに続けて、同じavailabilityカード内に日付選択、選択日のstatus・確認済み時間帯・確認日、公式予定へのactionを置く。全statusで公式予定の直後に「この施設と周辺を地図で見る」を一つだけ表示し、選択日・施設focus・施設座標を距離起点として引き継ぐ。通常の周辺5候補より先に地図へ進める。公式サイトと経路actionは下部の別sectionに残す。日本語・英語で同じ情報順とし、要確認を利用不可と断定しない。

地図の責務は`components/TrackMap.vue`と`components/map/{types,leaflet}.ts`に分離し、日付・距離・施設選択・URLは`TrackSearch.vue`が維持します。Leafletはdynamic importで遅延loadし、日付・言語変更では地図を再生成しません。背景は従来と同じ低彩度のOSM標準タイルです。検索基準地点の表示は背後のmarkerやclusterへのpointer操作を遮りません。ResizeObserverで詳細card開閉や画面幅変更に追従します。初期化前の地図移動は保持して起動後に適用し、unmount時はobserver・地図を解放します。地図初期化は15秒timeout、tile errorでは短い案内と再試行を提供し、一覧・日付・現在地による距離計算は使用可能です。OpenStreetMapの帰属を地図上に残し、Privacyの日英説明はIP・表示範囲の通信を明記します。

地図のAPIキー・配信方式の環境設定は不要です。任意で`itsrunnew/.env.example`からGit管理外の`.env.local`を作り、ローカルの広告設定を指定できます。MapLibre・MapTiler・OpenFreeMapの実験用依存と設定は採用せず、Leaflet＋OSMを維持します。

Track Searchの中心価値は、指定日に近くで集中して走れる環境を見つけられることです。施設情報を公式サイトなしで完全に把握できることは目標にせず、日付別の個人利用可能性、距離、トラック長、路面、利用可能時間と公式確認導線を優先します。スパイク可否、料金、細かな条件は補助情報であり、網羅率の目標にしません。変化し得る条件を古い静的値で断定せず、確認不能ならunknownを保ちます。調査・更新時の具体的な優先順位は [`TRACK_DATA.md`](TRACK_DATA.md) を正本とします。

施設仕様・料金・確認日の詳細、公式案内、API key不要のGoogle Maps Directions URLを提供します。詳細の予定・公式・経路actionはアイコン、明確な文字色、44px以上の押下領域を持ちます。さらに `public/availability` が生成先の `src/data/availability/` を静的公開し、`src/model/availability-range.ts` がmanifestと選択日JSONを並行して安定URLから取得します。manifest取得はVue起動を待たせず、完了時は反応的に日付範囲と選択日を更新します。日別JSONは同時要求と画面間移動で共有し、同じ生成世代なら60秒間メモリで再利用します。開いたままのタブでも60秒以上後の利用状況取得時にmanifestを非同期で再確認し、新しい生成世代を反映します。取得失敗時はunknownに落とし、日次データ変更でアプリJSや全HTML shellを更新しません。`availability.ts` は対象日・期限込みで利用可能・一部利用可能・要確認・利用不可のmarker、詳細、施設一覧へ反映します。「今日」「明日」「土曜」「日曜」、native date input、`?date=YYYY-MM-DD` URL stateを持ちます。通常は選択日に明示的な利用不可だけを除外してunknownを残し、単一の利用不可表示switchで全施設へ切り替えます。公開UIではcollectorやbuild方式を説明せず、公式情報を基にしたこと、当日変更、要確認は利用不可ではないことだけを短く示します。一覧では要確認理由を短縮し、選択cardを強調して詳細・公式確認・経路へつなぎます。静的な個人利用資格との複合filterや資格の3択dropdownは設けません。施設種別の絞り込みは前述のランニングコース節を参照してください。検索・予定取得用のrouting APIやbackend、リアルタイムOverpass/JAAF/施設検索はありません。

availabilityは `scripts/availability/collect-range.ts` をbuild前に明示実行し、東京日付の当日から既定31日をmanifest＋日別JSONへ生成します。単日 `collect.ts` も維持します。range CLIと監視は共通の `source-fetch.ts` で通信障害・408・429・5xxを1回再試行し、安全な取得診断をログへ残します。Node/Undiciの接続タイムアウトだけはcurlで同じ公式GET/HEADを取得します。HTTPS・証明書検証・20 MB・20秒・redirect 5回の上限を守り、POST・HTTPエラー・証明書エラーに代替取得を使いません。curlでも取得不能ならunknownを維持します。range内では同一requestをcacheし、月間PDF、landing page、fixed/weekly HTML、WordPress月次notice、月単位のEvent Organiser JSON、PDF text extractionを再利用します。夢の島のHTML予定表1施設、legacy 33施設に、追加8施設（平塚はHTML表、AI 5施設は知多・荻野が `gpt-6-luna` `low`、等々力が `gpt-6-luna` `medium`、広島補助・世田谷が `gpt-5.6-luna` `none`。博多・維新は確認済み資料の有限判定）と、決定論的ICS 2施設を加えた44施設を安全な自動判定対象とします。世田谷AI sourceだけは当日noticeの日付を対象にするtoday-onlyです。公式資料の取得は施設ごとに順番に行い、AI読取だけを最大3件まで並列実行します。結果は施設の定義順に戻し、1施設の失敗はその施設の日付だけunknownにします。AI packetのPDF画像化には `pdfinfo` / `pdftoppm`（macOS: `brew install poppler`、Ubuntu: `sudo apt-get install poppler-utils`）が必要です。AI cacheは `.cache/availability-ai`（`ITSRUN_AI_CACHE_DIR`で変更）に保存し、資料・指示などの入力、model、reasoning effort、schema、full-month datesの変更で無効化します。既存AI cacheは施設ID・日付・内容を検証し、指定全日が有効な場合だけ追加推論なしで再利用します。不完全なcacheや初回回答では検証済みの日を保持して不足日だけ再読解し、1施設最大2回のrequestに制限します。明示的unknownは有効な回答です。不完全な結果は新たにcache保存せず、残る欠落・検証落ちは `extraction_failed` にします。today-onlyの対象外日は `outside_published_period` を維持し、欠落・不正の日付だけを安全なログへ記録します。runtimeにAstra呼び出しはありません。通常のlocal keyless実行でcache miss、取得失敗、解析失敗、source変更、対象期間外、予定未公開、期限切れは利用不可ではなくunknownへ降格します。trusted deployはcollection開始時にkeyを必須とし、通常のdev/buildは外部sourceへアクセスしません。schema、timezone、日付UI、更新手順は [`AVAILABILITY.md`](AVAILABILITY.md) が正本です。

調査用raw dataはアプリ外の `../data/osm/tracks.json`、拡張時に選別したOSM/Nominatim evidenceは `../data/osm/expansion-candidates.json` と `../data/osm/coverage-followup-2026-08.json`、公開用normalized datasetは `src/data/tracks.json` に分離されています。normalized datasetは現在133施設です。候補cluster、一次情報の優先順位、schema、更新手順、ライセンスは [`TRACK_DATA.md`](TRACK_DATA.md) が正本です。`scripts/validate-tracks.mjs` はstable ID、既存12 ID、必須値、座標範囲、source provenance、raw fileのOSM ID、50〜150件の運用範囲、availability research・施設別監査台帳のID/件数、broken public URLの再混入、単日および31日manifest全件のavailability trackId/date一致を検証します。`scripts/validate-track-batches.mjs` は候補ID・採否・review件数・公開datasetとの整合を検証し、新規batchではfacility cluster総数と全dispositionの合計一致を必須にします。source分類の件数は固定文書へ複製せず、現在の `../research/availability/availability-sources.json` から確認します。

新規施設と既存施設の再調査では [`TRACK_EXPANSION_PLAYBOOK.md`](TRACK_EXPANSION_PLAYBOOK.md) を使用します。施設を直接normalized datasetへ追加せず、discovery sourceとverification sourceを分離し、施設単位のevidence worksheet、個人利用status、availability source分類をreviewしてから公開します。施設掲載とcollector対応は別の品質ゲートであり、collector未対応は理由付きunknownとして保持します。初期12、12→33、33→51の全cohortを遡及監査対象とし、料金・スパイクの網羅よりavailability、位置、トラック長、路面、公式確認導線を優先します。1 batchの10〜20施設はreview量の目安であって候補発見・公開の上限ではなく、全facility clusterへ `existing | include | hold | exclude | defer` を残します。

availability source調査は、アプリ外の [`../research/availability/availability-sources.json`](../research/availability/availability-sources.json) に133施設分の公式情報源・公開方式・推論条件を、[`../research/availability/availability-research.md`](../research/availability/availability-research.md) に初回調査と拡張追補を記録しています。27→33施設の高確度collector追加検証は [`../research/availability/high-confidence-collector-validation-batch-2-2026-09.md`](../research/availability/high-confidence-collector-validation-batch-2-2026-09.md) に、追加10施設の試行評価は [`../research/availability/ai-adoption-2026-09.json`](../research/availability/ai-adoption-2026-09.json) に、AI source identity・cache・統合境界は [`../research/availability/ai-collector-integration-2026-09.md`](../research/availability/ai-collector-integration-2026-09.md) に記録します。dataset/地理/source分布、PDF、future date、pipeline scalabilityは [`../research/track-expansion/dataset-expansion-report.md`](../research/track-expansion/dataset-expansion-report.md) と [`../research/track-expansion/phase2-expansion-report.md`](../research/track-expansion/phase2-expansion-report.md)、遡及品質監査は [`../research/track-expansion/current-51-audit.md`](../research/track-expansion/current-51-audit.md)、追加batchの候補判断と属性別evidenceは [`../research/track-expansion/batches/`](../research/track-expansion/batches/) に記録します。research JSONをUIが直接読むことはなく、静的施設データと頻繁に変わるavailability生成物を分離し、取得不能を利用不可と扱わない方針です。

施設情報のsource確認日は日別availabilityの取得日と区別し、公開UIで「施設情報の確認日」と表示します。確認日は公式sourceのHTTP応答と読取可能な本文を実際に確認した日であり、全属性の確定日ではありません。読めないsourceの確認日は進めません。予定actionは施設別の `urls.schedule` を最優先し、未設定ならavailabilityの安定landing page、取得資料URLの順で選びます。差し替え型PDFは最新資料が掲載される公式pageへ、固定URLの資料を `urls.schedule` に指定した施設は資料へ直接案内します。取得時の資料URLとhashは証跡としてavailability datasetに保持します。

静的施設情報の再確認は `scripts/reverification/` と `.github/workflows/facility-reverification.yml` が担当します。初回133施設の公開変更なし試走は登録済み214 URLを直接取得し、Luna xhighで13属性を照合してAPI usageを記録しました。週次workflowは公式施設・個人利用sourceを直接取得し、本文hash・redirect・読取復旧、公開文中の期限到来を検知します。本文を読めた既存の公式sourceは内容が同じでも `verifiedAt` を実行日に進め、確認日のみのPRも作成します。公式HTTP取得は専用UAに加え一般的なブラウザUAで再試行し、全sourceを読めない施設ではURL別の失敗理由をreportへ残します。情報源の再探索は施設ごとに365日後、1回のworkflowで最大20施設をLuna xhighのWeb検索へ回し、14日以上読めないURLを優先します。本文変更時の公開差分は原文引用、型、独立した2回目のAI判定を満たした属性だけに限り、全sourceを28日間読めないときは個人利用statusだけunknownへ下げます。施設削除、名称・座標、日別availabilityは自動変更しません。source fingerprint、再試行、実際のWeb検索action、保守的なAPI費を `automation/facility-reverification-state` branchの `research/track-expansion/reverification-state.json` に保存し、暦年$4.80の推計上限で新しいAI呼び出しを停止します。2026年の開始残高には初回試験費を切り上げた$1.00を算入します。公開データ変更はGitHub Appの最小権限tokenでPRを作り、必須CI通過後のauto-mergeがmasterのProduction deployを起動します。Previewは必要時の手動配備です。確認日だけの単独tracks差分は意味差分で区別し、data再収集を省略します。通常app公開のページはcache期限を待ち、明示的rollbackではdeferしません。実行reportはActions artifactとsummaryへ残します。

### Availabilityの公開世代と配信単位

`scripts/availability/publication.mjs` は1回の収集結果から、`manifest.json`（公開先）、互換用 `YYYY-MM-DD.json`、`generations/<24桁content hash>/dates/YYYY-MM-DD.json`、`generations/<hash>/tracks/<trackId>.json`（同じ施設の31日分）、世代内のmanifestを生成します。schemaVersionは1を維持し、manifestの任意項目 `partitionVersion: 1` / `generation` / `trackIdsHash` / `sourceCommit` で拡張します。hashはmanifest・全日別記録・収集revisionを含みます。`validate:availability:fresh` は鮮度・全施設・fixture禁止に加え、全partitionを日別正本から再生成して照合します。

ブラウザはmanifest取得前の初回日付だけ互換URLも利用し、取得後は世代URLを使います。施設bundleは施設ID・全日付・時刻・世代を検証し、世代が変わった取得結果を採用しません。異常時は要確認を維持します。旧manifestへ戻した場合も任意の世代項目を消して互換取得に戻れます。

content deployはimmutable asset/世代JSON、その他のファイル、公開manifestの順にcache metadataごとの一時treeをAWS CLI transfer managerでまとめて並列送信し、各段階の全処理完了を待ちます。途中失敗時は公開manifestを更新しません。新しい世代URLのinvalidationは不要で、同じ世代URLの内容変更は拒否します。SHA差分で選んだファイルだけを一時treeへcopyし、`aws s3 cp --recursive`で送るため、同サイズ・古いmtimeのrollback成果物も省略されません。旧世代は通常deployの削除対象にせず、S3 lifecycleで7日後に期限切れとします（Productionのavailability旧versionも7日）。manifestはS3 `no-store` と両環境の専用CloudFront `CACHING_DISABLED` behaviorを併用します。ドメイン・証明書・DNSは変更しません。互換日別JSONは従来のinvalidationを維持します。Productionは以下の分離経路を使い、Previewの手動配備は従来の一括経路を維持します。

`Node 24 validation` はproduction設定で1回buildし、その`dist`を保持します。`ITSRUN_PREBUILT_DIST` を渡したfeature/daily検証は隔離copyへavailability JSONだけを差し替え、availability以外の全file hashが元の成果物と一致することを確認します。現地レポートは公開APIを通信mockで置き換え、実投稿は行いません。成功したmaster pushだけが7日保持の `production-release-<SHA>` artifactを保存し、公開要否・施設ID hash・source SHA・validation run ID・全app file hashを含めます。Markdownだけでも小さいmetadata artifactは保存し、app/dataの公開は行いません。

Production workflowは成功したNode validationの `workflow_run` から起動し、同じrepositoryのmaster push・workflow path・成功状態・SHAを再確認します。PR/forkの成果物は使用しません。app-only変更は収集せず、exact artifactを復元してschema/施設IDを公開manifestと照合し、再build・unit再実行なしで公開します。定時・通常の手動実行は検証済みmasterでdata-only収集・鮮度/全partition照合・公開を行い、appをbuildしません。両方必要な変更ではdata成功後にappを公開します。

Productionはscope未指定/allを拒否します。appは `availability/` 以外、dataは `availability/` だけを所有し、`.itsrun-deploy/app-v2.json` / `data-v2.json` へ独立stateを保存します。最初は従来のv1 stateから担当prefixだけを移行します。相手のファイルは更新・削除しません。app/dataそれぞれで配備を直列化し、無関係なjobによるpending取消しを避けます。旧SHAからmasterへの比較がそのscopeへ影響する、比較不能、300 file以上の場合は旧jobを拒否します。docsや相手scopeだけの後続変更は許可するため、文書更新で待機中のappが公開されなくなることを防ぎます。

公開後は変更した本文の全byte照合に加え、appだけ `test:release` で正式URLの301/404・entry asset・manifest/bundle・日英PC/スマホの起動を確認します。機能の詳細シナリオはCIで済ませ、配備後に再度全suiteを実行しません。summaryでは未公開・部分更新失敗・公開済みだが確認失敗・公開確認成功を分けます。失敗はjob失敗として扱います。

手動の `app_validation_run` は7日以内の成功master app artifactを、`data_generation` は同じJST日・6時間以内かつ現施設IDに一致するgenerationを復元します。両方同時指定は拒否します。app rollbackでもschema/施設ID照合を省きません。データが古い場合は公開せずfresh collectionが必要です。操作手順は [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md) を参照してください。

### 施設詳細の個人利用予定

施設詳細は「この施設でいつ走れるか・どう確認するか」、ホームは「この日にどこで走れるか」を担当します。`components/FacilitySchedule.vue` は世代付きmanifestの場合、その施設の31日分bundleを1リクエストで取得します。検索・選択日の全施設データは世代付き日別JSONを使い、期限判定は共通です。旧schemaのmanifestだけは従来の4並列以下の日別取得へfallbackします。`model/facility-schedule.ts` は利用可・一部利用可・利用不可の判定済み日だけを抽出し、unknown・通信失敗・過去日は一覧に含めません。連続して判定できる施設は個人利用スケジュール、一部だけ判定できる施設は判定済み日数と未記載日が要確認である説明、全日unknownの施設は事前確認方法を優先します。電話確認・日別予定なし・期限切れとその他の取得不能を区別し、予定が公開されていないと一律には断定しません。

上部の次回枠は公開範囲内の確認済み予定の短い要約であり、当日の終了済み枠を除外します。初期一覧は最大14件の判定済み日を「日付・利用可否・短い時間情報」の判断カードで表示し、PCは7列（中幅4列）、モバイルは2列とします。時間帯や条件を各日に列挙せず、同じ条件の連続枠だけを統合し、離れた時間帯は「2枠」などと表示します。残りの判定済み日程は展開できます。日付行から選択日queryと一つの詳細へ連動します。従来の指定日セクションはFacilityScheduleのslot内の折りたたみへ統合し、日付未指定の初期表示では詳細を閉じ、日付選択またはdate query付きの直接アクセスで開きます。native date inputは詳細の折りたたみの外、一覧の直後に常時表示し、date input内には今日・明日の重複ボタンを置かず、今日の判断から詳細へ進むボタンは上部の要約に置きます。日付選択時はmanifest再確認・対象日取得・必要な一覧更新とDOM描画を待って詳細へスクロール／フォーカスします。直前の選択を連番で無効化し、古い選択や施設変更・離脱後にフォーカスを移しません。明示的な日付選択では古いhashを外し、現地レポートの今日へ戻るactionではレポートの表示位置を維持します。manifest確認中に取得済み一覧を消さず、同じ生成世代なら期限を再評価して再読み込みせず、世代変更は取得後にまとめて反映します。詳細に時間帯・対象レーン・利用資格・条件・warningsを保持し、collectorの機械的なcondition値は表示せず、年間定期利用者・用具不可等の制限は日英の利用者向け表現へ変換します。日付選択と現地レポート、料金、旧施設案内は維持します。施設詳細の注意書きでは、収集・PDF解析・空欄判定などの内部説明を表示時に除外します（元データには保持）。受付締切、資格、レーン・用具制限、予定変更など利用者に必要な注意は残し、必要な時間帯の確認案内は平易な表現へ置き換えます。未掲載日は利用不可と扱わず、公式情報への確認案内を表示します。

公式予定・問い合わせ先actionを予定と統合詳細の直後に配置します。情報源の実取得時刻（またはfetch_failed時だけの取得試行時刻）は日本時間で表示します。電話確認・未対応sourceの毎日の生成時刻やruntime fallbackの現在時刻を最終確認と表示せず、取得時刻がない確認型施設では静的な「施設情報の確認日」を上部に出します。周辺候補はPC・モバイルとも予定パネルの後に配置し、利用状況に応じて比較用の折りたたみを開閉します。対象日の読み込み完了後、利用不可のときは開いて強調し、unknownでも確認先の選択肢として開きます。unknownは通常の外観と「利用可否が不明な日の近隣候補」という見出し・説明で、利用不可との違いを明示します。利用可能・一部利用可能では比較用の折りたたみを閉じます。候補には選択日を明記し、date queryとrankingを維持します。

日英title・descriptionと静的HTML shellは個人利用予定・確認方法という検索意図を反映します。shellは日次のavailabilityを埋め込まず、確認不能時の問い合わせ方法と公式導線を提供し、日次データ変更でHTML更新を要求しません。品質別UI・判断カードの高さ・統合詳細の開閉・時間帯統合と機械値非表示・代替候補の開閉・常時表示の日付選択・同一／変更世代の遅延再取得とフォーカス・次回枠・取得失敗・期限切れの検証をunitと`scripts/facility-schedule-smoke.mjs`（独立したschedule suiteで実行する日英・PC/モバイルの通信mock）で行います。静的施設のnoteもshellへ含めます。

### 現地確認レポート

施設詳細の`components/FieldReports.vue`は、公式予定とは別の匿名現地レポートを表示します。対象日の新着20件と公開件数、空状態・通信エラーを表示し、日本時間の今日だけ「利用できた／一部利用できた／利用できなかった」と任意200文字コメントを投稿できます。別日では今日へ戻る導線を出し、APIも対象日を検証します。投稿時刻は利用時刻ではなく、公式availabilityを上書きしません。新しいSEOページ・route・canonical・sitemap変更はありません。

`services/field-reports.ts`から`VITE_FIELD_REPORTS_API`の専用APIへ通信し、`backend/field-reports/`が検証・保存・制限を担当します。`infra/field-reports-app.ts`はPreview/Production別のHTTP API Gateway、Lambda、DynamoDB、Secrets Managerを定義し、既存hosting/DNS/証明書とは独立しています。投稿は365日、IPとブラウザIDの日替わりHMACによる制限レコードは約2日で期限切れになります。運営者のAWS認証CLIで投稿を非表示にできます。計測はサイト共通の解析設定に従い、表示・開始・完了eventのみです。詳細、制限値、API契約、モデレーション、配備、施設allowlist更新は[`FIELD_REPORTS.md`](FIELD_REPORTS.md)が正本です。

### 広告

正式origin・`VITE_ADSENSE_ENABLED=true`・CloudFrontによる日本判定が揃った場合に `services/advertising.ts` がAdSenseを読み込みます。`AdsDisplay.vue`は共通serviceが準備できた後だけ記録集の既存枠を初期化します。検索URLの位置情報を広告タグへ渡さないため、記録集の日英ページのうちクエリなしの閲覧に限定し、広告タグ起動後の他ルート遷移ではdocumentを更新します。`ads.txt`とpublisher IDを維持します。Google CMPの地域別配信を実機で確認するまで、日本以外・地域不明では広告タグを読み込みません。現状の証拠と再開条件は [ANALYTICS.md](ANALYTICS.md) を参照します。

`public/service-worker.js`は新しいoffline機能ではなく、旧Firebase/Vue CLI版が利用者のブラウザへ登録したservice workerとCache Storageを除去する移行専用tombstoneです。activate時に旧cacheを削除し、登録解除後に既存windowをnetworkから再読込します。content deployではこのファイルを`no-cache`で配備し、CloudFront invalidationにも明示的に含めます。移行期間中は削除しません。

### プライバシーとアクセス解析

`services/privacy-consent.ts` は正式originで同一オリジンの `/privacy-region` を非同期取得します。Production CloudFrontの専用behaviorとviewer-request functionが `CloudFront-Viewer-Country` を使い、204・`no-store`・`X-ItsRun-Analytics-Region` で日本判定だけを返します。日本では保存済み拒否がなければ自動でGA4を開始し、日本以外・判定失敗では明示許可を待ちます。既存のlocalStorageの許可・拒否を引き継ぎ、変更は同一ブラウザの他タブにも反映します。表示と検索は地域の応答を待ちません。

`services/analytics.ts` はBasic Consent Mode相当でGA4 `G-YNLS7KQXYW` を初期化し、拒否時は公式の無効化フラグとCookie削除を適用します。手動page viewはquery/hashを除いた正規path単位です。既存の製品イベントから座標・住所・自由入力を除き、地域判定待ちの初期イベントを最大20件だけ保持し、計測できる場合に送ります。GA4のGoogleシグナルと広告目的の転用は現構成では使いません。Preview、ローカル、CloudFront既定originでGA4は無効です。4施設の `FacilityGoogleMap.vue` は日本以外・判定失敗時に表示操作後だけGoogle Mapsのiframeを読み込みます。日英Privacyの開示、方針の根拠、管理画面、実gtag.jsの検証は [ANALYTICS.md](ANALYTICS.md) を参照します。

維新補助のAI collectorはトップに予定告知がない場合、そこからリンクされたお知らせカテゴリを1回たどって告知を探索します。トップと一覧で見つかる補助競技場の修繕告知・原寸条件画像も入力に含め、サムネイルは除きます。公式告知内の対象月の予定画像を取得し、ファイル名の `hojyoriku`・`hokyoriku`・`hozyoriku` と、月の前に入る任意の `class_` を許容します。2026年10月13日更新の10月画像は `info_hojyoriku_class_202610_230261013_1.png` です。2026年9月28日更新の10月画像は `hozyoriku` で公開されています。月と補助競技場のファイル名を照合し、対象外の月や主競技場の画像をAI入力に混ぜません。

広島広域公園補助のcollectorは、トップページに対象月の個人利用告知が見つからない場合、そのページの公式新着情報一覧リンクを1回たどって同じ対象月・補助競技場の告知を探します。重複告知を除去し、選んだ告知の可視の掲載日・見出し・URLだけを年月の根拠としてAI入力へ渡します。一覧の他の記事や不正なplaceholder datetime属性（`2016-00-00`）は入力へ混ぜません。見つからない場合はunknownを維持します。広島だけの読解補足で、掲載年・曜日・年付き月表の照合、最大9〜21時に対する夕方のみの一部利用、年付き月表の明示的休場を区別します。モデルとeffortは変更せず、広島のparser version・cacheだけを更新します。

町田のEvent Organiser collectorは終日イベントに加え、同日の時間指定イベントを本文の時間枠と照合して採用します。重ならない専用利用と個人利用を併記し、時間指定の専用利用だけでは終日利用不可にしません。2026年9月・10月の公式JSONをfixtureとして検証します。

PDF文字抽出は `pdfjs-dist` に同梱されたCMap・standard_fonts・wasmをpackage解決したローカルdirectoryから読みます。Adobe-Japan1等の日本語font mappingを外部通信なしで処理します。練馬の2026-10-13・10-16・10-20・10-23週間表は日別statusが画像のため、`nerima-reviewed.ts` の週間表・凡例hashに一致する確認済み7日分だけを使います。10-16版は16〜22日の全枠を確認し、21日午前・昼の半面と22日昼の緑レーンの利用条件を保持します。10-20版は20〜26日の全枠を確認し、20日朝・午後の陸上トラック優先、21日朝・昼の半面、20・22・26日昼の緑レーン条件を保持します。10-23版は23〜29日の全枠を確認し、27日朝・午後の陸上トラック優先、28日朝の半面、26〜29日昼の緑レーン条件を保持します。文字が一部抽出できる新資料でも旧parserへ戻さず、未確認hashは必ずsource_changedにします。各PDFの期間・公開日を分離し、週間表の17時終了と施設案内の18時終了の差はunknownとして残します。掲載外へ外挿せず、新しい画像形式の資料は再レビューまでunknownです。原本fixtureと凡例・時間差の回帰検証は `nerima-reviewed.test.ts`、根拠はfixtureのprovenance文書に記録します。

三郷のPDF collectorは通常の3時間帯の文字判定に加え、PDF.js 6の描画命令から罫線の座標を抽出します。`整備休場中` を含む結合セルが全時間帯を覆い、内部の縦罫線で分割されていないことを確認し、上下端で休場対象日を決め、隣接する通常利用日へ広げません。休場境界を確認できない資料はunknownへ降格します。1日目の行は通常の行間隔の半分で区切り、列見出しの共用利用時間を利用枠と誤認しません。罫線抽出は三郷と戸田で行い、公式原本の9月・10月PDFをfixtureとして抽出から判定まで回帰検証します。

戸田の11月の冬季行事表は夏季17〜18時の個人開放欄を持たないため、日付セルの全幅罫線で日を区切り、陸上競技場の明示された専用利用時間だけを読取ります。休場日は利用不可、それ以外は専用利用枠を保持したunknownとし、空欄・他施設や夏季開放を冬季の利用可へ変換しません。国府台の2026年10月表は画像化されたため、`reviewed-kohnodai.ts` の原本hash一致時のみ人手照合済みの全31日を採用します。公式landingの年と一般開放方針も毎回確認し、11月の文字PDFは既存parserを使用、未確認画像・別月へ外挿しません。原本・回帰検証・根拠は `recovery-20261026.test.ts` とfixture provenanceに保持します。

博多の森補助競技場は、AIが公式の大会終了後開放を終日不可と誤読し、通常日にもunknownを返したため、現在は `scripts/availability/reviewed-hakata.ts` の人手確認済み2026年10・11月表を使います。通常開放・大会後開放・10月8〜11日の一般開放なしを区別し、予定終了時刻と実際の終了状況の注意を保持します。トップページから現行月表を発見し、月表・利用方法・注意事項の全資料のURLとhashが確認済みhashと一致した場合だけ採用します。トップページ本文は資料探索用であり、お知らせの更新だけで停止させません。翌月へ外挿しません。2026年10月21日版の2ページ資料も全日・対象列を照合済みで、10月改訂表と11月表を別ページとして採用します。11月の通常開放9〜17時、1・13・21・29日の一般開放なし、大会終了後の開放時刻と変動注意を保持します。新資料・資料変更はAIへ戻さず `source_changed` のunknownとして監視で通知し、新しい月表の確認・hashと日程の更新・回帰テストを必要とします。他5施設のAI読解とICSは従来どおりです。確認資料・hashはfixtureのprovenance文書を参照してください。


2026年11月25日の公式資料更新では、練馬の11月24〜30日表と30日の終日休園、博多の森の12月8日14時開放・20日の通常開放、世田谷の11月25日個人利用不可を反映します。博多の森の差し戻された11月ページで直前の表と食い違う日は要確認とし、冬季の利用方法に従い17時以降の開放は採用しません。資料・hash・確認根拠は[原本の照合記録](../itsrunnew/scripts/availability/fixtures/recovery-20261125-provenance.md)にあります。

HTML collectorとAI公式資料取得は、title/h1が全面メンテナンス画面を明示するHTTP 200本文を `source-availability.ts` で検出し、予定未掲載・期間外と混同せずfetch_failedへ降格します。予定内の設備点検の記載は対象外です。AIも公式資料取得段階のHTTP・network失敗をfetch_failedとし、取得後の読取失敗（extraction_failed）と区別します。2026-10-23のTEF・維新の実本文fixtureと停止/正常予定の回帰検証は `source-availability.test.ts`、施設別の障害根拠は `fixtures/outages-20261023-provenance.md` に記録します。公式サイト停止中の予定を古いcacheだけから再公開しません。

### Availability収集状態の監視

`availability-monitor.yml` はmaster上で `AVAILABILITY_MONITOR_ENABLED=true` の場合だけ、外部Schedulerから09:15 JST、GitHub cron fallbackで10:15 JST、または手動で動きます。`published-range.mjs` が実際の公開generationの日別31ファイルを読み、当日開始・全施設・期限・fixture禁止・content identityを検証します。再収集・AI呼び出し・Popplerは不要です。生成済みの当日データを後の時刻でも監視できるよう監視入力の生成上限は30時間とし、公開前の6時間gateは維持します。昨日のmanifestや壊れた公開データは失敗し、再収集で置き換えません。

`health.ts` の既存の状態比較を維持します。公開monitorのstateは監視時刻を`generatedAt`、データ生成時刻を任意の`collectionGeneratedAt`へ分け、同じ公開世代の再確認や明示的rollbackを後の監視時刻で評価できます。復旧証拠の新しさは収集時刻同士で比較し、監視の遅延時刻と混同しません。明確な取得/解析エラーは即時、全判定日の消失または3日以上・50%以上の減少は異なるJST日で継続したら異常とします。初回から未対応・予定未公開は通知せず、復旧には以前に判定できていた影響日の既知statusへの回復を要求します。app/plan job成功をデータ更新と数えず、公開manifestの生成時刻で更新停止を評価します。

`monitor-github.mjs` は前回成功monitorのstate artifactだけを復元し、`monitor-email.py` は既存のGmail SMTP over TLSで異常/変化/復旧をまとめ、状態不変時は送りません。メール成功後にstateを90日保存し、失敗時もreportを30日保持します。公開データ検証・履歴・保存の失敗は既存の基盤失敗メール経路へ進み、SMTP障害はjob失敗にします。AWS認証・公開更新・Issue作成は行いません。Node 24・Python標準ライブラリ・GitHub CLIを使用します。従来の引数なしlocal monitor CLIだけはcollector診断用の独立収集を残します。設定・既知の限界は [AVAILABILITY_MONITORING.md](AVAILABILITY_MONITORING.md) を参照してください。

### 定時起動

`infra/itsrun-scheduler-stack.ts` は既存hostingとは独立し、EventBridge Scheduler、128MB Node 24 Lambda、7日log、既存GitHub App認証を格納する1 secret、限定IAM roleだけを作ります。VPC/NAT・DNS・証明書は変更しません。05:30 / 08:15 JSTに `availability-refresh`、09:15 JSTに `availability-monitor` のrepository_dispatchを起動します。通常データ更新完了は09:00 JSTが目標です。SchedulerとLambda async retryは最大15分・2回に制限します。at-least-once起動の重複は既存scope別concurrencyとmonitor stateで扱います。

初回は `SchedulerState=DISABLED`。master限定の `configure-scheduler.yml` が既存GitHub App secretsを一時mode600ファイルで専用Secrets Managerへ安全に格納し、Lambdaから実workflow起動を確認します。App tokenはItsRun repositoryのcontents writeだけに絞り、JWT・token・private keyを出力しません。認証・実起動・公開を確認後にscheduleを有効化します。2026-11-05に実Schedulerのdata公開とmonitor反復を確認して有効化し、GitHub側Production cronを削除しました。切替証拠は引継ぎへ記録します。詳細・費用・停止/rotationは [AVAILABILITY_SCHEDULER.md](AVAILABILITY_SCHEDULER.md) を参照してください。

### AI availability読解の予備調査

以下は2026年9月22日までの採用評価の経緯です。公開collectorへの導入状況は前述のavailability節を参照してください。

`research/availability/luna-feasibility/` にLuna reasoning noneの読解評価用README、人手判定表30件、資料URL・hashのmanifest、API試行結果を保存しています。公式PDF・画像・HTMLと閲覧用派生物はGit対象外の同ディレクトリの `sources/` に保存します。2026-09-20にAPIで3施設×3回を試行し、リクエスト・応答・使用量と実験スクリプトをGit対象外の `results/` に保存しました。2026-09-21に府中10件の人手記入との比較・再確認案を `fuchu-review.md` に記録し、分類2件の再確認待ちです。岡崎10件との比較は `okazaki-review.md` に記録し、休止告知の全施設対象行に基づく3件はユーザー確認後に判定表へ修正済みです。修正前の表と初回比較を保持しています。判定一致と引用元の誤りは分離して記録しています。枚方の人手10件との比較は `hirakata-review.md` に記録し、3回とも全件unknownで一致しました。日別情報不足と時間説明の不整合を記録し、公開collectorやavailability生成への接続はありません。第2回は5施設29日についてLuna noneのAPI 3回とCodex内Astra lowの独立1回を比較し、`round2-report.md`・`round2-comparison.md` に記録しました。資料hashは `round2-manifest.json`、原本はGit対象外の `sources/round2/`、実験入力・回答・集計は `results/round2/` に保存します。非掲載の不可断定・条件欠落・分類定義の揺れがあり、無確認公開は見送ります。初期資料の偏りと別週・別月での追加評価手順は同READMEを参照してください。

第3回は未対応5施設188件についてLuna noneを3回、Codex Astra lowを独立1回実行し、全施設を採用保留としました。`round3-report.md`・`round3-comparison.md`・`round3-manifest.json` が調査記録です。`compare_round3.py` はGit対象外の `results/round3/` の固定回答を比較し、Astraの原資料確認による2件の訂正は生回答と分離します。`shadow_collect.py` は承認ファイル内のレビュー済み記録とHTTPS資料hashを再取得検証する有限の非公開試験器です。資料変更・取得失敗・未承認・未検証日はunknownとし、出力先は `local-state/shadow/<run-id>/` に限定、上書きを拒否します。新規資料のAI推論・定期実行・公開データへの接続はありません。第3回は全施設未承認で2回実行し、利用可能日の増加0件を確認しました。`test_shadow_collect.py` と入力画面テストの計11件、daily fixtures/live両gateが成功しています。実行方法は研究READMEを参照してください。

2026-09-22に採用基準を「3回それぞれの使える日裏付け率の算術平均 >80%、時間区間完全一致率の算術平均 >70%」へ変更しました。上記全施設保留は旧基準の履歴です。第4回の未対応8施設301件×3回では平塚・広島広域公園補助・維新百年記念公園補助・神戸総合運動公園補助が通過し、第3回の等々力・知多と合わせた候補6施設を `adoption-candidates.json` に記録しました。`round4-report.md` と `round4-manifest.json` が結果・資料hash・使用量を保持します。`score_candidate_runs.py --round-dir <results/roundN>` はAPIを呼ばず固定回答から `metrics.json` を生成し、日付欠落・指定外・ID不一致と今後31日の増加を分離します。`test_candidate_metrics.py` が閾値・平均・時間区間・欠落等を検証します。原資料はGit対象外の `sources/round4/`・`sources/round4-b/`、生回答と参照回答は `results/round4/`。第4回評価時点では公開collectorへのAI接続・配備は未実施でした。

2026-09-21に府中は現状の単純読み取りを不採用とし、費用対効果から施設別チューニングを進めず岡崎龍北・枚方のannotationへ進む判断を記録しました。研究用の `annotator.py` はPython 3標準ライブラリのHTTP serverを127.0.0.1:8766に起動し、`annotator.html` / `annotator.js` / `annotator.css` の資料閲覧・入力画面を配信します。`GET /api/annotations` が人手表を読み込み、同一originの `POST /api/annotations` がrevisionを検証して対象行だけをatomic保存します。保存前のバックアップはGit対象外の `local-state/backups/` に保持します。PDFのHTTP routeは保存済みの全ページPNGを使うHTMLプレビューを返し、`?download=1` のときだけ原本PDFをattachmentで返します。プレビューは同一originのiframeにも表示でき、内蔵PDF viewerに依存しません。配信は画面assetと明示的な資料allowlistに限定し、AI回答・キー・任意ファイルを配信しません。公開アプリのroute・backend・buildとは独立し、APIキーや外部通信は不要です。起動・保存方法、隔離コピーを使う保存テストは調査READMEを参照してください。

第5回は残り13施設のうち資料が揃った11施設434件をLuna noneで3回独立実行し、Codex Astra lowの盲検読解と原資料照合で評価しました。博多の森補助・世田谷・荻野・市原の4施設が通過し、累計候補は10施設です。6施設は時間帯基準未満（ギオン主競技場は資料解釈で採否が変わる境界例）、寝屋川・服部緑地・たけびし主競技場は正の利用枠を評価する情報不足です。`round5-report.md`・`round5-manifest.json` に試行差・再現率・参照回答の曖昧さ・費用・source hashを記録し、原資料はGit対象外の `sources/round5/`・`sources/round5-a/`、回答と集計は `results/round5/` に保存します。市原の公開ICSは日付で機械抽出した同一資料を両モデルへ渡しました。世田谷は当日1日だけの正例で、朝の資料公開時刻を組み込み時に考慮する必要があります。第5回評価時点では候補10施設の公開collectorへの接続・配備は未実施でした。その後8施設をAI、2施設をICSで実装し、自動判定対象は計43施設になりました。2026-09-24の6 Luna `none` / `low` / `medium`比較と施設別の5施設切替は [`../research/availability/luna-feasibility/gpt6-effort-and-routing-2026-09-24.md`](../research/availability/luna-feasibility/gpt6-effort-and-routing-2026-09-24.md) に記録しています。

## 7. AWS検証環境

`infra/itsrun-preview-stack.ts`の `ItsRunPreviewStack` が次を作成します。

```text
ブラウザ
  -> CloudFront（HTTPS、圧縮、セキュリティヘッダー）
     -> Origin Access Control
        -> 非公開S3バケット
```

- S3のパブリックアクセスは全面遮断、S3管理暗号化、SSL必須。
- hosting stackはS3/CloudFrontの基盤のみ作成し、contentはdeploy scriptが配備する。旧BucketDeploymentは削除時に既存objectを保持する。
- content deployは前回成功時のSHA-256 manifest（Productionはapp/data別）と担当prefixの`dist/`を比較して変更分だけS3へ送信し、削除済みの非assetをpruneする。旧ハッシュ付きassetとavailability世代は既存タブ用に保持する（availability世代の保存期限は前述の7日）。CloudFront無効化は更新・削除された既存URLだけに限定し、新しいハッシュ付きassetは未キャッシュなので省く。施設詳細の全shell変更時は日英prefixを各1パス、availabilityの複数ファイル変更時は`/availability/*`の1パスへまとめ、差分なしなら作成しない。
- SPA対応のため、S3由来の403/404を`/index.html`の200へ変換する。
- CDK出力は`VerificationUrl`、`DistributionId`、`BucketName`。
- スタック名は`ItsRunPreviewStack`、既定リージョンは`ap-northeast-1`。
- 独自ドメイン、Route 53、ACM証明書は構成しない。本番ドメインには触れない。

バケットとオブジェクトはスタック削除時に削除される検証用途の設定です。

本番domain `itsrun.info` はRoute 53のA/AAAA Aliasから、Previewとは別のProduction CloudFrontへ配信します。2026-08-25に旧Firebase Hostingから無停止で切り替え、旧FirebaseはDNS rollback確認期間のため残しています。現在のDNS record、certificate、CloudFront、切替記録とrollback方針は [`PRODUCTION_DOMAIN.md`](PRODUCTION_DOMAIN.md) に記録しています。

`ItsRunPreviewAutomationStack` は既存の標準GitHub OIDC providerを参照し、`master` branchの `subaru44k/itsrunnew` workflowだけが引き受けられる `itsrun-track-preview-deploy` roleを作成します。既存migration roleは使用しません。権限はPreview bucketのcontent操作とPreview distributionのread/invalidationに限定し、hosting stackとは独立して管理します。

正式配信用のCDK定義はPreviewと分離しています。`ItsRunProductionStack`はversioningとretainを有効にしたprivate S3、CloudFront OAC、既知routeのSPAまたは静的route shellへのrewrite、旧URLのHTTP 301、未知URLの実HTTP 404を定義します。初回はcustom domainなしで作成し、default domainをnoindex・GA4無効のまま検証できます。Route 53委任と`us-east-1` ACM発行後にdomainとcertificate ARNを渡す更新でCloudFrontへ`itsrun.info`を追加し、DNSは旧Firebase AからCloudFront Aliasへ別の原子的changeで切り替えます。旧Aを先に削除しない切替順序・rollback・repository variablesは [`PRODUCTION_DEPLOYMENT.md`](PRODUCTION_DEPLOYMENT.md) が正本です。Productionの `/privacy-region` は同一オリジンの国判定用で、地図・検索・既存HTMLのキャッシュから独立しています。

## 8. コマンドと検証

検証と公開のmatrixは [VALIDATION_POLICY.md](VALIDATION_POLICY.md) が正本です。独立pace/archives/reportsは関連unit/browserだけ、known monitor/schedulerは関連unit・ローカルHTTP上の実CLI 2回・SMTP mock・型検査だけです。共通/availability/未知/構造差分は全unit/all features/mixed全smoke/unknown専用を実行します。PR CIからlive collectionを外し、検証済みmasterのdata jobと公開監視で実収集・公開品質を確認します。公開しないops/backend API/test/docsだけでsite配備を起動しません。実収集CLIは診断用に維持します。


すべて `itsrunnew/` で実行します。

| コマンド | 内容 |
|---|---|
| `npm run reports:install` | 現地レポートAPIの固定依存をインストール |
| `npm run reports:synth -- -c environment=preview` | 独立レポートAPI stackを生成 |
| `npm run reports:deploy -- -c environment=preview` | 独立レポートAPI stackを配備（productionも指定可） |
| `npm run test:reports` | API設定済みの起動済みPreviewで日英・PC/スマホ・投稿/障害/日付切替をmock APIで検証 |
| `npm run test:features` | 隔離workspaceで当日mixed fixture・型検査込み1 build・対象feature suiteを検証（`ITSRUN_TEST_SUITES`で指定、公開禁止） |
| `npm run test:archives` / `npm run test:schedule` | 起動済みPreviewで記録集/施設予定の独立した日英・PC/スマホ検証 |
| `npm run dev` | Vite開発サーバー |
| `npm run build` | 標準XML sitemap生成（URL・要素構成をreadiness検証）、`vue-tsc --noEmit`、Vite build、固定ページ・施設詳細HTML shell生成 |
| `npm test` | 全unit。review済み原本・collector guardを維持 |
| `npm run test:affected` | CIの明示scopeに対応する関連unit。scope不明は全unit |
| `npm run test:unknown` | 起動済みPreviewのall-unknown専用・日英PC/スマホ検証 |
| `npm run lint` | TypeScript/Vue型検査 |
| `npm run preview` | `dist/`のローカル配信 |
| `npm run test:release` | 公開正式URLのroute/asset・世代JSON・日英PC/スマホ起動だけを確認（`ITSRUN_BASE_URL`必須） |
| `npm run test:smoke` | PC・スマホの全公開ルート、正規href・日付未指定URL維持・未来日/地点のクリック引継ぎと再読込、4 availability statusの施設詳細・代替候補・date継承、2種類の地図actionのanchor・query・focus、フッター、横幅、Firebase非通信、`/manage`削除を確認。日付指定の一覧リンクは、日別データ反映後の施設件数を待ってから選ぶ。メニュー操作は初回lazy routeのviewが現れてから開始し、mobile drawerのactive状態を確認する |
| `npm run test:smoke:fixtures` | 隔離workspaceで当日31日分のmixed 4statusだけを生成しbuild・統合smoke（実収集・全unknownなし） |
| `npm run test:daily` | 隔離workspaceで実収集→当日31日分の鮮度・全施設検証→build→PC/スマホsmoke（配備なし） |
| `npm run test:daily:fixtures` | 隔離workspaceで戸田利用不可・4statusの統合smokeと全unknown専用smoke（prebuilt指定時は再buildなし） |
| `npm run validate:availability:fresh` | JST当日開始・連続31日・6時間以内の生成・施設ID/期限/statusと合成データ混入を検査 |
| `npm run test:smoke:preview` | Vite Previewを起動して`test:smoke`を実行し、終了時にserverを停止 |
| `npm run test:map` | 起動済みの旧版4172・新版4173をPC/スマホで比較し、地図画像・参考初期表示時間・OSM帰属・keyboard操作・日付/言語切替時の再生成なし・tile通信403からの復帰を確認 |
| `npm run test:pace` | 起動済みPreviewでペース表の計算・設定復元・共有・PNG保存・日英PC/スマホを確認 |
| `npm run test:visual` | 旧版と新版の対象6ページをPC・スマホで全画面撮影・寸法比較（統合施設の構成変更は意図した差分） |
| `npm run validate:track-batches` | 候補台帳のID、採否、公開dataset、discovery件数の整合を検証 |
| `npm run validate:tracks` | 公開Track Datasetのschema/provenanceとraw OSM参照を検証 |
| `npm run monitor:availability` | `--published-url`で公開世代の施設別比較を出力。引数なしは手元のcollector診断用実収集（配備・メールなし） |
| `npm run test:monitor:email` | Python標準ライブラリによるGmail送信をmockで検証（実送信なし） |
| `npm run test:reverification` | 静的施設情報の期限・引用・差分・source消失を外部APIなしで検証 |
| `npm run collect:availability` | 東京の当日について公式HTML/calendar/fixed rule/PDFを取得し、静的availability JSONを生成 |
| `npm run collect:courses` | 5コースの週次公式確認（`-- --force`で強制再取得、通常は公開snapshotを再利用） |
| `npm run validate:courses` | コースsnapshotの全ID・schema・期限・fixture拒否を検証 |
| `npm run collect:availability:range` | 東京の当日から31日についてsource cacheを共有し、manifest＋互換日別・世代別日別・施設別31日JSONを生成 |
| `npm run infra:synth` | ビルド後にCloudFormationを生成 |
| `npm run infra:deploy` | 検証用hosting stackのみ配備し、`cdk-outputs.json`へ出力。contentは別途content deployで配備 |
| `npm run infra:destroy` | 検証スタックを削除 |
| `npm run deploy:preview:content` | guard後に前回成功時のhashとの差分だけを既存Preview S3へ反映し、必要な公開URLだけを無効化・完了まで待機 |
| `npm run deploy:production:content` | Productionのaccount/tag/origin/aliasをguardして同じ差分配備を行う |
| `npm run deployment:summary` | availability範囲・status・deploy結果のActions summaryを生成 |
| `npm run infra:automation:synth` | GitHub OIDC deploy role専用stackを生成 |
| `npm run infra:automation:deploy` | hosting stackへ触れずdeploy role専用stackだけを配備 |
| `npm run infra:production:deploy` | retained Production S3/CloudFrontを作成・更新する |
| `npm run infra:production:dns:deploy` | 委任前のProduction Hosted Zoneを作成する |
| `npm run infra:production:certificate:deploy` | 委任済みzoneでus-east-1 certificateを発行する |
| `npm run infra:production:automation:deploy` | Production content-only OIDC roleを作成する |

`test:smoke`と`test:pace`は`browser-check.mjs`からPC・スマホを独立processで最大2並列実行します。検証項目は維持し、通信記録・browser contextをprocessごとに分離します。両workerの完了を待ち、一方でも失敗すればコマンドを失敗させます。dailyの2シナリオはbuild署名比較のため引き続き直列です。`ITSRUN_BROWSER_WORKERS=1`で従来の直列実行へ戻せます。配備前後のsmokeにも同じ並列化が適用されます。

スモークテストの既定URLは `http://127.0.0.1:4173` です。CloudFront確認時は `ITSRUN_BASE_URL=https://... npm run test:smoke` のように上書きします。Chromeの場所は必要に応じて`CHROME_PATH`で指定します。DNS切替中にOS cacheの影響を除いて正式Host/TLSを確認する場合だけ、`ITSRUN_HOST_RESOLVER_RULE="MAP itsrun.info <CloudFront edge IP>"`をChromeへ渡せます。通常のCI・日次smokeでは指定しません。

`.github/workflows/node-validation.yml` はmaster向けPR/master pushの差分を判定し、`Node 24 validation` を維持します。詳細は [VALIDATION_POLICY.md](VALIDATION_POLICY.md)。Markdownだけは差分確認、独立機能は関連unit/browser、known opsは関連unit・実CLI反復・SMTP mock・型検査、共有/availability/未知/構造差分は全unit/all features/mixed統合/unknown専用です。CIでlive collectionを行いません。必要なPoppler/API依存もscopeに従って導入します。browserを行う場合はproduction設定で1回buildし、そのcopyへJSONだけを差し替え、全app hashを照合します。

記録集のassertionは `archive-smoke.mjs`、施設予定のmockは `facility-schedule-smoke.mjs`、全unknownの安全性は `unknown-availability-smoke.mjs` が担当します。施設bundleの通信数は別のcold pageで計測し、再利用した検索画面の進行中通信や日付引継ぎと混同しません。現地レポートは通信mockで実投稿を防ぎます。fixture copyは公開せず、checkoutのdata/dist/.envを変更しません。実収集CLIはcollectorや配備境界の診断にだけ使い、同じ成功CIを理由なくローカルで反復しません。
`.github/workflows/deploy-preview.yml` は `master` からの `workflow_dispatch` だけで必要時に実行します。push・日次scheduleでは起動せず、別branchの手動実行はjob全体をskipします。fresh availability生成から検証、型検査込みのbuild、local smoke、OIDC認証、SHA-256差分によるcontent配備、変更URLのCloudFront invalidation、公開本文照合、CloudFront smokeまでを実行します。差分なしではinvalidationを省略します。HTML shellは直接URLとrewrite前の公開URLを対象にし、Service Workerも変更時に無効化します。deploy concurrencyはPreview全体で1つです。共通処理、least-privilege role、failure境界は [`PREVIEW_DEPLOYMENT.md`](PREVIEW_DEPLOYMENT.md) が正本です。

`.github/workflows/deploy-production.yml` は成功master検証のartifact公開、repository_dispatch、手動実行だけを持ち、GitHub cronは削除済みです。`PRODUCTION_DEPLOY_ENABLED=true` でmasterだけが動きます。app/dataの所有prefix・state・concurrencyを分け、appはexact artifactを再buildせず公開、dataは独立した実収集・鮮度/全partition検証後に公開します。外部Schedulerの05:30/08:15 JSTがdata更新、09:15 JSTが公開監視を起動し、通常09:00 JST公開完了を目標とします。monitorのGitHub cron fallbackは10:15 JSTです。

Previewの一括経路とProduction data jobは収集直後に当日31日・鮮度・全施設・partitionを検証します。Production公開後は変更本文の全byte照合とappの短いrelease smokeを行い、公開済み/部分更新失敗/公開確認失敗をsummaryで区別します。
デプロイ・検証の段階的見直しの合意、実装済み範囲、次の変更単位、費用制約は [`DEPLOYMENT_MODERNIZATION.md`](DEPLOYMENT_MODERNIZATION.md) に記録します。予定の段階を現在の実装と混同せず、公開revisionとCI/deploy結果を確認してから次へ進みます。

正式公開前のSEO、Search Console、GA4、広告停止、Privacy、HTTP redirect/404、運用確認は [`PUBLIC_LAUNCH.md`](PUBLIC_LAUNCH.md) を参照します。

ビジュアル比較は、広告を無効化した旧版が`ITSRUN_OLD_URL`（既定 `http://127.0.0.1:4172`）、新版が`ITSRUN_NEW_URL`（既定 `http://127.0.0.1:4173`）で起動済みであることが前提です。画像は既定で`/tmp/itsrun-visual-comparison`へ出力されます。全画面高の差は100px以内、フッター高の差は1px以内、横方向のはみ出しは1px以内を合格条件としています。ペース表と統合した夢の島・駒沢・等々力は追加内容による高さの変更を意図しているため全画面高の旧版比較だけ対象外とし、横幅・フッター比較と `test:pace` の新レイアウト検証を行います。

## 9. 変更時の確認先

| 変更内容 | 主な実装 | 同時に確認・更新するもの |
|---|---|---|
| ページやURLの追加・削除 | `src/router.ts`, `src/views/` | `App.vue`のメニュー、locale、smoke、visual、この文書 |
| トラック施設データ | `src/data/tracks.json`, `src/model/tracks.ts` | `TRACK_DATA.md`、`TRACK_EXPANSION_PLAYBOOK.md`、validate、unit、smoke、この文書 |
| availability調査・将来の取得方式 | `../research/availability/` | Track Datasetの全ID、公式source、`unknown`の意味、この文書 |
| availability collector・schema・UI | `scripts/availability/`, `src/data/availability.json`, `src/model/availability.ts`, `src/views/TrackSearch.vue` | `AVAILABILITY.md`、unit、smoke、README、この文書 |
| 共通ヘッダー・フッター | `src/App.vue`, `src/styles.css` | locale、smoke、visual、この文書 |
| 競技場ページ | 対応するView、schedule components | locale、公開画像、smoke、visual、この文書 |
| スケジュール挙動 | `src/store.ts`, `components/schedule/` | `store.test.ts`、smoke、Firebase非依存の記述、この文書 |
| ペース計算 | `src/model/`, `components/laptime/` | `store.test.ts`または追加単体テスト、smoke、この文書 |
| 田中希実選手の記録調査 | `src/data/nozomi-results.json`, `NozomiAntena.vue`, `../research/nozomi-tanaka/` | 公式結果、確度、重複、smoke、この文書 |
| 三浦龍司選手の記録調査 | `src/data/ryuji-results.json`, `RyujiMiura.vue`, `../research/ryuji-miura/` | World Athletics/JAAF結果、収録範囲、重複、smoke、この文書 |
| 翻訳・言語URL | `src/locales/`, `src/i18n.ts`, `src/router.ts` | `App.vue`、SEOメタ情報、smoke、この文書 |
| 見た目・レスポンシブ | View、components、`src/styles.css` | 広告なしのvisual、PC/スマホsmoke、この文書 |
| 依存・ビルド | `package.json`, lockfile、Vite/TS設定 | README、ビルド、lint、この文書 |
| AWS構成・配備 | `infra/`, `cdk.json`, package scripts | README、synth、出力と本番境界、この文書 |

この表にない変更でも、新しいセッションがシステムを理解するために必要な事実が変わるなら、この文書を同じコミットで更新します。

取得・解析エラーだけのincidentは、日全体がunknownでも、実取得時刻・資料hashと時間付きの既知status枠がある `insufficient_information` を復旧証拠として扱います。未掲載・空のunknown・資料変更は復旧証拠にせず、日単位coverage_dropの復旧条件は緩めません。これにより、練馬の17〜18時の未確認を保持しながらPDF解析の復旧を検知できます。

維新補助も `reviewed-ishin.ts` で、確認済み2026年10・11月の月表・告知・修繕条件画像・地図のURL/hashを毎回照合する有限判定を使います。外部AIは5施設で、博多・維新は未知資料をAIへ戻さずsource_changedにします。明示開放17日と明示休場2日のみ既知、空欄・大会時間しかない日はunknown。芝生の制限だけでトラックを一部利用扱いにせず、11/26の直線5〜8レーン条件は保持します。月またぎでは必要月と全共通条件の一致を要求し12月へ外挿しません。原本4画像とmetadata、`reviewed-ishin.test.ts` で判定・guard・AIへのfallbackなしを検証します。

国府台の10月26日改訂文字PDFも`reviewed-kohnodai.ts`で原本hash一致時だけ全31日を採用します。日付と時間のbaseline差で既存の行境界が他日を混ぜるため、未確認資料へこの判定を広げません。旧scanと改訂版を別々に保持し、18・22・25・27日の改訂を混同せず、27〜29日は9〜21時、30・31日は17〜21時開放です。原本・全日回帰・確認根拠は`kohnodai-20261027.test.ts`とfixtureのprovenanceに保存します。11月の初期文字PDFは既存parserを使用していましたが、後述の10/30取得版から確認済みhash判定へ移行しています。

練馬の10月27日更新表は原本・凡例を照合済みの10/27〜11/2だけを有限判定します。27日朝・午後の陸上トラック優先、28日朝の半面、27〜29日昼の緑レーン条件を保持します。現行施設案内の10〜3月は9〜17時で新表と一致し、この版には17〜18時のunknownを加えません。10/30〜11/2は全3枠団体貸切で利用不可。旧packetの時間差は遡及変更せず、新しい画像・凡例は引き続き再確認が必要です。原本・現行landing・根拠は`nerima-20261027-provenance.md`、全21枠と月またぎ・変更guardの回帰検証は`nerima-20261028.test.ts`に保持します。

平塚の共用予定は`hiratsuka-table.ts`で公式HTMLの明示3枠を直接判定します。施設identity・掲載年/更新日・月見出し・連続日と曜日・時間・凡例/制限を検証し、予備日は未確定、全枠不可は利用不可、掲載外はunknownです。月/年またぎ・金曜20時・昼の無料/スパイク等制限を保持し、時刻付きの「15時～可」等は開始が当該枠内にある場合だけ短縮開放として採用し、終了は枠の既定時刻（金曜20時）を保持します。曖昧・枠外の時刻や未知構造はsource_changedでAIへ戻しません。10/30更新表の全30枠・11/8の15〜19時と異常時刻は`hiratsuka-20261030.test.ts`、原本・根拠は同日fixtureのprovenanceに保持します。公式HTML fixtureと全10日・変更guard・APIなしの統合回帰を`hiratsuka-table.test.ts`で検証します。Lunaへの外部推論は残る5施設だけです。

練馬の10月30日更新表は原本・凡例を照合済みの10/30〜11/5だけを有限判定します。10/30〜11/4は全3枠団体貸切で利用不可、11/5は12〜15時の緑レーンでジョギング・ウォーキングのみ可（陸上競技・幅跳びレーン不可）。冬季9〜17時と一致し、掲載外・未知hashはunknownを維持します。原本・根拠は`nerima-20261030-provenance.md`、全21枠・範囲境界・資料変更guardは`nerima-20261030.test.ts`に保持します。

国府台の10/30取得版は10月60693.pdfと11月60681.pdfの全61日を原本照合し、`reviewed-kohnodai.ts`で各月・年・hashが一致する場合だけ採用します。10/30は16〜21時開放、11/14は朝の予約を含め17〜21時、11/21は12〜21時開放。冬季の17時閉館日と11/30休場を保持します。未知PDFはsource_changedで停止し、旧文字parserへfallbackしません。原本・根拠は`kohnodai-20261030-provenance.md`、全日・変更/年月/policy guardは`kohnodai-20261030.test.ts`に保持します。

平塚の10/31更新は表の先頭が10/30のままで、11/2午前・昼だけ予備日から可へ変更されています。`hiratsuka-table.ts`は表の月見出し・先頭日と更新年から開始日を解決し、更新日が表期間内にあること、全行の連続日・曜日・月を検証します。更新日と開始日を分離し、12月開始表の1月更新も前年度へ正しく対応します。不正・範囲外の更新日や未知構造は停止します。原本・根拠は`hiratsuka-20261031-provenance.md`、全30枠・年またぎ・変更guardは`hiratsuka-20261031.test.ts`に保持します。parser versionは`hiratsuka-table-v3`です。

国府台の10/31取得版11月60714.pdfは全30日を原本照合し、11/15の予備予約削除により9〜21時開放とします。他の日程・閉館注記は前版と同じ。`reviewed-kohnodai.ts`は新原本hashだけにこの取消を適用し、旧原本の予約を遡及変更しません。10月60693.pdfは維持し、未知資料・別年月のguardも維持します。原本・根拠は`kohnodai-20261031-provenance.md`、全30日・旧新区別・変更/年月/policy guardは`kohnodai-20261031.test.ts`に保持します。


2026-11-01の知多は11月PDFの代わりに改修告知を掲載しており、`reviewed-chita.ts` が公式本文のURL/hash・施設identity一致時だけ11/1専用利用と11/3〜2027/3/31改修を利用不可にします。11/2と再開後はunknownを維持します。text-onlyの改修資料は未知hashでsource_changed、AI fallbackなし。通常の月間PDFのAI経路は維持します。和田堀の12月原本はA3で旧固定座標から日付欄が外れるため、`reviewed-wadabori.ts` が確認済み2PDFのhashと2026年12月だけを有限判定します。全124枠、第二の空欄トラック限定・昼の閉鎖条件、12/29以降の年末休みを保持し、未知12月PDFは停止します。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/availability-20261101-provenance.md`、回帰は `chita-20261101.test.ts` と `wadabori-202612.test.ts` に保持します。

2026-11-02は公式原本を再確認し、知多の期限切れ11/1告知・10月PDF削除後の改修告知、博多の11月単独PDF、維新補助の新11・12月画像、国府台の12月60729.pdfを有限判定へ追加しました。知多11/2はunknown、博多12月は掲載外、維新の空欄・大会時間のみ・12/29〜31はunknownを維持します。維新11/26〜28の逆走5〜8レーン制限、国府台12/12の13〜14時一般開放と休場21・28〜31日を保持します。旧資料の判定は変更せず、新資料はURL/hash・年月・既存の公式利用方針一致時だけ採用し、未知資料へfallbackしません。原本・全日程の確認根拠と回帰は `itsrunnew/scripts/availability/fixtures/availability-20261102-provenance.md`、`recovery-20261102.test.ts`、`kohnodai-202612.test.ts` に保持します。

練馬の2026-11-02更新表は祝日前倒しで11/2〜11/9の8日24枠を掲載しています。原本・凡例を照合し、11/6朝の陸上トラック優先、11/5・6・9昼の緑レーン限定、11/6・9午後の半面開放を保持して有限判定します。冬季9〜17時で、掲載外・未知資料はunknownのままです。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/nerima-20261102-provenance.md`、全24枠・境界・変更guardの回帰は `nerima-20261102.test.ts` に保持します。

上柚木の10/23更新PDFに重ねた公認更新工事の休場告知を、`reviewed-kamiyugi.ts`で原本hash一致時だけ判定します。2026/11/2〜2027/2/28（予定）の119日は利用不可で、表の「ー」を閉鎖と解釈したものではありません。2026年URLの年またぎ発見は当該URLと告知期間だけ許し、取得後のhashで検証します。休場前の表は既存判定を保持し、11/2以降の未知資料はsource_changed、再開後の利用可は推測しません。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/kamiyugi-20261102-provenance.md`、全119日と境界・差替えguardは `kamiyugi-20261102.test.ts` に保持します。


2026-11-02の施設品質点検対応では、`src/data/facility-guidance.json`に大泉・新座・奥戸・世田谷・済美山・上柚木の公式資料に基づく日英案内・確認日・リンクと個別metadataを保持します。TrackDetailと静的HTML shellが同じ案内を使い、routerとshellは済美山の一般開放metadata・上柚木の休場descriptionを共通JSONから設定します。奥戸の20:10受付締切と芝生立入制限、世田谷の原則区内資格・料金、新座の冬季時間と予約確認手順を日別データの有無にかかわらず表示します。済美山の月表と本文の時間差は確認事項として保持し、表示外の時間を利用可へ拡大しません。上柚木の休場理由・予定期間は日別不可枠のconditionsからも表示し、再開を推測しません。

FacilitySchedule上部に今日の利用判断と詳細へのbuttonを表示し、要確認・利用不可・確認済み枠の終了・時間未確認を区別します。1分ごとにJST日付・期限・終了時刻を再評価し、日付が変わると範囲を更新します。施設概要の個人利用は制度の有無であることを明記します。日別詳細は時間枠と重複する注意文・資料identityの説明を除き、実用条件と休場理由を保持します。和田堀の終日不可日には12〜13時も不可と表示します。根拠と資料差は `research/availability/facility-quality-audit-20261102.md`、期限・当日終了・重複条件・休場条件はunit、日英の実施設案内と横幅・要確認の維持はfacility schedule smoke、初期HTMLはroute shell testで検証します。

国府台の2026-11-04取得版11月60798.pdfは全30行を原本照合し、11/5の大会予約削除により9〜21時一般開放とします。大会は11/6へ移り、同日の9〜16時予約は維持します。11/15の取消・17時閉館日・11/30休場は維持し、旧原本の日程は変更しません。採用は確認済みhash・2026年11月・公式一般開放方針一致時だけとし、未知資料は停止します。原本と全日確認根拠は `itsrunnew/scripts/availability/fixtures/kohnodai-20261104-provenance.md`、実collectorの全30日・旧新区別・変更/年月/policy guardは `kohnodai-20261104.test.ts` に保持します。

2026-11-07は練馬11/6更新表の7日21枠と国府台11月60924.pdf全30行を原本照合し、確認済みhash有限判定を追加しました。練馬11/11朝の半面・昼の緑レーン等を保持し、国府台11/6のみ予約終了15時へ変更します。旧資料・掲載外・未知hashの判定は維持します。原本と確認根拠は `recovery-20261107-provenance.md`、全日と変更guardの回帰は `nerima-20261107.test.ts` と `kohnodai-20261107.test.ts` に保持します。

2026-11-10は上柚木の11/9更新PDFを全ページ照合し、既存の119日休場期間を新原本hash・正確なURLにも有限適用しました。維新の11/2案内本文からNew!!だけが消えた版を全文照合し追加採用、月表・工事4画像と全61日の判定は同一です。未知資料停止・空欄unknown・復旧条件は維持します。原本と差分根拠は`recovery-20261110-provenance.md`、回帰は`kamiyugi-20261110.test.ts`と`ishin-20261110.test.ts`に保持します。

練馬の11/10更新表は原本・凡例の全7日21枠を確認し、確認済みhashに有限対応します。10・14日朝/午後のトラック優先、11日朝と13日午後の半面、10・11・12・14日昼の緑レーン制限、15・16日全枠団体を保持します。掲載外・未知hashはunknownです。原本と根拠は`nerima-20261111-provenance.md`、全枠・変更guardは`nerima-20261111.test.ts`に保存します。

平塚の2026-11-12更新は表前に12/14〜2027/2/19の改修告知を追加しています。`hiratsuka-table.ts`は確認済み告知全文だけを許容し、未知告知・告知と矛盾する12/14以降の表は停止します。全10日30枠・11/12の14〜19時・金曜20時・掲載外unknownと変更guardは`hiratsuka-20261112.test.ts`、原本と確認根拠は`hiratsuka-20261112-provenance.md`に保持します。

維新補助の11/11改訂表は新旧全30行と12月・修繕条件を確認し、`reviewed-ishin.ts`で新しい告知URLと原本hashに有限対応します。11/16だけ薬剤散布で8:30〜13時不可、13〜22時開放の一部利用へ変更。旧資料の日程・空欄unknownは保持します。原本packet・画像・告知と全61日差分/変更guardは`ishin-20261112.test.ts`、根拠は`hiratsuka-20261112-provenance.md`に保存します。

公開後の`test:release`は`browser-check.mjs`からtsx loader付きで起動し、共有のコースschema/可否判定を再利用します。復元した成果物のホームshellからコースIDを読み、選択日の明示不可を除くコース数を起動確認の期待件数へ加え、日英コースrouteの実HTTP・静的shell・runtime起動も確認します。旧成果物のrollbackでコースlinkがない場合はトラックだけを検証します。取得失敗/期限切れのコースはクライアント同様unknownとして検索対象に残します。

日産の現行公式ページは旧申込リンクとは別の施設別・月別表を持ちます。`reviewed-nissan.ts`は2026-11-13に原本の全15セル・曜日・利用条件を確認したhashだけで、スタジアム11/9・27の17〜21時、小机11/23・28の冬季13〜16時を有限判定します。打消し線の旧予約条件を避け、現行の事前申込不要・当日受付と終了1時間前締切を保持します。未掲載日はunknown、別年/次月へ外挿せず、未知月表はsource_changed。旧申込リンクparserは維持します。原本/確認根拠は`nissan-20261113-provenance.md`、全日程・施設分離・冬季時間・変更guardは`nissan-20261113.test.ts`に保存します。

2026-11-13午後の新資料は全枠を原本確認し、練馬の11/13〜19の有限判定と平塚の「※不可」変更注記に対応しました。練馬13日午後は団体へ変更、17日朝/午後は半面、14・17・18日昼は緑レーン限定。平塚19日午前は不可へ変更し、注記とmarked cellが一致するときだけ認識します。未知資料停止・旧版保持・掲載外unknownを維持します。原本/確認根拠は`recovery-20261113-provenance.md`、全21/30枠・変更guardは`nerima-20261113.test.ts`と`hiratsuka-20261113.test.ts`、平塚parserはv4です。

戸田の2026年12月行事表では6日の施設名と時間のbaselineが2.28ptずれるため、冬季の行照合だけ3pt未満へ調整します。全幅罫線の日付境界・施設名・時間列を維持し、候補が一つでない場合はsource_changedで停止します。専用利用時間以外はunknown、夏季開放は外挿しません。原本全31日・他施設混入防止・欠落/曖昧/距離/年月guardと実collectorは`toda-20261116.test.ts`、原本と確認根拠は`fixtures/toda-20261116-provenance.md`に保持します。戸田parser versionは1.2.0です。

維新の2026-11-16取得版は告知・修繕ページの前後記事ナビだけが変更されています。全61日・4原寸画像・本文条件を再照合し、11/11告知packetに限って確認済み本文hashを追加します。旧日程、11/15のunknown、11/16の13〜22時、修繕条件、未知資料停止は維持します。原文・packet・確認根拠は`fixtures/ishin-20261116-*`と`fixtures/toda-20261116-provenance.md`、全日同一/変更guardは`ishin-20261116.test.ts`です。

国府台の2026-11-17取得版12月61395.pdfは全31行を原本照合し、12/12の午前予約終了だけ13時から14時へ変更します。同日の一般開放は17〜21時のみで、旧60729.pdfの13〜14時開放は旧hashに保持します。17時閉館7・14日と休場21・28〜31日は同じ。採用は確認済みhash・2026年12月・公式一般開放方針一致時だけで、未知資料停止と掲載外unknownを維持します。原本・全日確認根拠は`itsrunnew/scripts/availability/fixtures/kohnodai-20261117-provenance.md`、全31日・旧新区別・変更/年月/policy guardは`kohnodai-20261117.test.ts`です。

国府台の同日夜の11月改訂61420.pdfも全30日を原本照合し、11/20の9〜17時予備予約削除だけを確認済みhashに適用します。一般開放は9〜21時で、6日の15時予約終了・5/15日の取消・17時閉館日・30日休場・12月判定を保持します。旧原本へ取消を遡及せず、未知hash/別年月を停止します。原本と確認根拠は`kohnodai-20261117-november-provenance.md`、全日・旧新区別・変更guardは`kohnodai-20261117-november.test.ts`です。

練馬11/17更新表は全7日21枠と凡例を原本確認し、11/17〜23だけを有限判定します。17日朝/午後は半面、18〜20日朝と19日午後はトラック優先、17〜20日昼は緑レーン限定、21〜23日は全枠団体。冬季9〜17時、旧版・掲載外unknown・未知hash停止を保持します。原本/確認根拠は`nerima-20261117-provenance.md`、全枠・条件・変更guardは`nerima-20261117.test.ts`です。

国府台の2026-11-18取得版11月61442.pdfは新旧全30行を照合し、18日の大会と19日の予備予約の削除を反映します。一般開放は18日9〜17時、19日9〜21時です。20日の取消・30日の休場・旧原本の日程と12月判定は保持します。採用は確認済みhash・2026年11月・一般開放方針一致時だけです。原本/確認根拠は`kohnodai-20261118-provenance.md`、全日・旧新区別・変更guardは`kohnodai-20261118.test.ts`に保持します。

国府台の2026-11-19取得版11月61446.pdfは新旧全30行を原本照合し、18日の利用時間だけを9〜17時から9〜21時へ延長します。19〜30日、旧原本の日程、12月判定は同じです。確認済みhash・2026年11月・公式一般開放方針の条件を維持します。原本と確認根拠は`kohnodai-20261119-provenance.md`、全日・旧新区別と範囲guardは`kohnodai-20261118.test.ts`に保持します。

荻野運動公園競技場の11/20更新表は、`reviewed-ogino.ts` が公式掲載ページから取得した単一PDFのURL・原本hashを照合し、2026/12/29〜31のみ特別開場として判定します。9時から日没まで走路のみ、備品貸出なし。日没を数値時刻へ変換せず終了値nullとし、利用条件に明示します。この3日はAIへの読取依頼から外し、通常日・資料変更時は既存の読取経路を使います。原本と確認根拠は `ogino-20261120-provenance.md`、回帰は `ogino-year-end.test.ts` に保持します。

2026-11-21取得の公式予定では、練馬の11/20更新表全21枠、日産スタジアム・小机の11〜12月表、博多の森補助の11〜12月合冊を確認済み資料として採用します。練馬は24日朝の半面と20・24〜26日昼の緑レーン条件を維持します。日産は小机12/12・26の朝と午後を別枠で保持し、1月の調整中はunknownです。博多は9〜17時の冬季案内、大会後開放、年末休業を保持します。印字日付が旧い11月表と11/1付公式表で食い違う日、および12/27の大会予備日はunknownです。合冊PDF・利用案内・ルールPDFの一致を要求し、未確認資料は既存のsource_changed判定で停止します。原本と照合根拠は `availability-20261121-provenance.md`、全枠と変更guardは `nerima-20261120.test.ts`、`nissan-20261121.test.ts`、`hakata-20261120.test.ts` に保持します。

世田谷の当日告知は、総合運動場トップに当日分がなければ、同ページからリンクされた公式の施設別お知らせ一覧を1回確認します。表題の月日と記事の可視掲載年月日がJST当日に一致する単一告知だけをAI読取へ渡します。施設別一覧経由の2026/11/21原本・根拠は `setagaya-20261121-provenance.md`、掲載日・同日重複・過去記事・全角日付の確認は `setagaya-20261121.test.ts` に保持します。

博多の森補助競技場は11月22日掲載の新しい11・12月合本にも `reviewed-hakata.ts` で有限対応します。11月は別掲11月1日付の予定と一致し、22日は冬季通常開放9〜17時、21日は一般開放なし。新旧のURL・原本hashを区別し、旧資料の競合日や12月27日の予備日、掲載外と未知資料はunknownです。原本と確認根拠は `availability-20261121-provenance.md`、全61日と差替えguardは `hakata-20261120.test.ts` に保持します。

世田谷の11月22日は公式当日告知が列挙外の室場の個人利用を明示的に否定しています。`reviewed-setagaya.ts` は確認済みの当日告知URL・本文hash・日付が一致する場合だけ陸上競技場を利用不可にし、別日・別の告知では既存読解経路を使います。原本と根拠は `setagaya-20261122-provenance.md`、当日と変更guardは `setagaya-20261122.test.ts` に保持します。

国府台の2026-11-23取得版11月61708.pdfは全30行を新旧原本で照合し、22日は13〜21時、29日は16〜21時を一般開放とします。他の日程、24日の17時閉館、30日の休場は同じです。確認済みhashと公式方針・年月が一致した場合だけ採用します。原本と根拠は `itsrunnew/scripts/availability/fixtures/kohnodai-20261123-provenance.md`、全30日と旧版・未知hash・年月の回帰は `kohnodai-20261118.test.ts` に保持します。

国府台の2026-11-25取得版 [61800.pdf](https://www.city.ichikawa.lg.jp/uploaded/attachment/61800.pdf) は11月25日9〜15時の予備予約を削除し、同日を9〜21時一般開放とします。他の29日と12月は前版の判定を保持します。原本・根拠は [確認記録](../itsrunnew/scripts/availability/fixtures/kohnodai-20261125-provenance.md) を参照してください。

維新補助の2026-11-23取得版は次の記事の `New!!` 表示だけが消えています。公式掲載方針、11・12月の全61行、工事案内・条件・地図を再確認し、新しい告知hashに有限対応します。原本と根拠は `itsrunnew/scripts/availability/fixtures/ishin-20261123-provenance.md`、全61日と未確認hashの回帰は `ishin-20261116.test.ts` に保持します。

維新補助の2026-11-24取得版は隣接記事のリンクが清掃・点検案内へ変わりました。本文・11月と12月の月表・工事資料は確認済み版と同じです。12/14の休場を維持し、当該月表から翌年1月へ外挿しません。原本と根拠は `ishin-20261124-provenance.md`、全61日と未知hashの回帰は `ishin-20261116.test.ts` に保持します。

世田谷の2026-11-24当日告知には陸上競技場の個人開放が列挙されず、列挙外の室場・時間帯の個人利用不可が明記されています。確認済みURL・本文hash・当日一致時にだけ利用不可とします。原本と確認根拠は `setagaya-20261124-provenance.md`、公開範囲と変更guardは `setagaya-20261122.test.ts` に保持します。

練馬の11月27日更新表は11/27〜12/3の全21枠を原本と凡例で照合し、確認済みhashに有限対応します。11/27〜30の既存予定に加え、12/1は12〜15時のみ緑レーン、12/2は9〜12時トラック優先・12〜15時緑レーン、12/3は全枠団体貸切です。掲載外・未知資料は要確認です。[確認根拠と全枠](../itsrunnew/scripts/availability/fixtures/nerima-20261127-provenance.md)を保存し、`nerima-20261127.test.ts` で回帰検証します。

世田谷の11月28日は第4土曜日の通常案内より、列挙外の室場を個人利用不可とする公式当日告知を優先します。`reviewed-setagaya.ts` は確認済み告知23559のURL・本文hash・日付が一致する場合だけ陸上競技場を利用不可とします。原本・根拠は `setagaya-20261128-provenance.md`、当日・翌日・本文変更は `setagaya-20261122.test.ts` で確認します。

国府台の2026年11月29日取得版62068.pdfは新旧全30行を原本照合し、28日の大会終了を17時から14時へ短縮します。29日の一般開放16〜21時、30日の休場、12月表の判定は従来どおりです。確認済みhash・対象年月・公式一般開放方針がそろう場合に採用します。[原本の照合記録](../itsrunnew/scripts/availability/fixtures/kohnodai-20261129-provenance.md)を保存し、`kohnodai-20261118.test.ts`で全30日と差し替えを回帰検証します。

京都府立山城総合運動公園の短期告知は、公式の延期後の休場文が一致する場合、2026年12月1日〜2027年2月28日（予定）の改修休場を利用不可とします。日付と曜日の間に空白がある11月30日9〜17時の短期開放も判定し、改修終了後や短期告知との矛盾はunknownです。確認した告知のメタデータは `yamashiro-20261130-meta.html`、年またぎ・境界・矛盾は `notices.test.ts` に保持します。

越谷しらこばとの当日HTMLは利用可の文と時間の間の空白を許容し、当日案内に明記された利用者カードと跳躍種目の条件を保持します。11月30日の回帰は `collectors.test.ts` に保持します。

維新補助の2026-11-30告知は確認済み11月画像と改訂12月画像に対応します。12/5の大会開始が8:30に変更され、一般開放7日・12/14清掃休場・空欄等のunknownは維持します。現行一覧から外れた11/26〜28の工事資料がない新packetでは過去の工事日をunknownにします。根拠は `ishin-20261130-provenance.md`、全61日・12月単独・資料変更の回帰は `ishin-20261130.test.ts` に保持します。

日産スタジアムと日産フィールド小机の2026年12月1日取得表は月替わりで11月欄が外れ、1・2月は調整中です。両施設の12月全枠と受付条件を原本で再確認し、新しい確認済み資料でも12月の開催日を表示します。新資料の11月・翌年1月以降は掲載外として扱います。[原本の照合記録](../itsrunnew/scripts/availability/fixtures/nissan-20261201-provenance.md)と `nissan-20261121.test.ts` に照合結果と回帰検証を保持します。

広島広域公園補助競技場の2026年12月は、12月1日の告知、個人利用カレンダー・条件画像、年付き行事予定表、公式利用案内を照合済みです。確認済み資料の組合せでは `reviewed-hiroshima.ts` が全31日を判定し、12/9の12〜21時と11日の17〜21時などの短縮枠、12/24を含む7休場日、当日の支払い・レーン条件を保持します。別資料は既存のAI読解経路を使います。[原本の照合記録](../itsrunnew/scripts/availability/fixtures/hiroshima-20261201-provenance.md)を保存し、`hiroshima-20261201.test.ts` で回帰検証します。

維新補助の11月30日告知は12月1日に隣接記事の「New!!」が外れました。本文と11・12月の全61日を同一原本画像で確認して取得版を追加し、12月単独でも7開放日、14日の清掃休場、空欄などの要確認を保持します。[比較記録](../itsrunnew/scripts/availability/fixtures/ishin-20261130-provenance.md)と `ishin-20261130.test.ts` に原本差分と回帰検証を保存します。

織田フィールドの固定予定は、代々木公園公式の12月再開・検査休場・明示開放枠・年末年始休場の記載がそろう場合に再開後の日別予定を判定します。 12月1日公式改訂の再開済み文面も対象とし、同日の施設案内を `yoyogi-20261201-reopened-facility.html.gz`、開放・休場の回帰検証を `yoyogi-reopening.test.ts` に保存します。12月11〜17日と年末年始は利用不可、終日と夜間の一般開放を区別し、個別の追加開放は要確認です。日英の施設詳細と静的HTML本文に12月の公式案内を表示します。検索・SNS向けのタイトルと説明は日英ロケールの織田フィールド用文言を共有し、個人利用の開放日・時間と確認できる情報を案内します。[公式原本と確認根拠](../itsrunnew/scripts/availability/fixtures/yoyogi-20261201-provenance.md)を保存します。

広島広域公園補助競技場の12月資料は、月替わりで変わる共通ナビの月ラベルを利用案内と告知本文の照合から除きます。選んだ月のPDF原本、カレンダー画像、利用条件画像と告知の掲載日を個別に照合し、旧11月リンクの削除前後で12月の判定と料金・受付条件が一致することを回帰検証します。

練馬の12月1日更新表は12月1〜7日の全21枠と凡例を原本で照合しました。1〜3日の枠を維持し、4日は全3枠が半面開放、5・6日は団体貸切、7日は15〜17時が半面開放です。冬季17時終了と緑レーン条件を保持し、掲載外・未確認資料は要確認です。[確認記録](../itsrunnew/scripts/availability/fixtures/nerima-20261201-provenance.md)と `nerima-20261201.test.ts` を保存します。

和田堀公園第一競技場の12月1日掲載版は全31日62枠を新旧原本で照合し、1・8・15・22日午後を貸切、午前9〜12時を一般開放とします。旧PDFと済美山の12月判定は従来どおりです。[原本と照合記録](../itsrunnew/scripts/availability/fixtures/wadabori-20261201-provenance.md)と `wadabori-202612.test.ts` を保持します。

2026-12-02の収集修正では、町田の月別カレンダーで前月開始の明示的な終日休場を終了日を含めず適用し、山城では改修理由を加えた現行公式文でも2027年2月末までの休場を判定します。上尾は表の個人利用時間欄を読み、投てき欄と予備日欄を除外します。博多の森は確認済み12月単独版と従来の利用規則を照合し、12月27日の予備日と未掲載の翌月は要確認です。国府台と和田堀2施設では確認済みの2027年1月原本に限り2026年掲載ページから取得し、国府台の公認更新作業、和田堀の年始休場・貸切・整備と済美山のフィールド条件を反映します。[原本と照合記録](../itsrunnew/scripts/availability/fixtures/recovery-20261202-provenance.md)に全日回帰の根拠を保存します。

### 織田フィールドのInstagram補足

`scripts/availability/reviewed-yoyogi-calendar.ts` は、公式施設案内と休場告知が照合済みの月だけ、`reviewed-yoyogi-posts.json` の予定表・本文による補足を適用します。JSTの投稿日順に日付・時間帯ごとに決め、後から明示した一般開放を追加し、確定待ち・貸切・空欄の改訂で古いInstagram由来の開放を取り消します。個別の本文で触れていない枠は前の確認結果を保持します。公式の休場・利用不可・整備と重なる枠は追加せず、公式資料が変わるか取得できない場合は公式判定に戻ります。休場告知の照合では属性のない span/strong タグだけを除き、休場日・本文・リンクが変わると補完を止めます。公開JSONの `source.supplement` と `additionalSupplements` に、採用した投稿のURL・投稿日・画像または本文のハッシュを保持します。 2026年12月6日に取得した版は、競技場案内の本文と休場告知が同一で、噴水の時刻表リンクのみ更新されたことを照合し、施設案内の確認済みハッシュに追加しました。

ログイン済みの専用Chromeプロファイルで `npm run capture:oda-instagram` を実行すると、プロフィールから画像投稿と本文をローカルsnapshotに保存します。 `npm run draft:oda-instagram` はその画像と本文をGPT-6 Lunaで読み、照合用の下書きJSONを生成します。公開に使うのは原投稿で照合し、Gitでレビューした日付・枠・出典だけです。画像・ログイン情報・画像配信URLはローカルに保持します。日次の公開ジョブはGitにある確認済み情報を使います。起動手順は[アプリREADME](../itsrunnew/README.md)、6月の投稿比較と12月の確認経緯は[検証記録](../itsrunnew/scripts/availability/fixtures/yoyogi-20261201-provenance.md)を参照してください。

スピアーズえどりくフィールドの週間HTMLは、通常枠の一般利用・貸切に加え、枠内を明示時刻で途切れなく分けた一般利用・貸切の併記を判定します。2026年12月6日は17〜19時が貸切、19〜21時だけ一般利用です。境界が矛盾する併記や一般利用を明示しない車イス優先枠は要確認です。原本の見出し・全7日と回帰検証は `edogawa-20261202-week.html`、`collectors.test.ts` に保存します。

世田谷の2026年12月3日告知（23658）は、個人利用可能時間帯に掲載された5室場以外の利用を明示的に除外しています。陸上競技場は個人利用不可と確認できるため、`reviewed-setagaya.ts` で日付・公式URL・本文hashの一致時だけ当日を利用不可とします。翌日への外挿は行わず、原本と確認根拠は `setagaya-20261203-provenance.md`、回帰は `setagaya-20261122.test.ts` に保持します。

世田谷の2026-12-04当日告知23694は、個人開放の7室場に陸上競技場が含まれず、列挙外の室場・時間帯は個人利用不可と明記しています。朝の実推論では既知枠がなかったため、`reviewed-setagaya.ts` で確認済みの当日・告知URL・本文hashが一致した場合に利用不可とします。原本と確認根拠は `setagaya-20261204-provenance.md`、当日・翌日・原本変更の回帰は `setagaya-20261122.test.ts` に保持します。

練馬の12月4日更新表は12月4〜10日の全21枠・凡例を確認し、既知の原本hashで有限判定します。5・6日は全枠団体貸切、7日は午前トラック優先・昼は緑レーン・午後は半面、8日は午前半面・昼は緑レーン、9・10日は昼の緑レーンのみです。冬季17時終了と利用条件を保持します。世田谷は[12月5日の公式告知](https://www.se-sports.or.jp/news/23729/)の室場一覧と明示的な除外を照合し、告知URL・日時・本文hashが一致する場合だけ当日を個人利用不可とします。両施設とも掲載外は要確認です。原本と根拠は `nerima-20261204-provenance.md` と `setagaya-20261205-provenance.md`、回帰は `nerima-20261204.test.ts` と `setagaya-20261122.test.ts` に保持します。

荻野の12/5更新表では同じ特別開場が2026/12/29〜2027/1/3の6日間に掲載されています。原本1ページを照合し、新URL・hashの場合のみこの6日を確認済み判定に追加します。12/28・1/4の休場と通常日は既存の読取経路を使います。原本と確認根拠は `ogino-20261205-provenance.md`、旧新版の範囲と差替えguardは `ogino-year-end.test.ts` に保持します。

維新補助の2026-12-07付告知は既存12月表と新しい2027年1月表を照合済みです。1月は4・7・14・18・21・25・28日の8:30〜17:00が芝生を除き利用可、12日は清掃点検で利用不可です。前日問い合わせの条件と空欄・催事時間のみ・掲載外のunknownを維持します。確認済み本文と月別画像のURL/hashだけを採用し、原本・根拠・全62日と変更guardは `ishin-20261207.test.ts` と同日fixtureに保持します。

日産スタジアム・日産フィールド小机の12月8日取得表は両施設の12月全枠と受付条件を維持し、スタジアムの2027年1月の7開放日を確認済み原本に追加します。夜間は17〜21時、11・31日の午後は冬季13〜16時です。小机の1月は個別開放枠の掲載がなく要確認、2月は両施設とも調整中です。[原本と照合記録](../itsrunnew/scripts/availability/fixtures/nissan-20261208-provenance.md)と `nissan-20261208.test.ts` に全枠・年月境界・資料変更の回帰を保持します。

越谷公園ジョギングコースの12月8日確認では、取得可能になった再整備アンケートの本文・添付2点、ソフトボール場工事の更新本文・添付2点、表示テスト2件を照合しました。コースの利用制限を記載していない確認済み資料として登録し、差し替え時は要確認を維持します。[原本と照合記録](../research/running-courses/availability-20261208.md)を参照してください。

練馬の2026年12月8日更新表は12月8〜14日の全21枠と凡例を原本照合し、既知のhashに有限対応します。11日は午前トラック優先・午後半面、12日は午前と午後がトラック優先、13日は全枠貸切、14日は午後半面です。昼の緑レーンは貸切の13日を除きジョギング・ウォーキングのみです。

神奈川県立スポーツセンター陸上競技場の2026年12月の文字PDFは午前・午後の時刻見出しで列境界を求め、PDFの横位置差による時間帯の取り違えを防ぎます。2027年1月の画像PDFは公式URL・原本hash・対象年月が一致する場合に限り確認済み31日分を使います。空欄は要確認、×は利用不可、○は利用可で、冬季午後枠は13〜17時、個人利用には年間パスポートが必要です。補助競技場の無料開放の★は主競技場の判定に使いません。[原本・照合結果](../itsrunnew/scripts/availability/fixtures/availability-20261209-provenance.md)と全枠の回帰検証を保持します。

平塚の2026年12月9日更新表は9〜13日の全15枠を確認し、工事告知と「次回更新は2月中旬」の確認済み注記がそろう場合は注記を表から分離します。既知の工事告知と共用表が矛盾しない場合、12月14日〜2027年2月19日予定を利用不可とし、2月20日以降は新しい公式予定を待ちます。昼の制限・金曜20時と未知資料の停止条件は維持し、`hiratsuka-20261209.test.ts` で検証します。

練馬の2026年12月11日更新表は12月11〜17日の全21枠と凡例を照合し、原本hash一致時だけ採用します。13日は全枠貸切、15日午前と16日午前・昼は半面、17日昼は緑レーンのジョギング・ウォーキングのみです。掲載外は要確認です。[原本と照合記録](../itsrunnew/scripts/availability/fixtures/nerima-20261211-provenance.md)と `nerima-20261211.test.ts` に根拠と回帰検証を保持します。
