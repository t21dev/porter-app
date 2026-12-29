# Code signing policy

**Status:** Porter's downloads on GitHub are not code-signed yet. We plan to apply to SignPath Foundation. This policy applies to the Windows downloads from the first signed release on; its release notes will say so. The Microsoft Store build is signed by Microsoft and isn't covered here.

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## What gets signed

Only Windows files built from this repository's source by its GitHub Actions [release workflow](.github/workflows/release.yml), from a version tag. Nothing built on a personal computer is signed. Each release also lists the SHA-256 checksum of every file.

## Team roles

- **Authors** (may change the source without additional review): [TriptoAfsin](https://github.com/TriptoAfsin)
- **Reviewers** (review every change proposed by anyone else, build scripts and workflows included): [TriptoAfsin](https://github.com/TriptoAfsin)
- **Approvers** (approve each signing request by hand): [TriptoAfsin](https://github.com/TriptoAfsin)

Everyone with a role must use multi-factor authentication on GitHub and SignPath.

## Privacy

See the [privacy policy](PRIVACY.md). Porter has no account, analytics or telemetry. It checks for updates by default and installs them when it restarts; "Install updates automatically" in About turns the installing off.

## Uninstalling

Installed with Setup or the MSI: Windows Settings › Apps › Installed apps › Porter › Uninstall. Portable: turn off Settings › Command line tool if you turned it on, then delete the folder.

## Reporting a problem

If a signed Porter file looks wrong or harmful, [open an issue](https://github.com/t21dev/porter-app/issues) or write to SignPath at support@signpath.io.
