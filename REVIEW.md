# Review and release readiness

## Current architecture (0.5.2)

- Static Web UI under `docs/` is the primary interface. GitHub Pages or an equivalent HTTPS static host needs no build step or backend.
- `docs/converter.mjs` is the only conversion engine; `docs/app.mjs` and `cli.mjs` are platform-specific input/output adapters. No Python converter, shell wrapper, XML template or runtime package dependencies remain.
- Node.js 22+ direct CLI execution is the default. npm command registration is optional and the package remains private. Python is used only for independent plist checks and optional browser automation.
- `serve.mjs` is an optional local static preview, bound to 127.0.0.1 by default, with optional explicit IP binding and strict Host allowlisting, and a fixed public asset list, GET/HEAD only, no upload/convert API, no-store and restrictive response headers. It is not a production web server.
- Preserve Wi-Fi-only On Demand as the default; SSID disconnect precedes general rules. The `all` and `off` modes and experimental legacy marker remain available. This does not implement a kill switch.

## 0.5.2 preview server update

- Added `--host` and repeatable `--allowed-host` options; `--port` and loopback-only defaults are preserved. Wildcard bind enumerates local interface addresses at startup, and IPv6 binding is IPv6-only. Explicit alias ports are matched exactly. Host validation is not authentication.
- No change to conversion behavior, public asset list, or browser-side processing. The preview remains HTTP-only; HTTPS hosting is recommended for sensitive use.

## 0.5.1 licensing update

- Adopted the standard MIT License, with non-binding responsible-use guidance in both READMEs and matching npm metadata. The copyright notice uses a project-contributor designation; the repository owner may replace it with the appropriate copyright holder before publication. No conversion behavior changed.

## 0.5.0 changes and review

| Area | Change |
| --- | --- |
| UI | Generate a profile, review a summary, then explicitly download or share; input edits and Clear invalidate generated output. No raw vendor values or key text are included in the summary. |
| Shared validation | UTF-8 input limit of 2 MiB for both interfaces; CLI reads a bounded amount from a regular file. |
| Local development | Optional zero-dependency Node static server; no need for Python to preview the UI. |
| Documentation | Web-first instructions in English/Japanese; removed obsolete Python CLI references and updated examples. |
| Compatibility | Retained the 55 frozen normalized plist expectations from v0.3.0; no intended VPN payload or credential-format changes. |
| Distribution | Private npm metadata; no publishing, bundler or install step required. |

Original Bash issues addressed across revisions: unsafe shell eval and XML interpolation; incorrect On Demand rule order; duplicate directive keys; fixed organization/SSID values; path dependence; unprotected output. See README for supported and unsupported directives. The tool is not a comprehensive OpenVPN parser or validator.

## Local validation

- Linux, Node.js 22.16.0, npm 10.9.2: 72 Node tests passed, including CLI output protection, preview summary, input size, static server behavior, IPv4 wildcard and explicit binding, IPv6 loopback, Host aliases and invalid options.
- Independent Python `plistlib` check: all 55 frozen CLI/plist cases passed.
- Package installation tested from a local npm archive without network access in the previous release; the current archive is rebuilt.
- Chromium UI test remains blocked by the environment (`ERR_BLOCKED_BY_ADMINISTRATOR` on loopback navigation). Updated smoke test is configured in CI, not claimed as passed. Physical Safari, iOS profile installation, remote CI and macOS/Windows remain unverified.

## Release gates

- [ ] Record iOS/iPadOS and OpenVPN Connect versions and server configuration.
- [ ] Validate Safari download, share and Settings installation with a private test profile.
- [ ] Verify manual connection and actual traffic; test Wi-Fi-only, all-network and exclusion rules, including transitions and cellular.
- [ ] Compare legacy marker versus default; confirm credential handling with unattended connections. Historical vendor On Demand documentation describes separate PKCS#12 certificate authentication; this tool's inline method remains unverified.
- [ ] Test server failure, sleep/wake, airplane mode, DNS/routing, repeated remotes, and fixed identifier update/removal.
- [ ] Run remote CI across Linux/macOS/Windows and browser smoke tests.
- [x] Select MIT License and add license metadata.
- [ ] Verify the copyright-holder designation and confirm repository contents contain no real credentials; deploy Pages and publish only when ready.

The app does not send profile contents to a server. Downloaded files are unsigned, unencrypted and may contain secrets; hosting origin and browser/device still need to be trusted. SSID matches are not network authentication. PWA, signing, external-file embedding and PKCS#12 support are intentionally deferred.
