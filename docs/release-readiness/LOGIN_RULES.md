# Login Rules — LocalBleachersAR

**Status:** UNVERIFIED

**Review date:** 2026-12-05. **Evidence boundary:** repository-source review only; deployment, provider configuration and security acceptance UNVERIFIED.

**Governing policy:** [Security Control Center](https://github.com/jamesmethvin74/app-security-control-center) · [Evidence rules](https://github.com/jamesmethvin74/app-security-control-center/blob/main/docs/EVIDENCE_RULES.md).

## Required controls

- No product login is required merely because a release checklist mentions it; explicitly classify public anonymous access versus privileged identity.
- Use trusted identity issuers and secure ingress; do not trust browser-supplied identity headers or reveal privileged actions to anonymous callers.
- If sessions exist, document bounded lifetime, secure cookies/storage, expiry, logout, replay defense and role-based authorization.
- Restrict operator/CI/scheduler identities to minimum scope; confirm MFA/SSO and protected secret rotation where applicable.
- Test anonymous, wrong-role, expired-session and alternate-domain behavior, or record a justified N/A with direct evidence.

## Current identity architecture

Public sporting-event reads appear anonymous in reviewed paths. `backend/src/index.js` has a `POST /api/v1/refresh` endpoint requiring an `x-refresh-token` header; complete auth and replay protections are unverified.

## Roles and permissions — pending verification

- Anonymous visitor: public game/school/score reads only
- Privileged refresh operator: token-authenticated bounded refresh only
- Scheduled source collector/deployer: scoped D1 writes and cloud administration

## Open controls

- [ ] Exhaustive auth and role/route matrix documented; anonymous access probed.
- [ ] Login/session presence or N/A substantiated; wrong-role and bypass tests pass.
- [ ] Operator identity, secret life cycle, MFA/SSO and emergency access reviewed.

## Evidence and gaps

- [backend/src/index.js](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/src/index.js)
- [backend/wrangler.jsonc](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/wrangler.jsonc)
- [RESOURCE_BUDGETS.md](https://github.com/jamesmethvin74/game-nearby/blob/main/RESOURCE_BUDGETS.md)
- [README.md](https://github.com/jamesmethvin74/game-nearby/blob/main/README.md)
- [.github/workflows/backend-check.yml](https://github.com/jamesmethvin74/game-nearby/blob/main/.github/workflows/backend-check.yml)

Evidence must be independently checked for the exact release/deployment. Source files, previews and CI runs alone do not prove the production state.

Related milestone: [M04 — Identity, authorization and privileged access](https://github.com/jamesmethvin74/app-security-control-center/issues/4).
