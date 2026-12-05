#!/usr/bin/env node
// Structural checks are not a deployed security audit; launch approval is human-owned.
import fs from "node:fs";
import path from "node:path";
const mode = process.argv[2] ?? "docs";
if (!["docs", "launch"].includes(mode)) {
  console.error("Usage: node scripts/check-release-readiness.mjs docs|launch");
  process.exit(2);
}
const root = path.resolve("docs/release-readiness");
const names = ["SECURITY_RULES","LOGIN_RULES","DATA_RULES","THREAT_MAP","LAUNCH_CHECKLIST"];
const errors = [];
for (const key of names) {
  const file = path.join(root, key + ".md");
  if (!fs.existsSync(file)) { errors.push("Missing " + file); continue; }
  const body = fs.readFileSync(file, "utf8");
  const expected = "# " + key.toLowerCase().split("_").map(word => word[0].toUpperCase() + word.slice(1)).join(" ") + " — ";
  if (!body.startsWith(expected)) errors.push(key + ": incorrect heading");
  if (!/\*\*Status:\*\* (UNVERIFIED|VERIFIED|NOT APPROVED|APPROVED)\s*(?:\n|$)/.test(body)) errors.push(key + ": invalid status");
  if (!body.includes("## Evidence and gaps")) errors.push(key + ": missing evidence heading");
  if (!body.includes("app-security-control-center")) errors.push(key + ": missing program reference");
  if (mode === "launch") {
    const expectedStatus = key === "LAUNCH_CHECKLIST" ? "APPROVED" : "VERIFIED";
    if (!body.includes("**Status:** " + expectedStatus + "\n")) errors.push(key + ": status is not " + expectedStatus);
    if (/^- \[ \] /m.test(body)) errors.push(key + ": outstanding checklist items");
  }
}
let approval;
try { approval = JSON.parse(fs.readFileSync(path.join(root, "APPROVAL.json"), "utf8")); }
catch { errors.push("Missing or invalid APPROVAL.json"); }
if (approval && approval.app !== "LocalBleachersAR") errors.push("Wrong app in approval record");
if (mode === "launch" && approval) {
  if (approval.approved !== true) errors.push("Approval not granted");
  if (!String(approval.approver || "").trim()) errors.push("No human approver");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(String(approval.approved_utc || ""))) errors.push("Missing UTC approval timestamp");
  if (!/^[a-f0-9]{40}$/i.test(String(approval.production_commit || ""))) errors.push("Missing exact deployed commit SHA");
  if (!/^https:\/\//.test(String(approval.release_notes_url || ""))) errors.push("Missing release notes link");
  for (const key of names) {
    const urls = approval.evidence?.[key];
    if (!Array.isArray(urls) || urls.length === 0 || urls.some(u => typeof u !== "string" || !/^https:\/\//.test(u))) errors.push("Missing evidence URLs for " + key);
  }
}
if (errors.length) { for (const e of errors) console.error("FAIL: " + e); process.exit(1); }
console.log(mode === "docs" ? "PASS: five docs present; release NOT approved by this check" : "PASS: recorded approvals and docs; verify production settings separately");
