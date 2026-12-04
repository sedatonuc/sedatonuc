# Profile Analytics - Security Architecture

## 1. Scope

This document describes the security architecture of the
GitHub profile analytics automation.

The system generates static SVG analytics using GitHub REST
and GraphQL APIs and publishes approved output files through
GitHub Actions.

Commercial software repositories are outside its scope.

## 2. Threat Model

| Threat | Mitigation |
| --- | --- |
| Credential exposure | Runtime secrets and output scanning |
| Excessive permissions | Separate read and write jobs |
| Private repository disclosure | Public repository filtering |
| API response manipulation | Strict data validation |
| HTTP redirect risks | Redirect rejection |
| SVG script injection | Element and attribute allowlists |
| XML external entities | DTD prohibition and disabled resolver |
| Unexpected artifact files | Exact file inventory |
| Oversized output | Per-file size limits |
| Dependency substitution | Full commit SHA pinning |
| Concurrent publication | Workflow concurrency controls |

## 3. Trust Boundaries

The system separates data generation from publication.

### Generation Job

- Repository contents: read.
- Checkout credential persistence: disabled.
- GitHub API collection.
- Automated regression tests.
- SVG generation.
- SVG security validation.
- Credential scanning.
- Artifact upload.

### Publication Job

- Repository contents: write.
- Artifact download from the current workflow.
- Exact file inventory verification.
- Independent SVG security validation.
- Independent credential scanning.
- Controlled commit and push.

Only the publication job is granted repository write access.

## 4. API Security

The API client uses the official GitHub API endpoint.

Requests include:

- Runtime bearer authentication.
- A fixed API version.
- A 30-second timeout.
- HTTP redirect rejection.
- Parameterized GraphQL variables.

API responses are validated for expected identities,
numeric types, dates, calendar continuity, and totals.

Unexpected data causes generation to fail.

## 5. Data Minimization

Published analytics are limited to:

- Total contribution counts.
- Restricted contribution counts exposed by GitHub.
- Active and inactive days.
- Contribution streaks.
- Daily contribution counts and dates.
- Public repository counts.
- Aggregate public repository language statistics.

Private repository names, files, and source code are
not intentionally collected for publication.

Repository metadata used for eligibility checks is not
written to analytics output.

Restricted contribution counts are viewer-dependent
and must not be interpreted as a complete inventory of
private repository activity.

## 6. SVG Security

Generated SVG files are processed using a restricted
XML validation policy.

Controls include:

- Allowed SVG elements and attributes.
- Rejection of executable SVG elements.
- Rejection of event handler attributes.
- Rejection of external resource references.
- Prohibition of DTD declarations.
- Disabled XML external entity resolution.
- Rejection of unexpected XML node types.
- A maximum file size of 256 KiB per card.

Validation occurs before artifact upload and again
before repository publication.

## 7. Credential Scanning

The scanner checks output files for known credential
formats and runtime secret values supplied to it.

Supported detection categories include GitHub tokens,
cloud access keys, API keys, private key markers,
credential-bearing URLs, and password assignments.

Numeric XML references are decoded for additional checks.

Detection messages report categories and filenames without
intentionally exposing credential values.

The scanner is a defense-in-depth control, not a complete
general-purpose secret detection engine.

## 8. Publication Policy

Exactly four generated files may be published:

- assets/analytics/github-stats.svg
- assets/analytics/development-consistency.svg
- assets/analytics/contribution-activity.svg
- assets/analytics/top-languages.svg

The workflow does not use force push.

Changes are committed using a GitHub Actions bot identity.

No commit is created when generated files are unchanged.

Artifacts are configured for one-day retention.

## 9. Dependency Security

The Node.js application has no external npm dependencies.

GitHub Actions references are pinned to complete commit SHAs.

Dependabot is configured to review GitHub Actions updates
weekly.

Dependency changes require review before integration.

SHA pinning reduces substitution risk but does not guarantee
that the pinned implementation is free of vulnerabilities.

## 10. Security Testing

The local security hardening baseline contains:

| Test group | Passed |
| --- | ---: |
| Existing Node.js regression tests | 22 |
| Additional Node.js security tests | 29 |
| Negative SVG security tests | 12 |
| Total | 63 |

These results represent the verified local baseline.

Live GitHub Actions acceptance testing is required before
the hardened workflow is considered operational.

## 11. Known Limitations

- Pattern-based scanning cannot identify every possible secret.
- Encoded or fragmented credentials may evade detection.
- Public activity data remains publicly accessible.
- Daily contribution histories may persist in Git history.
- Repository-level security settings require separate review.
- Workflow dependencies remain part of the trusted base.
- Full historical secret scanning is a separate audit activity.
- Local test results do not establish live runner compatibility.

## 12. Failure Policy

If validation fails, publication must stop.

Previously published analytics should remain unchanged.

Security failures must be investigated without printing
sensitive credential values or raw API responses.

## 13. Maintenance

Review the security architecture whenever changes affect:

- Workflow permissions.
- API authentication.
- Data collection scope.
- Output schemas.
- SVG rendering.
- Credential detection.
- Artifact handling.
- Third-party GitHub Actions.

Security controls should evolve alongside the application.

## 14. Security Engineering Principles

- Least Privilege
- Defense in Depth
- Secure by Default
- Fail Closed
- Data Minimization
- Credential Isolation
- Deterministic Output
- Controlled Publication
- Continuous Verification
