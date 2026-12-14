# ItsRun repository instructions

## Start here

Use the [site overview and task index](docs/SITE_STRUCTURE.md) to locate the code and read the sections and linked guides relevant to the task. Run app, test, and CDK commands from `itsrunnew/`.

## 利用者向けの編集・表示方針

- いつランでは、利用者が要点を一目でつかみ、次の行動を選べることを優先します。網羅的な説明で誤解を先回りして防ぐことより、最初の画面で答えが伝わることを重視します。
- 施設ページは、選択日の個人利用の可否・分かっている時間帯・受付締切など判断を変える条件を先に表示します。未確認は「要確認」と短い理由で伝え、公式予定・電話・近くの候補など、その状況で役立つ導線を近くに置きます。利用可・一部利用可・利用不可・要確認の区別は保ちます。
- 同じ意味の案内は一度にまとめ、出典・確認日・細かな条件は必要なときに開ける詳細へ置きます。収集や解析の仕組みは開発・運用文書に置きます。位置情報の許可など、操作前に必要な案内は該当する操作のそばに短く表示します。
- 日本語・英語とも、スマートフォンの最初の画面で「答え・重要条件・次の操作」が読み取れるかを確認します。
- 画面を設計・変更するときは、[いつランのデザイン方針](docs/DESIGN_POLICY.md)を参照します。

### 施設ページの表示優先順位

1. **個人利用できるかをすぐに判断できること。** 今日または選択日の利用可否、全利用枠、判断を変える重要条件を最初に示します。日付を変えても同じ場所で確認できるようにします。
2. **今後の予定を簡単に比較できること。** 次に使える日と直近の日別予定を利用判断のすぐ下に置き、日付ごとに詳細を開かなくても時間帯を比較できるようにします。
3. **必要なときに根拠をたどれること。** 通常表示では情報源の種類を短く示すだけにし、判断根拠・取得日時（日本時間）・原本へのリンクは「詳細を見る」から1回の操作で確認できるようにします。信頼性の説明で利用可否や今後の予定を押し下げたり、同じ情報を繰り返したりしません。

- 選択日の判定に使った資料だけを根拠として示します。公式の定期開放ルール、日付別予定表、Instagramなどの補足、現地レポートを区別し、補足を公式扱いしません。投稿日・資料取得日時・サイト更新日時・取得失敗時の試行日時を混同しません。
- 未確認・期限切れ・取得失敗は「要確認」を保ち、理由と確認先を示します。日付変更時の出典切り替え、古い根拠の非表示、原本リンクを日英・PC・スマホで検証します。

## Git and production evidence

- Before editing or committing, check the branch, worktree, and local changes, fetch `origin master`, and compare `HEAD` with `origin/master`. Base new mainline work on the fetched revision. Fast-forward a clean, behind local `master` as needed. Preserve existing work and report any relevant base difference or fetch failure.
- After this task's PR merges, fetch `origin master` again. If this worktree can safely return to local `master`, switch, fast-forward only, and confirm that `HEAD` matches `origin/master`. Preserve unfinished work and report any reason synchronization was deferred.
- For questions about the public site, identify the deployed revision. If deployment evidence is unavailable, compare with `origin/master` and label what was verified. State both revisions when the checkout and deployment differ. For facility counts and regional breakdowns, use [the track dataset](itsrunnew/src/data/tracks.json) at the applicable revision.

## Project boundaries

- Keep the Vue site and official availability static. Adding Firebase or a schedule backend requires an explicit change of scope. Missing, expired, unsupported, and unreviewed availability stays `unknown`. Generate both partitions from one collection, check their agreement, upload immutable generations before switching the manifest, and preserve legacy date URLs during migration.
- Preserve public behavior and appearance, including the intentional Vuetify compatibility overrides in [styles.css](itsrunnew/src/styles.css).
- Keep Preview and Production separate. Use the guarded deployer for the authorized target. Production publishes the exact successful protected-master app artifact and requires explicit `app` or `data` scope for content writes. Domain, Route 53, and certificate changes require an explicit request. See the [Production runbook](docs/PRODUCTION_DEPLOYMENT.md).
- Prefer code, CLI evidence, and automated tests. Use targeted interactive browser checks when those methods cannot verify the behavior. Operating external admin consoles such as Search Console, Analytics, or hosting requires an explicit request.

## Verification and documentation

- Follow the [validation policy](docs/VALIDATION_POLICY.md) and [CI scope classifier](itsrunnew/scripts/validation-scope.mjs). For Markdown-only changes, review the diff, verify changed links or commands, and run `git diff --check`. Use broad coverage when scope is unknown. Reuse successful checks for the same revision, report checks that could not run, and preserve failure gates.
- Update the site overview when its architecture or navigation pointers change. Update the relevant guide when its contract or procedure changes, and the [app README](itsrunnew/README.md) when setup, verification, or deployment instructions change. Keep dated source reviews and incident evidence with their fixtures or research records.
