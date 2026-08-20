import { describe, expect, it } from 'vitest';
import { Vpn } from './vpn';
import type { VPNServer } from './types';

// In a plain Node/Vitest environment there is no Capacitor runtime, so the
// module must select the web fallback. It must never pretend a connection
// exists.
describe('vpn web fallback', () => {
	it('reports non-native and unsupported', () => {
		expect(Vpn.isNative).toBe(false);
	});

	it('returns disconnected state and empty statistics', async () => {
		const state = await Vpn.getState();
		expect(state.status).toBe('disconnected');
		expect(state.isNative).toBe(false);
		expect(state.isSupported).toBe(false);
		expect(state.statistics.downloadBytes).toBe(0);
		expect(state.statistics.uploadBytes).toBe(0);
	});

	it('refuses to connect outside the Android app', async () => {
		await expect(Vpn.connect({} as unknown as VPNServer)).rejects.toMatchObject({
			code: 'unsupported'
		});
	});

	it('reports permission as prompt without ever granting it', async () => {
		const perms = await Vpn.checkPermissions();
		expect(perms.vpn).toBe('prompt');
		const requested = await Vpn.requestPermissions();
		expect(requested.vpn).toBe('prompt');
	});

	it('provides a no-op listener registration', async () => {
		const handle = await Vpn.plugin.addListener('vpnStateChanged', () => {});
		expect(typeof handle.remove).toBe('function');
	});
});
