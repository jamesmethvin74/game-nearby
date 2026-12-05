# Data Rules — LocalBleachersAR

**Status:** UNVERIFIED

**Review date:** 2026-12-05. **Evidence boundary:** repository-source review only; deployment, provider configuration and security acceptance UNVERIFIED.

**Governing policy:** [Security Control Center](https://github.com/jamesmethvin74/app-security-control-center) · [Evidence rules](https://github.com/jamesmethvin74/app-security-control-center/blob/main/docs/EVIDENCE_RULES.md).

## Required controls

- Inventory every category collected and the purpose, source, destination, recipient, sensitivity and disclosure/consent requirement.
- Minimize location, identifiers, telemetry and retention; distinguish browser-only values from API requests, D1/R2, logs, cache and backups.
- Document storage encryption/access, provenance, external data licenses, retention and verifiable deletion; never assume a cache TTL equals all-data deletion.
- Review privacy notices, incident handling and correction/erasure procedures; audit third-party flows and production logging.

## Preliminary data flows

- Browser location and school following → nearby game/filter state; local vs server retention pending
- School schedules, scores, venue and provenance → public D1 results and third-party fetch; change controls pending
- Cloudflare D1 DB → persistent school/sports records; backups, access and retention unverified
- `x-refresh-token` → server-only secret for privileged refresh; log exposure and rotation unverified
- Third-party feeds and ticket redirects → licensing, privacy and published-source attribution pending

## Open controls

- [ ] Map data categories to exact code paths and deployed logs/third parties.
- [ ] Verify actual retention, encryption/access and backup/deletion procedures.
- [ ] Review location permissions, privacy notice, licensing and data subject requests.

## Evidence and gaps

- [backend/src/index.js](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/src/index.js)
- [backend/wrangler.jsonc](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/wrangler.jsonc)
- [RESOURCE_BUDGETS.md](https://github.com/jamesmethvin74/game-nearby/blob/main/RESOURCE_BUDGETS.md)
- [README.md](https://github.com/jamesmethvin74/game-nearby/blob/main/README.md)
- [.github/workflows/backend-check.yml](https://github.com/jamesmethvin74/game-nearby/blob/main/.github/workflows/backend-check.yml)

Evidence must be independently checked for the exact release/deployment. Source files, previews and CI runs alone do not prove the production state.

Related milestone: [M06 — Data and lifecycle controls](https://github.com/jamesmethvin74/app-security-control-center/issues/6).
