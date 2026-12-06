# Database migrations

Schema changes reach the hosted Supabase database only through
`supabase/migrations/` and `.github/workflows/migrations.yml`. Nobody changes
tables from the dashboard.

## How a change ships

1. Add a migration with `npx supabase migration new <name>` and test it
   locally (`npm run db:reset`, `npm run db:test`).
2. In the pull request, CI fails if a new migration's timestamp isn't newer
   than every migration on `main` (or two share one), and warns about edits to
   merged migrations (`scripts/check-migrations.sh`).
3. On merge, the workflow applies new migrations to the hosted database, then
   checks its schema matches the migrations. Re-run it from the Actions tab
   (Database migrations → Run workflow) if needed.

## Setup

A repository admin creates an environment named `production` (GitHub →
Settings → Environments), limits it to the `main` branch under "Deployment
branches and tags", and adds one secret to that environment:

- `SUPABASE_DB_URL`: the project's **session pooler** connection string
  (Project settings → Database → Connect), with the database password
  percent-encoded.

Until it's set, the workflow skips with a notice. The password never goes in
the repo, `.env` files, or workflow logs.

Keep it on the environment, not as a repository secret. A repository secret
can be read by a workflow on any branch, so anyone who can push a branch could
print the production database password; an environment limited to `main`
can't be used from a pull request.

Deploying this app for another organization? Create its own Supabase project
and set that project's connection string as the secret. To keep a separate
test database, run the same workflow against a second secret.

## Editing merged migrations

`supabase db push` never runs a file twice, so editing a migration that's
already on `main` changes nothing on the hosted database. Fix a merged
migration with a new migration instead. Once the hosted database holds real
users, set the repository variable `MIGRATIONS_APPEND_ONLY=true` so CI fails
on such edits instead of warning.

## When something fails

**A new migration is "not newer" than main's.** Another migration merged
first. Rename your file with a newer timestamp (`npx supabase migration new`
gives one) and push again.

**The deploy fails while applying a migration.** Read the error in the
workflow log, then run `npx supabase migration list --db-url "<url>"` to see
which migrations were recorded. Fix it in a new commit; the merge re-runs the
workflow. If the failing migration was never recorded on the hosted database,
fix it by editing the file. With `MIGRATIONS_APPEND_ONLY=true` that edit fails
CI, so a Supabase owner sets the variable to `false` for that pull request
only, then back to `true` after it merges.

**Schema drift** (the last step fails). The hosted schema differs from the
migrations, usually because a merged migration was edited or something was
changed in the dashboard. The log shows the difference.

- While the database holds only test data: reset it to the migrations and
  re-seed. This deletes all its data, including test logins.

  ```bash
  npx supabase db reset --db-url "<url>"
  npm run db:seed -- --allow-remote   # with .env.local pointing at the hosted project
  ```

  `db:seed` targets the project in `.env.local`, so first set
  `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` there to the hosted
  project's values, and switch them back afterwards.

- Once it holds real users: never reset. Write a new migration that brings the
  schema back in line with the repo and ship it as usual. If only the history
  is wrong (the schema is right), fix it with
  `npx supabase migration repair --status applied|reverted <version> --db-url "<url>"`.

**A migration damaged real data.** Tell the Supabase owners and restore from
the project's backups (Project settings → Database → Backups). Check which
backups the plan includes before launch.
