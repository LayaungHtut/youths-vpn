<script lang="ts">
	import { resolve } from '$app/paths';
	import { vpn, selection } from '$lib/stores/vpn.svelte';
	import { devServer } from '$lib/config/servers';
	import { isServerConfigured } from '$lib/config/servers';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ConnectButton from '$lib/components/ConnectButton.svelte';
	import StatisticsPanel from '$lib/components/StatisticsPanel.svelte';
	import ErrorBanner from '$lib/components/ErrorBanner.svelte';

	let server = $derived(selection.server ?? vpn.server ?? devServer());
</script>

<svelte:head>
	<title>Youths VPN</title>
	<meta name="description" content="WireGuard VPN client" />
</svelte:head>

<main class="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
	<section class="rounded-3xl border border-white/10 bg-slate-900/60 p-6 shadow-xl shadow-black/20">
		<StatusCard />
		<div class="mt-5">
			<ConnectButton {server} />
		</div>
	</section>

	{#if !vpn.isSupported && !vpn.isNative}
		<div class="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-200">
			Running in a browser. The native VPN is only available inside the packaged Android app — this
			preview does not simulate a tunnel.
		</div>
	{:else if !isServerConfigured(server)}
		<div class="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
			The selected server is not configured. Set the server address and public key in
			<a class="underline" href={resolve('/settings')}>Settings</a> or via the
			<code class="rounded bg-white/10 px-1">VITE_VPN_SERVER_*</code> environment variables.
		</div>
	{/if}

	<ErrorBanner />
	<StatisticsPanel />
</main>
