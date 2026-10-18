# Deployment guide

## Intent

Deploy a private, synthetic-data demo to Vercel/managed dependencies without enabling live payments, messaging, couriers, or merchant operations. This guide describes controls the implementation must satisfy; exact commands and environment names should follow the selected stack once code exists.

## Environment model

- `preview`: Vercel Preview deployment per PR/branch; isolated demo workspace/data namespace; fake providers; automatic expiry.
- `demo`: the Vercel **Production deployment target** hosts the stable reviewed URL, but runtime `APP_MODE=demo`; it uses synthetic seeds, fake providers, controlled reset/fake clock, and access control. “Production” in Vercel means stable hosting only, never live commerce.
- `staging`: a **separate Vercel project** from preview/demo may prove payment feasibility in a payment-provider sandbox only, with its own database, storage, auth audience, secrets and domain. Messaging and courier remain fake; no real recipients/orders.
- `live`: no Vercel project, deployment environment, domain, credentials, database, or provider connection exists. A future live system must be a separately created project after every gate and ADR-001 are resolved.

Each environment uses distinct database, object prefix/bucket, cache namespace, auth audience, encryption/secrets, analytics destination and webhook secret. Preview/demo and sandbox staging are separate Vercel projects and may not share deploy tokens or data stores. The workspace schema/type contains only `demo|staging`; `live|production` cannot be stored. Build configuration accepts only `APP_MODE=demo` in the preview/demo project and `APP_MODE=staging` in the separate sandbox project. `APP_MODE=live`, `production`, an unknown value, or any mode/project/provider mismatch fails the build. A top-level/module-load assertion in every serverless function repeats the check before handler export, so a forbidden build cannot load or bind a network port. Demo banners and metadata must be unmistakable.

## Required services

- Vercel project linked to the private GitHub repository.
- Managed relational database with TLS, connection pooling, backups and point-in-time recovery appropriate to environment.
- Private object storage with CORS allowlist, encryption, lifecycle rules and short signed URLs.
- Worker/queue/timer runtime; do not rely on request handlers for durable timers.
- Error/metrics/log service configured with allowlisted fields and environment separation.

Use provider fakes in preview/demo. Before ADR-001 is resolved, staging may add only a restricted payment-provider sandbox for technical feasibility. SMS/email and courier integrations remain fake; no real contact or dispatch is allowed.

## GitHub and CI controls

Protect `main`: pull request, required checks, current review, no force push/deletion, resolved conversations and linear/signed history where practical. Scope GitHub/Vercel installation to this private repository. Use OIDC/managed integration instead of long-lived deployment tokens when supported.

Required checks:

- formatting/lint/type/build;
- unit, integration, contract and 26 scenario suites;
- database migration up/down or forward/compatibility checks;
- concurrency, ledger and workspace-isolation tests;
- dependency/license, SAST and secret scans;
- privacy telemetry schema scan;
- accessibility/core-browser smoke;
- generated artifact/SBOM and fake-provider assertion.

No forked/untrusted preview receives secrets. Dependency updates and CI actions are pinned/reviewed.

## Configuration inventory

Names are illustrative; values belong in Vercel/managed secret stores, never Git/source/client bundles.

- App: environment/mode, canonical URL, release SHA, demo workspace/seed version.
- Database: pooled runtime URL and restricted migration URL.
- Auth: issuer/client/server secret, cookie signing/rotation, MFA/operator policy.
- Storage: bucket/endpoint/service identity, signing key/URL lifetime, scan/transcode service.
- Worker/queue: broker/claim/retry/dead-letter settings.
- Crypto: field-encryption KMS key references, not raw keys when avoidable.
- Observability: DSN/write-only keys, sampling and redaction policy.
- Provider adapters: explicit `fake`; scenario control secret scoped to demo controller.
- Feature flags: money/message/courier live flags do not exist in preview/demo; the separate staging project exposes only payment sandbox mode. `APP_MODE=demo` is mandatory for the Vercel Production target; forbidden live/production mode fails build and function/module load, with startup rejection as defense in depth.

Build-time schema validation and each serverless function’s top-level load guard validate project identity, allowed mode, provider types, database, storage and workspace. They explicitly reject `APP_MODE=live`/`production`; runtime startup retains a redundant assertion. CI builds/loads each allowed configuration, asserts forbidden modes fail both build and isolated function import, proves the staging sandbox project is distinct, and scans output/client source maps for server secrets.

## Database migrations

Use reviewed, forward-compatible migrations. Separate schema deployment from traffic switch where needed: expand columns/tables, deploy compatible code, backfill with bounded jobs, verify, then contract later. Never rewrite immutable quotes, template versions, ledger, inbox, outbox or audit history. Migration role is not the runtime role. Backups/restores include deletion replay and invariants.

## Preview deployment flow

1. PR checks build with fake provider modules and no production secrets.
2. Provision or select an isolated preview database/schema and storage prefix.
3. Run migrations with restricted migration identity.
4. Seed a unique workspace with synthetic merchants, templates, clock and 26 scenarios.
5. Deploy web and worker pinned to the same release SHA/schema compatibility.
6. Run smoke and isolation checks against the URL; verify banner and provider egress block.
7. Post preview URL/status to the PR without exposing credentials.
8. On close/expiry, revoke links/tokens, destroy synthetic namespace using explicit target assertions, and preserve only privacy-safe CI results.

## Stable demo promotion

Promote an already-tested artifact/release rather than rebuilding from mutable dependencies. Acquire demo change window, back up/reset deterministic data, migrate, deploy worker/web, run smoke scenarios, then switch stable alias. Roll back traffic to the prior compatible artifact on failure; if a migration is not backward compatible, keep traffic closed and execute the reviewed forward repair. Never restore an older database over newer ledger/audit facts.

## Vercel checklist

- Private GitHub project connection and least-privilege team access.
- Preview deployment access control enabled; robots/noindex and no public indexing.
- Region aligned with database and approved data location.
- Framework build/output/runtime versions pinned.
- Sensitive environment variables scoped by environment; preview lacks live values.
- Server functions have time/memory limits and do not implement durable work inline.
- Domains/TLS/HSTS and security headers configured; CSP tested.
- Logs use allowlist/redaction and avoid request bodies/headers by default.
- Cron endpoints authenticated, idempotent and only enqueue durable jobs; fake clock jobs isolated.
- Stable demo URL shows build SHA, mode, synthetic-data notice and reset provenance in an operator-only diagnostics view.

## Post-deploy verification

Confirm health/readiness, release SHA and migrations; workspace isolation; worker/outbox flow; private photo URL access/expiry; fake payment authorization/capture/refund; fake courier milestones; neutral block/refusal; analytics/log redaction; ledger balance; retention scheduling; and core accessibility. Run scenario 1 plus high-risk scenarios 4, 10, 14, 18, 24 and 26 before assigning the stable alias.

## Rollback and kill switches

Provide narrowly scoped flags for new request intake, merchant asks, selection/authorization, merchant confirm, courier assignment, pickup/capture and notifications. Safety/refund/support access must remain available when intake is off. Demo has an immediate global provider egress deny. Rollback application artifact only when schema-compatible; otherwise use forward fix. Record actor, reason, time and impact for every switch.

## Live-system prohibition

The stable Vercel URL is hosted on Vercel’s Production target while running `APP_MODE=demo`; it is not a pilot or live system. No live Vercel project currently exists. Do not add live secrets, remove synthetic-only labels, accept real recipient data, invite real merchants/couriers, send real SMS/email, or dispatch couriers because deployment succeeds. A separate live project may be created only after signed pilot-gate evidence, resolved ADR-001, security/privacy approval and an operational go/no-go.
