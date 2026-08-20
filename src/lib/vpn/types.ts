/**
 * Shared types for the VPN layer.
 *
 * The web/UI layer never implements any VPN logic itself: every state change and
 * every byte counter below originates from the native Android `VpnService`
 * implementation (WireGuard) and is delivered to the UI through the Capacitor
 * `YouthsVpn` plugin.
 */

export type VPNStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';

export type VPNProtocol = 'wireguard';

/**
 * A VPN server profile. Contains only non-secret, public configuration.
 *
 * WireGuard private keys are generated and stored natively (Android Keystore)
 * and never cross the JavaScript bridge.
 */
export interface VPNServer {
	/** Stable, url-safe identifier used to scope native key storage. */
	id: string;
	name: string;
	country: string;
	city: string;
	/** WireGuard endpoint host (IP address or DNS name). */
	address: string;
	/** WireGuard endpoint UDP port. */
	port: number;
	protocol: VPNProtocol;
	/** Server public key (base64). Not a secret. */
	publicKey: string;
	/** VPN interface address assigned to this client, e.g. `10.0.0.2/32`. */
	clientAddress: string;
	/** Routes that go through the tunnel, e.g. `['0.0.0.0/0', '::/0']`. */
	allowedIps: string[];
	/** DNS servers pushed through the tunnel, e.g. `['1.1.1.1']`. */
	dns: string[];
	/** Interface MTU. */
	mtu: number;
	/** Persistent keepalive interval in seconds (0 disables). */
	keepalive: number;
	/** Optional pre-shared key (base64). Also not a secret per-peer. */
	preSharedKey?: string;
}

export interface VPNStatistics {
	/** Bytes received through the tunnel for the current session. */
	downloadBytes: number;
	/** Bytes transmitted through the tunnel for the current session. */
	uploadBytes: number;
	/** Milliseconds since the last successful WireGuard handshake, if any. */
	lastHandshakeMsAgo: number | null;
	/** Cumulative bytes across all peers, if more than one peer exists. */
	totalDownloadBytes: number;
	totalUploadBytes: number;
}

export type VPNErrorCode =
	| 'vpn_permission_denied'
	| 'vpn_permission_unavailable'
	| 'server_unreachable'
	| 'invalid_configuration'
	| 'authentication_failure'
	| 'tunnel_failure'
	| 'network_unavailable'
	| 'dns_failure'
	| 'service_stopped'
	| 'android_vpn_failure'
	| 'unsupported_android'
	| 'unsupported'
	| 'unknown';

export interface VPNError {
	code: VPNErrorCode;
	/** Short, user-safe message. Never contains secrets. */
	message: string;
}

export interface VPNState {
	status: VPNStatus;
	/** The server profile the UI intends to use / the native layer is using. */
	server: VPNServer | null;
	/** Epoch milliseconds when the native layer reported `connected`. */
	connectedAt: number | null;
	error: VPNError | null;
	statistics: VPNStatistics;
	/** WireGuard backend version reported by the native layer. */
	backendVersion: string | null;
	/** Client public key for the selected server (safe to display). */
	clientPublicKey: string | null;
	/** True when running inside the native Capacitor app. */
	isNative: boolean;
	/** True when the native VPN plugin is usable on this platform. */
	isSupported: boolean;
	/** VPN permission state reported by Android. */
	permission: 'granted' | 'denied' | 'prompt' | 'unknown';
}

export const DISCONNECTED_STATISTICS: VPNStatistics = {
	downloadBytes: 0,
	uploadBytes: 0,
	lastHandshakeMsAgo: null,
	totalDownloadBytes: 0,
	totalUploadBytes: 0
};
