# ItsRun repository instructions

## Start here

Use the [site overview and task index](docs/SITE_STRUCTURE.md) to locate the code and read the sections and linked guides relevant to the task. Run app, test, and CDK commands from `itsrunnew/`.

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
