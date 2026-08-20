<script lang="ts">
	import { vpn, formatBytes } from '$lib/stores/vpn.svelte';
</script>

<div class="grid grid-cols-2 gap-3">
	<div class="rounded-2xl border border-white/10 bg-white/5 p-4">
		<p class="text-xs text-slate-400">Download</p>
		<p class="mt-1 text-lg font-semibold text-white">
			{#if vpn.status === 'connected'}
				{formatBytes(vpn.statistics.downloadBytes)}
			{:else}
				—
			{/if}
		</p>
	</div>
	<div class="rounded-2xl border border-white/10 bg-white/5 p-4">
		<p class="text-xs text-slate-400">Upload</p>
		<p class="mt-1 text-lg font-semibold text-white">
			{#if vpn.status === 'connected'}
				{formatBytes(vpn.statistics.uploadBytes)}
			{:else}
				—
			{/if}
		</p>
	</div>
</div>

{#if vpn.status === 'connected' && vpn.statistics.lastHandshakeMsAgo != null}
	<p class="mt-2 text-center text-xs text-slate-500">
		Last handshake {(vpn.statistics.lastHandshakeMsAgo / 1000).toFixed(1)} s ago
	</p>
{/if}
