# GA4と広告の同意管理

## 2026年12月7日の判断

変更前のProduction appは `c61fc725`（[配備 47640326071](https://github.com/subaru44k/itsrunnew/actions/runs/47640326071)）。全地域の初回に独自の解析同意画面があり、GA4は許可後のみ、AdSenseはどちらかの選択の後に読み込んでいた。欧州・米国州向けのGoogle CMPメッセージを公開した記録はある。現行のAdSenseタグ取得がHTTP 200でも、Google公式の強制表示パラメーター `fc=alwaysshow&fctype=gdpr` と `fctype=ccpa` を付けた新規Chromeコンテキストではメッセージ、TCF API、GPP APIが確認できなかった。検証では広告インプレッション用リクエストを遮断した。管理画面でのメッセージ状態・審査状況と、GA4の管理画面設定は未確認。

| 接続元 | GA4 | AdSense |
|---|---|---|
| 日本 | 未回答なら自動開始。保存済み拒否を尊重 | 田中希実記録集の既存広告枠。サイトから広告種別を固定しない |
| 日本以外・判定失敗 | 許可後に開始。未回答・拒否時はタグなし | 地域別のGoogle CMPを実機で確認できるまでタグなし |
| Preview・ローカル・CloudFront既定ドメイン | タグなし | タグなし |

CloudFrontが接続元IPから国を推定し、同一オリジンの `GET /privacy-region` でHTTP 204と `X-ItsRun-Analytics-Region: JP` または `consent-required` を返す。レスポンスは `no-store` でブラウザには日本かどうかだけを渡す。タイムアウトは2.5秒で、サイトの描画・検索は判定を待たない。接続元だけで判定し、言語・タイムゾーン・現在地の許可は使わない。判定待ちの製品イベントは最大20件をメモリに持ち、日本と判定し計測できる場合だけ送る。独自設定は既存の `itsrun.analytics-consent.v1` をそのまま使う。拒否すると当該測定IDの送信を停止し、解析Cookieを削除する。同じブラウザで開いている他タブにも変更を反映する。保存済み設定を読み出せない場合は自動計測しない。

### 法令とGoogleの要件

- 電気通信事業法27条の12は、対象の外部送信について送信情報・送信先・用途等の通知または容易に知り得る状態を求める。同意・オプトアウト措置は別の選択肢。日英のPrivacyを共通フッターから公開し、Google Analytics、AdSense、地図、CloudFrontの地域判定、レポートAPIを用途別に記載する。既存のGoogle Maps埋め込みは日本以外・判定不明のときには、送信内容を示した上で表示ボタンが押された後に読み込む。[e-Gov 電気通信事業法](https://laws.e-gov.go.jp/law/359AC0000000086#Mp-At_27_12)／[総務省 外部送信規律](https://www.soumu.go.jp/main_sosiki/joho_tsusin/d_syohi/gaibusoushin_kiritsu.html)
- 個人情報保護法31条は、提供先が個人関連情報を個人データとして取得することが想定される提供に適用される。通常のサイト計測はログインID、投稿者情報、位置座標・自由入力を渡さず、Googleアカウントと結合し得るGoogleシグナルやGA4データの広告転用は有効化しない。広告目的やGoogleとのデータ共有条件の追加は、この判断と通知の範囲外として別途確認する。AdSense自体の広告種別はGA4設定の対象外。検索・施設詳細には共有URLの緯度経度が入るため、AdSenseを田中希実記録集の日英ページに限定する。クエリ付きのページおよびクエリ付き参照元からの同じドキュメントではタグを読み込まず、タグ実行後に記録集を離れるときはページ全体を遷移する。検索のAuto adsを再開する前に、位置パラメーターが広告リクエストから隔離されていることを確認する。[個人情報保護委員会 Q8-1〜Q8-5](https://www.ppc.go.jp/personalinfo/faq/APPI_QA/)／[Google Analyticsのデータ設定変更](https://support.google.com/analytics/answer/17016975)／[Googleタグのプライバシー設定](https://developers.google.com/tag-platform/security/guides/privacy)／[広告への個人識別情報送信に関するGoogleの方針](https://support.google.com/adsense/answer/7686480)
- EEA・英国・スイスでは、Googleポリシーが該当地域の必要なCookie同意やパーソナライズ広告の同意を求める。AdSenseのGoogle認定CMPはTCFを扱う。英国の統計目的例外には用途と処理の条件があるため、既存の第三者GA4計測で例外を前提としない。米国州法の広告向けオプトアウト・GPCは、広告を再開する際にGoogleの米国州規制設定と併せて確認する。[Google EUユーザー同意ポリシー](https://www.google.com/about/company/user-consent-policy/)／[Google認定CMPの要件](https://support.google.com/adsense/answer/13554116)／[英国ICOの例外要件](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/)
- Google Consent ModeはBasic相当。GA4は許可前にタグもpingも送信しない。明示的拒否後は公式の `ga-disable-G-YNLS7KQXYW` を設定する。GA4向けの広告データ・パーソナライズ同意をサイト側で付与することはなく、日本のAdSenseタグに非パーソナライズ広告を強制する設定はない。[Basic/Advancedの動作](https://developers.google.com/tag-platform/security/concepts/consent-mode)／[Googleタグの停止設定](https://developers.google.com/tag-platform/security/guides/privacy)

### Google CMPへ移行する条件

1. AdSenseの **サイト** で `itsrun.info` が広告配信可能な状態か確認し、**プライバシーとメッセージ** で欧州・米国州メッセージの公開状態、対象地域、プライバシーURL、拒否・撤回の選択肢を確認する。現行の本番ではクエリ付きURLに広告タグを読み込まない。Googleの[公式テストパラメーター](https://support.google.com/adsense/answer/10924669) は、ローカルの検証用ビルドで公式テスト用クエリだけを記録集に許可し、Playwrightで正式オリジンのアプリ資産をローカルへ置き換えて試す。広告表示リクエストは遮断する。公開前に対象地域からの通常アクセスでもCMPの適用を確認する。
2. 欧州メッセージでConsent ModeのAnalytics用途を使う場合は、[公式API](https://developers.google.com/funding-choices/fc-api-docs)の `CONSENT_MODE_DATA_READY` と `getGoogleConsentModeValues()` で同意の結果を受け、対象地域では明示的な `GRANTED` のみでGA4を読み込む。CMPの失敗・未設定を同意として扱わず、過去のいつランでの拒否を優先する。Consent Modeの設定変更は同じAdSenseアカウントで欧州メッセージを設定した全サイトに反映されるため、対象サイトも確認する。自動発火・拒否・撤回・再訪・日本への切り替えを検証してから重複する同意画面を削る。
3. 広告はTCF/GPP、米国州のオプトアウトとGPC、再設定導線を実測して地域ごとに再開する。GA4への広告用途追加の判断は別に行い、GA4の **管理 > データの収集と修正** とGoogleタグの接続先・リンク先を確認する。Googleシグナルと広告転用を開始する場合は、データ共有条件、アカウント結合、地域別の同意要否を確認し、実装と開示を同時に更新する。

## Event contract

| Event | Trigger | Main parameters |
|---|---|---|
| `date_select` | 日付shortcut/native input | `selected_date`, `source`, `locale` |
| `facility_select` | 地図・一覧・近隣施設から施設を選択 | `track_id`, `source`, `selected_date`, `availability_status`, `locale` |
| `facility_detail_view` | 独立した施設詳細を表示 | `track_id`, `selected_date`, `availability_status`, `locale` |
| `view_on_map_click` | 施設詳細から選択施設と周辺検索の地図へ進む | `track_id`, `selected_date`, `source`, `locale` |
| `use_location` | 現在地取得を要求 | `action`, `selected_date`, `locale` |
| `use_location_result` | 現在地取得の結果 | `result`, `selected_date`, `locale` |
| `search_origin_select` | 現在地または地図上の地点を距離基準にする | `origin_type`, `selected_date`, `locale` |
| `search_origin_clear` | 距離基準を解除 | `origin_type`, `selected_date`, `locale` |
| `show_unavailable_change` | 利用不可表示switchを変更 | `enabled`, `selected_date`, `locale` |
| `prefecture_toggle` | 地点指定前の施設一覧で都道府県グループを開閉 | `prefecture`, `expanded`, `selected_date`, `locale` |
| `no_results` | 選択条件の候補が0件 | `include_unavailable`, `selected_date`, `locale` |
| `availability_evidence_open` | 判定済み日の利用根拠を展開 | `track_id`, `selected_date`, `availability_status`, `locale`, `source` |
| `availability_confirmation_open` | 要確認日の理由・確認先を展開 | 同上 |
| `evidence_official_click` | 詳細内の公式資料・公式確認先をクリック | 同上 |
| `evidence_instagram_click` | 詳細内の補足投稿をクリック | 同上 |
| `availability_source_click` | 公式予定を開く | `track_id`, `selected_date`, `availability_status`, `locale` |
| `official_site_click` | 施設公式サイトを開く | `track_id`, `selected_date`, `availability_status`, `locale` |
| `directions_click` | Google Maps経路を開く | `track_id`, `selected_date`, `availability_status`, `locale` |

event名とparameter名はsnake_caseで固定し、意味を変える場合は既存名を流用せず、この表・実装・testを同時に更新します。`services/analytics.ts`はlocation/search由来のprivate parameter名を送信直前にも除外します。

## 利用根拠の参照状況

GA4でページパスを `/tracks/yoyogi-park-athletic-track` に絞り、イベント名ごとのイベント数とユーザー数を確認します。詳細を開くたびに1回、閉じる操作・初期表示・日付変更だけでは0回です。要確認日の展開は別集計です。クリックはリンク操作を示し、外部ページの閲覧完了は確認しません。自動計測の `click` は合算しません。

`source` は開いたパネルの根拠種別です。公式ルール `official_rules`、予定表 `official_schedule`、その他の公式案内 `official_guidance`、投稿併用 `official_with_instagram`、要確認 `confirmation` を区別します。補足投稿の参照割合を見るときは `official_with_instagram` に限定し、展開したユーザーのうち投稿をクリックしたユーザーの割合を見ます。繰り返し操作があるためイベント数の単純比はユーザー割合になりません。独自イベントには資料URL・投稿ID・本文を含めません。

## GA4 administration

コード配備後、GA4の「管理 > データの表示 > カスタム定義」で次のevent-scoped custom dimensionsを登録します。

- `track_id`
- `selected_date`
- `source`
- `availability_status`
- `locale`
- `origin_type`
- `result`
- `prefecture`

boolean値や件数は必要になった時点で追加し、未使用dimensionを先回りして増やしません。`official_site_click`、`availability_source_click`、`directions_click`は利用判断につながる主要actionなので、実データがRealtime/DebugViewで確認できた後にkey event候補とします。単なる`facility_select`や`date_select`は探索操作であり、当初はkey eventにしません。

## Verification

1. Productionを日本の接続元から検証するには、`itsrunnew/` で `ITSRUN_USE_LIVE_REGION=true node scripts/analytics-smoke.mjs`。日本の初回判定だけ実際のCloudFrontを使い、他の地域・障害は応答を模擬する。実際のgtag.jsのネットワークリクエストを送信前に捕捉し、初回・SPA遷移・種別フィルター操作の重複、許可・保存済み拒否・撤回を検証する。
2. GA4の管理権限を持つ場合はRealtimeまたはDebugViewで取り込みとイベントパラメーターを確認する。ブラウザテストはGA4にテストデータを送らない。
3. SPAの `page_view` はアプリ側で送る。GA4管理画面で拡張計測のブラウザ履歴ベースのページ変更を追加すると二重化し得るため、その設定を変更する場合は実タグで再検証する。

GA4 UI上のcustom definition/key event登録はrepositoryから自動変更しません。権限を持つ人が上記を一度登録します。

## 2026年12月7日の公開記録

- [PR #203](https://github.com/subaru44k/itsrunnew/pull/203) を `dabf968` としてマージ。[master検証 47716249120](https://github.com/subaru44k/itsrunnew/actions/runs/47716249120) の成果物を [Production配備 47716601647](https://github.com/subaru44k/itsrunnew/actions/runs/47716601647) で公開し、公開593 URLの本文照合と日英・PC／モバイルの起動スモークが通過した。
- 東京からの実HTTPで `/privacy-region` は204・`no-store`・`JP`。地域ヘッダーやqueryをリクエストに与えても結果は変わらなかった。公開中のCloudFront Functionの試験入力ではJPが `JP`、FR・GB・CH・USが `consent-required` を返した。
- Productionで実gtag.jsのスモークが通過。日本の初回、SPA遷移、種別フィルターの重複防止、地域応答の模擬による日本以外の許可・再訪・拒否、保存済み拒否・撤回・判定エラー、広告タグの起動範囲、埋め込み地図の表示操作を確認した。CloudFrontの既定ドメインではタグの未起動を確認した。
- Productionから初回の `page_view` と `place_filter_change` をデバッグ指定で1回ずつ送り、Googleの計測エンドポイントのHTTP 204を確認した。GA4管理画面でのレポート反映、AdSenseの実広告表示、Google CMP管理画面の設定状態は未確認。

## 現地レポート MVP

`field_report_ui_view`は投稿フォームが実際に画面に入った時、`field_report_start`は最初の操作、`field_report_complete`はAPI保存成功時に送信します。付加値は`locale`、`track_id`、`selected_date`のみ。コメント、IP、ブラウザ匿名ID、投稿IDは送りません。他の製品イベントと同じアクセス解析の設定に従います。投稿機能は解析の同意に依存しません。
