# Vesper Chess

@AGENTS.md

`AGENTS.md` holds what every assistant needs: the layout, the checks and the rules. The rest of this file is for work on the owner's own PC, where the app is installed and updates itself. The app is its owner's trainer on the way to candidate master. `HANDOFF-CLAUDE.md`, a local note that is not in the repository, holds older history.

## Delivering changes on this PC

After every finished change run:

```
node scripts/ship.mjs "What changed, in a few words"
```

It raises the version, runs the type check, unit tests and five desktop tests, then publishes to `release/updates`. Add `--minor` for a release with new features. The installed app checks that folder at startup and every 20 seconds. The text is shown to the owner after the update, so write it for them. Call `node` directly, because `npm.cmd` breaks quoted text in Git Bash.

The owner also gives the app to a friend. `npm run share` builds `release/share/Vesper-Chess-Setup-x64.msi` for that: current code, no update folder, no path of this PC, Stockfish only. That copy cannot update itself, so after a release the friend needs a new installer.

When Electron or an engine file changes, the script stops. Run `npm run installer`, then install `release/Vesper-Chess-Setup-x64.msi`.

Never edit the owner's data in `%LOCALAPPDATA%\Vesper Chess`, and never put anything from it or their account names into code, tests or installers.

## GitHub

Work on a branch and open a pull request for every change; never push to `main`. Merging is the owner's step. `scripts/ship.mjs` raises the version when it publishes to the app installed on this PC, so commit that change in the same pull request. The merge then publishes that version as a release. Commit as the GitHub login with its noreply address, as the repository is set up.

Another assistant sometimes works in this folder. Check file dates before large edits and keep its changes.
