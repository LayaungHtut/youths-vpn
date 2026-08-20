import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration.
 *
 * The SvelteKit frontend is a static SPA shell (see `vite.config.ts` -> adapter-static).
 * All actual VPN functionality lives in the native Android layer and is reached through
 * the custom `YouthsVpn` plugin.
 *
 * `webDir` points at the SvelteKit production output directory (`npm run build`).
 */
const config: CapacitorConfig = {
	appId: 'com.youths.vpn',
	appName: 'Youths VPN',
	webDir: 'build',
	android: {
		// Keep the WebView on https; never downgrade to cleartext http.
		allowMixedContent: false
	},
	server: {
		androidScheme: 'https'
	}
};

export default config;
