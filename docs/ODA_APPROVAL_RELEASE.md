# 織田フィールドの投稿・審査と本番配信

保護された master の承認記録を、日次と臨時の両方の配信元にする。

## 公開してよい内容

[対象の原本と枠](../itsrunnew/scripts/availability/oda-approval.mjs)は2027年1月以降の織田の公式投稿と管理者が承認した掲示板を扱う。原本で確認して承認した一般開放（A）、利用不可（P）、要確認（U）、変更なし（-）を受け付ける。形式が不正な原本、年末年始や第1・第3金曜日の整備枠への変更は受け付けない。既存の2026年12月は従来の手動記録が担当する。個人の写真・投稿、画像本体、本文、審査コメント、認証情報は公開リポジトリに含めない。

[承認記録](../itsrunnew/scripts/availability/oda-approved.json)の版と対象月を確認する。公式の取得と臨時告知の照合が成功した場合、[収集処理](../itsrunnew/scripts/availability/oda-reservations.ts)で時間帯ごとに承認内容を定期開放より優先する。公式休場、整備、部分的な重なり、利用条件のある枠を保護する。空欄から開放を推定しない。取消は版番号を増やし、対象の承認枠を取り除いたスナップショットを使う。対象月と版を固定し、旧版から承認内容を復活させない。告知の未照合で貸切や要確認を定期開放に戻さない。親の再利用は[確認期限](AVAILABILITY.md#freshnessとfailure)を延ばさず、期限切れなら通常収集に戻す。

## 手元で配信直前まで確認する

itsrunnew から次を実行する。入力ファイルは Git 管理外のローカル領域に置く。

```sh
node_modules/.bin/vitest run infra/oda/api.test.mjs scripts/availability/oda-release.test.mjs
node_modules/.bin/tsx scripts/availability/oda-rehearsal.mts .cache/snapshot .cache/approved.json .cache/facility.html .cache/notice.html
```

- snapshot は同一の公開世代の manifest.json、日別ファイル31個（YYYY-MM-DD.json）、そのコミットの tracks.json。実行時点で当日から31日、生成後6時間以内、1月分に既存の補足がない世代を使う。
- approved.json は検証用Gitのマージ済み原本を特定コミットから取得したもの。facility.html と notice.html は照合対象の公園施設案内と臨時告知。新規収集や外部への送信はない。
- [検証処理](../itsrunnew/scripts/availability/oda-rehearsal.mts)は同じ公開世代を再構成し、反映と取消について一時領域で全施設の配信ファイルを生成・照合する。配信完了イベントは模擬し、公開データの読み取りは一時領域に限定する。検証結果をアップロードしない。

## スマホでの反映と取消

1. Instagram審査画面で承認・訂正・取消し、「まとめて反映」で非公開の審査記録を確定する。この段階では一般公開されない。
2. 「本番反映・公開状況を確認」から専用画面を開く。同じ管理者のパスワードと認証アプリで再ログインする。認証から15分を過ぎたら再ログインする。
3. 追加と取消の差分を確認し「変更を本番に反映」を押して確定する。初回のみ運用者が既存承認版を照合し同じキューに登録した。未確定の情報や下書きは対象外。
4. GitHubの検証、マージ、配信を待つ。画面は処理中20秒間隔で更新する。閉じても処理は続く。失敗時はPR、配信、現在の承認内容を確認してから再試行する。

## 処理と復旧

- [API](../itsrunnew/infra/oda/api.mjs)は専用Cognitoクライアントの管理者だけに状態を返す。審査側のマージ済みデータとジョブの一致、期限、出典、審査版を確認し、専用DynamoDBに条件付きで登録する。ブラウザから予定そのものは受け取らない。審査側のテーブル、ユーザープール、通知設定は ItsRunJuneReviewPreviewStack に依存するため削除しない。
- [ワーカー](../itsrunnew/infra/oda/worker.mjs)は公開要求の保存直後に非同期で起動し、処理中は短時間だけ10秒間隔で進行を確認する。起動に失敗しても3分間隔で再開する。待機中は状態を読むだけ。既存スケジューラのGitHub Appから対象リポジトリのContentsとPull requestsに絞った短期トークンを発行する。[PR処理](../itsrunnew/scripts/availability/oda-proposal.mjs)は承認ファイル1件だけの変更と先頭コミットを照合し、必須のNode 24 validationを条件に自動マージを申請する。配信は既存のDeploy Productionに任せる。
- 公開中のmanifestのコミットとmasterを比較し、同一世代の織田の競技場別データ、公開期間内の対象月の日別データ、承認済みの変更枠を照合する。PR待ちは30分、配信待ちはマージ検知後45分が目安。25分経過した同じコミットはデータ更新を1回だけ再要求する。エラーを3回記録すると失敗に移り、次の起動でTelegram通知を試みる。正常時は通知しない。公開後の日次監視は既存の監視処理を使う。
- 復旧時はmasterの承認記録と公開世代を先に確認する。キューを消しても承認取消にはならない。新規処理を止める場合は下記の無効設定で再デプロイする。すでに提出したPRや配信は別途確認する。誤った承認は新しい版で取り消す。

## 管理基盤のデプロイ

東京リージョンの既存スタック、管理者MFA、AWS CLIを確認できる環境で itsrunnew から実行する。[CDK](../itsrunnew/infra/oda/stack.mjs) は既定で定期処理を停止する。新規構築時は手動でワーカーを起動し、認証・PR・配信照合後にのみ synth に `-c enableOdaWorker=yes` を追加して有効化する。再デプロイ時も有効状態を維持するには指定が必要。生成物はGit管理外に置く。

```sh
umask 077
node_modules/.bin/cdk synth ItsRunOdaPublicationStack -a 'node infra/oda/stack.mjs' -o .cache/oda-cdk
node_modules/.bin/cdk deploy ItsRunOdaPublicationStack -a .cache/oda-cdk
```

## 承認記録だけを変更する場合

同じ版は内容を変えずに正規のキー順に整える場合だけ許容する。変更・取消には新しい版が必要。既存の承認JSONだけの変更をPRとmaster双方で検査する。追加・削除・混在差分は従来の検証へ戻す。

公開データのコミットが親と一致し、生成後5時間57分未満で当日から31日分の全データを再検証できた場合に、対象月の織田を公式案内から計算し直す。旧承認枠は引き継がない。生成日時は維持し、公開前の6時間制約を再確認する。公式ページの変更、世代切替、期限切れ等は全件収集に戻す。日次、手動再取得、ロールバックの動作は従来どおり。公開後のバイト確認まで時間を測る。サイトへの反映と管理画面での検知には時間差がある。

## 掲示板の非公開審査
スマホの審査で原本と時刻を照合して承認した後に、検証版の差分を確認して本番へ送る。掲示板は匿名IDと版日時、月、承認した変更だけを公開用に変換する。日付ごとに有効な枠を統合し、日次更新の09時10分（日本時間）に公開範囲内を再照合する。不一致時は通知を受けて公式変更と配信世代を確認する。掲載の取消も同じ反映操作を行う。

## 予定表写真の受付

織田の[施設詳細](../itsrunnew/src/views/TrackDetail.vue)だけに[写真送信とXのDM案内](../itsrunnew/src/components/SchedulePhoto.vue)を表示する。撮影日は任意で、写真を端末内で再圧縮して専用APIに送る。DMは手動で取り込む。原画像・画像ハッシュ・投稿者情報を公開せず、承認前に日別・施設別JSONを更新しない。利用目的と保存期間は[プライバシーの説明](../itsrunnew/src/views/Privacy.vue)と揃える。

`itsrunnew/` で `npm run build` 後に `node_modules/.bin/vite preview --port 4189` を起動し、別端末で `node scripts/check-oda-photo.mjs` を実行する。通信をモックして画像選択・撮影日・重複・DM案内を確認し、実際の受付やAIを呼ばない。

承認ファイルの境界は `node --test scripts/availability/oda-boundary.node.mjs`、差分更新と再収集への切替は `node_modules/.bin/vitest run scripts/availability/oda-refresh.test.mjs` で確認する。
