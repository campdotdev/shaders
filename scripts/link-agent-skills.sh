#!/usr/bin/env bash
set -euo pipefail

deck=$(cd "${1:?Pass a Flight Deck checkout}" && pwd -P)
extra=
if [[ -n "${2:-}" ]]; then
	extra=$(cd "$2" && pwd -P)
fi

cd "$(dirname "$0")/.."

link_local() {
	local source=$1 destination=$2
	if [[ -L "$destination" && "$(readlink "$destination")" == "$source" ]]; then
		return
	fi
	if [[ -e "$destination" || -L "$destination" ]]; then
		echo "Refusing to replace $destination" >&2
		exit 1
	fi
	git check-ignore -q -- "$destination" || exit 1
	if [[ $mode == install ]]; then
		ln -s "$source" "$destination"
	fi
}

link_skill() {
	local source=$1
	if [[ ! -f "$source/SKILL.md" ]]; then
		echo "Missing $source/SKILL.md" >&2
		exit 1
	fi
	link_local "$source" "$root/skills/${source##*/}"
}

if [[ ! -f "$deck/PRINCIPLES.md" ]]; then
	echo "Missing Flight Deck principles in $deck" >&2
	exit 1
fi

for mode in check install; do
	for root in .agents .claude; do
		if [[ -L "$root" || -L "$root/skills" || ! -d "$root/skills" ]]; then
			echo "Expected a local $root/skills directory" >&2
			exit 1
		fi
		link_local "$deck/PRINCIPLES.md" "$root/PRINCIPLES.md"
		for name in catch-up implement panel prepare-pr project-knowledge refine review setup shape simplify talk-through verify watch-pr whiteboard; do
			link_skill "$deck/skills/$name"
		done
		for name in clarify plain-english technical-writing; do
			if [[ -f "$deck/skills/$name/SKILL.md" ]]; then
				link_skill "$deck/skills/$name"
			fi
		done
		if [[ -n "$extra" ]]; then
			for name in animate animation-accessibility animation-performance css-animations debug-animation design-engineering diagnosing-bugs fallow fallow-review; do
				link_skill "$extra/$name"
			done
		fi
	done
done

warn_about_global_skills() {
	local project=$1 personal=$2 skill other
	for skill in "$project"/skills/*; do
		other="$personal/${skill##*/}"
		if [[ -f "$skill/SKILL.md" && -f "$other/SKILL.md" && ! "$skill/SKILL.md" -ef "$other/SKILL.md" ]]; then
			printf 'Warning: %s may override %s. Check which skill loads.\n' "$other" "$skill" >&2
		fi
	done
}

warn_about_global_skills .claude "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills"
warn_about_global_skills .agents "$HOME/.agents/skills"
warn_about_global_skills .agents "${CODEX_HOME:-$HOME/.codex}/skills"
