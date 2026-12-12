# Prepare Flourish 1.5.0 with timestamped publication

## Changes

- Prepare `1.5.0-release.145048`, the first formal release candidate with a timestamped NuGet attempt. Keep `v1.4.19-release` as the last tag with the former naming. The Gallery changelog next tracks `1.5.1-preview` while a new preview remains subject to release confirmation.
- Keep `major.minor.patch` when retrying a failed attempt. Require a greater timestamp, fresh package identities, and an open semantic version. The release gate rejects a timestamp whose packages have already started uploading and closes the semantic version once all six packages of a formal version are on NuGet.
- Check the exact GitHub Windows master build before tagging. Check that the release commit includes its tagged previews, and use package-only consumers to test the Listed grid, application header, launcher and navigation. The Colligere `1.4.19-preview.1` source pin is the ancestor `83bdbe6`. Its production package source matches the candidate.
- Fix the Windows browser fixture's UTF-8 declaration and wait for the background worker to become idle before inspecting queue results. See the [failed Windows release gate](../1_bugreports/2026-12-12_flourish-1.4.19-windows-release-gate.md).

## Verification

- The local Windows release gate built and checked six packages, ran 365 JavaScript tests, and passed 171 package-only consumer checks. The version and changelog fixtures check retry, semantic version closure, and numbered previews.
- Colligere Debug and Release restored and built with the same six candidate packages and the existing NuGet audit settings. Each configuration passed ten focused startup, Listed and shell regression tests.
- The candidate still requires confirmation of its public text, the matching GitHub Windows build, and public downloads of all six NuGet packages. Colligere's default reference changes only after the public packages pass verification.
