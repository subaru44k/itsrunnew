# ItsRun サイト構造

ItsRunは、陸上トラック・ランニングコースの検索、個人利用予定、マラソンのペース表、選手の記録集を提供する静的なVue 3アプリです。WebアプリとCDKは `itsrunnew/` にあり、npm・テスト・CDKコマンドはそこで実行します。セットアップとコマンドは [アプリREADME](../itsrunnew/README.md) を参照してください。

## ブラウザと公開URL

[main.ts](../itsrunnew/src/main.ts) がVue Router・Pinia・Vue I18n・Vuetifyを登録し、[App.vue](../itsrunnew/src/App.vue) が共通ナビゲーションとレイアウトを提供します。公開ルートは [router.ts](../itsrunnew/src/router.ts)、固定ページのメタデータは [page-metadata.json](../itsrunnew/src/data/page-metadata.json) にあります。

日英のホームは `/` と `/en/` です。旧 `/tracks` と `/en/tracks` は query・hash を維持して各言語のホームへリダイレクトし、`/manage` は `/` へ転送します。トラックとコースはそれぞれ `/tracks/:trackId` と `/courses/:courseId` に詳細ページを持ちます。ビルドは固定ページと詳細ページの静的HTMLを生成します。トラックの見出し・検索向けメタデータは静的HTMLとブラウザで[共通の文言](../itsrunnew/src/model/track-search-copy.ts)を使います。施設データの時間・料金欄に一般開放の記載がある個人利用施設には「一般開放」も表示します。ルートを変えるときは、日英のリンク、メタデータ、静的HTML、Productionのリダイレクト・404も確認します。[静的HTML生成](../itsrunnew/scripts/generate-track-route-shells.mjs)

トップは地点の指定前に、新宿周辺の地図の表示例と都道府県別の施設一覧を出します。検索日と施設種別は、地図と一覧の両方に反映します。現在地か地図上の地点を選ぶと、一覧を距離順に切り替えます。トラック詳細は選択日の利用判断と明日からの4日分を先に表示します。全施設で公開範囲の明日以降を連続表示し、利用可否が不明な日は「要確認」として選択できます。選択日のカード・次に使える日・予定一覧には確認済みの利用時間を全枠表示し、条件が同じ連続枠だけをまとめます。選択日が今日なら終了した枠を区別し、次回候補から除きます。織田フィールドは日英のロケールから固有の見出し・検索向け文言・通常の一般開放曜日と無料案内を静的HTMLと画面に表示します。曜日から日別の可否は推定しません。残りの日程、日付指定、近隣候補、現地レポート、施設情報は同じ詳細ページから確認できます。ランニングコース詳細は周回距離と利用状況を先に表示します。この画面スタイルは日英トップと施設詳細の本文に適用します。日英すべてのページで共通ヘッダーを使い、幅が狭いときはナビゲーションをメニューボタンにまとめます。ヘッダーのロゴにはfaviconから書き出した[PNG](../itsrunnew/src/assets/site-mark.png)を使います。[デザイン方針](DESIGN_POLICY.md)

日程・日付入力で選択すると、[TrackDetail](../itsrunnew/src/views/TrackDetail.vue) の上部カードへスクロールしてフォーカスします。利用可否・時間・条件はここに集約し、[AvailabilityEvidence](../itsrunnew/src/components/AvailabilityEvidence.vue) が選択日の情報源の種類と、1回の操作で開ける根拠・原本リンク・取得日時を表示します。Instagramは補足と明示し、投稿日と公式情報の取得日時を区別します。要確認時は確認先と理由を示し、補足は表示しません。

利用根拠・要確認理由の展開と詳細内の公式・Instagramリンクのクリックは、既存の解析許可に従って別々に計測します。[GA4イベントと集計方法](ANALYTICS.md)

## データの流れ

- **施設情報**は [tracks.json](../itsrunnew/src/data/tracks.json) と [running-courses.json](../itsrunnew/src/data/running-courses.json) が正本です。公開施設数は配備revisionを特定してから、そのrevisionのデータで集計します。収集根拠と採否は [施設データ](TRACK_DATA.md) と [施設追加・再確認の手順](TRACK_EXPANSION_PLAYBOOK.md) を参照してください。
- **公式の個人利用予定**は [collector](../itsrunnew/scripts/availability/) がブラウザの外で収集します。1回の収集から日別・施設別JSONを作り、照合後に世代ファイルを先に公開し、最後にmanifestを切り替えます。検索は日別、施設詳細の予定一覧は施設別を使います。失敗・期限切れ・未確認は `unknown` です。コースの利用可否は [専用collector](../itsrunnew/scripts/course-availability/) の週次snapshotです。[予定データの仕様と手順](AVAILABILITY.md)
- **匿名の現地レポート**は独立したAPI Gateway・Lambda・DynamoDBを使います。FieldReports.vueは日本時間の今日を含む7日分を1回のGETで取得し、今日を先頭に新着5件まで表示します。利用結果を記号・色・文字のバッジで区別し、訪問時間帯（任意）と日本時間の投稿日時を分けます。TrackDetail.vueから確認済みの当日枠を渡し、時刻不明時は午前・午後・夜間を選べます。公式の判定を上書きしません。運営用のscripts/audit-field-reports.mjsは公開コメントを抽出し、scripts/moderate-field-report.mjsは非表示・復元・本文のみの削除を扱います。[APIと運用手順](FIELD_REPORTS.md)

## 作業別の参照先

| 作業 | 主な参照先 |
|---|---|
| 検索、地図、施設詳細、日付・予定表示 | [views](../itsrunnew/src/views/)、[components](../itsrunnew/src/components/)、[model](../itsrunnew/src/model/)、[予定データ](AVAILABILITY.md) |
| 日英URL、ページの外観、共通ナビゲーション | [router.ts](../itsrunnew/src/router.ts)、[locales](../itsrunnew/src/locales/)、[styles.css](../itsrunnew/src/styles.css)、[公開時の確認](PUBLIC_LAUNCH.md) |
| ペース表・選手の記録集 | [views](../itsrunnew/src/views/)、[ペース計算](../itsrunnew/src/model/marathon.ts)、[記録データ](../itsrunnew/src/data/)、[記録集の調査資料](../research/athlete-archives/) |
| 公式資料の照合、collectorの回帰 | [原本・照合記録](../itsrunnew/scripts/availability/fixtures/)、[調査資料](../research/availability/)、[過去の照合・検証履歴](archive/availability-review-through-2026-12-11.md) |
| プライバシー、GA4、広告 | [解析と広告の運用](ANALYTICS.md)、[ブラウザ側サービス](../itsrunnew/src/services/) |
| テスト選択とCI | [検証ポリシー](VALIDATION_POLICY.md)、[CI定義](../.github/workflows/node-validation.yml) |
| 配備、ロールバック、DNS | [Preview](PREVIEW_DEPLOYMENT.md)、[Production](PRODUCTION_DEPLOYMENT.md)、[本番ドメイン](PRODUCTION_DOMAIN.md)、[CDK](../itsrunnew/infra/) |
| 日次公開、定時起動、障害調査 | [定時起動](AVAILABILITY_SCHEDULER.md)、[公開データ監視](AVAILABILITY_MONITORING.md)、[日次検証](DAILY_VERIFICATION.md)、[移行の記録・費用条件](DEPLOYMENT_MODERNIZATION.md) |

PreviewとProductionは独立したS3 + CloudFrontで、Previewのcontent配備は必要時のみです。Productionは保護された `master` の検証済みアプリ成果物と、日次のデータ収集・公開を別経路で扱います。data jobは書き込み前に前回の公開日程と比較し、[急減時の公開判断とメール通知](AVAILABILITY_MONITORING.md#各データ公開時の急減通知)を行います。定時監視は公開された世代を検証します。変更の検証範囲と配備要否は [検証ポリシー](VALIDATION_POLICY.md) と各配備手順を参照してください。

練馬の2026-12-15更新表は原本と凡例で12/15〜21の全21枠を照合しました。12/16は9〜15時に半面、12/17は12〜15時に緑レーン限定、12/18は朝と午後に陸上トラック優先、12/19・20は終日貸切、12/21は昼に緑レーン限定、午後に半面です。確認済み原本hashだけを採用し、掲載外・未知資料は要確認とします。原本・根拠は `nerima-20261215-provenance.md`、全枠・掲載範囲・資料変更の回帰は `nerima-20261215.test.ts` に保存します。

広島広域公園補助競技場の告知がトップの特集枠にだけ残り、掲載日が取得できないときは、公式新着一覧から同じ告知URLの年付き掲載日を確認します。確認済み12月予定表・利用条件・年付きPDFの照合は維持します。12月16日取得のトップと一覧の原本を使い、特集枠だけの状態でも12月全31日を判定し、1月を要確認とする回帰を `hiroshima-20261201.test.ts` で検証します。

平塚の2026-12-18更新表は日別行を「改修工事」の3枠だけの要約表に置き換えました。`hiratsuka-table.ts` v6は既存の施設・凡例・利用方針を検証し、確認済み要約表と明示告知がそろう場合だけ12/14〜2027/2/19の68日を利用不可とします。「2月中旬」の表記や次回更新予定から再開を推定せず、期間外や未確認の変更はunknownを維持します。原本・根拠は `hiratsuka-20261218-provenance.md`、全日と変更guardは `hiratsuka-20261218.test.ts` に保持します。

練馬の12月18日更新表は12/18〜24の7日21枠を原本と凡例で確認しました。19・20日は全枠団体利用、21〜24日の昼は緑レーンでジョギング・ウォーキングのみ。22日は朝と午後、23日は朝に半面を開放します。原本・確認根拠は `nerima-20261218-provenance.md`、全枠・期間境界・資料変更の回帰は `nerima-20261218.test.ts` に保持します。

織田フィールドは[公式の競技場欄と臨時告知](../itsrunnew/scripts/availability/yoyogi-official.ts)を確認し、定期開放・休場と[Instagram補足](../itsrunnew/scripts/availability/reviewed-yoyogi-calendar.ts)を分けて判定します。終了済みの検査案内は12月19日以降、施設案内と再開告知から別々に削除されても判定できます。[照合手順](AVAILABILITY.md#織田フィールドの公式案内と補足)・[原本](../itsrunnew/scripts/availability/fixtures/yoyogi-20261219-provenance.md)・[回帰テスト](../itsrunnew/scripts/availability/yoyogi-instagram.test.ts)

岡崎市龍北の[専用利用取消告知](https://www.ryuhoku-sf.jp/news/detail.php?no=597)を12月26・27日のみ冬季表に優先し、9〜21時の個人利用を掲載します。告知の変更時は未確認とします。

越谷しらこばと運動公園の[12月26日改訂表](https://kouen-kyougijyou.kosi-kanri.com/event/202609309050)では競技場の12月29〜31日を年末休場と確認。27日の空欄や28日午後の年末整備から終日の可否は判定しません。

[公式日程の追加照合](../itsrunnew/scripts/availability/reviewed-winter.ts)はrange収集時に新規23施設と既存3施設を扱います。[取得先と原本hash](../itsrunnew/scripts/availability/official-sources.json)を使い、同じ収集から日別・施設別を作ります。[照合範囲と更新方法](AVAILABILITY.md#公式日程の追加照合)
検索で施設を選んだときも詳細と同じ条件で隣接枠をまとめます。追加照合した日程では時間ごとの制限を併記し、確認済みなら予定表ボタンから当該原本を開きます。

世田谷総合運動場は[12月23日の開放案内](https://www.se-sports.or.jp/news/23962/)で列挙された室場以外は個人利用不可のため、陸上競技場を当日のみ利用不可とする。吹田は[12月22日の追加告知](https://playground.suita-shisetsu.com/information/post-304/)と12月表の両方を照合し、27日13〜15時と28日15〜17時を追加する。月表の共通配列を変更せず日別に合成し、25日・29〜31日の利用不可と28日20〜21時も維持し、1レーン走行不可を表示する。

小野はスポーツ教室リンクの第2期から第3期への変更のみ正規化し、12月31日〜1月1日の休場を照合します。平塚は12月23日版の「【お知らせ】」と「から」表記の工事表を対で照合し、12月14日〜2月19日の休場を維持します。

12月23日取得の[原本](../itsrunnew/scripts/availability/fixtures/official-20261223)で相模原ギオンの12・1月表を更新。12月30日は年末のため本場19時まで、1月6日は本場21時まで、フィールドは午前投てき専用で12:30〜19:00（日没後の制限あり）。等々力1月表は高校サッカー表記変更後も個人枠・教室条件は同じ。舞鶴公園の平和台は12月26日の取消線から開放を推測せず、12月29日〜1月3日の閉鎖だけを採用します。

12月22日の原本確認では、奥戸の12月21日更新表を1月3日まで、相模原ギオンの12月22日版を本場・フィールド別に、龍北の本場個人利用表を1月5日まで反映します。練馬の12月22日版は12月28日までの3枠を公式凡例と照合します。久留米は当日の公式Xの休館告知と本場の公式案内が一致した12月22日を利用不可とします。川越の年末年始休場（12月28日〜1月5日）は公式告知を照合し、同じ本文の画像読み込み優先度の差を除いて比較します。

[更新候補探索](../itsrunnew/scripts/availability/discover-official-schedules.ts)と[服部緑地の公開投稿取得](../itsrunnew/scripts/availability/capture-hattori-instagram.mjs)はローカル確認専用です。[服部緑地の週別補足](AVAILABILITY.md#服部緑地の週別補足)は公式案内と確認済みの週だけを照合し、検索・詳細で団体利用による不可と開放を区別します。 年末年始は公式休業告知を別に照合し、当該日には告知を出典として表示します。

## 公式Xによる個人利用情報の補足

MacのChromeで `itsrunnew/` から `npm run capture:track-x` を実行する。朝7時に織田Instagramと同じ日次処理で秋留台・舎人・久留米・浦安を取得し、8時30分発表の久留米は10時30分にも `npm run capture:track-x -- kurumea7` で確認する。専用プロファイルと実行ごとの投稿・画像は `~/.local/share/itsrun/track-x/` にだけ保存する。表示された投稿は一部で、最新順とは限らない。投稿なし・画像欠落・取得失敗から利用可否を推測しない。

富士森の月別表では全枠空欄の行から早朝開放を推定せず、×は利用不可、正月イベントの☆は一般利用未確認とする。1月分の12月更新日は前年に帰属する。

12月24日版の広島総合グランド1月個人利用表は本場・補助を別々に照合し、冬季7〜18時の範囲で補助14日の15時以降は投てき専用のため走行対象外とする。柏の葉は1月6・18・20日の共同利用と休場日を反映し、条件付き予備日は未判定とする。

久留米の当日表は日付と投稿を一対一で保持し、本場の確認済みの個人利用枠だけを当日分へ反映する。2026年12月20日（日）・23日（水）・24日（木）の8時30分表では本場は9〜17時。17時以降の「個人利用」は補助競技場の行で、本場の枠には含めない。8時30分の告知文がない場合は、陸上競技場の案内表で本場の冬季営業時間、当日空き利用、個人予約不可、公式Xリンクを照合する。

`scripts/availability/capture-track-x.mjs` の今回のsnapshotと原画像を照合し、投稿別のURL・日時・ハッシュを `reviewed-x-posts.json`、明示された日付・時間・制限を `reviewed-x.ts` に記録し、テストとともにPRで更新する。クラウドの `range.ts` は公式サイトからアカウントへのリンクを再確認し、休場・当日の個別判定を保護して適用する。秋留台は月表、舎人は週表、久留米は本場当日、浦安は変更告知を照合する。舎人は週表ごとに対象期間と出典を分け、12月25日発表の12月27・28日は18〜21時のみ。12月29日〜1月3日は年末年始休場を優先する。浦安の2026年12月22日は、公式月表の空欄を12月21日21:03 JSTの公式X告知で確認し、9〜17時（陸上競技のみ・投てき不可・スパイクは全天候型の9mm以下）を当日限り採用する。浦安の12月24日は12月23日21:26 JSTの公式X告知に基づき、13〜17時（陸上競技のみ・砲丸投を除く投てき不可・スパイクは全天候型の9mm以下）を採用する。12月25日は12月24日21:22 JSTの公式X告知に基づき、同じ条件で13〜17時と19〜21時の2枠を採用する。公式月表の確定枠・休場を優先する。Mac停止中も公開済みの確認済み日程と通常のWeb収集は有効。新規投稿・訂正は反映されず、対象日を過ぎた投稿を延長しない。

## 公式資料の巡回と解析

[定期巡回](../itsrunnew/scripts/availability/watch-official.ts)は[公式一覧](../itsrunnew/scripts/availability/schedule-indexes.ts)と各収集設定を参照し、[本文・リンク・資料変更と期限](../itsrunnew/scripts/availability/source-watch.ts)をMac上で調べる。公式Xと服部緑地Instagramは[画像の文字認識](../itsrunnew/scripts/availability/vision-ocr.py)と[照合候補](../itsrunnew/scripts/availability/social-review.mjs)をローカル作成する。候補を直接公開せず、修正は保護masterを経由する。クラウドでは公開済みデータの長期未判定をhealth.tsで検出する。[手順と通知](AVAILABILITY_MONITORING.md#資料の更新と自動復旧)と[Macの準備](../itsrunnew/README.md#公式資料の定期巡回)を参照。

### 月替わりと差し替えの回帰

三郷は[PDF収集](../itsrunnew/scripts/availability/pdf.ts)で年度・暦年・月名・曜日と共用利用時の制限を照合し、一般の休場日も全時間帯の罫線で確認する。検索と詳細で共用枠に1レーン使用禁止を表示する。瑞穂北は巡回で検出した12月13日版の登録URLとハッシュに一致する場合だけ、12月28日の午前枠を採用する。[照合記録](AVAILABILITY.md#巡回からの修正例)を参照。

万博記念競技場は2026年12月〜2027年3月のみ[収集処理](../itsrunnew/scripts/availability/collectors.ts)が公式の改修休業のHTMLを毎回照合します。期間外は既存のPDF収集を維持します。[期間境界と告知変更の検証](../itsrunnew/scripts/availability/expo70-closure.test.ts)を参照してください。

柳島スポーツ公園総合競技場は、2027年1月の公式月間表（12月14日現在）の掲載画像と公式陸上利用案内を照合し、明示された個人利用枠14日と休館4日だけを扱う。投てき不可、1/8・15・22はランニングスクールと共用。専用の月次個人利用告知が掲載された場合はそちらを優先し、月間表の団体利用や空欄から個人利用を推測しない。

博多の森補助は確認済みの12月・1月PDFをページ別に照合します。夢の島の予定表にある全時間帯の年末年始休場、スポーレ春日井の12月23日追加枠の扱いは [公開availabilityの公式資料照合](AVAILABILITY.md)を参照してください。
三ツ沢の1月案内は公式一覧のリンクと本文を照合し、共通スタイルの更新日時は判定に含めません。綾瀬は公式記事の通常URLが404を返した場合に限り、同じ記事を当日の日付付きURLで再取得します。
荻野の年末年始特別開場は、公式掲載の競技場PDFを確認し、確認済みの版と明示された6日に限って日没までの走路利用を扱います。

美浜町は12月22〜27日を公式週報、28〜31日を年末年始の休業案内、2027年1月を月間表で判定します。資料ごとに照合し、週報のやり投優先と時間の空きを保持します。[等々力・維新補助・岡崎龍北を含む4施設の照合記録](../itsrunnew/scripts/availability/fixtures/official-20261222/README.md)を参照してください。

浦安の2027年1月は公式の個人使用表を掲載元と原本ハッシュで照合する。○の時間だけを登録し、13・27日の車いす優先は17時まで。休場と全時間帯×の日は利用不可、前日の予約状況で変わる空欄は当日の公式発表があるまで未確認とする。
服部緑地は12月24日のInstagram追加告知により12月27日13〜17時のみ個人利用へ変更し、他の日は元の週表を維持する。12月24日の年末年始告知と12月26日確認の改訂版（カフェの1月4日営業時間を追記）は、それぞれ本文と一覧画像のスポーツ施設欄で12月29日〜1月3日の休業を照合済み。確認した2版のmain要素のハッシュのみ受理し、取得版を出典に記録する。週次の個人利用案内とは別に原本を検証する。

世田谷総合運動場の年末年始休館は2026年12月29日〜2027年1月3日の有限期間のみ公式画像から確認する。駒沢は公式記事の最新リンク先PDFを照合し、1月3日は9〜17時、1月4日は改訂版で整備のため個人利用不可。原本変更・リンク消失時は当該補足を採用せず、確認済みの個別予定を維持する。[照合記録](../itsrunnew/scripts/availability/fixtures/official-20261225/README.md)。

えどりくフィールドは2026年12月28日〜2027年1月4日の公式年末年始休館告知、柳島総合競技場は2026年12月30日〜31日の公式休場告知を日別収集に補足する。柳島の1月1〜3日は既存の月間表で確認済み。両告知の本文を照合し、変更・取得失敗時は通常の週表・月次告知を維持する。再開日からの個人利用は推測しない。[照合記録](../itsrunnew/scripts/availability/fixtures/official-20261227/README.md)。

### 2026年12月25日の公式資料

12月25日の公式表改訂で、とどろきは1月8日をリーグワン前日準備、瑞穂北は12月25日13〜21時・27日9時半〜21時、春日井は1〜2月の掲載日だけを採用した。上尾は個人利用日表にレーン改修による一部使用不可の明記があれば検索・詳細の利用枠に表示する。原本は `scripts/availability/fixtures/official-20261225/` に保存。

久留米は公式Xの投稿日時を日本時間に換算し、確認した当日の本場9〜17時だけを採用する。世田谷は当日案内の掲載外利用不可の明記に従う。2026年12月26日は[総合運動場の当日案内](https://www.se-sports.or.jp/news/24022/)に陸上競技場がなく、同日のみ個人利用不可。練馬は12月25日版の12月29日〜1月3日を休園とし、曜日の合わない1月4日は未確認。瑞穂北は1月表のピンクの枠、金岡は陸上の共用枠だけを掲載し、1月23日の対象者限定枠は一般開放に含めない。原本と掲載ページは `scripts/availability/fixtures/official-20261225/` に保存した（金岡・瑞穂北）。

広島広域公園補助競技場は1月行事表も同時に届く場合、12月の個人利用表と各原本を照合する。12月25日は17〜21時。1月は行事表だけなら休場日のみ採用し、空欄は未確認とする。12月23日掲載の1月個人利用カレンダー・利用条件・告知・行事表が確認済み原本と一致した場合は明示枠を採用し、1月20・27日の13〜17時は含めない。

小田原の城山陸上競技場では年間休館日（12月28日〜1月3日）の照合時に専用利用表の見出しの対象月・更新日のみ正規化する。専用利用表の空欄から開放を推定しない。

### 織田の承認済み変更枠

[1月の承認記録](../itsrunnew/scripts/availability/oda-approved.json)は保護された master で管理する。[既存のInstagram補足](../itsrunnew/scripts/availability/reviewed-yoyogi-calendar.ts)が担当しない月は[承認照合](../itsrunnew/scripts/availability/oda-reservations.ts)に進み、公式情報と承認済みの時間帯を照合する。[時間帯の判定](../itsrunnew/scripts/availability/oda-policy.mjs)では休場・整備・条件付き利用を保護し、定期開放より承認された一般開放・利用不可・要確認を優先する。reviewOverrides に承認内容を残し、通常更新と差分更新で同じ判定を使う。織田の検索・詳細・日程一覧では承認の有無を問わず、[一般開放が確認できた開始・終了時刻](../itsrunnew/src/model/facility-schedule.ts)を表示する。reviewSlots は審査用に保持し、期限切れ時は外す。日別・競技場別とも同じ収集結果を使う。[承認PRと配信の手順](ODA_APPROVAL_RELEASE.md)に対象原本、オフライン検証と復旧方法を記載。[専用管理基盤](../itsrunnew/infra/oda/stack.mjs)は既存の審査画面から別のHTTP APIで開く。Cognitoの再認証後に確定した差分を専用DynamoDBに登録し、Lambdaが保護PRの作成と配信確認を行う。

公開要求は保存直後にワーカーを非同期起動し、3分間隔の起動も復旧用に残す。承認JSONだけの更新は専用検証後、[織田の再生成](../itsrunnew/scripts/availability/oda-refresh.mts)が直前コミットの公開世代を検証し、織田の対象月を公式情報から再計算する。生成時刻を維持し、日別・施設別をまとめて再生成する。再利用できないときや日次更新では全件収集する。

織田の差分配信では、GitHub Actionsの一時設定で世代別ファイルの転送を並列化する。転送順は世代別、互換ファイル、manifest のまま。データ配信後の全バイト照合は最大16件ずつ行う。

### 織田の非公開投稿試験

2027年1月以降の織田では [審査済みの予定](../itsrunnew/scripts/availability/oda-approval.mjs) を月・出典ごとに保持し、各枠の新しい情報を優先する。同時刻の矛盾は要確認。管理者専用のスマホ投稿で確認した写真には匿名の掲示板識別子を使い、画像・そのハッシュ・投稿者情報は公開しない。検索と施設詳細は掲示板と公式Instagramの出典を区別する。一般向けの投稿入口は設置しない。[配信ワーカー](../itsrunnew/infra/oda/worker.mjs) は日次更新後の09時10分にも承認枠と日別・施設別の公開結果を照合する。

### 織田フィールドの予定表写真

織田の施設詳細だけで、予定表の下に [SchedulePhoto.vue](../itsrunnew/src/components/SchedulePhoto.vue) を表示する。日本語・英語で Web 投稿と X プロフィールへの案内を提供する。端末内で exifr を遅延ロードして撮影日のみを候補にする。任意の日付・入力方法と Canvas で再圧縮した JPEG を専用の API Gateway /photo に送る。公開サイトから審査データや原本は取得できない。非公開の受付・読取・審査処理と公開アプリの配信は独立している。承認前に日別・施設別 JSON は変化しない。X の DM は運営者が手動で取り込む。両方の案内で写真の利用目的と非公開の方針を共通表示する。読み取り方法や保存期間などは [Privacy.vue](../itsrunnew/src/views/Privacy.vue) 参照。

[フォーム検証](../itsrunnew/scripts/check-oda-photo.mjs) はローカルの本番ビルドで外部通信を遮断し、360px 幅で写真選択・撮影日・重複・DM 案内を確認する。

綾瀬市民スポーツセンターは12月26日版の週表に付記された休館期間（12月28日〜1月4日）と1月5日の終日利用を同版に限り採用する。
