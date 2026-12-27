# ItsRun サイト構造

[開発環境と起動](../itsrunnew/README.md) · [作業別の参照先](#作業別の参照先) · [文書の更新先](#文書の更新先)

## ブラウザと公開URL

[main.ts](../itsrunnew/src/main.ts) が Vue 3・Pinia・Vue I18n・Vuetify・Vue Router を初期化し、[App.vue](../itsrunnew/src/App.vue) が共通ナビゲーションとレイアウトを提供します。画面の対応は [router.ts](../itsrunnew/src/router.ts)、固定ページのパスと日英メタデータは [page-metadata.json](../itsrunnew/src/data/page-metadata.json) で確認します。

検索は `/` と `/en/`。旧 `/tracks` と `/en/tracks` はquery・hashを維持して各言語のホームへ、`/manage` は `/` へ転送します。詳細は `/tracks/:trackId` と `/courses/:courseId` および各英語版です。初期HTMLはビルド時に生成し、日々の利用予定はブラウザで取得します。

## データの流れ

- **トラック**の仕様は [tracks.json](../itsrunnew/src/data/tracks.json)。[収集処理](../itsrunnew/scripts/availability/range.ts) が同じ結果から日別・施設別JSONを作ります。[ブラウザ](../itsrunnew/src/model/availability-range.ts) は公開manifestの世代を見て、検索に日別、施設の予定一覧に施設別を使います。
- **ランニングコース**は [running-courses.json](../itsrunnew/src/data/running-courses.json) と[専用の週次データ](../itsrunnew/scripts/course-availability/)を使います。両種別とも確認できない情報は要確認です。
- **現地レポート**は[独立API](../itsrunnew/backend/field-reports/)に保存し、公式予定と分けて表示します。**織田の写真**は[専用の受付・審査](ODA_APPROVAL_RELEASE.md)を経て、承認した変更だけが予定の計算対象になります。
- **配信**はPreviewとProductionで別のS3・CloudFrontを使用します。Productionは検証済みアプリと日次データを別々に公開します。公開世代の監視とMacでの公式資料巡回も別処理です。

## 作業別の参照先

該当する行の実装と手順から始めます。複数の領域にまたがる変更では、それぞれの確認事項を組み合わせます。

| 作業 | 実装・手順 | 見落としやすい点 |
|---|---|---|
| 画面・共通レイアウト | [デザイン方針](DESIGN_POLICY.md)・[CSS](../itsrunnew/src/styles.css)・[翻訳](../itsrunnew/src/locales/) | 日英の初期表示、スマホ、キーボード、既存の互換補正 |
| ページ・URL | [ルーター](../itsrunnew/src/router.ts)・[sitemap](../itsrunnew/scripts/generate-public-pages.mjs)・[HTML生成](../itsrunnew/scripts/generate-track-route-shells.mjs) | canonical・hreflang、旧URL、[本番のRouteFunction](PRODUCTION_DEPLOYMENT.md)はコンテンツ配備だけでは変わらない |
| 検索・地図 | [TrackSearch](../itsrunnew/src/views/TrackSearch.vue)・[TrackMap](../itsrunnew/src/components/TrackMap.vue) | 地点未指定、位置情報拒否、地図障害時の一覧、OSM帰属、日付・地点の引継ぎ |
| トラック詳細 | [TrackDetail](../itsrunnew/src/views/TrackDetail.vue)・[FacilitySchedule](../itsrunnew/src/components/FacilitySchedule.vue)・[出典](../itsrunnew/src/components/AvailabilityEvidence.vue) | 選択日、終了枠、要確認、出典切替、静的HTMLとの差 |
| 施設の追加・再確認 | [施設データ](TRACK_DATA.md)・[登録手順](TRACK_EXPANSION_PLAYBOOK.md) | 安定ID、調査台帳、全日分の記録、現地レポートAPIの許可リストと別配備 |
| 公式予定・資料差し替え | [判定と更新](AVAILABILITY.md)・[原本と照合記録](../itsrunnew/scripts/availability/fixtures/) | 対象施設・年月・凡例、未知資料、旧版の回帰、両形式の一致 |
| コース | [詳細](../itsrunnew/src/views/CourseDetail.vue)・[判定](../itsrunnew/src/model/course-availability.ts)・[収集](AVAILABILITY.md#ランニングコース) | ID分離、告知・添付の変更、再取得、期限切れ |
| 現地レポート | [API・運用](FIELD_REPORTS.md)・[画面](../itsrunnew/src/components/FieldReports.vue) | API互換性と配備順、投稿時刻と訪問時間、テストで実投稿しない |
| 織田の承認・写真 | [公式案内](AVAILABILITY.md#織田フィールドの公式案内と補足)・[審査と配信](ODA_APPROVAL_RELEASE.md) | 原画像と個人情報の非公開、休場保護、取消、通常収集との一致 |
| ペース表 | [計算](../itsrunnew/src/model/marathon.ts)・[表示](../itsrunnew/src/components/laptime/) | 丸め、保存・共有、アンカーと入力フォーカス、PNG |
| 記録集 | [画面](../itsrunnew/src/views/)・[データ](../itsrunnew/src/data/)・[調査](../research/athlete-archives/) | 本人同定、年度、駅伝の区間と総合順位、重複、大会名の検索 |
| 解析・広告 | [地域別の設定](ANALYTICS.md)・[サービス](../itsrunnew/src/services/)・[Privacy](../itsrunnew/src/views/Privacy.vue) | 拒否・地域不明時の扱い、座標や自由入力を送らない |
| テスト・CI | [検証方針](VALIDATION_POLICY.md)・[CI](../.github/workflows/node-validation.yml) | 検証範囲と公開範囲を個別に判定 |
| 日次更新・障害 | [定時起動](AVAILABILITY_SCHEDULER.md)・[切り分け](DAILY_VERIFICATION.md)・[監視](AVAILABILITY_MONITORING.md) | 収集・公開・監視の時刻、急減判定、公開済み世代、[確認期限と保持](../itsrunnew/scripts/availability/continuity.ts)、[独立再調査](../itsrunnew/scripts/availability/recovery.mjs) |
| 配備・復旧 | [Preview](PREVIEW_DEPLOYMENT.md)・[Production](PRODUCTION_DEPLOYMENT.md)・[DNS](PRODUCTION_DOMAIN.md)・[費用条件](DEPLOYMENT_MODERNIZATION.md) | 許可範囲、appとdataの所有範囲、配備と公開後確認の成否 |

## 文書の更新先

- 実装の挙動は対象版のコードとテスト、公開状態は配備記録と公開データ、設計意図は上表の専門文書で確認します。食い違う場合は対象版と差異を示し、仕様変更か不具合かを切り分けます。
- 参照先や責務が変わったらこの索引、セットアップ・検証・配備の入口が変わったら[README](../itsrunnew/README.md)、仕様や手順は担当文書の該当節を更新します。同じ手順の再掲はリンクに置き換えます。
- 個別資料の採否はfixtureの照合記録と回帰テスト、調査は [research](../research/)、障害や配備の証拠はPR・実行記録へ。過去の判断は[履歴索引](archive/README.md)から辿れます。
- レビュー時は差分で、日付別の事例、変動する件数、過去の経緯が常用文書に混ざっていないか確認します。新しい作業領域は上表に参照先と注意点を1行追加します。
