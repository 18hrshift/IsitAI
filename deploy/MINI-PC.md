# Mini PC deployment — updated October 23, 2026

## Current production

`https://spotslop.art` has been live on the HP mini PC since October 13. Cloudflare supplies HTTPS through the existing tunnel/reverse proxy. Public admin routes are blocked; private admin access uses the existing SSH forward. `PUBLIC_SITE_URL` is configured, and proxy trust is restricted to the actual IPv4 gateway address.

The application retains the non-root, bounded-resource, read-only container configuration and persistent `/opt/isitai/data` volume described below. Image generation remains on the GPU PC.

## October 23 security release

- Deployed `isitai:security-20261023` at 21:55 UTC (17:55 New York).
- Image ID: `sha256:7fa4b50d75ae80a179559ef5a7a4f2c6fc3a40a46349bfbb605fe2f52a7a078f`.
- Built from the exact previous production image plus an updated dependency lockfile. Newer local application features were not deployed.
- Patched `proxy-addr` to 2.0.8 and applied compatible development-tool fixes. Full audit inside the running container: zero reported vulnerabilities.
- Candidate TypeScript/production build and isolated production smoke suite passed, including daily/challenge restart persistence.
- Stopped only this app and snapshotted all 2,590 persistent JSON files before switching. No live data was replaced. Verified the same 2,541 pairs and published daily photo bytes after startup. Practice sessions are temporary and expire across restart; daily/challenge records persist.

Private evidence at `/opt/isitai/releases/security-20261023/` includes source, dependency changes, previous compose/lockfile, base/verified image IDs, deployment record, and `state-before.tar.gz` with its SHA-256 inventory. Do not publish the state archive; it contains private player/challenge records.

The previous image remains available. Roll back code/dependencies while retaining current player progress:

```sh
sudo cp /opt/isitai/releases/security-20261023/compose.before.yaml /opt/isitai/app/deploy/mini-pc.compose.yaml
sudo cp /opt/isitai/releases/security-20261023/package-lock.before.json /opt/isitai/app/package-lock.json
sudo docker compose -f /opt/isitai/app/deploy/mini-pc.compose.yaml up -d --no-build app
```

Do not restore the state archive during an ordinary code rollback: that would discard newer progress.

## Operations and follow-up

The October 23 scheduled application backup and monitoring checks succeeded; timers remain active. Existing operations notes describe encrypted backups on separate devices and successful reboot recovery. Offsite backups and physical power-loss recovery remain follow-up work.

Most playable pairs still need editorial review. Use the authenticated dataset-health report for current eligibility/review totals. The local working tree includes newer application work than production; review, commit and test that work before a separate feature deployment. See `RELEASE_PLAN.md`.

## Original October 8 private deployment (historical)

The following records the initial private setup. Its pending public-HTTPS/proxy items were subsequently completed as described above.

The current working tree was built with the existing Dockerfile on VM 100 at 192.168.1.51. `mini-pc.compose.yaml` runs one non-root process with bounded resources, read-only root filesystem, a health check, restart protection and a persistent `/opt/isitai/data` bind mount. Only VM loopback port 3001 is published.

The full existing `server/data` collection was transferred privately: archive and manifest SHA-256 matched; 2,541 pairs loaded, 2,533 playable, eight editorial holds, zero missing images. Static mode serves existing pairs and prevents image generation. Private admin credentials live outside the source/image in `/opt/isitai/private/runtime.env`.

The production build, private HTTP/admin boundaries, a Daily Five photo fetch and restart persistence were checked. The homepage rendered in Chrome through SSH forwarding. Public HTTPS, social-preview origin, trusted proxy configuration and physical-device acceptance remain pending. No public deployment or GPU generation was started.

Shared host operations, backup/restore evidence and Windows access instructions: `D:\Mini-PC\README.md`. Never add that private work folder to this repository.
