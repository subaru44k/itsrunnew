# 織田フィールドのInstagram承認と配信の事前検証

2026年12月25日。公開元の 716ae22 から作成したローカルブランチで検証。稼働中のスマホ審査は引き続き非公開検証用。公開リポジトリへの書き込み、権限変更、配信は行っていない。

## 公開してよい内容

[対象の原本と枠](../itsrunnew/scripts/availability/oda-approval.mjs)は2027年1月の織田の公式投稿1件に限定。掲示板で貸切を目視確認した枠の P と、変更しない枠の - を受け付ける。誤読による開放を防ぐため、新しい原本、別の区分や未確認の枠を含む提案は停止する。既存の2026年12月は従来の手動記録が担当する。個人の写真・投稿、画像本体、本文、審査コメント、認証情報は公開リポジトリに含めない。

[承認記録](../itsrunnew/scripts/availability/oda-approved.json)の初期値は空。公式の取得と臨時告知の照合が成功した場合、[収集処理](../itsrunnew/scripts/availability/oda-reservations.ts)で公式判定と重ならない承認済みの貸切枠だけを補う。部分的に時刻が重なる場合も公式優先。空欄は要確認のままにする。取消は版番号を増やし、対象の承認枠を取り除いたスナップショットを使う。公式収集から毎回生成し直すので、前回の配信JSONに継ぎ足さない。

## 手元で配信直前まで確認する

itsrunnew から次を実行する。入力ファイルは Git 管理外のローカル領域に置く。

```sh
node_modules/.bin/vitest run scripts/availability/oda-release.test.mjs
node_modules/.bin/tsx scripts/availability/oda-rehearsal.mts .cache/snapshot .cache/approved.json .cache/facility.html .cache/notice.html
```

- snapshot は同一の公開世代の manifest.json、日別ファイル31個（YYYY-MM-DD.json）、そのコミットの tracks.json。実行時点で当日から31日、生成後6時間以内、1月分に既存の補足がない世代を使う。
- approved.json は検証用Gitのマージ済み原本を特定コミットから取得したもの。facility.html と notice.html は照合対象の公園施設案内と臨時告知。新規収集や外部への送信はない。
- [検証処理](../itsrunnew/scripts/availability/oda-rehearsal.mts)は同じ公開世代を再構成し、反映と取消について一時領域で全施設の配信ファイルを生成・照合する。配信完了イベントは模擬し、公開データの読み取りは一時領域に限定する。検証結果をアップロードしない。

## 本番接続前に必要なこと

1. 空の承認ファイルと表示・収集処理を先に通常の保護PRで配備し、検索・詳細の対応版が公開されたことを確認する。本番の master は管理者を含め最新ブランチの Node 24 validation が必須。ブランチ保護の緩和は不要。
2. 管理者の確定した判断だけを受け取るサーバー側の呼び出し元を接続する。検証用の鍵は使わない。対象リポジトリの Contents と Pull requests に書ける専用 GitHub App の短期トークンを使い、承認処理に配信権限を持たせない。認証と審査の版を検証し、同時実行を直列化する。検証用の判断を自動で本番へ流さない。
3. [PR処理](../itsrunnew/scripts/availability/oda-proposal.mjs)の submit に信頼できる承認スナップショットと比較元の master SHA を渡す。差分は承認ファイルのみ。通信失敗時は同じブランチで最大3回試し、別の版が先行したら元の判断と比較し直す。checking は必須チェック待ち。既存のPRとコミット、対象ファイル、内容、先頭SHAを照合して自動マージを依頼する。実際のマージ後は master を読み戻す。
4. マージ後は既存の Node validation と Deploy Production がデータのみを生成・配信する。承認ファイルのみの変更でも全体の必須検証を省略しない。日次も同じファイルを参照する。
5. 配信処理で生成した織田の期待データと該当実行を信頼できる経路で関連付け、checkDelivery に渡す。検証済みの実行情報・最新SHA・公開世代・競技場別データ・1月の日別データを照合する。失敗した同一版の再試行は1回まで。再試行回数の永続化と重複排除、配信権限を分離した再実行処理、Telegramの失敗通知、スマホの状態表示への接続は未実施。正常時の通知は不要。承認取消時にも同じ検証を行う。

本番の GitHub App、PR、自動マージ、実際の配信・失敗通知には未接続。実運用の反映時間は未計測。
