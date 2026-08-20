import type { VPNServer } from '$lib/vpn/types';

/**
 * VPN server configuration.
 *
 * The server profile only contains PUBLIC data (endpoint, public keys, DNS,
 * routes). WireGuard private keys are generated and stored in the native
 * Android layer and never appear here.
 *
 * Defaults are injected from `VITE_VPN_SERVER_*` environment variables
 * (see `.env.example`). When no variables are set, a clearly-marked
 * development placeholder is returned so the UI can be developed without a
 * live server — connecting will simply fail until real server details are
 * configured (native error, not a fake success).
 */

export interface ServerValidationIssue {
	field: string;
	message: string;
}

const DEV_SERVER_ID = 'dev-local';

function fromEnv(): VPNServer | null {
	const address = import.meta.env.VITE_VPN_SERVER_ADDRESS as string | undefined;
	const publicKey = import.meta.env.VITE_VPN_SERVER_PUBLIC_KEY as string | undefined;
	if (!address || !publicKey) return null;

	return {
		id: (import.meta.env.VITE_VPN_SERVER_ID as string) || DEV_SERVER_ID,
		name: (import.meta.env.VITE_VPN_SERVER_NAME as string) || 'Test Server',
		country: (import.meta.env.VITE_VPN_SERVER_COUNTRY as string) || 'Development',
		city: (import.meta.env.VITE_VPN_SERVER_CITY as string) || 'Local',
		address,
		port: Number(import.meta.env.VITE_VPN_SERVER_PORT ?? 51820),
		protocol: 'wireguard',
		publicKey,
		clientAddress: (import.meta.env.VITE_VPN_SERVER_CLIENT_ADDRESS as string) || '10.0.0.2/32',
		allowedIps: splitList(import.meta.env.VITE_VPN_SERVER_ALLOWED_IPS as string | undefined, [
			'0.0.0.0/0',
			'::/0'
		]),
		dns: splitList(import.meta.env.VITE_VPN_SERVER_DNS as string | undefined, ['1.1.1.1']),
		mtu: Number(import.meta.env.VITE_VPN_SERVER_MTU ?? 1280),
		keepalive: Number(import.meta.env.VITE_VPN_SERVER_KEEPALIVE ?? 25),
		preSharedKey: (import.meta.env.VITE_VPN_SERVER_PRESHARED_KEY as string | undefined) || undefined
	};
}

function splitList(value: string | undefined, fallback: string[]): string[] {
	if (!value) return fallback;
	return value
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
}

export function devServer(): VPNServer {
	return (
		fromEnv() ?? {
			id: DEV_SERVER_ID,
			name: 'Test Server (not configured)',
			country: 'Development',
			city: 'Local',
			address: 'CHANGE_ME.example.com',
			port: 51820,
			protocol: 'wireguard',
			publicKey: 'CHANGE_ME',
			clientAddress: '10.0.0.2/32',
			allowedIps: ['0.0.0.0/0', '::/0'],
			dns: ['1.1.1.1'],
			mtu: 1280,
			keepalive: 25
		}
	);
}

const STORAGE_KEY = 'youths-vpn.servers.v1';

export function loadSavedServers(): VPNServer[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(isValidServer);
	} catch {
		return [];
	}
}

export function saveServers(servers: VPNServer[]): void {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(servers));
}

export function isServerConfigured(server: VPNServer): boolean {
	return (
		server.address.length > 0 &&
		!server.address.includes('CHANGE_ME') &&
		server.publicKey.length > 0 &&
		!server.publicKey.includes('CHANGE_ME') &&
		server.port > 0 &&
		server.port <= 65535 &&
		server.clientAddress.length > 0
	);
}

export function validateServer(server: VPNServer): ServerValidationIssue[] {
	const issues: ServerValidationIssue[] = [];
	if (!server.address.trim()) issues.push({ field: 'address', message: 'Host is required.' });
	if (!/^[a-zA-Z0-9.-]+$/.test(server.address.trim()) && !isIp(server.address.trim()))
		issues.push({ field: 'address', message: 'Host must be a valid hostname or IP address.' });
	if (!Number.isInteger(server.port) || server.port < 1 || server.port > 65535)
		issues.push({ field: 'port', message: 'Port must be between 1 and 65535.' });
	if (!server.publicKey.trim())
		issues.push({ field: 'publicKey', message: 'Server public key is required.' });
	if (!server.clientAddress.trim())
		issues.push({ field: 'clientAddress', message: 'Client address is required.' });
	if (server.mtu < 576 || server.mtu > 65535)
		issues.push({ field: 'mtu', message: 'MTU must be between 576 and 65535.' });
	if (server.keepalive < 0 || server.keepalive > 65535)
		issues.push({ field: 'keepalive', message: 'Keepalive must be between 0 and 65535.' });
	return issues;
}

function isIp(value: string): boolean {
	return /^(\d{1,3}\.){3}\d{1,3}$/.test(value) || value.includes(':');
}

function isValidServer(value: unknown): value is VPNServer {
	if (typeof value !== 'object' || value === null) return false;
	const s = value as Record<string, unknown>;
	return (
		typeof s.id === 'string' &&
		typeof s.address === 'string' &&
		typeof s.publicKey === 'string' &&
		typeof s.port === 'number'
	);
}
