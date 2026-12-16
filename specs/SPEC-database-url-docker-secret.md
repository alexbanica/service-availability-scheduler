# Runtime Docker secrets and split database credentials

Status: Approved

Approval recorded 2026-12-16. The user replied “approve” to the complete updated SPEC.

## Purpose and scope

Allow Service Availability Scheduler to read runtime credentials from Docker-mounted files when their environment settings are absent. Support MariaDB connection URLs with either embedded credentials or a separate username and password. Database configuration applies to server startup and `npm run migrate`. The JWT signing, OneSignal, and reCAPTCHA secrets apply to the server.

The baseline is the shared pool factory in `src/db.ts`, JWT signing setup in `src/service-availability-scheduler.ts`, OneSignal configuration in `src/services/ConfigLoaderService.ts`, and reCAPTCHA verification in `src/services/CaptchaService.ts`. This proposal expands the initial database-only draft.

## Configuration sources

| Environment setting | Mounted file |
| --- | --- |
| `DATABASE_URL` | `/run/secrets/database_url` |
| `DATABASE_USERNAME` | `/run/secrets/database_username` |
| `DATABASE_PASSWORD` | `/run/secrets/database_password` |
| `SESSION_SECRET` | `/run/secrets/session_secret` |
| `ONESIGNAL_REST_API_KEY` | `/run/secrets/onesignal_rest_api_key` |
| `GOOGLE_RECAPTCHA_SECRET_KEY` | `/run/secrets/google_recaptcha_secret_key` |

- Resolve each setting independently. A usable environment value takes precedence and skips the file read for that setting. For database settings, unset and empty environment values enable fallback and nonempty values are passed through as supplied. For the other three credentials, preserve the current environment trimming behavior.
- Read mounted values as UTF-8. For the split database username and password, strip one trailing LF or CRLF and preserve other characters, including spaces and URL-reserved characters. For the database URL and other mounted secrets, trim surrounding whitespace. An empty value after this processing is a configuration error when a file exists.
- Treat a missing mount as an absent setting and apply the requirement for that setting. When a file is consulted and exists but cannot be read or supplies an empty value, report a configuration error. Diagnostics identify the setting and failure without exposing credentials or URLs. A rejected or unusable selected value does not trigger a retry with a lower-priority source.
- Read files directly without exporting values to the process environment. Docker can map a differently named source secret to the fixed target. Apply credential changes by starting new processes with the replacement configuration.

## Database connection behavior

- Support the existing full `DATABASE_URL` with username and password embedded. Keep the existing driver, pool settings, schema initialization, migration tracking, and startup migration flag behavior.
- In split mode, require a `DATABASE_URL` with no embedded username or password, plus both `DATABASE_USERNAME` and `DATABASE_PASSWORD`. For example, use `mysql://db:3306/sas` as the URL. Pass the separate credentials as literal values while preserving the URL's database, host, port, and connection options.
- Reject any combination of embedded credentials and either separate setting. Reject a partial separate pair before connecting. A URL without embedded credentials and with neither separate setting continues through the legacy URL-only path. A missing URL fails before connecting.
- Server startup and standalone migrations share these rules.

## Application credentials

- Resolve `SESSION_SECRET` from its environment setting or mount. If both are absent, retain the development and test default where currently permitted. Normal server startup requires the secret.
- Resolve `ONESIGNAL_REST_API_KEY` only when `ONESIGNAL_APP_ID` enables OneSignal. In enabled mode the key remains required at startup. Disabled mode does not read the key file.
- Resolve `GOOGLE_RECAPTCHA_SECRET_KEY` for verification when the public site key is configured. A missing secret or unusable mount keeps verification unavailable through the existing response behavior. A file read or configuration failure must not disclose credentials to the caller. When the public site key is absent, skip the secret read.

## Boundaries and documentation

Secret provisioning, live credential rotation, deployment changes, and other environment settings are outside scope. HTTP routes and API contracts remain the same, so Swagger and HTTP examples need no update.

Update the README and repository configuration guidance with precedence, mount targets, required combinations, and placeholder examples for embedded and split database configuration. Document access requirements for both entry points. Docker documents mount targets in its [Swarm secrets guide](https://docs.docker.com/engine/swarm/secrets/).

## Acceptance and validation

- Against a disposable database, run startup and standalone migrations with a legacy environment URL, a mounted full URL, split values supplied through environment and files, and a mix of environment and file sources. Verify literal passwords containing URL-reserved characters and mounted files ending with a newline.
- Verify environment precedence with conflicting mounts, fallback on empty environment settings, and no retry after a selected credential fails. Exercise partial and mixed database credentials, missing required values, unreadable mounts, and empty files. Check emitted diagnostics for credential disclosure.
- Verify production JWT configuration via a mount and preservation of the development default when both sources are absent. Verify OneSignal enabled and disabled configuration and reCAPTCHA verification setup without live provider requests, using controlled local smoke checks.
- Run the repository build and lint checks. Use disposable runtime smoke checks for credential loading under the domain-only automated test policy.
