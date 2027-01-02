# トラックの個人利用予定

## 目的と境界

[施設データ](TRACK_DATA.md)の個人利用制度と、特定日の開放時間を区別します。公式情報をブラウザの外で収集し、静的JSONで配信します。施設が通常は一般開放していても、日付別の根拠がなければ要確認です。施設案内の確認日と日別資料の取得日時も区別します。

| 判断したいこと | 確認する場所 |
|---|---|
| どの資料を採用するか | [収集の順序](../itsrunnew/scripts/availability/range.ts)・[追加判定](../itsrunnew/scripts/availability/additional.ts)・[公式日程の追加照合](#公式日程の追加照合) |
| ある日の表示が変わった理由 | 該当世代の日別レコード、対象施設の出典・取得日時・期限・判定理由、[画面側の判定](../itsrunnew/src/model/availability.ts) |
| 原本が変わったときの手順 | [変更時の確認](#変更時の確認)・[資料の巡回](AVAILABILITY_MONITORING.md#資料の更新と自動復旧) |
| 公開が止まった場合 | [日次検証](DAILY_VERIFICATION.md)・[本番配信](PRODUCTION_DEPLOYMENT.md) |

## 収集から画面まで

1. [collect-range.ts](../itsrunnew/scripts/availability/collect-range.ts) が東京の当日から通常31日分を生成します。基本の判定に追加の収集結果を組み合わせ、確認済みの公式資料、公式Xの順で施設別条件を適用します。対象日と施設IDをキーにして、未対応の施設にも理由付きの記録を作ります。
2. [publication.mjs](../itsrunnew/scripts/availability/publication.mjs) が同じ収集から日別と施設別を生成します。配信元は `src/data/availability/` で、`public/availability` から参照します。`src/data/availability.json` は単日調査・先頭日の互換用です。
3. 配信前に日付・鮮度・全ID・期限・テストデータ混入・両形式の一致を検査します。世代ファイルを先に置き、互換ファイルを反映してから公開manifestを切り替えます。失敗時は未完成の世代を指すmanifestを公開しません。
4. [availability-range.ts](../itsrunnew/src/model/availability-range.ts) がmanifestを取得し、用途に応じて次のURLを使います。施設別データを別世代の結果と混ぜません。端末で別世代を継ぎ合わせず、公開時に検証した期限を画面でも適用します。

| 配信パス（`/availability/` 以下） | 用途 |
|---|---|
| `manifest.json` | 生成日時、対象範囲、日付一覧、公開世代と施設IDの識別 |
| `generations/<generation>/dates/YYYY-MM-DD.json` | 検索・選択日の全トラック |
| `generations/<generation>/tracks/<trackId>.json` | 施設詳細の期間中の予定一覧 |
| `YYYY-MM-DD.json` | 世代未確定時や旧manifest用の互換URL |
| `running-courses.json` | [ランニングコース](#ランニングコース)の独立したデータ |

トラックの掲載数は対象版の `tracks.json` で集計します。自動判定の対象を調べるときは収集処理と追加判定の対象IDを重複なく数えます。特定日の判定済み施設数は対象世代の日別JSONで `status !== 'unknown'` の施設を集計します。調査時点の対応数を日々の可否の根拠にしません。

## 実行方法

`itsrunnew/` から実行します。通常の開発・ビルド・PR検証に実収集は不要です。[固定データでの検証](VALIDATION_POLICY.md#ローカル確認)を優先します。実収集は外部サイトに接続し、生成先の追跡ファイルも書き換えます。期間指定の生成では範囲外の日別ファイルを整理し、ローカルの `generations/` を作り直します。既存の変更と分けて実行し、差分を確認してください。

| 目的 | コマンド |
|---|---|
| 単日調査 | `npm run collect:availability`。特定日は `-- --date YYYY-MM-DD` を追加 |
| 日別・施設別の生成 | `npm run collect:availability:range`。再現時は `-- --from YYYY-MM-DD --days 31` で指定 |
| コースの再確認 | `npm run collect:courses`。強制再取得は `-- --force` |
| 公開用データの検査 | 両方の生成後に `npm run validate:availability:fresh`。当日開始・6時間以内の公開条件があるため過去日の再現用には使わない |
| 隔離環境での実収集診断 | `npm run test:daily`。配備なし。AIキーがない場合は未検証の範囲を記録 |

## 判定とデータ形式

トップレベルは `schemaVersion`、対象 `date`、`timezone`、`generatedAt`、Track Dataset全施設の `facilities` を持ちます。各recordは次を持ちます。

- identity: `trackId`, `date`, `timezone`
- result: `status`, `periods`, `unknownReason`
- source: 実資料URL、安定landing page URL、official種別、publication format、`publishedAt`, `documentId`
- freshness: `fetchedAt`, `parsedAt`, `checkedAt`, `validForDate`, `expiresAt`
- evidence: collector、parser version、source SHA-256、confidence
- notes: `warnings`

`status` は `available | partially_available | unavailable | unknown` です。periodは時間、period status、`full_track | track_and_jogging_course | jogging_course_only | lane_subset | unknown` のscope、利用資格、条件を保持します。内部設計はtoday専用ではなく、常に `trackId + date` です。

承認の対象となる枠は `reviewSlots`、承認による変更は `reviewOverrides` も参照します。型と有効性の判定は [availability.ts](../itsrunnew/src/model/availability.ts) を参照してください。

### 要確認と利用不可

検索では通常、明示的な利用不可だけを除外します。取得に成功しても日付や根拠が不十分なら `unknown` です。予定未掲載、電話確認、取得失敗、資料変更を区別し、短い理由と確認先を示します。

理由は次を区別します。

- `source_stale`, `fetch_failed`, `parse_failed`, `extraction_failed`, `invalid_content_type`, `source_changed`
- `outside_published_period`, `schedule_not_published`, `unsupported_pdf_graphics`, `insufficient_information`
- `phone_confirmation_required`, `reservation_system_unsupported`
- `unsupported_source_type`, `web_schedule_unavailable`

情報がない、固定規則に一致しない、取得できない、解析できないことを `unavailable` にしません。`unavailable` は改修、休場、専用利用、整備等の明示的な公式情報がある場合だけです。固定規則で開放時間だけが確認できる場合、その時間をavailableとし、日全体は `partially_available` にします。

## freshnessとfailure

[収集後の照合](../itsrunnew/scripts/availability/continuity.ts)は公開中の親世代のSHA・対象施設集合・日付・生成時点の鮮度・世代ハッシュ・manifestの再読込を確認します。同じ版か、直前の版から収集・モデル・施設定義が変わっていない場合に限ります。任意の過去世代、旧形式、別施設、別日、異なるパーサーから復活させません。原本が同一の解析障害や一時的な通信失敗だけが対象です。新しい制限、添付差替、矛盾、審査取消があれば古い開放を採りません。確定休場・貸切を優先し、終了後も新たな根拠が必要です。無期限の制限は再調査し、長期に確認できなければ要確認です。

正常確認は `confirmation.checkedAt`、試行は `attemptedAt`、期限は `until` です。保持中も原因 `failure`、試行時の原本ハッシュと親世代を記録し、最終確認と原本を更新しません。AI再解析や再配信だけでは延長しません。利用者には通常と同じ判定・検索結果と最終確認日時を示します。現地レポート、最大8日のコースは別です。

[期限](../itsrunnew/src/model/confirmation.ts)は日本時間で対象日末と資料期限を上限に、月表・曜日定期は7日、週表・随時更新は72時間、臨時追加は48時間、当日情報は当日確認分だけ当日末までです。利用可は対象日まで8日以上なら7日、3〜7日は72時間、明後日は48時間、明日・当日は36時間との短い方です。日付が変わって上限が短くなる最初の時点も計算します。終了枠は次回候補に含めません。追加枠が失効した場合は独立して確認した通常枠だけ残します。制限の失効を開放の根拠にしません。SNSは案内リンクの取得と投稿自体の確認を分け、対象日、画像、本文、後続訂正を照合して確認時刻を記録します。

生成recordは対象日の翌日0:00 JSTを `expiresAt` とします。UIの対象日と `validForDate` が異なる、または `expiresAt` を過ぎたrecordは、元の状態にかかわらずruntimeで `source_stale` のunknownへ降格します。collectorのHTTP失敗は `fetch_failed`、想定tableの解析失敗は `parse_failed`、固定sourceの根拠文言変更は `source_changed` です。

source bytesのSHA-256とparser versionを残すため、誤解析時に使った原典とparserを追跡できます。公式予定は当日変更され得るため、freshなavailableでも訪問前の公式確認を案内します。

期限切れの状態を表示に使わず、時間帯や審査枠、承認による変更を取り除きます。公式の確認先と判定に使用した原本を区別し、資料が差し替わる場合も判定時のURLとハッシュを証跡として保持します。

### 日付と画面

検索の日付指定は `/?date=YYYY-MM-DD` と `/en/?date=YYYY-MM-DD` です。旧URLからはqueryとhashを保持して転送します。日付だけの値は東京の日付として扱い、UTCへの変換で日をずらしません。日付を変えたら地図・一覧・件数・利用枠・根拠の対象日を揃え、期間外を利用不可にしません。[施設ページの表示優先順位](DESIGN_POLICY.md#施設ページの表示優先順位)も参照してください。

## 変更時の確認

- 公式掲載元と原本の両方で、施設名、本場・補助の別、対象年・月、曜日、更新日、凡例、時間、例外告知を確認します。予約の空き、空欄、工事終了予定だけで開放を推定しません。
- 取得元・版・ハッシュ、採否の根拠、確認した期間と条件を[該当fixture](../itsrunnew/scripts/availability/fixtures/)の照合記録に残します。保存・共有可能な資料と必要最小限の抽出例を使い、私有画像や認証情報をコミットしません。
- 変更したパーサーと判定条件に合わせて版・設定・回帰テストを更新します。確認済み全枠、旧版との違い、月・年の境界、範囲外、未知の資料や凡例、取得失敗を含めます。変更された補足を捨てる場合も、別の有効な根拠まで失わないことを確認します。
- [検証方針](VALIDATION_POLICY.md)に沿って、日別・施設別の一致、施設ごとの失敗の隔離、期限切れ、全件要確認の表示まで検証します。個別日の結果はこの文書に追記しません。

## 収集方式別の注意

同一リクエストは収集範囲内で再利用し、日付固有のPOSTは分けます。[通信処理](../itsrunnew/scripts/availability/source-fetch.ts)は一時的な通信障害を再試行します。接続タイムアウト時のcurl代替は公式HTTPSのGET・HEADに限定し、証明書エラーを回避しません。全面メンテナンス画面はHTTP 200でも取得失敗として扱います。

### HTML・カレンダー・固定規則

小田原市の城山陸上競技場は[施設案内](https://odawaraarena.main.jp/odawara_shiroyama.htm)からリンクされた[専用利用予定表](https://odawaraarena.main.jp/pdf/shiroyama_list.pdf)の2026年12月27日掲載版（表内更新日12月21日）で、2027年1月・2月の各11日9〜21時の一般利用と、2月15日9〜12時の電気設備点検中のトラック利用を確認しました。空欄や大会の前後は補完しません。

神戸総合運動公園補助競技場は[公園の休業案内](https://www.kobe-park.or.jp/sougou/information/notice/2022-2023_yearend_fast_oshirase-2-3-2/)の本文が確認済みの版と一致する場合、2026年12月29日〜2027年1月3日を休場とします。個人利用カレンダーの空欄や✕だけから終日休場を推定しません。

武蔵野と越谷しらこばとは当日欄を優先します。2026年12月29日〜2027年1月3日は、当日欄が対象日外の場合に限り、確認済みの年末年始休場を採用します。取得失敗や通常の占用日には適用しません。

[collectors.ts](../itsrunnew/scripts/availability/collectors.ts)では見出し、対象施設の行、日付と時間の対応を確認します。定期ルールは曜日や第何週かを照合し、対象外の時間を不可と断定しません。時間指定の専用利用を終日不可へ拡大せず、当日告知を翌日以降に延長しません。世田谷の当日告知は取得・解析失敗も日本時間の当日だけに記録します。他の日は対象期間外とし、別途確認した休場日には公式休場を適用します。HTML・JSON・固定規則の例は [collectors.test.ts](../itsrunnew/scripts/availability/collectors.test.ts) にあります。

### PDF

国府台の2026年12月28日〜2027年1月3日は、競技場案内の年末年始閉場と[市広報のスポーツセンター休業日](https://www.city.ichikawa.lg.jp/site/kohoichikawa/96858.html#m4)の両方を確認します。2027年1月4日〜3月31日に限り、月間PDFとは独立した[市の競技場案内](https://www.city.ichikawa.lg.jp/page/4184.html)の修繕工事による全面休場を優先します。取得したページ全体のハッシュを記録し、判定には見出しから評価フォーム直前までの本文・リンク・表を照合します。記事の変更や重複は要確認とし、期間外の開放・休場は推定しません。

[pdf.ts](../itsrunnew/scripts/availability/pdf.ts) では資料形式と対象月を確認し、PDF.jsで文字の位置や罫線を読みます。見出し・凡例・結合セルが曖昧な場合は推測しません。画像資料など確認済みの版だけを使う処理では、未知の原本を旧parserやAIへ自動的に戻しません。
上尾の個人利用日は月の数字全体で照合し、対象月が未掲載なら要確認を維持します。三郷の2027年2月は公式の工事日程と照合済みPDF（92-3.pdf）の一致を条件に、専用・共用・空欄を区別します。共用時は第1レーンを除き、11〜15日は大会関連の専用利用、16日以降は月末まで工事休場です。

## AI official packet collector

[取得処理](../itsrunnew/scripts/availability/ai-sources.ts) は許可された公式サイトの案内や資料を集めます。PDFの画像化にはPopplerを使います。対象とモデル設定は[追加判定](../itsrunnew/scripts/availability/additional.ts)と[AI設定](../itsrunnew/scripts/availability/ai-runtime.ts)で確認します。確認済み原本による判定やICSの解析とは別経路です。

`buildAiPacket` は指定rangeに含まれる月の全日付をpacketへ入れ、同じ施設・資料・指示などの入力について `readWithLuna` を実行します。完全なcacheがない場合は初回読解を行い、欠落・重複・ID不一致・不正な時間等で検証を通らなかった日だけを同じ資料で1回再読解します。旧cacheが不完全な場合も有効な日を保持して不足分を再読解し、最大2回のrequestに制限します。明示的なunknown回答は有効な記録として扱い、再読解対象にしません。

cache keyはAI version、model、reasoning、資料・指示などの入力、schema、対象月の全日付から計算します。source内容、prompt、model、reasoning effort、schema、対象月が変わるとcacheは無効になります。既存cacheは施設ID・日付・内容を検証し、指定全日が有効な場合だけ追加推論なしで継続利用します。不完全な回答は新たに保存せず、検証済みの日だけ返します。API keyなしでは旧cacheの検証済み部分だけ利用します。検証落ち・欠落日は `extraction_failed` とし、today-only packetの対象外日は従来どおり `outside_published_period` とします。欠落・不正の日付は秘密値や回答本文を含めずログへ残します。既定の保存先は `.cache/availability-ai`、変更時は `ITSRUN_AI_CACHE_DIR` を使います。GitHub ActionsはこのdirectoryをActions cacheへ保存・復元するため、同じ入力では2回目以降に再推論しません。通常のkeyless実行でcacheがなくAPI keyもない場合はAI施設を `unknown` にし、cacheを利用できる場合だけkeyなしでも再利用します。trusted deployはcollection開始時にkeyを必須とするため、cache hitでもsecret欠落なら開始時に失敗します。

trusted Preview/Production collectionだけが `ITSRUN_REQUIRE_AI_KEY=true` とrepository secret `OPENAI_API_KEY` を要求します。secretはcollection stepへ渡し、build・smoke・通常のlocal buildには渡しません。AI導入の受入れ基準は、3回のLuna試行でpositive supportが80%超、明示時間帯の一致が70%超です。これは完璧な最新性を保証する基準ではなく、公開UIは当日変更と公式確認の注意を残します。

## 織田フィールドの公式案内と補足

[公式資料の照合](../itsrunnew/scripts/availability/yoyogi-official.ts)では、取得したHTML全体のハッシュは出典記録に残し、判定には陸上競技場欄の正規化した本文・リンク・画像参照と欄外の休場等の警告を使います。2026年12月1日・19日の原本で確認した再開案内、貸切再開、検査休場の記載だけは12月19日以降に削除されても定期開放を維持します。未知の告知・時間変更・構造の不一致は `source_changed` として次の公開監視で検出します。変更済みの公式ルールを過去の開放で覆いません。

[Instagramの補足](../itsrunnew/scripts/availability/reviewed-yoyogi-calendar.ts)には対象月の確認済み投稿と、施設案内に対応する再開告知本文の照合が必要です。終了した検査の記載が残る版と削除済みの版は12月19日以降に併用できます。補足だけが取得不能なら独立した定期枠や休場を保護します。告知に未知の変更がある場合や貸切を否定できない場合は通常開放に戻しません。

仕様変更時は原本を保存し、競技場欄の開放時間・整備・休場・添付資料と告知本文を再確認してから照合条件を変更します。[回帰テスト](../itsrunnew/scripts/availability/yoyogi-instagram.test.ts)で通常枠、補足、期限切れ文言の削除、未確認の変更と監視を検証します。

MacにインストールされたChromeで、最初の1回だけ `npm run capture:oda-instagram -- --login` を実行し、専用ウィンドウでInstagramにログインして閉じます。通常のブラウザプロファイルとは分かれています。その後は `npm run capture:oda-instagram` で直近75日分の画像・本文（プロフィール先頭の最大24投稿を確認）、`OPENAI_API_KEY` を設定した子プロセスから `npm run draft:oda-instagram` で判定候補を取得できます。既定の保存場所は `~/.local/share/itsrun/oda-instagram` です。必要に応じて `ITSRUN_ODA_INSTAGRAM_DIR` で変更できます。この場所にプロファイル、原画像、`snapshot.json` と `draft.json` が残ります。

取得時の下書きは原画像・投稿本文と照合し、空欄や確定待ちを開放として登録しません。旧来の確認済み月と承認記録で管理する月を分けます。承認の対象、原本の非公開、取消、通常配信と差分配信の照合は[織田の審査・配信手順](ODA_APPROVAL_RELEASE.md)を参照してください。

## 公式日程の追加照合

相模原ギオンは公式月表のスタジアムとフィールドを別々に照合します。2027年2月表は予定のない時間を個人利用とする凡例に従い、投てき専用・専用終了次第の枠を除外します。公式掲載が終了した12月表は旧版テスト用に残し、巡回では掲載ページと現行表を調べます。

[追加判定](../itsrunnew/scripts/availability/reviewed-winter.ts)では[取得先とハッシュ](../itsrunnew/scripts/availability/official-sources.json)を照合します。月替わりや訂正時は対象期間の重複・新しい告知・同一URLの差し替えを確認し、原本、設定、転記、[回帰テスト](../itsrunnew/scripts/availability/reviewed-winter.test.ts)を揃えます。

`node --import tsx scripts/availability/discover-official-schedules.ts` は公式一覧などから未登録の候補リンクを探します。動的な一覧や別記事も確認し、候補をそのまま採用しません。

### 服部緑地の週別補足

織田の取得を閉じた後、同じ専用Chromeプロファイルで服部緑地を取得する。同時起動しない。投稿内の表示中の静止画を配信元から直接取得し、動画は掲載順だけを videos に記録する。動画内容は未確認とし、開放根拠に使わない。画像取得失敗は個別に再試行し、本文・投稿日時・画像の順序・修正の有無を確認する。過去のスクリーンショットとのハッシュ差だけでは予定を更新しない。

公式案内の月替わりカレンダーも本文照合に含め、競技場案内と公式アカウントへのリンクを確認した版だけを許可します。週表の再確認は案内の取得とは分け、再確認前の収集には当時の画像ハッシュと確認時刻を使います。

週表ごとに原本と確認時刻を分けます。服部緑地や舎人で特定の日だけ再確認した場合、その日の確認時刻だけを更新し、同じ週の他の日や後続の未確認枠には適用しません。

ローカルChromeで `node scripts/availability/capture-hattori-instagram.mjs --recent` を実行し、公式プロフィールの表示範囲（最大12投稿、過去30日、各10枚まで）を確認します。引数なしで投稿一覧、投稿ID指定で単体を確認できます。専用の保存先は `~/.local/share/itsrun/hattori/runs/` です。画像と投稿説明・更新日・後続の変更を定期ジョブで照合し、対象期間とハッシュ、リンク、全日の回帰を更新します。Cookie・画像配信URL・プロフィールを保存せず、CI・本番はInstagramに接続しません。

## 公式Xによる個人利用情報の補足

Xの画像は同一サイズ（name指定時はlarge）に揃え、同じ投稿内で重複する配信URLをまとめる。原本バイトのハッシュが変わった場合は再照合する。MacのChromeで `itsrunnew/` から `npm run capture:track-x` を実行する。朝7時に織田Instagramと同じ日次処理で秋留台・舎人・久留米・浦安を取得し、8時30分発表の久留米は10時30分にも `npm run capture:track-x -- kurumea7` で確認する。専用プロファイルと実行ごとの投稿・画像は `~/.local/share/itsrun/track-x/` にだけ保存する。表示された投稿は一部で、最新順とは限らない。投稿なし・画像欠落・取得失敗から利用可否を推測しない。

`scripts/availability/capture-track-x.mjs` の今回のsnapshotと原画像を照合し、投稿別のURL・日時・ハッシュを `reviewed-x-posts.json`、明示された日付・時間・制限を `reviewed-x.ts` に記録し、テストとともにPRで更新する。クラウドの `range.ts` は公式サイトからアカウントへのリンクを再確認し、休場・当日の個別判定を保護して適用する。秋留台は月表、舎人は週表、久留米は本場当日、浦安は変更告知を照合する。 公式の確定枠と休場を優先し、本場と補助を混同しません。Mac停止中は新規投稿や訂正が反映されないため、過去の投稿を対象日以外へ延長しません。

### 巡回からの修正例

[過去の資料差し替えと月替わり](archive/README.md)を参照してください。現在の巡回は[資料の更新と自動復旧](AVAILABILITY_MONITORING.md#資料の更新と自動復旧)、端末の準備は[README](../itsrunnew/README.md#公式資料の定期巡回)にまとめています。

## ランニングコース

[専用collector](../itsrunnew/scripts/course-availability/) が通常案内と重要告知、添付画像やPDFを確認します。公開済みデータが有効で設定が同じなら次回確認まで再利用します。通常は7日後、要確認があれば1日後に再取得し、期限は最大8日です。新規告知や資料変更は明確な判定条件を満たさない限り要確認です。別施設の閉鎖や終了予定日からコースの閉鎖・再開を推測しません。

[画面側の検査](../itsrunnew/src/model/course-availability.ts)でもID、期限、対象日を確認します。トラックの公開世代監視とは分け、`npm run validate:courses` で検証します。dataの復旧時も現在のコースデータを再確認します。

## 公開と監視

[定時起動](AVAILABILITY_SCHEDULER.md)から[本番workflow](../.github/workflows/deploy-production.yml)のdata処理を起動し、アプリを再ビルドせずに収集・検証・公開します。通常の公開目標は09:00 JSTです。[急減判定](AVAILABILITY_MONITORING.md#各データ公開時の急減通知)と公開後の本文照合を含みます。別の監視処理は公開済み世代を読み、公式サイトを再収集しません。公開前の6時間制限と同日中の監視条件は[別の判定](AVAILABILITY_MONITORING.md)です。
