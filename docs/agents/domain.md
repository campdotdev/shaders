# Domain docs

How the engineering skills consume this repo's domain documentation. The layout is single-context: one `GLOSSARY.md` and one `docs/adr/`, both at the repo root.

## Read these before you explore

- `GLOSSARY.md` at the repo root. It defines the domain terms this project uses.
- `docs/adr/`. Read the records that touch the area you are about to change.

If either is missing, continue. Use `project-knowledge` to record a shared term or lasting decision when the task permits it. Leave tentative ideas in the conversation.

## Check the existing record before you write an ADR

Read the decisions already made before you record a new one. If the question is answered, cite the answer instead of copying it into `docs/adr/`.

Check **Linear**, on the Shaders team, and the relevant records in **`docs/adr/`**. Read the relevant issue and comments for the spec. For older implementation decisions, also consult git history. The local archive of earlier specs and plans has been deleted.

## File structure

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-<slug>.md
│   └── 0002-<slug>.md
├── packages/
└── apps/
```

## Use the glossary's vocabulary

When your output names a domain concept, use the term as `GLOSSARY.md` defines it. This applies to issue titles, refactor proposals, hypotheses, and test names. Do not drift to a synonym the glossary avoids.

If the concept is not in the glossary, treat that as a signal. Either you are inventing language the project does not use, which is worth reconsidering, or there is a real gap worth noting for `project-knowledge`.

## Flag ADR conflicts

If your output contradicts an ADR, say so rather than overriding it silently:

> Contradicts ADR-0007 (event-sourced orders), but worth reopening because…
