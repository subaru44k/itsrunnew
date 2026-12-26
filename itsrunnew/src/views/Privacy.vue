<template>
  <v-container class="public-info-page">
    <article v-if="isEnglish">
      <p class="page-eyebrow">PRIVACY</p>
      <h1>Privacy policy</h1>
      <p>ItsRun is operated by the ItsRun operator. This policy explains how information is handled on this website.</p>

      <h2>Google Analytics</h2>
      <p>ItsRun uses Google Analytics 4 to measure and improve site usage. For connections identified as being from Japan, analytics starts by default. For other connections, or if the country cannot be identified, analytics starts after you choose to allow it. Amazon CloudFront uses your IP address to tell ItsRun whether the connection is from Japan for this purpose.</p>
      <p>Your browser sends Google LLC cookie and session identifiers, visited pages, referring source, browser and device information, and interactions such as date selection or opening a facility page. Google receives the IP address with the request and uses it to derive an approximate location. ItsRun excludes location coordinates, address input and report comments from analytics. This site uses GA4 for measurement, with Google Signals and use of GA4 data for personalized ads disabled on the site. AdSense manages its own advertising choices.</p>
      <p>Use “Analytics settings” in the footer to decline or change your choice at any time. ItsRun saves your choice in this browser. Declining analytics stops further GA4 measurement and removes this site's analytics cookies. You can also use <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener">Google’s Analytics opt-out add-on</a>. See <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google's privacy policy</a>.</p>

      <h2>Pace table settings</h2>
      <p>The pace table saves the last valid finish time or pace in this browser's localStorage. No account is needed. Use “Reset settings” on the pace table to remove the saved value. Shared links contain the selected time or pace; anyone with the link can view that plan. Images are generated in your browser.</p>

      <h2>On-site reports</h2>
      <p>Anonymous reports publish the facility, Japan date, use outcome, optional visit time, optional comment and submission time. Please do not include personal information. Reports are retained for up to one year to improve facility information; inappropriate reports may be hidden. Contact the operator below with the facility, date and submission time to request removal.</p>
      <p>To limit abuse, a random browser ID is stored in localStorage. The API receives your IP address but stores only daily keyed hashes of the IP and browser ID in short-lived rate-limit records (about two days, followed by database expiry processing). These identifiers are not attached to public reports. AWS processes API traffic. When analytics is enabled, form views, starts and successful submissions are measured without comments or anonymous identifiers.</p>

      <h2>Oda Field schedule photos</h2>
      <p>When available, the capture date is suggested on your device. Web uploads send a re-encoded photo without location metadata, the optional date and its source to AWS. Please include only the schedule, without faces or personal details.</p>
      <p>We also import photos sent via X DM. We use the OpenAI API and human review to update schedules. We do not publish photos or account names. We retain photos on our service for 31 days, check for duplicates using image digests and use transcription and review records to evaluate accuracy. X’s terms apply to messages on X.</p>

      <h2>Geolocation</h2>
      <p>Your browser asks permission before location access. Coordinates are used in the browser to calculate straight-line distances and move the map. A shared search URL may contain the selected location and is sent to ItsRun’s hosting service when opened.</p>

      <h2>Advertising</h2>
      <p>ItsRun uses Google AdSense on Nozomi Tanaka’s results archive for connections identified as being from Japan. Your browser may send Google LLC and its advertising partners cookie and device identifiers, IP address, browser and device information, page information, ad impressions and clicks. They use this data to select, deliver and measure personalized or non-personalized ads.</p>
      <p>If advertising is introduced in other regions, ItsRun will use Google’s consent management platform where required. You can manage personalized ads in <a href="https://myadcenter.google.com/" target="_blank" rel="noopener">My Ad Center</a>. See <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">how Google uses information from sites that use its services</a> and <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google's privacy policy</a>.</p>

      <h2>External services and links</h2>
      <p>The search map requests tiles from the OpenStreetMap Foundation, which receives your IP address, browser information and the tile area to provide the map. On pages with embedded Google Maps, Google LLC receives your IP address, browser information and the map requested to display it. Outside Japan or when the country is unknown, the embedded map loads only when you choose to show it. Links to facility sites and directions are subject to those sites’ policies.</p>

      <h2>Contact</h2>
      <p>For privacy questions or corrections, contact <a href="https://twitter.com/itsrun_page" target="_blank" rel="noopener">@itsrun_page on X</a>. No personal name is published.</p>
      <p class="updated">Last updated: 7 December 2026</p>
    </article>

    <article v-else>
      <p class="page-eyebrow">PRIVACY</p>
      <h1>プライバシーポリシー</h1>
      <p>いつラン運営者（以下「運営者」）は、いつランにおける情報の取扱いについて、以下のとおり定めます。</p>

      <h2>Google Analytics</h2>
      <p>いつランでは、利用状況の把握とサイト改善のためにGoogle Analytics 4を使います。日本からの接続と判定できた場合は初回から計測します。それ以外、または接続元の国を判定できない場合は、利用者が許可した後に計測します。この判定には、Amazon CloudFrontが接続元のIPアドレスから推定した国を使います。</p>
      <p>ブラウザからGoogle LLCへ、Cookieやセッションの識別子、閲覧ページ、参照元、端末・ブラウザ情報、日付選択や施設詳細の閲覧などの操作情報が送信されます。Googleは通信時のIPアドレスを受け取り、おおよその地域の推定に使います。現在地の座標、入力した住所、現地レポートのコメントは解析に送りません。サイト側のGA4ではGoogleシグナルと解析データの広告パーソナライズ利用を停止しており、AdSenseの広告設定は別に管理します。</p>
      <p>フッターの「アクセス解析の設定」からいつでも拒否・変更できます。選択はこのブラウザに保存します。拒否すると、その後のGA4計測を止め、このサイトの解析用Cookieを削除します。<a href="https://tools.google.com/dlpage/gaoptout?hl=ja" target="_blank" rel="noopener">Google Analyticsオプトアウトアドオン</a>も利用できます。Googleの取扱いは<a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Googleプライバシーポリシー</a>をご確認ください。</p>

      <h2>ペース表の設定</h2>
      <p>ペース表では、最後に入力した有効な目標タイムまたはペースを、このブラウザのlocalStorageに保存します。会員登録は不要で、ペース表の「設定をリセット」から保存値を削除できます。共有リンクには選択したタイムまたはペースが含まれ、リンクを知る人が同じ表を表示できます。画像はブラウザ内で生成します。</p>

      <h2>現地レポート</h2>
      <p>匿名の現地レポートでは、施設、対象日（日本時間）、利用結果、任意の訪問時間帯・コメント、投稿時刻を公開します。個人情報は記入しないでください。施設情報の改善のため最長1年間保存し、不適切な投稿は非表示にする場合があります。削除のご希望は、施設・対象日・投稿時刻を添えて下記窓口へご連絡ください。</p>
      <p>不正投稿の防止のため、このブラウザのlocalStorageにランダムな匿名IDを保存します。APIはIPアドレスを受信しますが、投稿制限用にはIPと匿名IDを日ごとの鍵付きハッシュに変換した値のみを約2日間（その後、データベースの期限切れ処理まで）保存し、公開レポートには付けません。API通信はAWSが処理します。アクセス解析が有効な場合、投稿フォームの表示・操作開始・投稿完了を計測しますが、コメントや匿名識別子は解析へ送りません。</p>

      <h2>織田フィールドの予定表写真</h2>
      <p>Web投稿では端末内で写真から撮影日を読み取れる場合に候補として表示します。送信時は写真を再圧縮し、位置情報などのメタデータを除いた画像と任意の撮影日、入力方法をAWSに送ります。予定表だけを写し、人物や連絡先が入らないようにしてください。</p>
      <p>XのDMで届いた写真も運営者が取り込みます。写真は予定の確認・更新のためOpenAI APIで読み取り、人が審査します。写真やアカウント名は公開しません。サイトでの写真の保管期間は31日です。重複防止のため画像の照合情報を使用し、読み取りと審査の記録は精度の評価に利用します。X上のメッセージにはXの規約が適用されます。</p>

      <h2>現在地情報</h2>
      <p>現在地は利用者がブラウザ上で許可した場合のみ取得します。緯度・経度はブラウザ内で直線距離の計算と地図移動に使います。検索の共有URLには選択地点の座標が含まれることがあり、開いたときにいつランの配信基盤へ送信されます。</p>

      <h2>広告</h2>
      <p>日本からの接続と判定できた場合に、田中希実選手の記録集でGoogle AdSenseを利用します。ブラウザからGoogle LLCおよび広告配信事業者へ、Cookieや端末の識別子、IPアドレス、ブラウザ・端末情報、閲覧ページ、広告の表示・クリックなどの情報が送信される場合があります。送信先はパーソナライズ広告または非パーソナライズ広告の選定、配信、効果測定に利用します。</p>
      <p>今後ほかの地域で広告を配信する場合、広告・Cookieの選択が必要な地域ではGoogleの同意管理プラットフォーム（CMP）を使います。<a href="https://myadcenter.google.com/" target="_blank" rel="noopener">マイ アド センター</a>でもパーソナライズ広告を管理できます。Googleによる情報の利用については、<a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener">Googleのサービスを使用するサイトやアプリから収集した情報の利用</a>および<a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Googleプライバシーポリシー</a>をご確認ください。</p>

      <h2>外部サービス・外部リンク</h2>
      <p>検索地図の表示のため、OpenStreetMap FoundationへIPアドレス、ブラウザ情報、表示範囲に対応するタイルのリクエストが送られます。Google Mapsの埋め込みがある施設ページでは、地図の表示のため、Google LLCへIPアドレス、ブラウザ情報、表示対象の地図が送られます。日本以外・地域が判定できない場合は、利用者が表示を選んだ後に読み込みます。施設公式サイトや経路検索を開く場合は、各サービスの方針が適用されます。</p>

      <h2>お問い合わせ</h2>
      <p>プライバシーに関するお問い合わせや掲載情報の訂正は、<a href="https://twitter.com/itsrun_page" target="_blank" rel="noopener">Xの@itsrun_page</a>へご連絡ください。個人名は公開していません。</p>
      <p class="updated">最終更新：2026年12月7日</p>
    </article>
  </v-container>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { locale } = useI18n();
const isEnglish = computed(() => locale.value === 'en');
</script>

<style scoped>
.public-info-page { max-width: 820px; padding-block: 36px 56px; }
.page-eyebrow { margin-bottom: 4px; color: #3f51b5; font-size: 12px; font-weight: 800; letter-spacing: .14em; }
h1 { margin: 0 0 14px; font-size: clamp(30px, 5vw, 42px); }
h2 { margin: 30px 0 8px; font-size: 21px; }
.updated { margin-top: 36px; color: #666; font-size: 13px; }
@media (max-width: 599px) { .public-info-page { padding: 24px 16px 40px; } }
</style>
