# Privacy

Porter shows which ports are in use on your computer and which programs hold
them. It has no account, no analytics, no telemetry and no server of its own.
Nothing it sees about your computer is sent anywhere.

## What it reads

Porter reads your computer's port table and the names and IDs of the programs
holding those ports, and only on your computer. It ends a program only when
you ask it to.

## What it keeps

Your settings stay on this computer, in the app's own storage
(`com.triptoafsin.porter`):

- the ports to watch and the ones you pinned
- the theme, size and list preferences
- the version of an update you chose to skip, and whether updates install
  automatically

Uninstalling Porter and deleting that folder removes them.

## When it goes online

Porter goes online for one thing: **updates.** When it opens and every six
hours after, it asks for the latest Porter release from its website
(porter.t21.dev) and from GitHub. When there is one and "Install updates
automatically" is on (the default), it downloads the release's file from
GitHub, checks it against the release's `SHA256SUMS.txt` and installs it when
Porter restarts. Those servers see your IP address; the requests carry nothing
about you or your ports. Links in the app, such as the release page, open in
your own browser.

Porter from the Microsoft Store skips this check, because the Store delivers
its updates, so it doesn't go online at all.

## Downloads

Release files are hosted on GitHub. Each release has a `SHA256SUMS.txt` so you
can check a download is the file that was built.

## Questions

Open an issue at <https://github.com/t21dev/porter-app/issues>. This policy
changes only with the app, and the changes show in this file's history.
