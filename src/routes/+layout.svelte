<script lang="ts">
	import { onMount } from 'svelte';
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import Header from '$lib/components/Header.svelte';
	import { initVpnStore } from '$lib/stores/vpn.svelte';

	let { children } = $props();

	onMount(() => {
		void initVpnStore();
	});
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
<div class="min-h-screen bg-slate-950 text-slate-100">
	<Header />
	{@render children()}
</div>
