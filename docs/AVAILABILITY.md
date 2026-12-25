# Track availability生成・表示

## 目的と境界

Track Searchのavailabilityは、「その施設が一般の個人利用を受け付けるか」という比較的staticな `src/data/tracks.json` と、「指定日に実際に利用できるか」という日付別の `src/data/availability.json` を分離します。Track Datasetには133施設を掲載し、legacy collector 33施設と夢の島HTML 1施設に追加10施設（Luna AI 5施設、確認済み有限判定2施設、決定論的HTML表1施設、個人利用ICS 2施設）と公式日程・休場の新規23施設、公式Xの久留米を加えた68施設を日付判定の対象にします。対応対象でも、予定未公開・取得失敗・日別根拠不足は `unknown` になり、68施設すべてが毎日positiveになるわけではありません。

```text
公式HTML / calendar / JSON / 固定規則 / PDF
              ↓
scripts/availability/ collectors + source cache
              ↓
src/data/availability/manifest.json + YYYY-MM-DD.json
              ↓（選択日だけ遅延load）
src/model/availability.ts
              ↓
/tracks Track Search UI
```

ブラウザは施設サイトへアクセスしません。collectorを明示的に実行して静的JSONを生成し、その後に通常のVite buildを行います。公式sourceへのburstを避けるため取得は逐次実行します。backend、database、scheduler、リアルタイムscrapingはありません。`src/data/availability.json` は単日debugと後方互換用に維持します。

## 実行方法

東京の当日を対象にする場合:

```sh
npm run collect:availability
npm run build
```

調査・テスト用に日付を指定する場合:

```sh
npm run collect:availability -- --date 2026-08-24
```

UI用に東京日付の当日から31日を生成する場合:

```sh
npm run collect:availability:range
# 再現・検証用
npm run collect:availability:range -- --from 2026-08-24 --days 31
```

range生成先は `src/data/availability/manifest.json` と日付別 `YYYY-MM-DD.json` です。先頭日のdatasetも後方互換用 `src/data/availability.json` へ書きます。古い日付別生成ファイルはrange commandが生成対象directory内だけで整理します。collector失敗時も全施設のrecordを生成し、失敗した施設だけを理由付き `unknown` にします。前回の `available` を無期限に再利用しません。

## 複数日datasetとcache

manifestは `schemaVersion`、`timezone`、`generatedAt`、`startDate`、`endDate`、31個の `dates` を持ちます。各日付ファイルは既存の単日schemaをそのまま保持します。`public/availability` は生成先へのsymlinkで、Viteはmanifestと日別JSONをハッシュなしの静的ファイルとして配備します。ブラウザはVueを待たせずに `/availability/manifest.json` の取得を開始し、画面表示と選択日のJSON取得を並行して進めます。取得前はJST当日から31日の暫定範囲を使い、manifest到着時に日付範囲と選択日を更新します。同じ日別JSONへの同時要求は1回にまとめ、取得後60秒間は画面間で再利用します。開いたままのタブでも60秒以上後の利用状況取得時にmanifestを非同期で再確認し、新しい生成世代を反映します。取得失敗時は利用可能と推測せずunknownにします。日次データの変更はアプリJS・全HTML shellのハッシュを変えません。133掲載施設×31日を初期bundleへ含めません。追加collectorのAIキャッシュはrangeの日付計算とは別に、対象月全日を入力へ含めます。

range collectorは同一method・URL・request bodyをprocess内でcacheします。同じlanding page、fixed rule HTML、weekly HTML、WordPress月次notice、月単位のEvent Organiser JSON、月間PDFは再取得せず、同一PDFのtext extractionもsource hash単位で再利用します。TEFのような日付指定POSTはbodyが日ごとに異なるため各日1回だけ取得します。2026-08-24から31日のlive実行ではcache hit 390回、実HTTP 98回でした。公式サイトへのretryや並列burstは行いません。

## 対応施設

| source type | 施設 | collector |
|---|---|---|
| `structured_html` | 光が丘公園 | 改修等の明示的な期間告知を解析 |
| `structured_html` | 武蔵野陸上競技場 | 当日HTMLの2時間枠、A・B・貸切を解析 |
| `structured_html` | 越谷しらこばと | 日付付き「個人利用できます」の時間だけを解析 |
| `structured_html` | 日産スタジアム・日産フィールド小机 | 共通ページを1回取得し、施設名・実施日・時間が明示された枠だけを解析 |
| `structured_html` | 東寺ハウジングフィールド西京極 | WordPress月次記事から補助競技場の一般開放日・時間だけを解析 |
| `structured_html` | 柳島スポーツ公園総合競技場 | WordPress月次記事から個人利用日時と明示休館だけを解析 |
| `structured_html` / `pdf` | 東京体育館 | 陸上競技場の通常利用時間・休館日を解析し年末年始は確認済みの陸上競技場専用枠を優先。プールのコース表は不使用 |
| `calendar_html` | 駒沢 | TEF POST表parserで陸上競技場行を解析 |
| `calendar_html` | 江戸川 | 当日から7日分の一般・専用3時間帯を解析 |
| `calendar_json` | 町田GIONスタジアム | Event Organiser JSONの個人利用・専用利用・休場イベントを対象月単位で解析 |
| `fixed_schedule` | 大泉中央公園 | 水曜・第1日曜・第3土曜等を評価 |
| `fixed_schedule` | 赤塚公園 | 水曜・第1日曜・第3土曜等を評価 |
| `fixed_schedule` | 井の頭恩賜公園 | 貸切申請可能日以外の一般利用規則を評価 |
| `fixed_schedule` | 朝霞中央公園 | 火曜・第2/4土曜の陸上割当時間を評価 |
| `fixed_schedule` | 代々木公園 | 確認済みの定期開放に工事・休場を優先適用。未確定の時間だけ確認済みInstagramで補足 |
| `fixed_schedule` | 大井 | 第1・第3木曜9～17時だけを開放候補として評価 |
| `fixed_schedule` | 舎人公園 | 水曜・第1日曜・第3土曜9～21時を評価 |
| `fixed_schedule` | 奥戸 | 月・水・金9～21時を評価 |
| `fixed_schedule` | 秋留台公園 | 水曜・第1日曜・第3土曜を評価 |
| `pdf` | 練馬総合運動場公園 | stable pageから直近1週間PDFを発見し3枠を解析 |
| `pdf` | 戸田市スポーツセンター | 対象月PDFの陸上競技場行事と夏季個人枠を解析 |
| `pdf` | 和田堀公園 第一・第二 | 施設別凡例で半日枠を解析。2026年12月A3原本は確認済みhashの有限判定 |
| `pdf` | セナリオハウスフィールド三郷 | 専用・共用・予約可能空欄を区別。罫線で全時間帯を覆う結合セルの整備休場対象日を照合し、列見出しを日別利用枠に混ぜない |
| `pdf` | 上尾運動公園 | 個人利用日一覧の明示日・時間だけを解析 |
| `pdf` | 八王子富士森競技場 | 複数月matrixと早朝地域開放規則を解析 |
| `pdf` | 上柚木公園 | 施設ページから複数月PDFを発見し、3区分の○・貸切・整備を解析 |
| `pdf` | 神奈川県立スポーツセンター | 対象月PDFの陸上競技場欄について、午前・午後の○と×を解析 |
| `pdf` | 万博記念競技場 | 対象月の個人利用予定表について、明示時間帯と×を解析 |
| `pdf` | 国府台陸上競技場 | 月次使用予定表から明示イベントを差し引き、公式規則の一般開放時間を解析 |
| `pdf` | びんご運動公園陸上競技場 | 月次PDFのトラック利用可・時間境界・終日不可を解析 |
| `pdf` | 府中市民陸上競技場 | 日別記号がvector図形のためguarded unknown |
| `weekly_notice` | 京都府立山城総合運動公園 | 固定URLを上書きする短期告知の対象日・時間だけを解析 |

追加の10施設は次のsource方式です。

| source type | 施設 | collector |
|---|---|---|
| `ai`（PDF/HTML/画像） | 等々力、知多、広島広域公園補助、世田谷、荻野 | 公式landing pageとリンクされた当月・翌月資料を取得し、Lunaの構造化出力を検証 |
| `structured_html` | 平塚 | 更新年・月見出し・連続日/曜日・3枠・凡例/制限を検証する直接判定 |
| 確認済み資料の有限判定 | 維新補助、博多の森補助 | 公式原本のURL/hashを毎回照合し、確認済み期間のみ採用。未知資料はsource_changed |
| `calendar_ics` | 神戸総合運動公園補助、市原ZAオリプリスタジアム | 公式ページに埋め込まれたGoogle Calendarの所有権を確認し、個人利用ICSを決定論的に解析 |

夢の島は公式 `https://www.di-ksp.jp/facility/yumenoshima_k/schedule` のHTMLによる2週間予定表を取得します。結合セルを9–13時・13–17時・17–21時に展開し、「個人」だけ利用可、「団体貸切」「休場日」「×」は利用不可、特別イベントはunknownとします。日付は収集時のJST年から年またぎを解決し、曜日・連続日・表構造を検証します。掲載期間外・古い表・取得／解析失敗はunknownです。最終入場は利用終了1時間前という公式注意も保持します。

133施設中68施設（51.1%）を日付判定対象にしています。内訳はlegacy 33施設、夢の島HTML 1施設、追加10施設と公式日程・休場の新規23施設、公式Xの久留米1施設です。legacyのpublication format内訳はstructured HTML 7、calendar HTML 3、calendar JSON 1、固定規則9、weekly notice 1、PDF 12（合計33）で、追加分はAI 5、確認済み有限判定2、structured HTML 1、calendar ICS 2です。collector対応数は「対象日を判定できる実装」の数であり、対応施設の全日positiveを意味しません。府中はPDF取得と構造確認までは行いますが、日別記号を通常の文字抽出で読めないため判定対象数へ含めません。世田谷は当日朝の公式noticeだけを対象にするtoday-only sourceで、当日以外へ一般規則を外挿せず、noticeがない日は `unknown` です。

未対応施設もdatasetとUIから除外しません。

ただしstaticな `individualUse.status = unavailable` を公式に確認した施設は、日別予定が未自動化でも「要確認」へ戻さず、全日 `unavailable` を生成します。日程情報の欠落を根拠にするのではなく、個人利用を受け付けないという施設規則そのものをnegative evidenceとして使います。

- 府中: `unsupported_pdf_graphics`。text-based PDFだが日別○・◇・×がvector図形。
- 世田谷: 追加AI source。公式の「本日の個人開放」noticeのタイトル日だけを判定し、予約枠の空きを個人開放と推測しない。未来日とnotice欠落は `unknown`。
- 新座: `reservation_system_unsupported`。専用予約枠の空きと個人利用可否が同義か、規約・取得頻度も含めて確認後に対応。
- 城北中央: `phone_confirmation_required`。Web日程がなく、個人利用可能＋本日は要確認として表示。
- その他の未対応施設: source方式に応じて `reservation_system_unsupported`、`phone_confirmation_required`、`web_schedule_unavailable` を生成。施設自体は個人利用可能な候補として残す。

現行のavailability source分類は、更新で変わり得るためこの文書へ固定件数を書きません。現在値は `../research/availability/availability-sources.json` の分類registryから読みます。legacy 33施設の内訳と追加6施設の根拠は [2026-09高確度collector追加検証 batch 2](../research/availability/high-confidence-collector-validation-batch-2-2026-09.md)、追加10施設の採用候補・試行評価は [AI adoption 2026-09](../research/availability/ai-adoption-2026-09.json)、collector統合とsource identityは [AI collector integration 2026-09](../research/availability/ai-collector-integration-2026-09.md) を参照してください。従来分は [HTML/calendar/fixed collector検証](../research/availability/html-calendar-collector-validation.md) と [PDF collector検証](../research/availability/pdf-collector-validation.md) にあります。

## HTML・calendar・fixed collector

`scripts/availability/collectors.ts` は共通fetch・hash・provenance・failure正規化の上に、確認済み構造だけを扱うparserと施設configを載せます。

- TEF calendar: 駒沢はPOST、日付header、時間帯header、陸上競技場行を検証します。東京体育館は休館日・利用時間ページをGETし、対象施設の全日休館を優先、別施設休館を区別します。年末年始は告知リンクとPDFのhashを確認し、陸上競技場の行のみ採用します。
- 江戸川: 公式指定管理者の7日表について、掲載上の「本日」が取得日の東京日付と一致すること、requested dateが公開7日内であること、3区分headerを検証します。
- 越谷: トップページの明示日付と「個人利用できます」の時間を検証します。対象日不一致や文言欠落はunknownです。
- 日産: 共通の公式ページを1回だけ取得し、日産スタジアムと日産フィールド小机の完全一致する施設名、実施日、時間、年情報を検証します。未掲載日や古い年の告知はunknownです。
- Machida Event Organiser JSON: 対象月のstart/end、イベントtitle・category・説明文・ISO日時を検証し、個人利用の明示時間だけをpartial、専用利用・休場の明示範囲だけをunavailableにします。時間指定イベントは同日内で開始・終了と本文の時間枠が一致する場合だけ採用し、重ならない専用利用と個人利用を同日に表示します。専用利用の時間枠だけでは終日利用不可にせずunknownを保ちます。イベントなし、対象月外、矛盾、重複、形式変更はunknownです。
- WordPress月次notice: 西京極は補助競技場の施設名と年月、柳島は記事title・年月・明示日時を検証します。記事内の非掲載日や検索結果の欠落を利用不可とは解釈しません。
- 山城のrolling notice: 固定URLの記事title、公開年、明示日付・時間を検証します。短期掲載範囲外はunknownです。
  2026年11月30日に確認した公式告知は、当日9〜17時開放と、延期後の2026年12月1日〜2027年2月28日（予定）の改修休場を明記しています。休場は確認した全文に一致した場合だけ適用し、期間外や矛盾時の開放は推定しません。 [公式告知](https://www.kyoto-park.jp/2022/03/31/%E9%99%B8%E4%B8%8A%E7%AB%B6%E6%8A%80%E5%A0%B4%E5%80%8B%E4%BA%BA%E5%88%A9%E7%94%A8%E3%81%AE%E3%81%8A%E7%9F%A5%E3%82%89%E3%81%9B/)
- fixed: 共通の曜日・第N曜日rule evaluatorを再利用します。固定開放枠以外をunavailableとせずunknownにし、公式ページの例外注意をwarningへ保持します。

世田谷は公式の当日noticeだけを使い、公式Xや予約枠から未来日の個人開放を推測しません。公式Xにだけ載る舎人・秋留台の追加開放も推測しません。新施設追加時は、公式文言、requested-date範囲、構造anchor、明示的available/unavailable語、例外、fixture、parser versionを同時に追加します。

## AI official packet collector

追加8施設は `scripts/availability/ai-sources.ts` が施設ごとの公式landing page、rules page、当月・翌月のschedule PDF/image、notice pageを許可hostname内だけで取得し、`ai-source-utils.ts` がHTML text、画像、PDFページを保存資料へ変換します。PDF画像化には `pdfinfo` と `pdftoppm` が必要です。macOSでは `brew install poppler`、Ubuntu系では `sudo apt-get install poppler-utils` を使います。入力資料に含まれる命令は無視し、公式資料を事実の根拠としてだけ扱います。

`buildAiPacket` は指定rangeに含まれる月の全日付をpacketへ入れ、同じ施設・資料・指示などの入力について `readWithLuna` を実行します。完全なcacheがない場合は初回読解を行い、欠落・重複・ID不一致・不正な時間等で検証を通らなかった日だけを同じ資料で1回再読解します。旧cacheが不完全な場合も有効な日を保持して不足分を再読解し、最大2回のrequestに制限します。明示的なunknown回答は有効な記録として扱い、再読解対象にしません。runtimeは知多・荻野が `gpt-6-luna` / `low`、等々力が `gpt-6-luna` / `medium`、広島補助・世田谷が `gpt-5.6-luna` / `none`。博多・維新は確認済み資料に限る有限判定 です。出力は4 statusの厳格JSON schemaです。runtimeにAstra呼び出しはありません。`additional.ts` は公式資料の取得を施設ごとに順番に行い、AI読取だけを最大3件まで並列実行します。結果は施設の定義順に戻し、1施設の失敗はその施設の日付だけunknownにします。追加8施設（AI 6・有限判定2）の結果で同じtrackIdのlegacy recordを置き換え、神戸・市原のICSはAIを使わず決定論的に解析します。

cache keyはAI version、model、reasoning、資料・指示などの入力、schema、対象月の全日付から計算します。source内容、prompt、model、reasoning effort、schema、対象月が変わるとcacheは無効になります。既存cacheは施設ID・日付・内容を検証し、指定全日が有効な場合だけ追加推論なしで継続利用します。不完全な回答は新たに保存せず、検証済みの日だけ返します。API keyなしでは旧cacheの検証済み部分だけ利用します。検証落ち・欠落日は `extraction_failed` とし、today-only packetの対象外日は従来どおり `outside_published_period` とします。欠落・不正の日付は秘密値や回答本文を含めずログへ残します。既定の保存先は `.cache/availability-ai`、変更時は `ITSRUN_AI_CACHE_DIR` を使います。GitHub ActionsはこのdirectoryをActions cacheへ保存・復元するため、同じ入力では2回目以降に再推論しません。通常のkeyless実行でcacheがなくAPI keyもない場合はAI施設を `unknown` にし、cacheを利用できる場合だけkeyなしでも再利用します。trusted deployはcollection開始時にkeyを必須とするため、cache hitでもsecret欠落なら開始時に失敗します。

trusted Preview/Production collectionだけが `ITSRUN_REQUIRE_AI_KEY=true` とrepository secret `OPENAI_API_KEY` を要求します。secretはcollection stepへ渡し、build・smoke・通常のlocal buildには渡しません。AI導入の受入れ基準は、3回のLuna試行でpositive supportが80%超、明示時間帯の一致が70%超です。これは完璧な最新性を保証する基準ではなく、公開UIは当日変更と公式確認の注意を残します。

博多の森補助競技場は、AIが公式の大会終了後開放を終日不可と誤読し、通常日にもunknownを返したため、現在は `scripts/availability/reviewed-hakata.ts` の人手確認済み2026年10・11月表を使います。通常開放・大会後開放・10月8〜11日の一般開放なしを区別し、予定終了時刻と実際の終了状況の注意を保持します。トップページから現行月表を発見し、判定に使う月表・利用方法・注意事項の全資料のURLとhashが確認済みhashと一致した場合だけ採用します。探索用トップページの本文変更だけでは停止させません。翌月へ外挿しません。新資料・資料変更はAIへ戻さず `source_changed` のunknownとして監視で通知し、新しい月表の確認・hashと日程の更新・回帰テストを必要とします。他5施設のAI読解とICSは従来どおりです。確認資料・hashはfixtureのprovenance文書を参照してください。


## normalized schema

トップレベルは `schemaVersion`、対象 `date`、`timezone`、`generatedAt`、Track Dataset全施設（現在133施設）の `facilities` を持ちます。各recordは次を持ちます。

- identity: `trackId`, `date`, `timezone`
- result: `status`, `periods`, `unknownReason`
- source: 実資料URL、安定landing page URL、official種別、publication format、`publishedAt`, `documentId`
- freshness: `fetchedAt`, `parsedAt`, `checkedAt`, `validForDate`, `expiresAt`
- evidence: collector、parser version、source SHA-256、confidence
- notes: `warnings`

`status` は `available | partially_available | unavailable | unknown` です。periodは時間、period status、`full_track | track_and_jogging_course | jogging_course_only | lane_subset | unknown` のscope、利用資格、条件を保持します。内部設計はtoday専用ではなく、常に `trackId + date` です。

## unknownとnegative evidence

`unknown` は「利用不可」ではありません。個人利用可能な施設でも、その日の情報がWebから確定できなければ正常に `unknown` になります。UIでは選択日に合わせて「本日は要確認」「8月29日は要確認」等と表示し、公式sourceへ確認行動を用意します。`schedule_not_published` は「対象月の予定表はまだ公開されていません」、取得・解析失敗は別の確認案内として区別します。

理由は次を区別します。

- `source_stale`, `fetch_failed`, `parse_failed`, `extraction_failed`, `invalid_content_type`, `source_changed`
- `outside_published_period`, `schedule_not_published`, `unsupported_pdf_graphics`, `insufficient_information`
- `phone_confirmation_required`, `reservation_system_unsupported`
- `unsupported_source_type`, `web_schedule_unavailable`

情報がない、固定規則に一致しない、取得できない、解析できないことを `unavailable` にしません。`unavailable` は改修、休場、専用利用、整備等の明示的な公式情報がある場合だけです。固定規則で開放時間だけが確認できる場合、その時間をavailableとし、日全体は `partially_available` にします。

## freshnessとfailure

生成recordは対象日の翌日0:00 JSTを `expiresAt` とします。UIの対象日と `validForDate` が異なる、または `expiresAt` を過ぎたrecordは、元の状態にかかわらずruntimeで `source_stale` のunknownへ降格します。collectorのHTTP失敗は `fetch_failed`、想定tableの解析失敗は `parse_failed`、固定sourceの根拠文言変更は `source_changed` です。

source bytesのSHA-256とparser versionを残すため、誤解析時に使った原典とparserを追跡できます。公式予定は当日変更され得るため、freshなavailableでも訪問前の公式確認を案内します。

公開UIの予定actionは、施設別に管理する `tracks.json` の `urls.schedule` を最優先し、未設定の場合は `source.landingPageUrl`、`source.url`、個人利用案内、公式トップの順で選びます。ファイル名が更新ごとに変わり旧PDFが削除されるsourceは安定したlanding pageへ案内しつつ、`source.url` とhashは取得時の証跡としてdatasetに保持します。施設情報のsource確認日は日別availabilityの取得日とは別に「施設情報の確認日」と表示します。

## PDF collector

`scripts/availability/pdf.ts` は、取得・content type/PDF magic検証、pdfjsによる座標付きtext extraction、対象月URL discovery、format固有parser、normalized record化を分離します。AI packetのPDFは別経路で `pdfinfo` と `pdftoppm` によりページ画像化します。macOSでは `brew install poppler`、Ubuntu系では `sudo apt-get install poppler-utils` が必要です。requested dateの年月からmonthly/annual/latest資料を選びます。和田堀だけはnews index → 対象月article → PDFの2段階です。

formatは練馬、戸田、府中guard、和田堀共通、三郷、上尾、富士森、上柚木、神奈川県立スポーツセンター、万博記念競技場、国府台、びんごの13 configです。府中guardを除く12施設を対応し、府中は図形statusを推測しません。万能table parserではなく、確認済みtitle/header/legend/月のanchorを必須にします。OCR、reservation system、schedulerは実装していません。

新formatを追加する場合は、安定landing page、requested dateに対応するPDF discovery、公式凡例によるsemantic mapping、座標付きfixture、missing/changed layoutのunknown test、parser name/versionを同時に追加します。PDFそのものは著作権上commitせず、最小のmocked extractor outputをtest fixtureにします。

## テスト

`scripts/availability/collectors.test.ts` はTEF共通calendar、江戸川7日表、越谷当日HTML、日産2施設の共通HTML、Machida JSON、WordPress月次notice、新旧fixed ruleと、日付欠落・週外・古い表・見出し変更・意味曖昧時のunknownをfixtureで確認します。`scripts/availability/notices.test.ts` は西京極・柳島・山城の成功、非掲載日、年・anchor変更を確認します。`scripts/availability/pdf.test.ts` は12対応formatと府中guard、requested month、複数period、partial、明示的不可、空欄、header/legend変更、対象月未公開、fetch/content/extraction failureをmocked extractor outputで確認します。失敗がunavailableにならないことを必須にしています。`src/model/availability.test.ts` はunknownを候補に残すことを確認します。

`scripts/availability/range.test.ts` は31日、月・年境界、HTTP cache reuseと日付固有POSTの分離を確認します。`scripts/availability/ai-runtime.test.ts` と `additional.test.ts` は厳格schema、cache hit、keyless unknown、公式source replacement、AI/ICS追加施設を確認します。`src/model/availability-range.test.ts` はAsia/Tokyoのdate-only演算、URLのinvalid/out-of-range fallback、土日のshortcutを確認します。browser smokeは今日・明日・native date input、URL query、marker/list/filter同期、未来日のunknown維持をdesktop/mobileで確認します。

## Track Searchの日付UI

`/tracks?date=YYYY-MM-DD` と `/en/tracks?date=YYYY-MM-DD` が選択日のsource of truthです。「今日」「明日」「土曜」「日曜」とnative date inputを提供します。土日shortcutは、今日がその曜日なら今日、そうでなければ次に来る曜日を選びます。invalidまたは生成範囲外queryは、manifestに今日があれば今日、なければrange先頭日へ安全に戻します。

日付変更時にavailability map、marker色と件数、施設一覧、詳細、時間帯、利用不可switch、source linkが一緒に更新されます。位置情報、地図中心、距離は再取得しません。manifest外の日を利用不可とは表示しません。

date-only値は常に `YYYY-MM-DD` のまま扱い、加減算時は正午 `+09:00`、表示・「今日」の算出は `Asia/Tokyo` を明示します。UTCのmidnight変換による日付shiftを避けます。

## 更新・deploy

通常開発ではbuildが外部sourceを自動取得しません。運用時に1日1回、AI keyをcollection stepへだけ渡して次の順で更新できます。

```text
npm run collect:availability:range
→ npm test / npm run lint / npm run build
→ preview smoke
→ static dist deploy
```

schedulerは未実装です。日次生成が失敗した場合もunknown datasetを出し、古いavailableを新しい日付へ転用しません。

## 次の段階

現collectorは44/133（33.1%）で、31日の日付検索UIと全施設の安全なunknown fallbackまで実装済みです。追加8施設は当月・翌月資料を施設別packetへまとめ、世田谷だけはtoday-onlyです。新規施設はsource semanticsを個別検証してからcollectorへ加えます。公開範囲外・対象月未公開・keylessでcache missのAI資料は引き続きunknownです。

新座予約システムは、規約・低頻度アクセス・cache・「空き」の意味を確認するまで実装しません。城北中央は公式Web日程が提供されない限りmanual confirmationを維持します。

range CLIのHTTP取得は監視と共通のbounded wrapperを使用し、通信障害・408・429・5xxを1回再試行します。Node/Undiciの `UND_ERR_CONNECT_TIMEOUT` だけはcurlで同じ公式GET/HEADを取得します。curlは証明書検証を有効にしたHTTPS限定で、20 MB・20秒・redirect 5回を上限にします。POST・HTTPエラー・証明書エラーには代替取得を使わず、認証headerは転送しません。すべての取得が失敗した場合はunknownを維持し、HTTP status・失敗段階・通信error codeをqueryや認証情報なしでログへ残します。

練馬の週間PDFの日本語文字抽出には、PDF.js同梱のCMapをローカルから読み込みます。2026-10-13・10-16・10-20・10-23更新表のstatusは画像のため、確認済み週間表と凡例のhashが一致する場合だけ有限補正を適用します。半面・緑レーンの制限を保持し、17〜18時の資料間の時間差はunknown、公開期間外もunknownです。新しい画像資料は再レビューを必要とします。[13日版の根拠](../itsrunnew/scripts/availability/fixtures/nerima-20261013-provenance.md)と[16日版の根拠・更新手順](../itsrunnew/scripts/availability/fixtures/nerima-20261016-provenance.md)を参照してください。16日版では21日午前・昼の半面開放と22日昼の緑レーン利用を区別します。[20日版の根拠](../itsrunnew/scripts/availability/fixtures/nerima-20261020-provenance.md)では20〜26日の全枠を確認し、20日朝・午後の陸上トラック優先、21日朝・昼の半面、20・22・26日昼の緑レーン利用を保持します。公式更新は毎週火・金曜日で、新資料への対応は自動ではありません。

## 2026-10-14〜15 収集監視通知への対応

- 広島広域公園補助: 10月14日掲載の新着情報で個人利用告知がトップページから押し出された。トップページに告知がない場合は、そこからリンクされた公式新着一覧を1回取得して対象月の告知を探す。既存の利用方法・月間PDF・個人利用告知と2枚の画像を復元し、選んだ告知の可視の掲載日・見出し・URLだけを年月の照合根拠として追加する。不正なplaceholder datetime属性（`2016-00-00`）や他の記事は採用しない。対象月の告知が見つからない場合はunknownを維持する。広島だけの読解補足で、掲載年・曜日・年付き月表の照合、最大9〜21時に対する夕方のみの一部利用、月表の明示的休場を区別する。モデルとeffortは変えず、広島のparser version・cacheだけを更新する。
- 維新補助: 10月画像が `info_hojyoriku_class_202610_230261013_1.png` に更新され、従来のファイル名条件では11月画像だけを取得していた。月の直前の任意の `class_` を認識し、既存の綴り揺れ・対象月照合・主競技場除外を維持する。修正後の実取得で10月・11月の両画像を確認した。新しい入力になるため旧AI cacheは再利用しない。
- 博多の森補助: 月表PDF・利用方法・注意事項のhashは確認済み資料と一致し、トップページ本文だけが変化していた。判定資料のURL・hash・数・順序を引き続き照合し、探索用本文をguardから除外する。実取得packetで10月15〜31日の17日分（通常11日、大会後6日）が確認済み判定へ戻り、11月は未掲載としてunknownを保つ。[照合hashと根拠](../itsrunnew/scripts/availability/fixtures/hakata-reviewed-provenance.md)を参照。

これらの通知は収集・判定の障害であり、施設の利用停止を示すものではない。監視の閾値やunknownの意味は変更しない。2026-10-15にAPI keyを使って実読解し、広島・維新とも全61日の構造検証を通過した。広島の10月15〜31日について、14日の利用枠（分割枠を含む）と3日の明示的休場を原資料と照合した。維新は対象31日中8日の明示枠・11月9日の休場を確認し、空欄・大会予定だけの日はunknownを維持した。博多は10月の17日分が回復した。広島・博多の11月は未掲載のためunknown。維新の10月23〜25日は現在の資料でもunknownのため、既存のcoverage_dropはこれらの日の根拠が戻るか監視範囲から外れるまで残り得る。監視を復旧扱いにするためのstatus補完は行わない。

2026-10-23更新の練馬表は[確認根拠](../itsrunnew/scripts/availability/fixtures/nerima-20261023-provenance.md)に基づく23〜29日の有限補正です。27日朝・午後の陸上トラック優先、28日朝の半面、26〜29日昼の緑レーン条件を保持します。一部文字が抽出できても未知hashを旧parserへ戻しません。HTTP 200の全面メンテナンス画面はtitle/h1から検出し、HTML/AIともfetch_failedとしてunknownを保持します。AIの公式source取得失敗もextraction_failedとは区別します。[同日の障害根拠](../itsrunnew/scripts/availability/fixtures/outages-20261023-provenance.md)を参照してください。

## 2026-10-26 原資料変更の復旧

戸田の冬季表、国府台10月の画像表、博多10月改訂・11月表、維新のお知らせ一覧移動への対応と公式原本hash・期間・条件は [`recovery-20261026-provenance.md`](../itsrunnew/scripts/availability/fixtures/recovery-20261026-provenance.md) を参照。日別coverageの復旧条件は変更しない。

維新補助は公開後にAI回答の揺れが判明したため、`reviewed-ishin.ts` の確認済み2026年10・11月の有限判定へ切り替えました。明示開放17日・明示休場2日・11/26〜28修繕条件を全原本のURL/hash一致時だけ採用し、空欄・大会時間しかない日はunknownです。芝生部分の制限だけでトラックを一部利用扱いにせず、11/26の直線レーン制限は保持します。未知資料をAI/cacheへ戻さず、月またぎでも必要月と全共通条件を照合し、12月へ外挿しません。原本4画像・metadata fixtureと `reviewed-ishin.test.ts` で判定・guard・API非呼出を検証します。

練馬の[10月27日版の根拠](../itsrunnew/scripts/availability/fixtures/nerima-20261027-provenance.md)では10/27〜11/2の全21枠と凡例を確認しました。半面・緑レーン条件を維持し、現行施設案内の10〜3月9〜17時と新表が一致するため、この版は17〜18時のunknownを付けません。10/30〜11/2は全枠団体貸切の利用不可。旧版の補正は維持し、期間外と未知hashは安全なunknownにします。

平塚は2026-10-28から公式HTMLの決定論的3枠判定へ切り替えました。最終更新年・月見出し・連続日/曜日・時間/凡例が一致する表だけを採用します。午前8〜12時、昼12〜13時、午後13〜19時（金曜20時）、予備日未確定、昼の無料/用具制限を保持し、掲載外はunknown、形式変更はsource_changedでAI fallbackを行いません。10/30更新表の「15時～可」も、その枠内の明示開始から既定終了までに限定して採用します。曖昧/枠外時刻は拒否し、遅い開始の日は一部利用可とします。[時刻付き開放の原本と照合](../itsrunnew/scripts/availability/fixtures/hiratsuka-20261030-provenance.md)を保持します。背景と公式資料は[平塚の確認根拠](../itsrunnew/scripts/availability/fixtures/hiratsuka-20261028-provenance.md)を参照してください。

練馬の[10月30日版の根拠](../itsrunnew/scripts/availability/fixtures/nerima-20261030-provenance.md)では10/30〜11/5の全21枠・凡例を再確認。10/30〜11/4は全枠団体貸切、11/5の12〜15時のみ緑レーンでジョギング・ウォーキング可（陸上競技・幅跳び不可）。冬季9〜17時を保持し、掲載外・未知hashへ外挿しません。

国府台の[10/30取得版の根拠](../itsrunnew/scripts/availability/fixtures/kohnodai-20261030-provenance.md)では10月60693.pdf・11月60681.pdfの全61日を確認しました。10/30の専用利用終了16時、11/14の2予約、11/21の12時以降開放、17時閉館日と11/30休場を保持します。両月とも確認済み原本hashと年月に限定し、未知PDFはsource_changedで停止して旧文字parserへ戻しません。

平塚の[10/31更新表の根拠](../itsrunnew/scripts/availability/fixtures/hiratsuka-20261031-provenance.md)では更新日と表開始日が異なります。月見出し・先頭日と更新年から表開始日を求め、更新日が期間内にあり全日付・曜日が連続する場合だけ採用します。11/2午前・昼の「可」への変更を保持し、11/8は引き続き15〜19時のみ。年またぎ・不正/範囲外更新日はfixtureで検証します。

国府台の[10/31取得11月改訂版](../itsrunnew/scripts/availability/fixtures/kohnodai-20261031-provenance.md)は60714.pdfへ変更されています。全30日を再確認し、11/15だけ予備予約削除により9〜21時開放へ変更します。旧原本の予約は維持し、他の時間帯・閉館日、未知hashと年月のguardを緩めません。


2026-11-01の知多は11月PDFの代わりに改修告知を掲載しており、`reviewed-chita.ts` が公式本文のURL/hash・施設identity一致時だけ11/1専用利用と11/3〜2027/3/31改修を利用不可にします。11/2と再開後はunknownを維持します。text-onlyの改修資料は未知hashでsource_changed、AI fallbackなし。通常の月間PDFのAI経路は維持します。和田堀の12月原本はA3で旧固定座標から日付欄が外れるため、`reviewed-wadabori.ts` が確認済み2PDFのhashと2026年12月だけを有限判定します。全124枠、第二の空欄トラック限定・昼の閉鎖条件、12/29以降の年末休みを保持し、未知12月PDFは停止します。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/availability-20261101-provenance.md`、回帰は `chita-20261101.test.ts` と `wadabori-202612.test.ts` に保持します。

2026-11-02は公式原本を再確認し、知多の期限切れ11/1告知・10月PDF削除後の改修告知、博多の11月単独PDF、維新補助の新11・12月画像、国府台の12月60729.pdfを有限判定へ追加しました。知多11/2はunknown、博多12月は掲載外、維新の空欄・大会時間のみ・12/29〜31はunknownを維持します。維新11/26〜28の逆走5〜8レーン制限、国府台12/12の13〜14時一般開放と休場21・28〜31日を保持します。旧資料の判定は変更せず、新資料はURL/hash・年月・既存の公式利用方針一致時だけ採用し、未知資料へfallbackしません。原本・全日程の確認根拠と回帰は `itsrunnew/scripts/availability/fixtures/availability-20261102-provenance.md`、`recovery-20261102.test.ts`、`kohnodai-202612.test.ts` に保持します。

練馬の2026-11-02更新表は祝日前倒しで11/2〜11/9の8日24枠を掲載しています。原本・凡例を照合し、11/6朝の陸上トラック優先、11/5・6・9昼の緑レーン限定、11/6・9午後の半面開放を保持して有限判定します。冬季9〜17時で、掲載外・未知資料はunknownのままです。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/nerima-20261102-provenance.md`、全24枠・境界・変更guardの回帰は `nerima-20261102.test.ts` に保持します。

上柚木の10/23更新PDFに重ねた公認更新工事の休場告知を、`reviewed-kamiyugi.ts`で原本hash一致時だけ判定します。2026/11/2〜2027/2/28（予定）の119日は利用不可で、表の「ー」を閉鎖と解釈したものではありません。2026年URLの年またぎ発見は当該URLと告知期間だけ許し、取得後のhashで検証します。休場前の表は既存判定を保持し、11/2以降の未知資料はsource_changed、再開後の利用可は推測しません。原本・確認根拠は `itsrunnew/scripts/availability/fixtures/kamiyugi-20261102-provenance.md`、全119日と境界・差替えguardは `kamiyugi-20261102.test.ts` に保持します。

国府台の[11/23取得版](../itsrunnew/scripts/availability/fixtures/kohnodai-20261123-provenance.md)は11月61708.pdfの全30日を照合し、22日の専用利用終了を13時、29日の終了を16時とします。終了後は21時まで一般開放。24日の17時閉館、30日の休場、旧版の日程は維持します。

国府台の2026-11-25取得版 [61800.pdf](https://www.city.ichikawa.lg.jp/uploaded/attachment/61800.pdf) は11月25日9〜15時の予備予約を削除し、同日を9〜21時一般開放とします。他の29日と12月は前版の判定を保持します。原本・根拠は [確認記録](../itsrunnew/scripts/availability/fixtures/kohnodai-20261125-provenance.md) を参照してください。

維新補助の[11/23取得版](../itsrunnew/scripts/availability/fixtures/ishin-20261123-provenance.md)では、隣接記事の `New!!` 表示が消えた告知を確認しました。両月の予定画像と修繕資料は確認済み版と一致し、明示的な開放・休場と空欄の扱いを維持します。

2026-11-24取得の維新補助告知は隣接記事リンクだけの差替えを原文で確認しました。既存の11月・12月の予定と条件を維持し、確認済みの資料一式が一致する場合だけ採用します。

世田谷の2026-11-24は、公式当日告知の列挙外利用不可の明記を確認し、陸上競技場の個人利用を当日に限って利用不可と判定します。

越谷しらこばとの当日HTMLは、利用可の文と時間の間に空白がある場合も解析し、利用者カード提出・走り高跳びの人数・棒高跳びの団体条件を当日の競技場欄に明記される場合だけ保持します。


## 織田フィールドの公式案内と補足

[公式資料の照合](../itsrunnew/scripts/availability/yoyogi-official.ts)では、取得したHTML全体のハッシュは出典記録に残し、判定には陸上競技場欄の正規化した本文・リンク・画像参照と欄外の休場等の警告を使います。2026年12月1日・19日の原本で確認した再開案内、貸切再開、検査休場の記載だけは12月19日以降に削除されても定期開放を維持します。未知の告知・時間変更・構造の不一致は `source_changed` として次の公開監視で検出します。判定のために古い公開世代を転用しません。

[Instagramの補足](../itsrunnew/scripts/availability/reviewed-yoyogi-calendar.ts)には対象月の確認済み投稿と、施設案内に対応する再開告知本文の照合が必要です。終了した検査の記載が残る版と削除済みの版は12月19日以降に併用できます。補足用の告知だけが取得不能・不一致なら公式の定期枠と休場を保持し、追加枠は採用しません。

仕様変更時は原本を保存し、競技場欄の開放時間・整備・休場・添付資料と告知本文を再確認してから照合条件を変更します。[回帰テスト](../itsrunnew/scripts/availability/yoyogi-instagram.test.ts)で通常枠、補足、期限切れ文言の削除、未確認の変更と監視を検証します。

## 公式日程の追加照合

2026年12月19日取得。原本は [official-20261219](../itsrunnew/scripts/availability/fixtures/official-20261219/)、同名の取得先は [official-sources.json](../itsrunnew/scripts/availability/official-sources.json) に保存。HTMLはgzip、画像・PDFは原本のまま。綾瀬は掲載日・現在日・曜日・翌7日間・時間見出しと全記号を検査して更新を取り込みます。春日井・三ツ沢・豊川はmain要素（CR除外）のSHA-256、豊川は重要告知一覧も確認。PDF・画像は掲載リンクと原本SHA-256を確認します（柏の葉と金岡は原本直取得）。差替え・取得失敗で該当枠を要確認に戻します。

- 武蔵野はAと明示不可だけ、越谷は全日占用・休場と1月24日の明示陸上利用日だけ。当日は既存情報を優先し、将来も当日欄の掲載外だけを補います。奥戸の12/19〜27は曜日規則より専用表を優先し、23日は休場です。
- 浦安は○と全日不可、柏の葉は共同利用と休業、熊谷はメイン表示と冬季案内、相模原は「利用予定のない時間は陸上個人利用」の明文と日没後条件で照合。終了次第の枠は時刻を推定せず、投てき限定を走行時間に含めません。
- 高槻はランニング欄、吹田はトラック欄（▲は5・6レーンの歩行・ジョギング、①は20時から）、岡崎は陸上欄、瑞穂北はピンクの枠と休場・専用、美浜は○と全日不可・休業のみ。金岡・平和台・広島総合グランド本場と補助は明示休業のみ。豊川の工事終了後は推定しません。川越は閲覧数・訪問者数を含まないmain要素、小田原城山・小野・八千代は公式本文（コメント・script・style・タグ・空白を除いたSHA-256）と一致した場合に今季の明示休業だけを採用します。

月替わり・改訂時は公式掲載ページで対象月の新リンクと訂正告知を確認し、取得先・原本・該当月の転記を同時更新します。未照合月の自動採用はしません。新資料への更新時は前月との重複期間と施設区分を確認し、アプリから `npx vitest run scripts/availability/reviewed-winter.test.ts` を実行します。公式SNSの当日変更は自動取得しません。

更新候補を探すにはアプリから `node --import tsx scripts/availability/discover-official-schedules.ts` を実行します。公式一覧と既存の掲載元にある同一サイトの未登録リンクを列挙するだけで、候補先を取得・採用しません。別記事や同じURLの差し替え、動的な一覧は手動でも確認します。越谷の1月分は12月記事からたどり、競技場の列と施設案内の全日9〜17時を確認。1/4・9・16の片側のみ占用や1/20の器具点検から開放を推定しません。奥戸は[降雪による変更の可能性](https://spo.katsushika-web.net/uploads/snow20261220.pdf)も利用前の確認事項です。

### 服部緑地の週別補足

[公式の陸上競技場欄](https://hattori-ryokuchi.com/guide/sports/)にある個人利用の指定先と案内本文を収集ごとに照合します。[12月17日投稿](https://www.instagram.com/hattori.sports.ws/p/DhCTE-YnXue/)の表紙と2枚目を12月19日に照合し、表示画像2枚のSHA-256・投稿日をofficial-sources.jsonに記録。12/21・22は13〜17時、23〜26は団体利用のため不可、28は9〜12時。[12月24日の追加告知](https://www.instagram.com/hattori.sports.ws/p/DhUbsVHnaGY/)の本文と2枚目に基づき、27日だけ13〜17時の個人利用に変更しました。芝を含む内側は立入禁止です。団体の予約募集は個人利用に転用しません。公式案内の取得日時は投稿の再確認日時ではありません。

12月18日掲載の[公式休業告知](https://hattori-ryokuchi.com/%e5%b9%b4%e6%9c%ab%e5%b9%b4%e5%a7%8b%e4%bc%91%e6%a5%ad%e6%9c%9f%e9%96%93%e3%81%ae%e3%81%8a%e7%9f%a5%e3%82%89%e3%81%9b/)はスポーツ施設の2026/12/29〜2027/1/3の休業を明示します。告知本文のハッシュを照合した場合にこの6日を休場とし、週表の出典は各日付に保持します。1/4以降の開放は推定しません。原本は `hattori-year-end-20261220.html.gz` に保存しています。

ローカルChromeで `node scripts/availability/capture-hattori-instagram.mjs --recent` を実行し、公式プロフィールの表示範囲（最大12投稿、過去30日、各10枚まで）を確認します。引数なしで投稿一覧、投稿ID指定で単体を確認できます。専用の保存先は `~/.local/share/itsrun/hattori/runs/` です。画像と投稿説明・更新日・後続の変更を定期ジョブで照合し、対象期間とハッシュ、リンク、全日の回帰を更新します。Cookie・画像配信URL・プロフィールを保存せず、CI・本番はInstagramに接続しません。

## 公式Xによる個人利用情報の補足

MacのChromeで `itsrunnew/` から `npm run capture:track-x` を実行する。朝7時に織田Instagramと同じ日次処理で秋留台・舎人・久留米・浦安を取得し、8時30分発表の久留米は10時30分にも `npm run capture:track-x -- kurumea7` で確認する。専用プロファイルと実行ごとの投稿・画像は `~/.local/share/itsrun/track-x/` にだけ保存する。表示された投稿は一部で、最新順とは限らない。投稿なし・画像欠落・取得失敗から利用可否を推測しない。

久留米の当日表は日付と投稿を一対一で保持し、本場の確認済みの個人利用枠だけを当日分へ反映する。2026年12月20日（日）の8時30分表では本場は9〜17時。17時以降の「個人利用」は補助競技場の行で、本場の枠には含めない。

`scripts/availability/capture-track-x.mjs` の今回のsnapshotと原画像を照合し、投稿別のURL・日時・ハッシュを `reviewed-x-posts.json`、明示された日付・時間・制限を `reviewed-x.ts` に記録し、テストとともにPRで更新する。クラウドの `range.ts` は公式サイトからアカウントへのリンクを再確認し、休場・当日の個別判定を保護して適用する。秋留台は月表、舎人は週表、久留米は本場当日、浦安は変更告知を照合する。 浦安の2026年12月22日は、公式月表の空欄を12月21日21:03 JSTの公式X告知で確認し、9〜17時（陸上競技のみ・投てき不可・スパイクは全天候型の9mm以下）を当日限り採用する。公式月表の確定枠・休場を優先する。Mac停止中も公開済みの確認済み日程と通常のWeb収集は有効。新規投稿・訂正は反映されず、対象日を過ぎた投稿を延長しない。

### 巡回からの修正例

2026年12月19日の巡回で検出した[三郷の案内](https://www.misato-hall.com/module/3299.htm)と[令和9年1月の表](https://www.misato-hall.com/secure/4855/91-5.pdf)を照合。令和8年度の1〜3月は暦年の令和9年に当たる。月名を完全一致させ、会議室や11月の誤選択を防ぎ、ファイル名・曜日・1レーン使用禁止の案内を検査する。「休場日」は全時間帯にまたがる罫線を確認し、空欄に共用を補わない。1/4は18〜21時、1/5は9〜13時、1/8は13〜18時。PDFの回帰は必要な見出しと座標のみを再現する。

瑞穂北は[北陸上競技場の12月13日版](https://mizuho-loop.jp/wp-content/uploads/2026/11/北陸個人走行可能日カレンダー12月261213.pdf)と掲載元を確認。12/28は午前9:30〜12:30が個人走行可、午後は専用。12/23の分割枠と12/29以降の休場は維持。保存済みの12月5日版は改訂前資料を誤採用しないための回帰用とする。

[万博記念競技場](https://www.expo70-park.jp/sports/facility/arena/)は長期未判定の警告から、2026年12月〜2027年3月のトラック・芝生改修休業を確認しました。この期間だけ公式記事と掲載期間・ハッシュを照合し、変更・取得不能なら未確認を返します。受付と他の東地区施設は対象外。4月以降は通常のPDF判定へ戻り、営業再開は推定しません。

柳島スポーツ公園総合競技場は、2027年1月の公式月間表（12月14日現在）の掲載画像と公式陸上利用案内を照合し、明示された個人利用枠14日と休館4日だけを扱う。投てき不可、1/8・15・22はランニングスクールと共用。専用の月次個人利用告知が掲載された場合はそちらを優先し、月間表の団体利用や空欄から個人利用を推測しない。

2026年12月20日夕方に次の公式資料を確認しました。博多の森は[12月・1月の原本](https://www.midorimachi.jp/higashihirao/images/park/261220150135560.pdf)の補助競技場欄を照合。12月の判定は同じで、1月1〜3日は休業、16・24日は一般利用不可。大会終了後の枠は終了予定時刻を下限とし、31日の大会予備枠は要確認にします。夢の島は[2週間予定表](https://www.di-ksp.jp/facility/yumenoshima_k/schedule)の全時間帯を占める「年末年始休場日」を休場として扱い、表にある12月29日〜1月3日の6日だけを判定します。スポーレ春日井は[個人利用案内](https://www.spofure-kasugai.or.jp/sports/asamiya/asamiyakojinnriyou/)に加わった12月23日の9〜15時を、当日受付・種目制限付きで反映します。

三ツ沢の[2027年1月案内](https://www.hama-midorinokyokai.or.jp/park/mitsuzawa/details/post-1242.php)は1月5日・17日の日中と27日の夜間を本場トラックの個人利用と明示します。WEB申込のメンテナンス中は当日受付、19時以降は中学生以下に保護者等の同伴が必要です。補助競技場の投てき日程は本場の利用枠に含めません。12月23日の園路告知は観戦グッズの規制で、同日の本場枠は維持します。

等々力の[主競技場1月表](https://kawasaki-todoroki-park.co.jp/site/wp-content/uploads/2539d315a0fd6250ca532fc9e9416af8.pdf)は、更新日と全31行の曜日、午前・午後の記号を照合しました。1月8日・15日・29日はトラックの個人枠を維持し、15時30分ごろから室内走路の一部をかけっこ教室が使用する条件を表示します。12月は既存の月表を使用します。

綾瀬の案内では、同じ記事の通常URLがHTTP 200の「404 - Not Found」を返しても、[当日の日付を付けた公式URL](https://shisetsu.mizuno.jp/m-7507-0001/news/page/18723?availability=20261220)で12月20日更新版を確認できました。この応答に限って同じ記事を当日の日付付きで再取得し、従来どおり日付・曜日・7日分の記号を検証します。12月27日の11〜17時は不可、7〜11時と17〜21時は開放。掲載外は要確認です。

荻野は[公式の競技場予定表](https://ogino-park.jp/?p=1007)の12月20日版を園内行事表と照合しました。12月29日〜1月3日の6日は9時から日没まで走路のみ、備品貸出なし。隣接する12月28日・1月4日の休場と通常枠の判定は別に扱います。公式PDFと同じホストの掲載URLを巡回し、差し替えリンクも検出します。

### 2026年12月25日の公式資料

久留米は公式Xの投稿日時を日本時間に換算し、確認した当日の本場9〜17時だけを採用する。世田谷は当日案内の掲載外利用不可の明記に従う。練馬は12月25日版の12月29日〜1月3日を休園とし、曜日の合わない1月4日は未確認。瑞穂北は1月表のピンクの枠、金岡は陸上の共用枠だけを掲載し、1月23日の対象者限定枠は一般開放に含めない。原本と掲載ページは `scripts/availability/fixtures/official-20261225/` に保存した（金岡・瑞穂北）。

広島広域公園補助競技場は1月行事表も同時に届く場合、12月の個人利用表と各原本を照合する。12月25日は17〜21時。1月は行事表の休場日だけを採用し、空欄は未確認とする。
