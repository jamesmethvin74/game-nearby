# LocalBleachersAR security and release-readiness dossier

**Launch authorization:** NOT APPROVED. All five documents are preliminary source-grounded assessments, not completed certifications.

- [SECURITY RULES](SECURITY_RULES.md)
- [LOGIN RULES](LOGIN_RULES.md)
- [DATA RULES](DATA_RULES.md)
- [THREAT MAP](THREAT_MAP.md)
- [LAUNCH CHECKLIST](LAUNCH_CHECKLIST.md)

[Approval record](APPROVAL.json) remains `approved: false`.

Run `node scripts/check-release-readiness.mjs docs` to verify structure. A release requires `node scripts/check-release-readiness.mjs launch`, independent deployed evidence, a signed approval and the central [12-milestone security program](https://github.com/jamesmethvin74/app-security-control-center/issues/13). A structure check is **not** release approval.
