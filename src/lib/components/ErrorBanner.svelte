<script lang="ts">
	import { vpn } from '$lib/stores/vpn.svelte';

	let errorMessage = $derived(vpn.error?.message ?? null);
</script>

{#if vpn.status === 'error' && errorMessage}
	<div
		role="alert"
		class="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
	>
		<svg
			class="mt-0.5 size-4 shrink-0"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" />
			<path stroke-linecap="round" d="M12 8v4M12 16h.01" />
		</svg>
		<div>
			<p class="font-medium">Connection Failed</p>
			<p class="mt-0.5 text-rose-300/90">{errorMessage}</p>
		</div>
	</div>
{:else if vpn.status === 'error' && !errorMessage}
	<div
		role="alert"
		class="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
	>
		Connection Failed
	</div>
{/if}
