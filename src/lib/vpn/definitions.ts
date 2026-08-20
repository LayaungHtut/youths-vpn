import type { PluginListenerHandle } from '@capacitor/core';
import type { VPNState, VPNStatistics, VPNStatus, VPNServer } from './types';
import type { VpnErrorEvent, VpnStateEvent, VpnStatisticsEvent } from './events';

export interface VpnConnectOptions {
	/** Server profile. Contains no secrets (see {@link VPNServer}). */
	server: VPNServer;
}

export interface VpnPermissionState {
	vpn: 'granted' | 'denied' | 'prompt';
}

/**
 * Strongly typed contract for the native `YouthsVpn` Capacitor plugin.
 *
 * Every method is implemented by the Kotlin plugin (`YouthsVpnPlugin.kt`).
 * `connect()` accepts only public server metadata; private keys are generated
 * and stored exclusively in the native layer.
 */
export interface VpnPlugin {
	/**
	 * Request the native layer to bring the tunnel up for the given server.
	 * Resolves once the native layer has *started* establishing the tunnel.
	 * Actual outcome is reported asynchronously through `vpnStateChanged` /
	 * `vpnError` events (e.g. `vpn_permission_denied` when Android consent has
	 * not been granted yet — call `requestPermissions()` first).
	 */
	connect(options: VpnConnectOptions): Promise<void>;

	/** Request the native layer to tear the tunnel down. */
	disconnect(): Promise<void>;

	/** Current native status. */
	getStatus(): Promise<{ status: VPNStatus }>;

	/** Full snapshot of the native state machine. */
	getState(): Promise<VPNState>;

	/** Current tunnel byte counters. */
	getStatistics(): Promise<VPNStatistics>;

	/** Whether the native plugin is available/functional on this platform. */
	isSupported(): Promise<{ supported: boolean }>;

	/** WireGuard backend version. */
	getBackendVersion(): Promise<{ version: string | null }>;

	/** Client public key for the given server (safe to expose). */
	getClientPublicKey(options: { serverId: string }): Promise<{ publicKey: string | null }>;

	/** Current Android VPN permission state. */
	checkPermissions(): Promise<VpnPermissionState>;

	/** Prompt the user for Android VPN consent (`VpnService.prepare` flow). */
	requestPermissions(): Promise<VpnPermissionState>;

	addListener(
		eventName: 'vpnStateChanged',
		listener: (data: VpnStateEvent) => void
	): Promise<PluginListenerHandle>;
	addListener(
		eventName: 'vpnStatisticsChanged',
		listener: (data: VpnStatisticsEvent) => void
	): Promise<PluginListenerHandle>;
	addListener(
		eventName: 'vpnError',
		listener: (data: VpnErrorEvent) => void
	): Promise<PluginListenerHandle>;
}
