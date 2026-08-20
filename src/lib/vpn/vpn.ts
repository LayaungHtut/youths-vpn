import { Capacitor, registerPlugin } from '@capacitor/core';
import type { VpnPlugin } from './definitions';
import type { VPNServer } from './types';
import { DISCONNECTED_STATISTICS, type VPNState, type VPNStatus } from './types';

const PLUGIN_NAME = 'YouthsVpn';

/**
 * The native Capacitor plugin. On non-native platforms (plain browser during
 * `npm run dev`) Capacitor provides a proxy that throws for unimplemented
 * calls; we route those through {@link webFallback} instead so the UI can still
 * be developed without faking any VPN behaviour.
 */
const plugin = registerPlugin<VpnPlugin>(PLUGIN_NAME);

export const isNative = () => Capacitor.isNativePlatform();

/**
 * Safe fallback used when running outside the Android app. The UI reports
 * `disconnected` + `unsupported`; it never fabricates a connection.
 */
const webFallback: VpnPlugin = {
	async connect() {
		throw { code: 'unsupported', message: 'VPN is only available inside the Android app.' };
	},
	async disconnect() {},
	async getStatus() {
		return { status: 'disconnected' as VPNStatus };
	},
	async getState() {
		return emptyState();
	},
	async getStatistics() {
		return DISCONNECTED_STATISTICS;
	},
	async isSupported() {
		return { supported: false };
	},
	async getBackendVersion() {
		return { version: null };
	},
	async getClientPublicKey() {
		return { publicKey: null };
	},
	async checkPermissions() {
		return { vpn: 'prompt' };
	},
	async requestPermissions() {
		return { vpn: 'prompt' };
	},
	addListener() {
		// No native events exist on the web; the store keeps its defaults.
		return Promise.resolve({ remove: async () => {} });
	}
};

function emptyState(): VPNState {
	return {
		status: 'disconnected',
		server: null,
		connectedAt: null,
		error: null,
		statistics: DISCONNECTED_STATISTICS,
		backendVersion: null,
		clientPublicKey: null,
		isNative: isNative(),
		isSupported: false,
		permission: 'unknown'
	};
}

/**
 * Public typed API for the SvelteKit layer. Never touches packets, sockets or
 * keys — it only forwards requests to the native plugin and subscribes to its
 * events.
 */
export const Vpn = {
	plugin: isNative() ? plugin : webFallback,
	isNative: isNative(),

	connect(server: VPNServer) {
		return Vpn.plugin.connect({ server });
	},

	disconnect() {
		return Vpn.plugin.disconnect();
	},

	getStatus() {
		return Vpn.plugin.getStatus();
	},

	getState(): Promise<VPNState> {
		return Vpn.plugin.getState();
	},

	getStatistics() {
		return Vpn.plugin.getStatistics();
	},

	isSupported() {
		return Vpn.plugin.isSupported();
	},

	getBackendVersion() {
		return Vpn.plugin.getBackendVersion();
	},

	getClientPublicKey(serverId: string) {
		return Vpn.plugin.getClientPublicKey({ serverId });
	},

	checkPermissions() {
		return Vpn.plugin.checkPermissions();
	},

	requestPermissions() {
		return Vpn.plugin.requestPermissions();
	},

	emptyState
};

export type { VpnPlugin };
