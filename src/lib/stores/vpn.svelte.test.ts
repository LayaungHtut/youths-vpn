import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as store from '$lib/stores/vpn.svelte';
import type { VpnPlugin } from '$lib/vpn/definitions';
import type { VPNState, VPNStatus, VPNServer } from '$lib/vpn/types';

const { capturedListeners, pluginMock } = vi.hoisted(() => {
	const capturedListeners: Record<string, (data: unknown) => void> = {};
	const pluginMock = {
		addListener: vi.fn((eventName: string, listener: (data: unknown) => void) => {
			capturedListeners[eventName] = listener;
			return Promise.resolve({ remove: () => Promise.resolve() });
		}),
		connect: vi.fn((_args: { server: VPNServer }) => Promise.resolve()),
		disconnect: vi.fn(() => Promise.resolve()),
		getStatus: vi.fn((): Promise<{ status: VPNStatus }> =>
			Promise.resolve({ status: 'disconnected' })
		),
		getState: vi.fn(() =>
			Promise.resolve({
				status: 'disconnected' as const,
				server: null,
				connectedAt: null,
				error: null,
				statistics: {
					downloadBytes: 0,
					uploadBytes: 0,
					lastHandshakeMsAgo: null,
					totalDownloadBytes: 0,
					totalUploadBytes: 0
				},
				backendVersion: 'test-1.0',
				clientPublicKey: null,
				isNative: true,
				isSupported: true,
				permission: 'granted' as const
			} as VPNState)
		),
		getStatistics: vi.fn(() =>
			Promise.resolve({
				downloadBytes: 0,
				uploadBytes: 0,
				lastHandshakeMsAgo: null,
				totalDownloadBytes: 0,
				totalUploadBytes: 0
			})
		),
		isSupported: vi.fn(() => Promise.resolve({ supported: true })),
		getBackendVersion: vi.fn(() => Promise.resolve({ version: 'test-1.0' })),
		getClientPublicKey: vi.fn((_args: { serverId: string }) =>
			Promise.resolve({ publicKey: null })
		),
		checkPermissions: vi.fn((): Promise<{ vpn: 'granted' }> => Promise.resolve({ vpn: 'granted' })),
		requestPermissions: vi.fn((): Promise<{ vpn: 'granted' }> =>
			Promise.resolve({ vpn: 'granted' })
		)
	} satisfies Partial<VpnPlugin>;
	return { capturedListeners, pluginMock };
});

vi.mock('$lib/vpn/vpn', () => ({
	Vpn: {
		isNative: true,
		plugin: pluginMock,
		connect: (server: VPNServer) => pluginMock.connect({ server }),
		disconnect: () => pluginMock.disconnect(),
		getStatus: () => pluginMock.getStatus(),
		getState: () => pluginMock.getState(),
		getStatistics: () => pluginMock.getStatistics(),
		isSupported: () => pluginMock.isSupported(),
		getBackendVersion: () => pluginMock.getBackendVersion(),
		getClientPublicKey: (serverId: string) => pluginMock.getClientPublicKey({ serverId }),
		checkPermissions: () => pluginMock.checkPermissions(),
		requestPermissions: () => pluginMock.requestPermissions(),
		emptyState: (): VPNState => ({
			status: 'disconnected',
			server: null,
			connectedAt: null,
			error: null,
			statistics: {
				downloadBytes: 0,
				uploadBytes: 0,
				lastHandshakeMsAgo: null,
				totalDownloadBytes: 0,
				totalUploadBytes: 0
			},
			backendVersion: null,
			clientPublicKey: null,
			isNative: true,
			isSupported: false,
			permission: 'unknown'
		})
	}
}));

const server: VPNServer = {
	id: 'dev-local',
	name: 'Test Server',
	country: 'Development',
	city: 'Local',
	address: 'vpn.example.com',
	port: 51820,
	protocol: 'wireguard',
	publicKey: 'pubkey',
	clientAddress: '10.0.0.2/32',
	allowedIps: ['0.0.0.0/0'],
	dns: ['1.1.1.1'],
	mtu: 1280,
	keepalive: 25
};

describe('vpn store', () => {
	beforeEach(() => {
		store.resetStoreForTests();
		Object.keys(capturedListeners).forEach((k) => delete capturedListeners[k]);
	});

	afterEach(() => {
		store.clearTimersForTests();
	});

	it('starts disconnected and never assumes a connection', () => {
		expect(store.vpn.status).toBe('disconnected');
		expect(store.vpn.connectedAt).toBeNull();
	});

	it('reflects native permission + support after init', async () => {
		await store.initVpnStore();
		expect(store.vpn.isSupported).toBe(true);
		expect(store.vpn.permission).toBe('granted');
		expect(store.vpn.backendVersion).toBe('test-1.0');
	});

	it('sets connecting on connect but only reports connected from native events', async () => {
		await store.connectToServer(server);
		expect(pluginMock.connect).toHaveBeenCalled();
		expect(store.vpn.status).toBe('connecting');
		expect(store.vpn.status).not.toBe('connected');

		// The native layer reports success via the event bus.
		await store.initVpnStore();
		capturedListeners['vpnStateChanged']!({
			status: 'connected',
			serverId: 'dev-local',
			serverName: 'Test Server',
			connectedAt: 1700000000000
		});
		expect(store.vpn.status).toBe('connected');
		expect(store.vpn.connectedAt).toBe(1700000000000);
		expect(store.vpn.server?.id).toBe('dev-local');
	});

	it('reacts to native disconnect events', async () => {
		await store.initVpnStore();
		capturedListeners['vpnStateChanged']!({
			status: 'connected',
			serverId: 'dev-local',
			serverName: 'Test Server',
			connectedAt: 1700000000000
		});
		capturedListeners['vpnStateChanged']!({
			status: 'disconnected',
			serverId: null,
			serverName: null,
			connectedAt: null
		});
		expect(store.vpn.status).toBe('disconnected');
		expect(store.vpn.connectedAt).toBeNull();
	});

	it('maps native error events to a user-safe error state', async () => {
		await store.initVpnStore();
		capturedListeners['vpnError']!({
			code: 'vpn_permission_denied',
			message: 'Android VPN permission has not been granted.'
		});
		expect(store.vpn.status).toBe('error');
		expect(store.vpn.error?.code).toBe('vpn_permission_denied');
		expect(store.vpn.error?.message).toContain('permission');
	});

	it('keeps statistics updated from native events only', async () => {
		await store.initVpnStore();
		capturedListeners['vpnStatisticsChanged']!({
			downloadBytes: 1024,
			uploadBytes: 512,
			lastHandshakeMsAgo: 200,
			totalDownloadBytes: 1024,
			totalUploadBytes: 512
		});
		expect(store.vpn.statistics.downloadBytes).toBe(1024);
		expect(store.vpn.statistics.uploadBytes).toBe(512);
		expect(store.vpn.statistics.lastHandshakeMsAgo).toBe(200);
	});

	it('sends disconnecting intent on disconnect', async () => {
		await store.disconnectFromServer();
		expect(pluginMock.disconnect).toHaveBeenCalled();
		expect(store.vpn.status).toBe('disconnecting');
	});

	it('formats durations and byte counts deterministically', () => {
		expect(store.formatDuration(65)).toBe('01:05');
		expect(store.formatDuration(3725)).toBe('1:02:05');
		expect(store.formatBytes(0)).toBe('0 B');
		expect(store.formatBytes(1536)).toBe('1.5 KB');
		expect(store.formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
	});
});
