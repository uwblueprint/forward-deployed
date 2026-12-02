#!/usr/bin/env bash
# Checks the migrations a branch changes against its base branch, so a pull
# request can't break the deploy in .github/workflows/migrations.yml:
# - New files must be named <14-digit timestamp>_<name>.sql and sort after
#   every migration on the base branch, with a timestamp no other migration
#   uses (the timestamp is the migration's version). `supabase db push` refuses a migration
#   older than the newest one already applied, so a branch that fell behind
#   main needs its migration renamed with a new timestamp.
# - Changing or deleting a migration that's already on the base branch is a
#   warning: the hosted database already ran the old version and `db push` won't
#   run it again (see docs/database-migrations.md). With
#   MIGRATIONS_APPEND_ONLY=true (set once the hosted database holds real users) it fails.
#
# Usage: scripts/check-migrations.sh [base-ref]   (default origin/main)
set -euo pipefail

base="${1:-origin/main}"
dir="supabase/migrations"
append_only="${MIGRATIONS_APPEND_ONLY:-false}"
errors=0

error() {
  echo "::error file=$1::$2"
  errors=$((errors + 1))
}

edited() {
  if [ "$append_only" = "true" ]; then
    error "$1" "$2"
  else
    echo "::warning file=$1::$2"
  fi
}

latest=$(git ls-tree --name-only "$base" "$dir/" | xargs -n1 basename | sort | tail -n1)
latest_version="${latest:0:14}"
new_versions=" "

# Captured first so a failed diff (e.g. a shallow clone without the merge base)
# stops the script instead of looking like "no changes".
changes=$(git diff --name-status --find-renames "$base"...HEAD -- "$dir")

while IFS=$'\t' read -r change path new_path; do
  case "$change" in
    A)
      name=$(basename "$path")
      if ! [[ "$name" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]]; then
        error "$path" "Name migrations <YYYYMMDDHHMMSS>_<snake_case>.sql (use npx supabase migration new <name>)."
      elif [[ ! "${name:0:14}" > "$latest_version" ]]; then
        error "$path" "This migration's timestamp isn't newer than $latest on $base, so supabase db push would refuse it. Rename it with a newer timestamp."
      elif [[ "$new_versions" == *" ${name:0:14} "* ]]; then
        error "$path" "Another new migration already uses timestamp ${name:0:14}. Give each migration its own."
      else
        new_versions+="${name:0:14} "
      fi
      ;;
    M)
      edited "$path" "This migration is already on $base. The hosted database won't re-run it; prefer a new migration (see docs/database-migrations.md)."
      ;;
    D)
      edited "$path" "This migration is already on $base. Deleting it doesn't undo it on the hosted database."
      ;;
    R*)
      edited "$path" "This migration is already on $base. Renaming it makes the hosted database treat $new_path as new."
      ;;
  esac
done <<< "$changes"

if [ "$errors" -gt 0 ]; then
  echo "$errors migration problem(s) found."
  exit 1
fi
echo "Migrations OK."
