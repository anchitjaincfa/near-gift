# Security, threat model, privacy, and retention

Status: baseline for the reviewed demo; production requires an owner-approved risk assessment, data map, vendor review, incident exercise, and legal review.

## Security and privacy objectives

1. A user can access only the workspace, organization, order, and purpose allowed by their role.
2. Recipient identity, address, contact details, traits, notes, photos, and block/refusal choices are minimized and never repurposed for marketing or adverse scoring.
3. Template, quote, price, approval, custody, payment, ledger, and policy facts cannot be silently rewritten.
4. Duplicate, reordered, replayed, or forged commands/events cannot cause duplicate money movement or fulfillment.
5. Demo/preview can never send live messages, dispatch a courier, or move money.
6. Recovery is possible with an auditable chain while retention remains bounded.

## Data classification

| Class | Examples | Default handling |
|---|---|---|
| Restricted recipient data | Exact address/unit/access instructions, phone/email, block/refusal, hospital/location details, gift note, packed/delivery evidence | Field encryption where feasible; purpose-scoped access; no analytics/logging; shortest retention |
| Restricted financial/auth | Provider tokens/IDs, disputes, risk evidence, sessions, MFA, secret material | Tokenize; never store card data; strict service/role access; redact logs |
| Confidential commercial | Quotes, costs, commission, waiver counter, ledger, merchant contracts, operator notes | Workspace/org-scoped; immutable facts; audited export |
| Internal operational | Queue state, reason codes, performance metrics, incident links | Least privilege; aggregate before broad reporting |
| Public | Published merchant/template marketing fields explicitly approved | Integrity/moderation controls; still workspace-bound before publication |

## Trust boundaries and assets

Boundaries: anonymous browser to web; authenticated users to API; sender/merchant/courier/operator role changes; one workspace to another; API to database/object store/cache; application to worker; outbox to provider; provider webhook to inbound endpoint; analytics/logging pipeline; CI/preview to staging; staging to production; administrator to secret/control plane.

Critical assets: recipient safety and location, payment/ledger correctness, authentication/session tokens, workspace separation, immutable price/version/approval history, merchant capacity, courier custody, photos, provider credentials, audit trail, block/refusal confidentiality, and production feature gates.

## Threats and controls (STRIDE-informed)

### Identity spoofing and session abuse

Threats: credential stuffing, stolen merchant/operator sessions, sender guessing another order, courier links forwarded, forged webhook/provider events.

Controls: passkeys or strong MFA for privileged users, secure HttpOnly/SameSite cookies, CSRF protection, short operator elevation, session rotation/revocation, risk-based rate limits, single-purpose expiring courier access, webhook signatures and timestamp windows, secret rotation, generic account responses, and audited login/elevation.

### Authorization and tenant escape

Threats: insecure direct object reference, horizontal merchant access, cross-workspace background job, cache/index/object-key leak, operator overreach, analytics joining recipient data.

Controls: workspace context required at repository/service boundary; composite tenant keys/constraints; role and resource-policy checks per command/query; deny by default; cross-workspace tests for every route/job; workspace-prefixed cache/search/storage; short signed URLs bound to object/audience; masked support views; reasoned PII reveal; no production super-admin browsing without break-glass controls.

### Tampering and races

Threats: changing a selected template/price, approving an old packed photo, double-selecting the last item, cancellation/pickup races, ledger editing, fake delivery state, late event regression.

Controls: immutable `TemplateVersion`/`PriceQuote`; hashes and references; expected-version CAS; reservation locking; transition guards; append-only ledger/audit/inbox; packed-version-bound approval; custody checkpoints; idempotency keys with payload hash; outbox; dedupe; reconciliation; clock and policy versions.

### Repudiation

Threats: disputes over selection, substitution, approval, cancellation, handoff, refund, operator override, or recipient preference.

Controls: actor/time/version/reason audit; immutable pricing and policy snapshots; notification attempt evidence; private photo/proof metadata; provider IDs; balanced ledger links. Audit data is not made public and does not justify excessive retention.

### Information disclosure

Threats: exact address in logs/analytics, merchant sees address too early, sender learns recipient blocked them, exposed photo URL, EXIF/geolocation, access note in notifications, secrets in client bundles, support exports.

Controls: structured allowlisted logging; analytics schema lint; reveal-on-purpose; stage-based data release; neutral block/refusal copy; private object storage; MIME/signature/size validation, malware scan and safe transcode stripping metadata; short signed URLs; CSP; secrets server-side; export watermark/encryption/expiry; redaction tests.

### Denial of service / abuse

Threats: fake requests fan out to merchants, image bombs, notification spam, inventory hoarding, repeated address checks, webhook floods, queue starvation.

Controls: quotas and rate limits by identity/device/network; request verification; bounded merchant fan-out; reservation TTL and per-sender caps; upload limits/transcode; queue partitioning/backpressure; circuit breakers; webhook size/rate/signature checks; bot and anomaly rules; merchant pause/capacity.

### Elevation and supply chain

Threats: vulnerable dependency/action, malicious preview, leaked token, overprivileged CI, fake adapter accidentally replaced by live, operator arbitrary refund.

Controls: pinned actions/dependencies and review bots; SAST/dependency/secret/license scans; least-privilege OIDC deployments; protected environments and branches; preview isolation; no production secrets in preview; provider mode allowlist compiled/configured fail-closed; refund permissions, bounded policy calculator and dual control; artifact provenance/SBOM.

### Safety, fraud, harassment

Threats: unwanted gifts used to locate/contact a recipient, abusive note, prohibited item, fraudulent card, friendly fraud, hospital policy breach, allergen/food harm, courier unsafe drop, discriminatory merchant or recipient scoring.

Controls: note/content moderation and reporting; recipient block/refusal with the same neutral delayed no-match experience, pre-capture release/no charge and post-capture full refund; no block reason shared; prohibited-goods taxonomy; template moderation and disclosures; hospital/access checks; food/allergen pilot gate; fraud velocity/device/payment rules with human appeal; leave-safe consent/policy; do not infer sensitive traits; never train on recipient content.

## Privacy lifecycle

### Collection and purpose

Collect sender identity/contact, structured request, minimum recipient delivery data, quote/fulfillment facts, and legal/operational records. Explain purpose at collection. Avoid free text where structured tags suffice. An opt-in sender reminder may store occasion type and a sender-entered calendar date; that date is not recipient DOB, must not be used to infer age or identity, and must not be joined into a recipient profile. Do not collect recipient DOB, medical condition, contacts, persistent profile, or precise location history. `get-well` is an occasion, not medical data; free text is treated as restricted and discouraged. Recipient traits, notes, photos, addresses, block/refusal facts, and delivery evidence are never used to train a model.

### Stage-based disclosure

- Before merchant confirmation: merchant receives only coarse service area, occasion, budget and minimized traits. Merchant never receives recipient name, exact address/unit/access instructions, contact, or note at this stage, including after sender selection while authorization/confirmation is pending.
- After merchant confirmation: merchant receives only the minimum packing/label and promise information required for fulfillment.
- Assigned courier: pickup and drop-off minimum plus time/access instructions; no sender traits, rationale, price/ledger or recipient block reason.
- Operator: masked fields by default; reveal only for an open case and logged purpose.
- Analytics: categorical event, workspace/environment, timings, amounts/bands, state/reason; exclude exact address, notes, names, contact, image URL, tokens and raw event payload.

### Consent and preferences

Consent is granular, versioned, timestamped, and withdrawable. Transactional delivery processing is separated from marketing. Sender occasion retention is opt-in and stores a sender-owned occasion type/calendar date, not recipient DOB or a hidden recipient profile. Auto-approval consent is captured at selection with policy version and may not be inferred from inactivity. A recipient block is a restricted recipient-owned operational preference, honored across future matching under a privacy-preserving key and never used for marketing, model training, or risk scoring. A one-off refusal is order-scoped evidence, expires under its own short retention row, and is never promoted into a persistent block/profile. Pre-selection blocks use the same anti-enumeration delay and neutral copy as later refusal/block outcomes.

### Subject requests and deletion

Provide identity verification, export, correction, marketing opt-out, and deletion workflows appropriate to applicable law. A data map links subject IDs to stores. A recipient block is excluded from sender export, correction, and deletion because it belongs to the recipient; it may be removed only on a verified recipient request or overriding legal obligation. Deletion removes or irreversibly anonymizes in-scope content and object data, invalidates URLs/caches/search, and records a non-identifying completion tombstone. Financial/audit/legal records retained by obligation are minimized, access-restricted, and separated from product use. Backups age out; they are not restored into normal product use without replaying deletions and recipient-owned blocks.

## Proposed retention schedule

Counsel must approve jurisdictions and exact periods. These are conservative product defaults, not legal conclusions.

| Data | Demo default | Candidate live default | Disposal |
|---|---:|---:|---|
| Auth sessions, reset/MFA challenges | scenario/workspace life; challenges ≤ 1 hour | session ≤ 30 days; challenges ≤ 1 hour | revoke and hard delete; retain security event without token |
| User identity and workspace membership | delete with demo workspace | account life + 30 days after closure | delete identifiers; retain required restricted transaction references |
| Sender profile defaults | delete with demo workspace | account life; delete within 30 days of verified request | hard delete or anonymize subject link |
| Opt-in sender occasion type/calendar date | delete with demo workspace or consent withdrawal | until withdrawal/account deletion; annual reminder review | hard delete; never preserve as recipient DOB/profile |
| Draft request not submitted | 24 hours | 7 days | hard delete |
| Unmatched/expired request traits, note, address | 7 days | 30 days | delete content; retain aggregate outcome only |
| Completed request structured traits | 7 days after scenario reset | 30 days after completion | delete recipient-linked fields; retain coarse aggregate bands |
| Recipient exact address/contact/access data | 7 days after scenario reset | 30 days after completion; shorter where possible | field erase/key destruction; invalidate caches/search |
| Gift note/free text | 7 days | 30 days after completion | hard delete; never use for training |
| Recipient-owned block key | workspace life | while necessary to honor block; periodic necessity review | keyed pseudonym; exclude from sender DSR; remove only for verified recipient request or overriding legal obligation |
| One-off recipient refusal event (not a block) | 7 days after scenario reset | 30 days after order physical resolution or dispute close | delete event detail/reason; retain only aggregate refusal outcome; never promote to persistent block/profile |
| Merchant organization, location, staff and contract records | delete with demo workspace | relationship life + approved contractual/statutory period | remove staff identifiers promptly; restricted archive then purge |
| Template version/components/moderation facts | workspace life | publication/merchant relationship life + 1 year proposed | delete content/object; retain minimal hash/version if required |
| Template marketing photo | workspace life | publication life + 30 days | delete object and derivatives |
| MerchantAsk, quote and held reservation | 7 days after reset | 90 days after expiry/close | delete request traits; retain commercial/version IDs as required |
| Order state, immutable price snapshot and fulfillment timestamps | delete with demo workspace | statutory/contract period set by counsel | strip recipient content; restricted archive then purge |
| Packed photo | 7 days | 30 days after completion; extend only for open dispute | delete object and derivatives |
| Delivery proof/location detail | 7 days | 90 days; extend only for open dispute/insurance | delete object/location detail; retain coarse outcome/time |
| Payment method/provider token | fake token removed with workspace | provider token until transaction risk window/account closure | delete/revoke token; never store card data |
| Payment projection/provider identifiers | delete with demo workspace | dispute/chargeback period set by counsel/provider | restricted archive then purge |
| Ledger, tax, receipt and transaction records | fake data removed with demo workspace | statutory period set by counsel, commonly multi-year | minimize subject link; restricted archive, then defensible deletion |
| Raw inbound webhook/provider payload | 7 days | 30 days, redacted/encrypted | purge payload; retain provider ID/hash/status for dedupe period |
| Outbox, idempotency key and delivery-attempt payload | 7 days after terminal delivery | 90 days after terminal state | purge payload; retain non-PII key/hash/result as needed for dispute window |
| Notification body/contact snapshot | 7 days | 30 days after send | delete body/contact; retain channel/template/outcome |
| Recovery/operator notes | 7 days after case close | 90 days after close; extend only for dispute/legal hold | delete free text/evidence; retain reason/outcome aggregate |
| Fraud/risk/moderation evidence | 7 days after case close | period approved by risk/privacy, proposed 180 days | delete raw evidence; retain versioned decision/outcome where lawful |
| Consent and privacy-request evidence | scenario/workspace life | obligation period set by counsel | restricted archive then purge |
| Security/domain audit events | 30 days | 1 year online plus approved archive if needed | minimize identifiers; integrity-preserving purge |
| Application logs/traces | 7 days | 30 days; restricted security logs up to 90 days | rolling purge; no request bodies/recipient PII |
| Product analytics | scenario/workspace life | 13 months aggregate; no recipient PII/small sensitive cohorts | aggregate/anonymize then purge |
| Backups | 7 days | 35 days proposed | encrypted expiry; deletion and recipient-block replay after restore |

Retention jobs are commands with dry-run, count/age assertions, legal-hold exclusion, audit, retries, and metrics. No broad recursive deletion by unresolved prefix.

## Security verification plan

- Route and job authorization matrix, negative by default.
- Cross-workspace ID fuzzing, object URL and export tests.
- Concurrency/property tests for selection, approval, cancellation, pickup, capture and refund.
- Webhook signature, replay, duplicate and out-of-order tests.
- Log/analytics snapshot checks for restricted-field names and values.
- Upload polyglot, MIME mismatch, decompression/image bomb, EXIF and malware tests.
- CSRF, XSS, injection, SSRF, open redirect, CSP and dependency checks.
- Secret scan and proof that demo builds contain no live provider endpoints/credentials.
- Restore drill plus deletion replay; incident tabletop for recipient safety and payment ambiguity.

## Incident priorities

P0: active cross-workspace/PII exposure, live money/message/courier action from demo, credential compromise, ledger corruption, or credible recipient safety threat. Contain immediately, preserve minimal evidence, rotate/revoke, stop affected workflows, notify incident/privacy/legal owners, and follow breach/contract timelines. Never place sensitive details in a broad incident channel.

## Residual risks / pilot blockers

Merchant-of-record/tax, live payment/chargeback model, 10DLC and messaging consent, courier contracts/custody/insurance, food/allergen and hospital policy, fraud staffing, legal retention periods, breach notification, accessibility, and privacy notices remain unresolved. Passing demo security tests does not clear them.
