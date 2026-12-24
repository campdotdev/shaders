#!/usr/bin/env bash
set -euo pipefail

deck=$(cd "${1:?Pass a Flight Deck checkout}" && pwd -P)
project=$(cd "$(dirname "$0")/.." && pwd -P)
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT

export HOME="$sandbox/home"
unset CLAUDE_CONFIG_DIR CODEX_HOME
git init -q "$sandbox/repo"
cd "$sandbox/repo"
mkdir -p scripts .agents/skills/react-doctor .claude/skills/react-doctor
cp "$project/.gitignore" .
cp "$project/scripts/link-agent-skills.sh" scripts/
touch .agents/skills/react-doctor/SKILL.md .claude/skills/react-doctor/SKILL.md
git add .

link_skills() {
	bash scripts/link-agent-skills.sh "$deck" 2>"$sandbox/warnings"
}

link_skills
test ! -s "$sandbox/warnings"
mkdir -p "$HOME/.claude/skills/watch-pr" "$HOME/.agents/skills/react-doctor"
echo original > "$HOME/.claude/skills/watch-pr/SKILL.md"
touch "$HOME/.agents/skills/react-doctor/SKILL.md"
link_skills
grep -Fq "$HOME/.claude/skills/watch-pr" "$sandbox/warnings"
grep -Fq "$HOME/.agents/skills/react-doctor" "$sandbox/warnings"
test "$(cat "$HOME/.claude/skills/watch-pr/SKILL.md")" = original

export CLAUDE_CONFIG_DIR="$HOME/custom-claude" CODEX_HOME="$HOME/custom-codex"
mkdir -p "$CLAUDE_CONFIG_DIR/skills/shape" "$CODEX_HOME/skills/review"
touch "$CLAUDE_CONFIG_DIR/skills/shape/SKILL.md" "$CODEX_HOME/skills/review/SKILL.md"
link_skills
grep -Fq "$CLAUDE_CONFIG_DIR/skills/shape" "$sandbox/warnings"
grep -Fq "$CODEX_HOME/skills/review" "$sandbox/warnings"
test "$(readlink .claude/skills/watch-pr)" = "$deck/skills/watch-pr"
diff -rq .agents/skills .claude/skills
git diff --exit-code
test -z "$(git ls-files --others --exclude-standard)"
