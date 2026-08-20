<script lang="ts">
	import type { VPNServer } from '$lib/vpn/types';
	import { isServerConfigured } from '$lib/config/servers';

	let {
		servers,
		selectedId,
		onselect
	}: {
		servers: VPNServer[];
		selectedId: string | null;
		onselect: (server: VPNServer) => void;
	} = $props();
</script>

{#if servers.length === 0}
	<div
		class="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-400"
	>
		No servers configured yet.
	</div>
{:else}
	<ul class="flex flex-col gap-2">
		{#each servers as server (server.id)}
			<button
				type="button"
				onclick={() => onselect(server)}
				class="flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors {selectedId ===
				server.id
					? 'border-emerald-400/40 bg-emerald-400/10'
					: 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'}"
			>
				<div class="min-w-0">
					<div class="flex items-center gap-2">
						<p class="truncate text-sm font-medium text-white">{server.name}</p>
						{#if !isServerConfigured(server)}
							<span class="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] text-amber-300"
								>Not configured</span
							>
						{/if}
					</div>
					<p class="mt-0.5 truncate text-xs text-slate-400">
						{server.country} • {server.city}
					</p>
					<p class="mt-1 truncate font-mono text-[11px] text-slate-500">
						{server.address}:{server.port} • {server.protocol}
					</p>
				</div>
				<div
					class="grid size-5 shrink-0 place-items-center rounded-full border {selectedId ===
					server.id
						? 'border-emerald-400 bg-emerald-400'
						: 'border-slate-500'}"
				>
					{#if selectedId === server.id}
						<svg
							class="size-3 text-slate-950"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="3"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
						</svg>
					{/if}
				</div>
			</button>
		{/each}
	</ul>
{/if}
