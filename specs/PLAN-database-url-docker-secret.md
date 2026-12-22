# Implement Docker-first runtime secrets and split database credentials

Status: Approved

Approval recorded 2026-12-16. The user replied “approve” to the reviewed Docker-first implementation PLAN.

## Approved specification

[Docker-first runtime secrets and split database credentials](SPEC-docker-first-runtime-secrets.md), approved 2026-12-16. SHA-256 `8f473dfb047d79b0b178f9e7ebcdc14b11b668f47a2550778abf0fbe2e43ee7a`. This PLAN supersedes the earlier environment-first draft at this path. The replacement SPEC link describing an earlier proposed PLAN resolves to this same path, whose draft was revised after the precedence correction. Transfer this PLAN and the approved Docker-first SPEC as the effective pair. Also copy and commit the immutable [environment-first predecessor SPEC](SPEC-database-url-docker-secret.md) as a reference, verifying SHA-256 `49ea458a937572daae1d5a98d07af02313da0597ba55ee898730d9f6dcd23723`. It is outside edit ownership and remains in the invoking checkout. Implement the approved behavior and named patterns. Investigate only integration details, direct dependencies, and credible regressions. Use the implementation amendment path if new evidence changes approved behavior or the plan.

## Workspace and delivery

The invoking checkout is `/home/alexbanica/workspace/service-availability-scheduler`, on `main` at `b67ce59aebec46d6515b1fa6e3d36259d177c519` during planning. Read `~/workspace.md` before implementation. Use `/tmp/agent-worktrees/service-availability-scheduler/runtime-docker-secrets` and deliver branch `feature/runtime-docker-secrets` to `origin/feature/runtime-docker-secrets`. Refresh the remote delivery ref and use it if present, otherwise refresh and use `origin/main`, falling back to `origin/master` only if main is absent. Record the ref and SHA. A failed fetch, unexpected dirty state, collision, or unsafe registration blocks affected execution. If the exact planned path is registered but absent, remove only that registration non-forcibly, verify removal and then recreate from the verified base. Create new work detached, then create the branch immediately before first commit after verifying local absence and no attachment. If the remote branch already exists, verify its head and any local branch match before using it. Resume any published checkpoint on the delivery ref after verifying ancestry and attachment, fast-forward only.

Capture invoking checkout identity, branch, HEAD, both artifact paths, bytes, hashes, index and HEAD state. Verify byte-identical transfer of the approved pair. After the first verified authorized commit containing both files, preflight both origin paths against captured state and perform guarded origin cleanup before publication. Retain capture, commit proof and cleanup outcome in workflow recovery evidence. Preserve unrelated work. If state is ambiguous, stop the affected action. A publication failure retains the local branch/SHA and recovery evidence. Retry only after verifying the commit, pair, cleanup result and safe remote state.

Parent owns integration, formatting, commits and non-force push of accepted source, docs and artifacts. No merge, release or live rollout is authorized. Verify the configured upstream and remote SHA after push. Record each checkpoint with next work and verified Git state. An incomplete authorized checkpoint is DRAFT with concrete missing evidence and next action. Retain the delivery checkout and detach it after a verified checkpoint push. Terminal delivery requires acceptance, required validation and assurance, documentation reconciliation, and verified publication, or a DRAFT report identifying the blocked criteria and exact local/remote state.

## Execution and assurance

Use Full assurance because this changes executable configuration for secrets, including JWT signing. The units share credential-loading infrastructure and do not introduce interacting business-domain rules. Planning architect review is inapplicable. Integrated code review and final independent QA are required. No contract reviewer is triggered because the HTTP and event contracts stay the same. No security reviewer was requested.

Assign bounded developer units below with five-minute limits and exact ownership. Complete U1 before U2 and U3. U2 and U3 may edit concurrently after U1, with integration and repository-wide checks serialized by the parent. U4 runs after integrated review, correction, and final QA.

| Unit | Ownership | Completion and evidence |
| --- | --- | --- |
| U1 | New `src/services/RuntimeSecret.ts` | Read the named mount first and consult the environment only for a missing mount. Apply the specified normalization for each source and setting. Distinguish an absent mount from blank or unreadable content without including values in errors. Keep the helper independent of caller-specific enablement and accept the environment injected by the existing reCAPTCHA service. Verify source precedence and normalization with disposable smoke inputs. |
| U2 | `src/db.ts` | Keep the shared pool factory and both entry points. Resolve all three settings before opening the pool. Detect credentials in URL authority and driver credential query options, preserve unrelated options, and supply literal split credentials through mysql2 options. Preserve the legacy URI path. Sanitize configuration errors from parsing and pool setup that could echo the URI. Verify both entry points with the database matrix below. |
| U3 | `src/service-availability-scheduler.ts`, `src/services/ConfigLoaderService.ts`, `src/services/CaptchaService.ts` | Wire JWT, OneSignal and reCAPTCHA at their existing configuration boundaries and preserve feature gating and reCAPTCHA unavailable responses. Verify consumer-specific behavior with the server matrix below. |
| U4 | `README.md`, `AGENTS.md` | Documentation writer synchronizes configuration guidance with validated behavior, including fixed targets, process access, required combinations and placeholder usage. No Swagger or HTTP example changes because their contracts are unaffected. |

Use the installed mysql2 URI/options behavior as evidenced by `node_modules/mysql2/lib/connection_config.js`: the URI parser populates credentials from userinfo and query options, and explicit truthy driver options take precedence. Review the integrated diff and validation evidence against the approved pair. Parent consolidates supported findings, delegates an in-scope correction batch and reruns affected checks before final QA. Repeat the assurance cycle only for qualifying confirmed failures under the implement workflow. After QA and corrections, run the documentation unit and verify its output.

## Validation

- Development runs `npm run lint` and fixes all reported issues. Serialize its auto-fixing runs. Parent runs `npm run build`, `npm test`, `npm run format` before commit, and `git diff --check`. Inspect formatting changes and preserve unrelated paths. Recheck affected validation if formatting changes accepted source.
- For database smoke checks, use a temporary isolated MariaDB instance with generated disposable credentials and Linux containers with read-only mounts at the specified targets. Exercise server start and `npm run migrate` with legacy environment URL, mounted full URL, split environment inputs, split mounts, and mixed setting sources. Include trailing LF/CRLF and a literal reserved-character password. Confirm database connectivity and migration outcomes. Exercise mount precedence, environment fallback on a missing file, and no retry after a selected credential fails, partial/mixed credentials, and missing, unreadable, and blank mounts. Use a non-root process for unreadable mounts. Inspect output for dummy credential or full URL disclosure. Clean up only the created disposable resources.
- Exercise JWT startup with a mounted key and the existing local default with neither source. Exercise OneSignal enabled, disabled and missing-key behavior without live provider calls. Exercise reCAPTCHA verify wiring with controlled local inputs and the existing injectable fetch, including the unavailable path. Check signature use, feature gating, source precedence, and safe output. Run these checks as disposable operator smoke commands, without adding automated non-domain tests.
- Final QA verifies the approved matrix using independently selected inputs and records exact commands, outcomes, and any dependencies preventing execution. The local Docker socket denied access during planning. Use an authorized disposable Docker environment and verify its endpoint before any mutation. If that environment or required tooling is unavailable, complete independent checks and record the missing evidence as DRAFT.
- Before staging verify accepted paths, no credentials or generated bundles, and exact approval artifacts. Validate staging, commit, transfer cleanup, upstream and publication as specified above.

## Requirement-to-delivery trace

| SPEC anchor | Delivery and evidence |
| --- | --- |
| Configuration sources table and bullet 1 | U1–U3. Verify mapped targets, mount precedence, missing-file environment fallback, and unchanged normalization of environment values. |
| Configuration sources bullet 2 | U1–U3. Verify trimming for URLs and app keys, one LF/CRLF for split credentials, and preservation of other characters. |
| Configuration sources bullet 3 | U1–U3. Verify absent, unreadable, empty and rejected inputs, no retry, safe diagnostics, and reCAPTCHA unavailability. |
| Configuration sources bullet 4 | U1–U3. Inspect direct file reads, fixed targets, no environment writes, and credential resolution on new processes. |
| Database behavior bullet 1 | U2. Run legacy URL matrix and inspect existing pool options, initialization, migration tracking, and startup flag integration. |
| Database behavior bullet 2 | U2. Run split mode with literal values and verify host, port, database and unrelated URI options. |
| Database behavior bullet 3 | U2. Verify partial and mixed rejection before connection, missing URL errors, and legacy URL-only handling when both separate settings are absent. |
| Database behavior bullet 4 | U2. Run startup and standalone migration matrix against the shared pool factory. |
| Application credentials bullet 1 | U3. Verify mounted JWT signing key, environment fallback, missing production key, and existing development/test default. |
| Application credentials bullet 2 | U3. Verify required OneSignal key in enabled mode and skipped lookup in disabled mode. |
| Application credentials bullet 3 | U3. Verify reCAPTCHA secret lookup with the site key, skipped lookup without it, and safe unavailable results. |
| Boundaries and documentation | U4 and parent scope inspection. Check placeholder examples, mount access, unchanged API contract and deployment exclusion. |
| Acceptance bullet 1 | U2 and QA run both entry points with legacy and split inputs, reserved characters and newline-bearing files. |
| Acceptance bullet 2 | U1–U3 and QA exercise precedence, error cases and credential-safe output. |
| Acceptance bullet 3 | U3 and QA exercise JWT, OneSignal and reCAPTCHA with disposable inputs and controlled verification. |
| Acceptance bullet 4 | Parent records build, lint, test, format, and diff checks. QA records smoke evidence. No new non-domain test source. |

## Planning readiness

Independent plan-readiness review SAS-PLAN-R2 verified the approved SPEC and reviewed PLAN digests, the Docker-first behavior, trace, ownership, sequencing, validation, assurance, and delivery. The earlier review finding on coarse trace anchors was resolved and independently verified in R2. R2 identified that delivery needed the predecessor SPEC and a clear description of the reused PLAN link. The delivery section now includes immutable byte-verified predecessor transfer and identifies this path as the revised draft. The approved SPEC bytes and acceptance scope are preserved. Disposable runtime checks remain implementation evidence.
