# Changelog

All notable changes to zylos-wechat will be documented in this file.

## [0.4.102] - 2026-12-30

### Fixed
- Outbound WeChat sends without a `message_id` are reported as not delivered;
  text sends stop before sending later segments, and inbound notices only log a warning (#4).

## [0.4.101] - 2026-12-25

Based on official v0.4.0 (`b5734d9f`).

### Changed

- Inbound messages are delivered to Core before the runtime state file is
  written, so a failed state write (for example a full disk) no longer blocks
  delivery.
- The upgrade source in `SKILL.md` points to this fork.

## [0.4.0] - 2026-12-02

### Added
- Session groups for multi-session Core: each private chat (bot account and
  WeChat user) gets its own Core session group, `dm-<account>:<user>` with the
  single `@` in the user id written as `:`. The group is passed only when
  `c4-receive-options.json` lists `--session-group`; on an older Core,
  c4-receive gets the same arguments as before. An endpoint that cannot be
  mapped is not sent to Core and the user is asked to try again later (#27)
- `scripts/session-group.js <endpoint>` prints the session group of an
  endpoint, for the scheduler (#27)

### Changed
- c4-receive rejections are handled by whether Core stored the message: a
  stored message gets no reply, an unstored one asks the user to try again
  later, and an unknown outcome says the message may not have arrived. Core's
  error text goes only to the log, and typing stops whenever no answer will
  follow (#27)
- c4-receive is retried only when the process never started; any other
  failure is no longer retried, since a retry could store a message twice (#27)

### Fixed
- Message text containing NUL bytes is delivered with the NUL bytes removed;
  other c4-receive argument errors are reported and the user is asked to try
  again later (#27)
- An idle account no longer rewrites `accounts/<id>.sync.json` on every poll
  or `accounts/<id>.runtime.json` every minute; both are written only when
  their content changes, and `updatedAt` now means the last content change (#28)
- Temp files left by an interrupted atomic write in `accounts/` are removed at
  startup when their writer is gone or they are older than 10 minutes (#28)

## [0.3.2] - 2026-07-27

### Fixed
- `getUploadUrl` responses carrying only `upload_full_url` are now accepted;
  the server stopped returning `upload_param`, which made every attachment
  send fail with `ret=undefined errmsg=undefined` (#24)
- CDN upload timeout raised from 15s to 300s; measured CDN throughput is
  ~33 KB/s, so the old limit killed any attachment over roughly 500KB (#24)
- CDN upload retries now share one 300s budget instead of multiplying it
  into a 900s worst case (#24)
- `scripts/send.js` and the poller clients in `src/index.js` now receive the
  configured `wechat.cdnBaseUrl`; both silently used the compiled-in default,
  so a non-default CDN config was ignored on outbound uploads and inbound
  downloads (#24)
- `npm test` no longer short-circuits on the first failing suite, which had
  been hiding newly added tests (#24)

### Security
- `aeskey`, `upload_param` and the CDN grant params are redacted in logs and
  error text; they were reaching debug request logs in plaintext (#24)
- `upload_full_url` is validated as HTTPS on the configured CDN host before
  the encrypted file is POSTed to it (#24)

## [0.3.1] - 2026-05-18

### Fixed
- Post-upgrade hook now backs up `config.json` to
  `config.json.backup.<ISO-timestamp>` before mutation and uses atomic
  write (temp + rename) for the new config (#23)
- Migration failures correctly `process.exit(1)` so they no longer
  silently skip (#23)

### Removed
- Reverted in-config `_legacy_*` field injection
  (`_legacy_dmAllowlist`, `_legacy_c4ReceiveScript`) in favor of
  whole-file backups; the original config schema is preserved (#23)

## [0.3.0] - 2026-05-08

### Added
- Config-driven `channel_version` with env override, replacing hardcoded value (#19)
- `iLink-App-Id` and numeric-encoded `ClientVersion` request headers (#19)
- `bot_agent` field in `base_info` for upstream identification (#19)
- `notifyStart` / `notifyStop` lifecycle hooks for session management (#19)
- Log redaction module (`redact.js`) for sensitive data masking (#19)
- 31 new unit tests for redaction and API client helpers (#19)
- Component development guide (`CLAUDE.md`) (#21)

### Fixed
- Typing indicator not stopping after reply is sent (#16, #19)

## [0.2.1] - 2026-04-01

### Fixed
- Inbound WeChat media messages now download and forward image, file, video, and voice attachments into the existing C4 text bridge format
- Inbound media download now supports `full_url` fallback when encrypted query parameters are insufficient on their own
- Quoted-message media is now detected and forwarded instead of being dropped during inbound dispatch
- Voice messages now prefer `voice_item.text` as the message body and only fall back to `[voice: ...]` attachment forwarding when no transcript is available
- Confirmed login session test fixtures now use relative timestamps so the test suite does not fail after the hard-coded expiry window passes

## [0.2.0] - 2026-04-01

### Added
- Localhost-only admin HTTP control plane for login start/status/cancel/finalize and account health/disconnect
- Login session persistence with staged credentials and 30-minute terminal tombstones
- Runtime health snapshots tracking login health, replyability, and recent inbound/context timestamps
- Replyability refresh based on the latest valid `context_token`

### Changed
- Main runtime now exposes machine-driven account lifecycle control for `coco-dashboard` integration
- Admin token files now self-heal if missing or invalid

### Fixed
- Finalize now preserves `WECHAT_ACCOUNT_CONFLICT` so callers receive the correct 409 conflict semantics

## [0.1.0] - 2026-03-22

### Added
- Component skeleton with zylos-component-template structure
- Interface contract v0.1 (inbound/outbound schema, error codes)
- WeChat iLink Bot API client (`api-client.js`) with real endpoints
- QR code login flow (`qr-login.js`) with retry and 8-min timeout
- Long-poll manager (`poller.js`) with error recovery and session expiry handling
- Multi-account credential and sync state persistence (`account-store.js`)
- Account lifecycle manager (`account-manager.js`)
- Context token cache with disk persistence (`context-tokens.js`)
- AES-128-ECB media encryption/decryption (`media-crypto.js`)
- Media upload pipeline (`media-upload.js`) with CDN encrypt+upload
- Typing indicator manager (`typing.js`) with auto-refresh
- Outbound send script (`scripts/send.js`) supporting text and media
- C4 comm-bridge integration for inbound message dispatch
- SKILL.md with component metadata and lifecycle hooks
- PM2 ecosystem config with proper paths and log files
- Lifecycle hooks (post-install, pre-upgrade, post-upgrade)
- Crypto roundtrip test suite (26 tests)
- Complete API reference documentation (`docs/WECHAT-API.md`)
