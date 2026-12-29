# Changesets

The mobile app is versioned on its own, apart from the monorepo's root
changesets: `apps/mobile` is its own pnpm workspace.

Run these from `apps/mobile`:

- `pnpm changeset` — describe a change and pick the bump (patch, minor, major).
- `pnpm changeset:version` — apply pending changesets: bumps the version in
  `package.json` and writes `CHANGELOG.md`.

The app version shown to users comes from `package.json`; store build numbers
are managed by EAS.
