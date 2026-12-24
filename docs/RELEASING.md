# Windows releases

Forma CV ships two x64 executables. The per-user installer adds desktop and Start menu shortcuts. The portable launcher extracts into a temporary location and uses the same Windows user profile as the installed app.

## Prepare a build

Use a Windows x64 machine with Node.js and npm. Update the version in `package.json` and the lockfile together, for example with `npm.cmd version patch --no-git-tag-version`. Use stable versions in the form `X.Y.Z`.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run dist:win
node tests/release.mjs
node tests/release.mjs --portable
node tests/workflows.mjs --packaged
```

Tests use disposable profiles. Check shortcuts and removal on a clean Windows installation before shipping to a wider audience. Keep backups of any real profiles used for upgrade testing.

## Sign the update manifest

Run `npm.cmd run release:sign` on the original Windows signing account after the build. This checks the installer against the builder metadata, signs the release identity and installer digest, and writes `latest.yml` and `SHA256SUMS.txt`. Any rebuild requires a fresh signature.

The public verification key lives in `desktop/update-key.json`. Windows DPAPI protects the private key in `%LOCALAPPDATA%\FormaCVRelease\updates.dpapi` for the signing user. Preserve access to the Windows profile and its protected data. Copying the file alone to a new account is insufficient. Do not put the private file in Git, artifacts, logs, or release assets. Replacing the key breaks updates for installed clients.

The initialization command `node scripts/sign-release.cjs --init` is only for a new independent distribution with no existing keys. Fork maintainers should set a separate app ID, GitHub repository and update URLs, and initialize their own trust root before distributing a build. Building from source requires no private key.

This signature authenticates the in-app installer update. It does not supply a Windows Authenticode publisher certificate. The portable version opens a browser download on request. Users can verify either executable by comparing `Get-FileHash .\Forma-CV-Setup.exe -Algorithm SHA256` or `Get-FileHash .\Forma-CV-Portable.exe -Algorithm SHA256` with the release checksums.

## Publish

Tag the tested commit as `vX.Y.Z` and create a draft GitHub release. Upload only these files from `release/windows`.

- `Forma-CV-Setup.exe`
- `Forma-CV-Portable.exe`
- `Forma-CV-Setup.exe.blockmap`
- `latest.yml`
- `SHA256SUMS.txt`

Compare the uploaded assets against the local SHA-256 hashes. Publish as the latest stable release. Keep the names unchanged for direct download links. Run `node tests/release.mjs --live` and `node tests/release.mjs --portable --live` against the published version. A live check contacts GitHub and expects the local version to be current.

The installed app checks on launch and every six hours while running. It verifies the metadata signature before downloading, validates the installer hash and checks it again before a user-requested restart. Portable builds notify users when a newer version is available. Neither edition sends CV contents to the update service.
