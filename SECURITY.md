# Security Policy

## Overview

This repository contains a professional GitHub profile
and a self-maintained profile analytics automation system.

Security, data minimization, least-privilege access,
and controlled publication are core design principles.

## Supported Versions

Security maintenance applies to the current main branch.

| Version | Supported |
| --- | --- |
| Current main | Yes |
| Historical revisions | No |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately.

Do not publish credentials, access tokens, sensitive data,
or exploit details in public GitHub issues.

Contact the repository owner through the professional
contact channel listed on the GitHub profile.

## Data Privacy

The analytics system processes GitHub-visible contribution
statistics and public repository language metadata.

It does not intentionally collect or publish:

- Private repository source code.
- Private repository names.
- Database credentials.
- Customer or business records.
- Personal access tokens.
- Raw authenticated API responses.

Anonymous contribution counts and daily activity statistics
are intentionally published as profile analytics.

## Authentication

GitHub Actions uses its repository-scoped, temporary
GITHUB_TOKEN.

Personal access tokens are not required by the production
workflow.

Credentials must never be committed to this repository.

## Security Controls

- Least-privilege workflow permissions.
- Separate generation and publication jobs.
- SHA-pinned GitHub Actions.
- Strict API data validation.
- Public repository eligibility checks.
- SVG element and attribute allowlists.
- XML external entity and DTD protection.
- Automated credential pattern scanning.
- Runtime credential exposure checks.
- Controlled artifact publication.
- Automated security regression tests.

See [Security Architecture](docs/SECURITY-ARCHITECTURE.md)
for implementation details and known limitations.

## Security Limitations

Automated security controls reduce risk but do not provide
an absolute guarantee against vulnerabilities or disclosure.

Security-sensitive changes require review and testing
before publication.
