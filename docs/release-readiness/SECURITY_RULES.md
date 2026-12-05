# Security Rules — LocalBleachersAR

**Status:** UNVERIFIED

**Review date:** 2026-12-05. **Evidence boundary:** repository-source review only; deployment, provider configuration and security acceptance UNVERIFIED.

**Governing policy:** [Security Control Center](https://github.com/jamesmethvin74/app-security-control-center) · [Evidence rules](https://github.com/jamesmethvin74/app-security-control-center/blob/main/docs/EVIDENCE_RULES.md).

## Required controls

- Default-deny undocumented privileged API paths, non-public actions, unsafe methods and debug/proof/test interfaces. Allowlist intentional public routes.
- Validate all untrusted inputs, response data, external destinations, request sizes, WebSockets/connection lifetimes and retries. Prevent injection and SSRF.
- Keep deployment credentials and any D1/R2/write tokens server-side; enforce minimum privileges and secret rotation.
- Review each custom domain, `workers.dev`, preview alias, static asset directory and alternate ingress. Static files may bypass request middleware.
- Enforce workload, concurrency and financial bounds with actual provider evidence; rate-limit bindings alone are not hard billing ceilings.
- Require tested dependencies, least-privilege CI, safe logging, monitoring, rollback and incident response; document every exception with owner and expiration.

## Application boundary

Arkansas event discovery, school schedules and scores, Cloudflare D1, third-party school-source imports, scheduled collection and privileged manual refresh.

## Open controls

- [ ] Source-to-deployment route/method/asset and privileged-service inventory verified.
- [ ] Inputs, secrets, rate limits, storage, provider quotas and abuse tests independently verified.
- [ ] All HIGH/CRITICAL findings closed or formally risk-accepted with compensating controls.
- [ ] Deploy/rollback, alternate ingress and runtime environment settings verified.

## Evidence and gaps

- [backend/src/index.js](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/src/index.js)
- [backend/wrangler.jsonc](https://github.com/jamesmethvin74/game-nearby/blob/main/backend/wrangler.jsonc)
- [RESOURCE_BUDGETS.md](https://github.com/jamesmethvin74/game-nearby/blob/main/RESOURCE_BUDGETS.md)
- [README.md](https://github.com/jamesmethvin74/game-nearby/blob/main/README.md)
- [.github/workflows/backend-check.yml](https://github.com/jamesmethvin74/game-nearby/blob/main/.github/workflows/backend-check.yml)

Evidence must be independently checked for the exact release/deployment. Source files, previews and CI runs alone do not prove the production state.

Related milestones: [M02](https://github.com/jamesmethvin74/app-security-control-center/issues/2), [M03](https://github.com/jamesmethvin74/app-security-control-center/issues/3), [M05](https://github.com/jamesmethvin74/app-security-control-center/issues/5), [M08](https://github.com/jamesmethvin74/app-security-control-center/issues/8), [M10](https://github.com/jamesmethvin74/app-security-control-center/issues/10).
