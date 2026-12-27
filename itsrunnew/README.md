# ItsRun（いつラン）

[いつラン](https://itsrun.info/)は陸上トラックとランニングコースの検索、個人利用予定、マラソンペース表、選手の記録集を提供します。Vue 3・TypeScript・Vuetify・Viteの静的アプリです。機能別の実装と注意点は[作業別索引](../docs/SITE_STRUCTURE.md#作業別の参照先)、変更ごとの確認は[検証方針](../docs/VALIDATION_POLICY.md)から辿れます。

## ローカル実行

Node.js 22.13.0 以上とnpmを用意します。CIはNode 24を使用します。以下はリポジトリ内の `itsrunnew/`（このREADMEがあるディレクトリ）から実行します。

```sh
npm ci
npm run dev
```

表示されたURLを開きます。地図はLeafletとOpenStreetMapを使い、APIキーは不要です。広告などのローカル設定は必要な場合だけ [.env.example](.env.example) を参考にGit管理外の `.env.local` に置きます。外部サービスの秘密値をブラウザ用の変数に入れないでください。

通常の開発では公式予定を収集しません。手元のデータが古い場合、予定は要確認になります。当日の表示を再現するには下記の固定データ検証を使います。実際の公式資料を調べる場合のみ[収集手順](../docs/AVAILABILITY.md#実行方法)へ進みます。

## 変更を確認する

変更に合う行を選びます。独立機能と共通変更で必要な検証が異なります。[CIの判定とローカルでの再現](../docs/VALIDATION_POLICY.md#ローカル確認)を参照してください。

| 目的 | コマンド・前提 |
|---|---|
| 型検査と本番ビルド | `npm run build` でsitemap、型検査、アプリ、日英の静的HTMLを生成。型のみなら `npm run lint` |
| 全単体テスト | `npm run reports:install` で独立APIの依存も準備し、`npm test` |
| 当日の検索・詳細を再現 | `npm run test:smoke:fixtures` で隔離した作業先に4状態を生成し、ビルドと統合確認 |
| 全件要確認も含めた確認 | `npm run test:daily:fixtures`。上記の統合確認を含む |
| 機能別の確認 | 例として `ITSRUN_TEST_SUITES=pace npm run test:features`。既存ビルドを使う場合は `ITSRUN_PREBUILT_DIST="$PWD/dist"` を付ける |
| ビルド済みの画面 | `npm run test:smoke:preview` でサーバー起動・確認・終了。起動済みなら `npm run test:smoke` |
| 施設データ | `npm run validate:track-batches` と `npm run validate:tracks`。[施設追加の手順](../docs/TRACK_EXPANSION_PLAYBOOK.md)を確認 |

ブラウザ検証にはChromeを使います。必要に応じて `CHROME_PATH` を指定し、低リソース時は `ITSRUN_BROWSER_WORKERS=1` で直列実行できます。PDF関連の全テストや収集にはPopplerの `pdfinfo` と `pdftoppm`（macOSでは `brew install poppler`、Ubuntuでは `sudo apt-get install poppler-utils`）、一部の運用テストにはPython 3が必要です。外部取得にはcurlも使用します。

### ブラウザで個別に確認する

```sh
VITE_ADSENSE_ENABLED=false npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

別のターミナルから同じディレクトリで対象のテストを実行します。接続先の変更には `ITSRUN_BASE_URL` を使います。

- `npm run test:pace` で比較表、計算、入力とフォーカス、保存・共有、PNG、日英の画面を確認します。
- `npm run test:archives` と `npm run test:schedule` はそれぞれ記録集と施設予定の確認用です。`npm run test:reports` は[API設定を含むビルド](../docs/FIELD_REPORTS.md#配備と検証)に対して通信をモックします。
- 広告を無効にした旧版も起動できる場合、`npm run test:visual` で外観、`npm run test:map` で地図の操作、帰属表示、障害復帰を比較します。旧版4172・新版4173のURLは `ITSRUN_OLD_URL` と `ITSRUN_NEW_URL` で変更できます。

## データ更新と運用

| 変更・調査 | 手順 |
|---|---|
| トラックの仕様と出典 | [施設データ](../docs/TRACK_DATA.md)・[週次の再確認](../.github/workflows/facility-reverification.yml)。外部APIなしの検証は `npm run test:reverification` |
| トラックとコースの可否 | [生成・検証・公開](../docs/AVAILABILITY.md)。日次の障害は[切り分け手順](../docs/DAILY_VERIFICATION.md)から確認 |
| 織田の承認・取消・写真投稿 | [審査と配信](../docs/ODA_APPROVAL_RELEASE.md)。テストでは実投稿・外部AI呼び出しを避ける |
| GA4・広告 | [地域別の設定と検証](../docs/ANALYTICS.md)。現在地座標や自由入力を送らない |

## 公式資料の定期巡回

Macの既存ジョブで7時に織田、服部緑地のInstagramと公式Xを確認し、10時30分と17時30分に公式資料の変更・公開異常を調べます。[巡回と自動復旧の手順](../docs/AVAILABILITY_MONITORING.md#資料の更新と自動復旧)に従います。ChromeとPython 3.11を使用します。Xと服部緑地の画像認識にはmacOS Visionを使います。初回だけ以下で専用環境を用意します。

```sh
python3 -m venv ~/.local/share/itsrun/vision-env
~/.local/share/itsrun/vision-env/bin/python -m pip install --only-binary=:all: pyobjc-framework-Vision==13.1
```

`npm run capture:track-x` または `node scripts/availability/capture-hattori-instagram.mjs --recent` が出力した今回のディレクトリを `node scripts/availability/social-review.mjs RUN_DIRECTORY` に渡します。1時間以内のsnapshot、アカウント・URL・投稿時刻・画像ハッシュを確認し、review.jsonに文字・位置・日付・時間・注意事項の候補を保存します。不完全な取得、OCRエラー、8時45分以降の久留米の当日投稿欠落は再確認します。表示順やOCRだけで枠を確定せず、必ず原本を照合します。取得物は私有ディレクトリに残り、リポジトリや公開物には含めません。

織田のInstagram、服部緑地の週表、公式Xの補足は[資料ごとの照合手順](../docs/AVAILABILITY.md#織田フィールドの公式案内と補足)を確認します。

## 配備

- [Preview](../docs/PREVIEW_DEPLOYMENT.md) は必要時にmasterから手動で実行します。基盤の確認は `npm run infra:synth`、配備後のURLは `cdk-outputs.json` の `VerificationUrl` で確認します。
- [Production](../docs/PRODUCTION_DEPLOYMENT.md) は保護masterの検証済みアプリ成果物と予定データを別々に公開します。両方が必要ならデータを先に公開します。[定時起動](../docs/AVAILABILITY_SCHEDULER.md)と[公開結果の監視](../docs/AVAILABILITY_MONITORING.md)も独立しています。
- [現地レポートAPI](../docs/FIELD_REPORTS.md) はサイトと別配備です。7日分の取得や訪問時間帯などAPIの変更を伴う場合、対応APIを先に反映します。織田の写真受付・審査も専用の仕組みを使用します。
- [ドメイン・DNS](../docs/PRODUCTION_DOMAIN.md)の変更は通常の配備に含めません。新しい固定URLはCloudFrontの経路定義も確認します。[旧サービスワーカーの解除用ファイル](public/service-worker.js)は移行中も `no-cache` で配信します。

コマンドの定義は [package.json](package.json)、運用費の判断は[費用条件](../docs/DEPLOYMENT_MODERNIZATION.md)を参照してください。
