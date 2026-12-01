# Development instructions

## Product references

- Read [Design.md](Design.md) before changing behavior. For Today, read section 16 and compare the interaction with [the HTML prototype](docs/prototypes/today.html).
- Follow the design for business rules and the prototype for visual behavior. Preserve the original prototype files and existing work. Record material design decisions in [docs/DECISIONS.md](docs/DECISIONS.md).
- Keep user records local in IndexedDB. Preserve existing persisted data, backup compatibility, timezone semantics, and immutable review snapshots. Use synthetic fixtures for tests and screenshots.

## Tests and commits

- Split development into independently testable changes. Review the working tree and staged diff for each change.
- Run the focused Playwright test for each feature or fix, then run lint and the full test suite before publishing a stage. Use `pnpm test tests/<file>.spec.ts` for a focused production-build test and `pnpm lint` and `pnpm test` for the stage checks. Run `git diff --cached --check` before each commit.
- Commit each tested feature or fix immediately. Use English Conventional Commit subjects such as `fix(plan): accept start times on repeating actions`. Stage only files belonging to that change.
- Update [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) with completed work, evidence, and remaining gaps. Add user-visible changes to [CHANGELOG.md](CHANGELOG.md) under Unreleased.

## GitHub

- The project remote is [ZhangZuyue/unfinished-life-os](https://github.com/ZhangZuyue/unfinished-life-os). Fetch and inspect remote history before publishing. Use fast-forward updates when possible. If histories diverge, review both sides and preserve their commits when integrating. Use a separate branch if branch protection requires it.
- Push a verified stage to GitHub as soon as it is complete. Confirm the remote branch tip after the push. Report authentication failures, branch protection, or conflicts with the exact command and next action.
- Never force-push, overwrite existing work, or commit credentials, sensitive data, user backups, or generated build and test directories. Keep intentional screenshots in `docs/verification/` and use test fixtures only.
