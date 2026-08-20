<script lang="ts">
	import { vpn, connectionDurationSeconds, formatDuration } from '$lib/stores/vpn.svelte';

	const statusPresentation: Record<string, { label: string; color: string; dot: string }> = {
		disconnected: { label: 'Not Connected', color: 'text-slate-300', dot: 'bg-slate-400' },
		connecting: {
			label: 'Connecting…',
			color: 'text-amber-300',
			dot: 'bg-amber-400 animate-pulse'
		},
		connected: { label: 'Connected', color: 'text-emerald-300', dot: 'bg-emerald-400' },
		disconnecting: {
			label: 'Disconnecting…',
			color: 'text-amber-300',
			dot: 'bg-amber-400 animate-pulse'
		},
		error: { label: 'Connection Failed', color: 'text-rose-300', dot: 'bg-rose-400' }
	};

	let presentation = $derived(statusPresentation[vpn.status] ?? statusPresentation.disconnected);
	let durationSeconds = $derived(connectionDurationSeconds());
</script>

<div class="flex flex-col items-center gap-1 py-2 text-center">
	<div class="flex items-center gap-2">
		<span class="size-2.5 rounded-full {presentation.dot}"></span>
		<span class="text-sm font-medium {presentation.color}">{presentation.label}</span>
	</div>

	{#if vpn.status === 'connected' && durationSeconds != null}
		<p class="text-xs text-slate-400">Connected for {formatDuration(durationSeconds)}</p>
	{:else if vpn.status === 'connected' && durationSeconds == null}
		<p class="text-xs text-slate-400">Connected</p>
	{/if}

	{#if vpn.server}
		<div class="mt-1">
			<p class="text-sm text-slate-200">{vpn.server.name}</p>
			<p class="text-xs text-slate-500">
				{vpn.server.country} • {vpn.server.city} • {vpn.server.address}:{vpn.server.port}
			</p>
		</div>
	{/if}
</div>
