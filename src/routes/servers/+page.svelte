<script lang="ts">
	import { selection, selectServer, restoreSelection } from '$lib/stores/vpn.svelte';
	import { devServer, loadSavedServers, saveServers, validateServer } from '$lib/config/servers';
	import ServerList from '$lib/components/ServerList.svelte';
	import type { VPNServer } from '$lib/vpn/types';

	const dev = devServer();
	let saved = $state<VPNServer[]>(loadSavedServers());
	let servers = $derived([dev, ...saved]);
	let showForm = $state(false);
	let form = $state({
		name: 'My Server',
		country: 'Development',
		city: 'Local',
		address: '',
		port: '51820',
		publicKey: '',
		clientAddress: '10.0.0.2/32',
		allowedIps: '0.0.0.0/0, ::/0',
		dns: '1.1.1.1',
		mtu: '1280',
		keepalive: '25'
	});
	let formError = $state<string | null>(null);

	// Pick a default selection on first visit; a no-op once the user has chosen.
	$effect(() => {
		restoreSelection(servers);
	});

	function handleSelect(server: VPNServer) {
		selectServer(server);
	}

	function removeServer(id: string) {
		saved = saved.filter((s) => s.id !== id);
		saveServers(saved);
		if (selection.server?.id === id) selectServer(dev);
	}

	function addServer() {
		formError = null;
		const candidate: VPNServer = {
			id: `custom-${Date.now()}`,
			name: form.name.trim() || 'My Server',
			country: form.country.trim() || 'Development',
			city: form.city.trim() || 'Local',
			address: form.address.trim(),
			port: Number(form.port),
			protocol: 'wireguard',
			publicKey: form.publicKey.trim(),
			clientAddress: form.clientAddress.trim() || '10.0.0.2/32',
			allowedIps: form.allowedIps
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean),
			dns: form.dns
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean),
			mtu: Number(form.mtu) || 1280,
			keepalive: Number(form.keepalive) || 25
		};
		const issues = validateServer(candidate);
		if (issues.length > 0) {
			formError = issues[0].message;
			return;
		}
		saved = [...saved, candidate];
		saveServers(saved);
		selectServer(candidate);
		showForm = false;
		form.publicKey = '';
		form.address = '';
	}
</script>

<svelte:head>
	<title>Servers — Youths VPN</title>
</svelte:head>

<main class="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
	<div class="flex items-center justify-between">
		<h2 class="text-lg font-semibold text-white">VPN Servers</h2>
		<button
			type="button"
			onclick={() => (showForm = !showForm)}
			class="rounded-xl bg-emerald-400/90 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300"
		>
			{showForm ? 'Cancel' : '+ Add Server'}
		</button>
	</div>

	{#if showForm}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				addServer();
			}}
			class="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4"
		>
			<div class="grid grid-cols-2 gap-3">
				<label class="col-span-2 flex flex-col gap-1 text-xs text-slate-300">
					Name
					<input bind:value={form.name} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Country
					<input bind:value={form.country} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					City
					<input bind:value={form.city} class="input" />
				</label>
				<label class="col-span-2 flex flex-col gap-1 text-xs text-slate-300">
					Server host (IP or hostname)
					<input bind:value={form.address} class="input" placeholder="vpn.example.com" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Port
					<input bind:value={form.port} type="number" min="1" max="65535" class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Client address
					<input bind:value={form.clientAddress} class="input" placeholder="10.0.0.2/32" />
				</label>
				<label class="col-span-2 flex flex-col gap-1 text-xs text-slate-300">
					Server public key (base64)
					<input
						bind:value={form.publicKey}
						class="input font-mono"
						placeholder="Paste server PublicKey"
					/>
				</label>
				<label class="col-span-2 flex flex-col gap-1 text-xs text-slate-300">
					Allowed IPs (comma separated)
					<input bind:value={form.allowedIps} class="input" />
				</label>
				<label class="col-span-2 flex flex-col gap-1 text-xs text-slate-300">
					DNS (comma separated)
					<input bind:value={form.dns} class="input" />
				</label>
			</div>
			{#if formError}
				<p class="text-xs text-rose-300">{formError}</p>
			{/if}
			<button
				type="submit"
				class="rounded-xl bg-emerald-400/90 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
			>
				Add Server
			</button>
		</form>
	{/if}

	<ServerList {servers} selectedId={selection.server?.id ?? null} onselect={handleSelect} />

	{#each saved as server (server.id)}
		<div class="flex items-center justify-between text-xs text-slate-400">
			<span>{server.name}</span>
			<button
				type="button"
				onclick={() => removeServer(server.id)}
				class="rounded-lg px-2 py-1 text-rose-300 hover:bg-rose-500/10"
			>
				Remove
			</button>
		</div>
	{/each}
</main>
