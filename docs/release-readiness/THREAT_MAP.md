# Threat Map — LocalBleachersAR

**Status:** UNVERIFIED

**Review date:** 2026-12-05. **Evidence boundary:** repository-source review only; deployment, provider configuration and security acceptance UNVERIFIED.

**Governing policy:** [Security Control Center](https://github.com/jamesmethvin74/app-security-control-center) · [Evidence rules](https://github.com/jamesmethvin74/app-security-control-center/blob/main/docs/EVIDENCE_RULES.md).

## Threat modeling scope

Attackers may include anonymous API callers, malicious upstream providers, unauthorized operator identities, leaked-secret holders and build/deployment compromise. Trust boundaries include browser → Cloudflare ingress, Worker → upstream/WebSocket, Worker → storage, and CI/scheduled workers → privileged writes.

| ID | Impact priority | Plausible attack or failure | Source observation / proof still needed |
|---|---|---|---|
| LBA-01 | HIGH | Refresh token leak or abuse causes unauthorized D1 updates | `POST /api/v1/refresh` checks `REFRESH_TOKEN`; verify deployed secret and reject tests |
| LBA-02 | HIGH | Unbounded D1 reads, scheduled fan-out or retries create outage/billing | `RESOURCE_BUDGETS.md` lists limits; verify real provider quotas and bounded work |
| LBA-03 | HIGH | Malicious/stale school results alter public scores and standings | Verify source provenance, record consistency and correction workflow |
| LBA-04 | MEDIUM | Repo-root static asset publication leaks internal docs/scripts | `backend/wrangler.jsonc` points static assets at parent directory; denylist and deploy proof required |
| LBA-05 | MEDIUM | Future user-account features have no reviewed identity lifecycle | No full public login system established in inspected sources |

The priority above is an *impact hypothesis*, not evidence of a confirmed current exploit. All rows remain open for revalidation; verify against the exact deployed version. A HIGH/CRITICAL risk blocks release without remediation or a dated, signed, expiring exception.

## Open controls

- [ ] Validate all plausible attack paths with safe, low-volume negative testing.
- [ ] Identify accountable owner, affected runtime, mitigation and dated evidence for each risk.
- [ ] Reconcile historic security PRs and live mitigations without assuming they are deployed.

## Evidence and gaps

- [backend/src/index.js](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/src/index.js)
- [backend/wrangler.jsonc](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/wrangler.jsonc)
- [RESOURCE_BUDGETS.md](https://github.com/jamesmethvin74/game-nearby/blob/main/RESOURCE_BUDGETS.md)
- [README.md](https://github.com/jamesmethvin74/game-nearby/blob/main/README.md)
- [.github/workflows/backend-check.yml](https://github.com/jamesmethvin74/game-nearby/blob/main/.github/workflows/backend-check.yml)

Evidence must be independently checked for the exact release/deployment. Source files, previews and CI runs alone do not prove the production state.

Related milestones: [M01](https://github.com/jamesmethvin74/app-security-control-center/issues/1), [M11](https://github.com/jamesmethvin74/app-security-control-center/issues/11).
