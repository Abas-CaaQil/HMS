# Mogadishu Health Cluster

A staff portal built with HTML, CSS, vanilla JavaScript, Firebase Authentication and Firestore. The static frontend needs no build step.

## Current release

[Dashboard preview](docs/current-dashboard.png) · [Daily appointments](docs/current-appointments.png) · [Reception queue](docs/current-queue.png) · [Read-only demo](https://abas-caaqil.github.io/HMS/app.html?demo=1) · [Registration and deployment guide](docs/registers.md) · [Five-minute presentation](docs/demo.md)

For an existing installation, review the numbering migration before publishing the frontend. The demo link is also available on the sign-in page.

## Demonstration

[Doctor directory](docs/current-doctors.png) | [Release instructions](docs/upgrade.md) | [Sign-in page](https://abas-caaqil.github.io/HMS/)

Use only fictional data for this university project. The public sample tour runs without Firebase. Staff sign-in and changes to records require the matching Firebase Authentication project and Firestore rules. Never commit database exports or account credentials.

## Local checks

Serve the root folder over HTTP and select **Explore the sample hospital** on the sign-in page. Run `node tests/domain.mjs` to check scheduling, queue order, contact actions and QR links. The other tests require a dedicated loopback Firestore emulator and test dependencies.
