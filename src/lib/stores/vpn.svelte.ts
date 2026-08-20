import { Vpn } from '$lib/vpn/vpn';
import {
	VPN_EVENTS,
	type VpnStateEvent,
	type VpnStatisticsEvent,
	type VpnErrorEvent
} from '$lib/vpn/events';
import type {
	VPNError,
	VPNErrorCode,
	VPNState,
	VPNStatus,
	VPNServer,
	VPNStatistics
} from '$lib/vpn/types';
import { DISCONNECTED_STATISTICS } from '$lib/vpn/types';
import { SvelteMap } from 'svelte/reactivity';

const SELECTED_SERVER_KEY = 'youths-vpn.selected-server';

/**
 * Central VPN state store (Svelte 5 runes).
 *
 * This module NEVER assumes a connection succeeded. Every field is driven by
 * events emitted from the native Android layer (`YouthsVpn` plugin). The only
 * locally-injected values are `connecting`/`disconnecting` (user intent while
 * the native layer reports progress) and the ticking clock used to render
 * session duration.
 */

let initialised = false;
let statTimer: ReturnType<typeof setInterval> | undefined;
let visibilityHandler: (() => void) | undefined;

// Profiles the UI has learned about (user selection, saved servers, requests).
// The native layer only reports a server id/name, so we resolve the full
// profile here to render the dashboard.
const knownServers = new SvelteMap<string, VPNServer>();

function registerServer(server: VPNServer) {
	knownServers.set(server.id, server);
}

function serverFromNative(serverId: string, serverName: string | null): VPNServer {
	const known = knownServers.get(serverId);
	if (known) return { ...known, name: serverName ?? known.name };
	return {
		id: serverId,
		name: serverName ?? serverId,
		country: 'Unknown',
		city: '',
		address: '',
		port: 0,
		protocol: 'wireguard',
		publicKey: '',
		clientAddress: '',
		allowedIps: [],
		dns: [],
		mtu: 1280,
		keepalive: 25
	};
}

const now = $state({ value: Date.now() });

export const vpn = $state<VPNState>({
	status: 'disconnected',
	server: null,
	connectedAt: null,
	error: null,
	statistics: DISCONNECTED_STATISTICS,
	backendVersion: null,
	clientPublicKey: null,
	isNative: Vpn.isNative,
	isSupported: false,
	permission: 'unknown'
});

/**
 * The server the user has selected in the UI. This is a UI preference only and
 * is never treated as proof that a connection exists — the native layer still
 * has to report `connected`.
 */
export const selection = $state<{ server: VPNServer | null }>({ server: null });

export function selectServer(server: VPNServer) {
	registerServer(server);
	selection.server = server;
	try {
		localStorage.setItem(SELECTED_SERVER_KEY, server.id);
	} catch {
		// Non-persistent selection is acceptable (e.g. storage unavailable).
	}
}

export function restoreSelection(servers: VPNServer[]) {
	if (selection.server) return;
	for (const s of servers) registerServer(s);
	try {
		const saved = localStorage.getItem(SELECTED_SERVER_KEY);
		const match = saved ? servers.find((s) => s.id === saved) : undefined;
		selection.server = match ?? servers[0] ?? null;
	} catch {
		selection.server = servers[0] ?? null;
	}
}

function startTicker() {
	if (statTimer) return;
	statTimer = setInterval(() => {
		if (vpn.status === 'connected') now.value = Date.now();
	}, 1000);
}

function stopTicker() {
	if (statTimer) {
		clearInterval(statTimer);
		statTimer = undefined;
	}
}

function applyStatus(
	status: VPNStatus,
	serverId: string | null,
	serverName: string | null,
	connectedAt: number | null
) {
	// The native layer only reports id/name; resolve the full profile (if known)
	// so the dashboard can render without losing the UI configuration.
	if (serverId && (!vpn.server || vpn.server.id !== serverId)) {
		vpn.server = serverFromNative(serverId, serverName);
	}
	vpn.status = status;
	if (connectedAt != null) vpn.connectedAt = connectedAt;
	if (status === 'connected') {
		vpn.error = null;
		startTicker();
	} else if (status === 'disconnected' || status === 'disconnecting') {
		if (status === 'disconnected') vpn.connectedAt = null;
		stopTicker();
	}
	if (status === 'error') stopTicker();
}

function mapNativeError(code: string | undefined, message: string | undefined): VPNError {
	const fallback: VPNErrorCode = 'unknown';
	const known: VPNErrorCode[] = [
		'vpn_permission_denied',
		'vpn_permission_unavailable',
		'server_unreachable',
		'invalid_configuration',
		'authentication_failure',
		'tunnel_failure',
		'network_unavailable',
		'dns_failure',
		'service_stopped',
		'android_vpn_failure',
		'unsupported_android',
		'unsupported'
	];
	const normalized = known.includes(code as VPNErrorCode) ? (code as VPNErrorCode) : fallback;
	return { code: normalized, message: message || 'Unknown VPN error.' };
}

function applyStatistics(stats: VPNStatistics) {
	vpn.statistics = stats;
}

function applyError(error: VPNError) {
	vpn.error = error;
	vpn.status = 'error';
	stopTicker();
}

async function refresh() {
	if (!Vpn.isNative) return;
	try {
		const state = await Vpn.getState();
		if (state) {
			vpn.status = state.status;
			vpn.connectedAt = state.connectedAt;
			vpn.server = state.server ?? vpn.server;
			vpn.backendVersion = state.backendVersion;
			vpn.clientPublicKey = state.clientPublicKey;
			vpn.permission = state.permission;
			vpn.isSupported = state.isSupported;
			if (state.status === 'connected') startTicker();
		}
	} catch {
		// Native plugin not reachable; keep current values.
	}
}

export async function initVpnStore() {
	if (initialised) return;
	initialised = true;

	if (!Vpn.isNative) {
		vpn.isSupported = false;
		vpn.permission = 'unknown';
		return;
	}

	try {
		const support = await Vpn.isSupported();
		vpn.isSupported = support.supported;
	} catch {
		vpn.isSupported = false;
	}

	try {
		const perms = await Vpn.checkPermissions();
		vpn.permission = perms.vpn;
	} catch {
		vpn.permission = 'unknown';
	}

	try {
		const { version } = await Vpn.getBackendVersion();
		vpn.backendVersion = version;
	} catch {
		vpn.backendVersion = null;
	}

	await Vpn.plugin.addListener(VPN_EVENTS.stateChanged, (data: VpnStateEvent) => {
		applyStatus(data.status as VPNStatus, data.serverId, data.serverName, data.connectedAt);
	});

	await Vpn.plugin.addListener(VPN_EVENTS.statisticsChanged, (data: VpnStatisticsEvent) => {
		applyStatistics({
			downloadBytes: data.downloadBytes,
			uploadBytes: data.uploadBytes,
			lastHandshakeMsAgo: data.lastHandshakeMsAgo,
			totalDownloadBytes: data.totalDownloadBytes,
			totalUploadBytes: data.totalUploadBytes
		});
	});

	await Vpn.plugin.addListener(VPN_EVENTS.error, (data: VpnErrorEvent) => {
		applyError(mapNativeError(data.code, data.message));
	});

	// Re-sync when the app returns to the foreground (network may have
	// changed underneath the tunnel; the native layer reports the truth).
	visibilityHandler = () => {
		if (document.visibilityState === 'visible') void refresh();
	};
	document.addEventListener('visibilitychange', visibilityHandler);

	await refresh();
}

export async function connectToServer(server: VPNServer) {
	registerServer(server);
	vpn.server = server;
	vpn.error = null;
	// User intent only; the native layer will confirm or fail.
	vpn.status = 'connecting';
	try {
		await Vpn.connect(server);
	} catch (err) {
		applyError(
			mapNativeError((err as { code?: string })?.code, (err as { message?: string })?.message)
		);
	}
}

export async function disconnectFromServer() {
	vpn.status = 'disconnecting';
	try {
		await Vpn.disconnect();
	} catch (err) {
		applyError(
			mapNativeError((err as { code?: string })?.code, (err as { message?: string })?.message)
		);
	}
}

export async function requestVpnPermission() {
	try {
		const perms = await Vpn.requestPermissions();
		vpn.permission = perms.vpn;
	} catch {
		vpn.permission = 'denied';
	}
}

export function clearError() {
	vpn.error = null;
}

/**
 * Seconds since the native layer reported `connected`, or null. Reading this
 * inside a component's `$derived` keeps it reactive (it reads `now.value`).
 */
export function connectionDurationSeconds(): number | null {
	if (vpn.status !== 'connected' || vpn.connectedAt == null) return null;
	return Math.max(0, Math.floor((now.value - vpn.connectedAt) / 1000));
}

export function formatDuration(totalSeconds: number): string {
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatBytes(bytes: number): string {
	if (bytes <= 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
	return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function clearTimersForTests() {
	stopTicker();
	if (visibilityHandler) {
		document.removeEventListener('visibilitychange', visibilityHandler);
		visibilityHandler = undefined;
	}
}

/** Restores the module to its initial state for tests. Not for production use. */
export function resetStoreForTests() {
	clearTimersForTests();
	initialised = false;
	knownServers.clear();
	selection.server = null;
	now.value = Date.now();
	vpn.status = 'disconnected';
	vpn.server = null;
	vpn.connectedAt = null;
	vpn.error = null;
	vpn.statistics = DISCONNECTED_STATISTICS;
	vpn.backendVersion = null;
	vpn.clientPublicKey = null;
	vpn.isSupported = false;
	vpn.permission = 'unknown';
}
