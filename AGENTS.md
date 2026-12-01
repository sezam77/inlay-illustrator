# Inlay Illustrator Workspace Boundary

This checkout (`C:\Users\filen\Desktop\Inlay-fork`) is the source of truth for the user's fork of Inlay Illustrator,
including the fork-only features (streaming mode, prompt insight, UI scale fixes, per-character outfits). Make every
change to the extension here. You don't need older threads to find the code.

## Where things are

- Fork-only backend code: `src/backend/fork/` (streaming mode: `streaming.ts`, `stream-markup.ts`, `render-hook.ts`).
- Fork-only settings UI: `src/frontend/overlay/settings/fork.tsx`; shared types: `src/shared/contract/fork.ts`.
- Remotes: `origin` = the user's fork (`sezam77/inlay-illustrator`), `upstream` = the original (`japolino/inlay-illustrator`).

## Trying a change in Lumiverse

Lumiverse loads the extension from `C:\Users\filen\Desktop\Lumiverse\data\extensions\inlay_illustrator\repo`, a separate
copy. After changing code here:

1. Run `bun run deploy`. It builds `dist/`, then copies this checkout's files into that Lumiverse folder.
2. Tell the user to reload the extension in Lumiverse.

`bun run deploy` is the only allowed way to write into that Lumiverse folder. Never edit files there by hand. Don't
replace that folder with a link to this one either: Lumiverse's extension Update runs `git checkout .` and `git clean -fd`
in it, which would wipe uncommitted work here.

## Boundaries

- Read, edit, create, build, test, commit and push only within this repository, apart from `bun run deploy` above.
- Do not modify the parent Lumiverse checkout or any sibling repository.
- Commit only when the user asks. Push only to `origin` (the user's fork), branch `stable`. Never push to `upstream`.
- `dist/` is tracked: rebuild it (`bun run build` or `bun run deploy`) before committing source changes.
- If completing a request would require any other change outside this repository, stop and ask for explicit direction.
