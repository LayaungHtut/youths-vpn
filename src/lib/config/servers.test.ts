import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VPNServer } from '$lib/vpn/types';

// Re-import fresh each time so `import.meta.env` stubs are applied.
describe('server config', () => {
	beforeEach(() => {
		vi.resetModules();
		vi.unstubAllEnvs();
	});

	it('returns a clearly-marked placeholder when no env vars are set', async () => {
		const { devServer, isServerConfigured } = await import('./servers');
		const server = devServer();
		expect(server.address).toContain('CHANGE_ME');
		expect(server.publicKey).toContain('CHANGE_ME');
		expect(isServerConfigured(server)).toBe(false);
	});

	it('builds a server from VITE_VPN_SERVER_* env vars', async () => {
		vi.stubEnv('VITE_VPN_SERVER_ADDRESS', 'vpn.example.com');
		vi.stubEnv('VITE_VPN_SERVER_PUBLIC_KEY', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
		vi.stubEnv('VITE_VPN_SERVER_PORT', '51821');
		vi.stubEnv('VITE_VPN_SERVER_DNS', '9.9.9.9, 8.8.8.8');
		const { devServer, isServerConfigured } = await import('./servers');
		const server = devServer();
		expect(server.address).toBe('vpn.example.com');
		expect(server.port).toBe(51821);
		expect(server.dns).toEqual(['9.9.9.9', '8.8.8.8']);
		expect(isServerConfigured(server)).toBe(true);
	});

	it('rejects placeholder addresses and public keys as unconfigured', async () => {
		const { isServerConfigured, validateServer } = await import('./servers');
		const placeholder = {
			id: 'dev',
			name: 'x',
			country: 'x',
			city: 'x',
			address: 'CHANGE_ME.example.com',
			port: 51820,
			protocol: 'wireguard' as const,
			publicKey: 'CHANGE_ME',
			clientAddress: '10.0.0.2/32',
			allowedIps: ['0.0.0.0/0'],
			dns: ['1.1.1.1'],
			mtu: 1280,
			keepalive: 25
		};
		expect(isServerConfigured(placeholder)).toBe(false);
		// The hostname regex flags the underscore in CHANGE_ME as invalid.
		expect(validateServer(placeholder).map((i) => i.field)).toContain('address');
	});

	it('validates server fields and reports the first issues', async () => {
		const { validateServer } = await import('./servers');
		const issues = validateServer({
			id: 'x',
			name: 'x',
			country: 'x',
			city: 'x',
			address: '',
			port: 0,
			protocol: 'wireguard',
			publicKey: '',
			clientAddress: '',
			allowedIps: ['0.0.0.0/0'],
			dns: ['1.1.1.1'],
			mtu: 100,
			keepalive: 70000
		});
		expect(issues.map((i) => i.field)).toContain('address');
		expect(issues.map((i) => i.field)).toContain('port');
		expect(issues.map((i) => i.field)).toContain('publicKey');
		expect(issues.map((i) => i.field)).toContain('mtu');
		expect(issues.map((i) => i.field)).toContain('keepalive');
	});

	it('persists and reloads saved servers, dropping invalid entries', async () => {
		const storage: Record<string, string> = {};
		const localStorageMock: Storage = {
			getItem: (k) => storage[k] ?? null,
			setItem: (k, v) => {
				storage[k] = v;
			},
			removeItem: (k) => {
				delete storage[k];
			},
			clear: () => {
				Object.keys(storage).forEach((k) => delete storage[k]);
			},
			get length() {
				return Object.keys(storage).length;
			},
			key: (i) => Object.keys(storage)[i] ?? null
		};
		(globalThis as unknown as { localStorage: Storage }).localStorage = localStorageMock;
		const { loadSavedServers, saveServers } = await import('./servers');
		const good = {
			id: 'a',
			name: 'A',
			country: 'x',
			city: 'x',
			address: 'a.example.com',
			port: 51820,
			protocol: 'wireguard' as const,
			publicKey: 'AAAA',
			clientAddress: '10.0.0.2/32',
			allowedIps: ['0.0.0.0/0'],
			dns: ['1.1.1.1'],
			mtu: 1280,
			keepalive: 25
		};
		saveServers([good as unknown as VPNServer, { id: 42 } as unknown as VPNServer]);
		const loaded = loadSavedServers();
		expect(loaded).toHaveLength(1);
		expect(loaded[0].id).toBe('a');
	});
});
