# Youths VPN

A real, end-to-end WireGuard VPN client for Android.

- **UI**: SvelteKit 5 (runes) + Tailwind CSS 4, built as a static SPA.
- **Packaging**: [Capacitor 8](https://capacitorjs.com) bundles the SPA into an Android app.
- **Tunnel**: the official Apache-2.0 [WireGuard `com.wireguard.android:tunnel`](https://github.com/WireGuard/wireguard-android) library (`GoBackend` / `VpnService`), the same backend shipped in the official WireGuard app.

The web layer only ever renders state and forwards requests. Every state change, byte counter and error originates in the native Android layer and is delivered to the UI through a typed Capacitor plugin (`YouthsVpn`).

## What "no fake VPN" means

- The browser preview (`npm run dev`) reports `disconnected`/`unsupported`. It never fabricates a connection.
- WireGuard **private keys are generated and stored only in the native layer** (Android Keystore, AES-GCM, one key per server). They never cross the JavaScript bridge.
- The UI treats `connecting`/`disconnecting` as user intent only; `connected` is only ever set from a native `vpnStateChanged` event.

## Architecture

```
SvelteKit UI (static SPA, WebView)
  │  typed Capacitor plugin API (connect/disconnect/getState/… + events)
  ▼
YouthsVpnPlugin.kt            android/app/src/main/java/com/youths/vpn/plugin/
  │
  ▼
VpnController.kt              status machine, connect/disconnect/switch, stats polling
  │
  ▼
VpnConfigBuilder.kt           com.wireguard.config.Config from a server profile
  │
  ▼
GoBackend (tunnel library)    wg-go userspace tunnel inside VpnService
```

Key native files:

| File                        | Role                                                                           |
| --------------------------- | ------------------------------------------------------------------------------ |
| `plugin/YouthsVpnPlugin.kt` | Capacitor plugin: JS ⇄ native marshalling, event emission, VPN-permission flow |
| `vpn/VpnController.kt`      | Controller/state machine, `StatsSnapshot`, error-code mapping                  |
| `vpn/VpnConfigBuilder.kt`   | Builds the WireGuard `Config` (interface + peers)                              |
| `vpn/WireGuardKeyStore.kt`  | Per-server private keys in the Android Keystore                                |
| `vpn/ServerProfile.kt`      | Native mirror of the public server profile                                     |

## Development

```sh
npm install
npm run dev          # browser preview (native VPN unavailable, no simulation)
```

### Commands

```sh
npm run check        # svelte-check (types + Svelte diagnostics)
npm run lint         # prettier + eslint
npm test             # vitest (node + browser projects)
npm run build        # production SPA -> build/
```

## Android build

Requirements: **Android Studio** (Android SDK, JDK 17+, Android Gradle Plugin 8.13 / Gradle 8.14.3 — already pinned in `android/`). Compiling the Kotlin/native layer locally requires the Android SDK; the web build itself does not.

```sh
npm run build                 # 1. build the SPA
npx cap sync android          # 2. copy web assets into the Android project
# 3. open android/ in Android Studio and run on a device/emulator, or:
cd android && ./gradlew assembleDebug
```

The app requests Android's VPN consent (`VpnService.prepare`) before the first tunnel start. The VPN service (`com.wireguard.android.backend.GoBackend$VpnService`) is declared in `android/app/src/main/AndroidManifest.xml`.

### Native tests

Frontend tests run with `npm test`. JVM unit tests for the native layer (`VpnConfigBuilder`, `VpnController`) require the Android toolchain — run them in Android Studio or via:

```sh
cd android && ./gradlew test
```

## Configuring a server

1. Copy `.env.example` to `.env` and set `VITE_VPN_SERVER_ADDRESS` + `VITE_VPN_SERVER_PUBLIC_KEY`.
2. Rebuild: `npm run build && npx cap sync android`.

### Minimal WireGuard server (reference)

```ini
# /etc/wireguard/wg0.conf — server side
[Interface]
Address = 10.0.0.1/24
ListenPort = 51820
PrivateKey = <server private key>
# persist client keys and set AllowedIPs for each client

# per client
[Peer]
PublicKey = <client public key shown in the app Settings page>
AllowedIPs = 10.0.0.2/32
```

`VITE_VPN_SERVER_CLIENT_ADDRESS` should be a free address from the server subnet. The app shows the client's generated public key on the Settings page — add it to the server as a `Peer`.

## Security notes

- Only `android.permission.INTERNET` is requested by the app. No storage, location or contact permissions.
- Server profiles and client public keys are public data; private keys never leave the Keystore.
- Backup is disabled (`android:allowBackup="false"`) so private keys are not copied to cloud backups.
