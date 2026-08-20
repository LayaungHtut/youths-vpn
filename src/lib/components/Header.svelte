<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { vpn } from '$lib/stores/vpn.svelte';

	const links = [
		{ href: '/', label: 'Home' },
		{ href: '/servers', label: 'Servers' },
		{ href: '/settings', label: 'Settings' }
	] as const;
</script>

<header class="border-b border-white/10 bg-slate-950/60 backdrop-blur">
	<div class="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
		<div class="flex items-center gap-2">
			<div
				class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-bold text-slate-950"
			>
				Y
			</div>
			<div>
				<h1 class="text-base font-semibold text-white">Youths VPN</h1>
				<p class="text-[11px] text-slate-400">
					{#if vpn.isNative}
						Android • WireGuard
					{:else}
						Web preview (no native VPN)
					{/if}
				</p>
			</div>
		</div>
		<nav class="flex items-center gap-1 text-sm">
			{#each links as link (link.href)}
				<a
					href={resolve(link.href)}
					class="rounded-lg px-3 py-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white {page
						.url.pathname === link.href
						? 'bg-white/10 text-white'
						: ''}"
				>
					{link.label}
				</a>
			{/each}
		</nav>
	</div>
</header>
