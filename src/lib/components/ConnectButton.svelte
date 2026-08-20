<script lang="ts">
	import { vpn, connectToServer, disconnectFromServer } from '$lib/stores/vpn.svelte';
	import { isServerConfigured } from '$lib/config/servers';
	import type { VPNServer } from '$lib/vpn/types';

	let { server }: { server: VPNServer } = $props();
</script>

{#snippet label()}
	{#if vpn.status === 'disconnected'}
		<span>Connect</span>
	{:else if vpn.status === 'connecting'}
		<span>Connecting…</span>
	{:else if vpn.status === 'connected'}
		<span>Disconnect</span>
	{:else if vpn.status === 'disconnecting'}
		<span>Disconnecting…</span>
	{:else}
		<span>Retry</span>
	{/if}
{/snippet}

{#snippet spinner()}
	{#if vpn.status === 'connecting' || vpn.status === 'disconnecting'}
		<svg class="size-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
			<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
		</svg>
	{/if}
{/snippet}

<button
	type="button"
	disabled={!vpn.isSupported || (!isServerConfigured(server) && vpn.status === 'disconnected')}
	onclick={() => {
		if (
			vpn.status === 'connected' ||
			vpn.status === 'connecting' ||
			vpn.status === 'disconnecting'
		) {
			void disconnectFromServer();
		} else {
			void connectToServer(server);
		}
	}}
	class="flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-base font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 {vpn.status ===
	'connected'
		? 'bg-gradient-to-r from-rose-500 to-red-500 text-white hover:brightness-110'
		: 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 hover:brightness-110'}"
>
	{@render spinner()}
	{@render label()}
</button>
