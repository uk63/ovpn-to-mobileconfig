# ovpn-to-mobileconfig

Convert a self-contained OpenVPN client configuration (`.ovpn`) into an Apple configuration profile (`.mobileconfig`) for OpenVPN Connect on iOS/iPadOS, with optional VPN On Demand and Wi-Fi SSID exclusions. Use the browser Web UI or the optional Node.js CLI.

[日本語](README.ja.md)

## Features

- Generate an unsigned XML configuration profile locally, without third-party runtime packages.
- Configure automatic connection on Wi-Fi or all networks, or disable On Demand for manual connection.
- Disconnect on selected Wi-Fi SSIDs, before evaluating the general connection rule.
- Preserve inline certificates, keys and repeated directives using OpenVPN Connect's vendor format.
- Customize the profile name, organization and identifier.
- CLI: refuse to overwrite existing files; create output with mode `0600` on POSIX.

**Status:** Release candidate (`0.5.2`). The converter and generated plist structure have automated tests. Installation, connection and network transitions on current iOS/iPadOS with OpenVPN Connect have not yet been verified. Do not treat this tool as a production-ready VPN deployment or a kill switch.

## Web UI (recommended for iPhone and iPad)

Open the published GitHub Pages site (`https://OWNER.github.io/ovpn-to-mobileconfig/`, once enabled). No Node.js, Python installation or account is required. The site uses plain HTML, CSS and JavaScript, with no backend or external libraries.

1. Select a self-contained `.ovpn` file or paste its contents (UTF-8, up to 2 MiB).
2. Choose Wi-Fi only, all networks or manual mode. Enter any excluded SSIDs, one per line, and optionally change profile details.
3. Select **Generate profile**, review the profile name, connection policy, excluded SSIDs, number of remote entries and private-key presence, then select **Download .mobileconfig**. The file is generated locally with the `application/x-apple-aspen-config` MIME type. On supported browsers, **Share / Save to Files** is also available. Changing any input invalidates the generated output.
4. On iOS/iPadOS, open the downloaded file and check Settings for a downloaded profile; install it only after reviewing it. See [Apple's instructions](https://support.apple.com/102400).

**Important:** browser-created Blob downloads may be handled as ordinary files rather than immediately triggering the iOS profile installer. Actual iPhone/iPad installation and VPN behavior have not been verified. If necessary transfer the generated file securely from a trusted computer; do not upload it to a public profile hosting service. The output is unsigned and may contain private keys.

The app does not upload configurations, use analytics, store them in browser storage or contact third-party services. Use a trusted copy of the site; the hosting provider can still see normal page requests, and downloaded files or OS sharing destinations are outside the app's control. Clear the form when finished. No offline PWA installation is provided.

### Publish or self-host the Web UI

In GitHub repository **Settings → Pages**, choose **Deploy from a branch**, select `main` (or your default branch) and `/docs`, then save. See [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). There is no build step. For another static host, serve the contents of `docs/` over HTTPS with `.mjs` files served as JavaScript. Do not place real `.ovpn` or `.mobileconfig` files there.

To preview locally with Node.js 22+ (optional static server only), from the repository root:

```sh
node serve.mjs
# or: npm run serve
```

Open `http://127.0.0.1:8000/` on the same computer. By default the server binds only to loopback. To preview from another device on a trusted LAN:

```sh
npm run serve -- --host 0.0.0.0 --port 8080
# Or bind only to a specific local address:
node serve.mjs --host 192.168.1.100 --port 8080
# Optional: allow a custom DNS name or reverse proxy Host header:
npm run serve -- --host 0.0.0.0 --allowed-host vpn.example.test
```

Open the printed LAN URL (for example `http://192.168.1.100:8080/`) from the other device. Allow the chosen TCP port through the firewall only on the intended network. `--host` accepts literal IPv4/IPv6 addresses; `::` listens on IPv6 only. `--port` defaults to 8000 (0 selects a free port). `--allowed-host` is repeatable; an explicit `name:port` matches that authority only, while a bare name matches either no port or the actual listening port. Wildcard binds automatically allow local IPs in the selected family at startup (excluding IPv6 link-local addresses); restart after address changes. Arbitrary Host values are rejected. Use `node serve.mjs --help` for details.

The server serves only four public assets and has no upload or conversion API. It is an HTTP preview, not a production server. Use a trusted HTTPS static host or HTTPS reverse proxy for remote or sensitive use: HTTP does not protect the delivered application from modification in transit, and browser sharing features can require HTTPS. Host validation is not authentication. Opening `index.html` via `file://` may not work due to module loading restrictions.

## CLI (optional)

Node.js 22 or later is required for CLI use only. No npm packages or build step are required. From a source checkout:

```sh
node cli.mjs client.ovpn
node cli.mjs client.ovpn --on-demand all --exclude-ssid "Home WiFi"
```

On POSIX, `./cli.mjs client.ovpn` also works if the executable bit is preserved and `node` is on PATH. The CLI imports the exact same `docs/converter.mjs` as the Web UI. Python, uv and pip are no longer needed to run the converter.

If you prefer a named command, install from the repository root with npm (optional):

```sh
npm install -g .
ovpn-to-mobileconfig client.ovpn
```

You may also install a locally built archive using `npm pack` followed by `npm install -g ./ovpn-to-mobileconfig-0.5.2.tgz`. Uninstall with `npm uninstall -g ovpn-to-mobileconfig`. The package is marked private to prevent accidental npm registry publication; it is not registered on npm. Do not install an unverified package by name. Use a user-writable npm prefix instead of elevating privileges merely to install this utility.

Linux, macOS and Windows are intended targets. Linux with Node.js 22 is tested locally; the cross-platform CI matrix is configured but not yet run remotely.

## Quick start

From the checkout (or use `ovpn-to-mobileconfig` instead of `node cli.mjs` if installed):

```sh
node cli.mjs client.ovpn \
  --name "My VPN" \
  --exclude-ssid "Home WiFi" \
  --exclude-ssid "Office, 5G" \
  -o client.mobileconfig
```

On Windows, run the command on a single line or use your shell's line-continuation syntax.

When no output path is given, `client.ovpn` produces `client-ovpn.mobileconfig` alongside the input. Existing outputs are never overwritten; choose another path or remove an old file yourself after checking it.

### Connection policies

| `--on-demand` | Excluded Wi-Fi | Other Wi-Fi | Cellular / other networks |
| --- | --- | --- | --- |
| `wifi` (default) | Disconnect | Connect | Disconnect |
| `all` | Disconnect | Connect | Connect |
| `off` | Not applicable | Manual | Manual |

These are generated rule intentions, not a guarantee that a connection succeeds or that traffic is blocked during transitions. SSIDs are not authenticated network identities; a network can imitate an excluded SSID. Avoid exclusions when that risk is unacceptable.

```sh
# Connect on all networks except a specified Wi-Fi network
node cli.mjs client.ovpn --on-demand all --exclude-ssid "Home"

# Generate a normal profile without automatic connection
node cli.mjs client.ovpn --on-demand off -o manual.mobileconfig

# Set a custom, reusable profile identifier
node cli.mjs client.ovpn --identifier com.example.vpn.office --organization "Example Org"
```

### CLI reference

| Argument | Description |
| --- | --- |
| `INPUT` | Regular UTF-8 `.ovpn` file (maximum 2 MiB) |
| `-o`, `--output PATH` | Output file path; default: `<input stem>-ovpn.mobileconfig` |
| `--name NAME` | Profile and VPN display name; default: input filename stem |
| `--organization NAME` | Optional organization metadata |
| `--identifier ID` | Reverse-DNS-style profile identifier; generated uniquely if omitted |
| `--on-demand {off,wifi,all}` | Connection policy; default: `wifi` |
| `--exclude-ssid SSID` | Wi-Fi network to disconnect on; repeat for each SSID; not valid with `off` |
| `--legacy-vendor-marker` | Experimental compatibility with the original script: emit `vpn-on-demand=0` even with On Demand enabled |
| `-h`, `--help` | Show help |
| `-v`, `--version` | Show version |

A comma in an SSID is literal; pass each SSID separately. UUIDs are newly generated on each run, even with a fixed identifier. A fixed identifier is useful for distinguishing or targeting profile updates, but replacement behavior should be verified with the deployment method.

## Install on an iPhone or iPad

1. Install OpenVPN Connect from the App Store.
2. Generate a profile from your own VPN configuration.
3. Transfer it privately to the device (for example, using AirDrop). Open the file and follow the profile installation prompts in Settings, typically under **General > VPN & Device Management**.
4. Inspect the profile and install it only if you trust its contents. It is unsigned.
5. Select the intended VPN configuration; verify manual connection, then On Demand behavior on Wi-Fi and cellular. If installation or connection fails, consult the OpenVPN Connect log and remove the profile in Settings if necessary.

For unattended connection, OpenVPN's documentation specifies an autologin profile that does not require interactive credentials. Password-based, encrypted-key, MFA and SAML profiles may need user interaction and are not guaranteed to work with On Demand. Use `--on-demand off` if appropriate. The converter warns for some obvious non-autologin inputs; it cannot determine authentication requirements from a file alone.

## Compatibility and limitations

- Target: OpenVPN Connect on iOS/iPadOS (`net.openvpn.connect.app`). The generated payload uses `AuthenticationMethod=Password` and embedded key/cert material, following the vendor's inline-profile example. The historical On Demand instructions describe certificate authentication with a separate PKCS#12 payload; the combination of inline credentials and Apple On Demand rules used here remains unverified on real devices.
- Normal profiles use the vendor marker `vpn-on-demand=0`; On Demand profiles omit it by default. The legacy flag preserves the original behavior for comparative testing only. It is not a compatibility guarantee.
- Inline sections supported by the converter: `ca`, `cert`, `key`, `tls-auth`, `tls-crypt`, `tls-crypt-v2`, `extra-certs`, `crl-verify`. Conversion support does not establish OpenVPN Connect support for every option or format.
- At least one `remote` directive is required. Repeated directives become numbered vendor keys. Quoted arguments and literal backslashes are retained through encoding. `# OVPN_ACCESS_SERVER_KEY=value` metadata is mapped to its vendor key.
- External certificate/key files, `auth-user-pass` credential files, inline username/password sections, PKCS#12 payloads, included configs, `<connection>` blocks, TAP and known desktop/script directives are unsupported and rejected. The tool never opens referenced files. Most `setenv opt` directives are rejected; `setenv opt block-outside-dns` is passed through.
- Other syntactically acceptable directives are passed through as strings; this is not a full OpenVPN parser or validator. It does not verify certificates, private keys, server reachability, all option-specific arguments, or option interactions. Review client compatibility, especially repeated options and ordering across different directive types.
- No automatic signing, encryption, MDM deployment, Always On VPN, kill switch, or traffic-leak prevention. The tool leaves `IncludeAllNetworks` disabled and does not modify routing or cryptographic options to make a connection succeed.

## Security and privacy

Input and output may contain private keys, usernames, tokens, VPN endpoints or other sensitive information. The conversion runs locally without network requests. The output is plain XML, not encrypted; signing alone would not encrypt it. Keep both files private, use secure transfer, and remove them when no longer needed. CLI output permissions are restricted at creation on POSIX; browser downloads use browser/OS defaults. Windows ACLs are inherited from the destination directory. The `.gitignore` excludes common sensitive file extensions, but it cannot protect files already tracked or secrets saved under other names. Never commit real VPN profiles, keys or credentials.

The bundled `examples/example.ovpn` is a synthetic syntax example only. It contains no valid certificate or key and cannot connect to a VPN.

## Development

```text
cli.mjs               Node.js CLI adapter (arguments, file I/O)
serve.mjs             Optional static preview (loopback by default)
docs/converter.mjs    Shared conversion engine
docs/app.mjs          Browser UI adapter
docs/index.html       Static Web UI
docs/style.css        Styles
package.json          Optional npm command registration and test scripts
tests/                Regression fixtures, CLI and browser tests
```

The runtime has no third-party dependencies. Run `npm test` or `node --test tests/converter.test.mjs tests/cli.test.mjs tests/serve.test.mjs` with Node.js 22+. No `npm install` is needed. The frozen `tests/golden.json` fixture preserves 55 cases from the former Python implementation with UUIDs normalized. `python3 tests/check_plist.py` independently parses generated XML and compares all 55 cases using Python's standard `plistlib` (development-only). The old Python conversion code is removed. On macOS, `plutil -lint client.mobileconfig` is an additional syntax check, not device validation.

See [REVIEW.md](REVIEW.md) for design decisions and the device-validation checklist. To test the browser UI, install Playwright and Chromium in an isolated Python development environment and run `python tests/browser_smoke.py`. Python is not required for the CLI, the browser UI, the local preview server, or the Node tests. The local Chromium test was blocked by the environment navigation policy; remote CI and physical iOS remain unverified.

## References

- [OpenVPN Connect: Using Mobileconfig Profiles](https://openvpn.net/connect-docs/mobileconfig-profile/)
- [OpenVPN Connect: VPN On Demand](https://openvpn.net/connect-docs/vpn-on-demand/)
- [OpenVPN Connect: Unsupported Directives](https://openvpn.net/connect-docs/directives-not-supported/)
- [Apple: VPN On Demand rule ordering](https://developer.apple.com/documentation/networkextension/nevpnmanager/ondemandrules)
- [Apple: VPN payload settings](https://developer.apple.com/documentation/devicemanagement/vpn/vpn-data.dictionary)

## Responsible use

This project is intended for legitimate VPN configuration and network administration. Respect the privacy and security of others, comply with applicable laws, and verify generated profiles before installation. This guidance does not add restrictions to the MIT License.

## License

Licensed under the [MIT License](LICENSE). This software is provided without warranty. This is an independent utility and is not affiliated with Apple or OpenVPN Inc.

