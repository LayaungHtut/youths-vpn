/**
 * Event names emitted by the native `YouthsVpn` Capacitor plugin.
 */
export const VPN_EVENTS = {
	/** Payload: {@link VpnStateEvent}. Fired on every status transition. */
	stateChanged: 'vpnStateChanged',
	/** Payload: {@link VpnStatisticsEvent}. Fired periodically while connected. */
	statisticsChanged: 'vpnStatisticsChanged',
	/** Payload: {@link VpnErrorEvent}. Fired on failures. */
	error: 'vpnError'
} as const;

export type VpnStateEvent = {
	status: string;
	serverId: string | null;
	serverName: string | null;
	/** Epoch milliseconds the tunnel came up, when connected. */
	connectedAt: number | null;
};

export type VpnStatisticsEvent = {
	downloadBytes: number;
	uploadBytes: number;
	lastHandshakeMsAgo: number | null;
	totalDownloadBytes: number;
	totalUploadBytes: number;
};

export type VpnErrorEvent = {
	code: string;
	message: string;
};
