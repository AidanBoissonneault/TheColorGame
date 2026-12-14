# Site changes

Work on development. Leave merging into main and production deployment to the owner.

## Design

Use solid colors throughout the site. Gradients are prohibited. All UI text, including buttons, labels, and difficulty levels, must use Endless Boss Battle. Inherit the global font or use `var(--font-display)`. Keep each Local difficulty label aligned to the right edge of its row.

Keep winner popups and similar overlays borderless with a slightly translucent background. Use transitions throughout every game, including game entry, screen changes, dialogs, Friends navigation and interactive states. Respect reduced-motion preferences.

## Patch notes

Only compile a new entry when the owner explicitly asks. Run `npm run patch:changes` from the repository root with full Git history. It lists commits since the last commit touching `apps/web/src/patch-notes.json` and flags uncommitted files separately. Review the diffs, including merge resolutions, and check for pending work before summarizing.

Prepend one dated entry to that JSON file. Use the existing schema, group related changes and describe visible effects for players. Skip internal chores. Commit the notes after the changes they cover. Editing that file resets the history boundary, so avoid incidental formatting or unrelated edits. Run typecheck and build, then check the home tabs on desktop and mobile. Never generate notes during builds or merges.
