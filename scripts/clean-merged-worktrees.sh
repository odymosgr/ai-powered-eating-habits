#!/usr/bin/env bash
# Cleans up the worktrees under .claude/worktrees/ whose pull request is merged:
# stops the dev servers running from each, removes it, and deletes its branch,
# locally and on GitHub. Without --yes it only prints what it would do.
#
# A worktree counts as merged only if GitHub says its PR is merged, it has no
# uncommitted changes, and its HEAD is the PR's last commit. That last test is
# what makes squash merges safe: `git branch --merged` can't see them, and a
# commit made after the merge would block the cleanup.
#
# Run it from the main checkout. Close the Terminal tabs serving a worktree first:
# a script can't close them, only stop what runs in them.
set -euo pipefail

apply=false
[[ "${1:-}" == "--yes" ]] && apply=true

root=$(git rev-parse --show-toplevel)
if [[ "$root" == */.claude/worktrees/* ]]; then
  echo "Run this from the main checkout, not from a worktree." >&2
  exit 1
fi
cd "$root"
git fetch --quiet --prune origin

found=false
while read -r path branch; do
  [[ "$path" == "$root/.claude/worktrees/"* ]] || continue
  name=${path#"$root/.claude/worktrees/"}

  pr=$(gh pr list --head "$branch" --state merged --json number,headRefOid \
    --jq '.[0] | select(.) | "\(.number) \(.headRefOid)"')
  if [[ -z "$pr" ]]; then
    echo "keep  $name: no merged pull request"
    continue
  fi
  read -r number pr_head <<<"$pr"

  if [[ -n "$(git -C "$path" status --porcelain)" ]]; then
    echo "keep  $name: PR #$number merged, but it has uncommitted changes"
    continue
  fi
  if [[ "$(git -C "$path" rev-parse HEAD)" != "$pr_head" ]]; then
    echo "keep  $name: PR #$number merged, but it has commits the PR doesn't"
    continue
  fi

  found=true
  pids=$(pgrep -f "$path/.*(expo (start|run)|functions serve)" | xargs || true)
  echo "clean $name: PR #$number merged; servers: ${pids:-none}"
  $apply || continue

  if [[ -n "$pids" ]]; then
    kill -INT $pids
    sleep 3
  fi
  git worktree remove "$path"
  git branch -D "$branch"
  if git ls-remote --exit-code --heads origin "$branch" >/dev/null; then
    git push --quiet origin --delete "$branch"
  fi
done < <(git worktree list --porcelain | awk '
  /^worktree / { path = substr($0, 10) }
  /^branch /   { sub("refs/heads/", "", $2); print path, $2 }')

if $found && ! $apply; then
  echo "Dry run. Rerun with --yes to clean the worktrees marked 'clean'."
fi
