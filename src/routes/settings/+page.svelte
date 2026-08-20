<script lang="ts">
	import { vpn, selection, selectServer, requestVpnPermission } from '$lib/stores/vpn.svelte';
	import { validateServer, saveServers, loadSavedServers, devServer } from '$lib/config/servers';
	import type { VPNServer } from '$lib/vpn/types';
	import { Vpn } from '$lib/vpn/vpn';

	let draft = $state<VPNServer | null>(null);
	let allowedIpsText = $state('');
	let dnsText = $state('');
	let issues = $state<{ field: string; message: string }[]>([]);
	let savedNotice = $state(false);
	let copied = $state(false);
	let keyNotice = $state('');

	$effect(() => {
		if (selection.server && (!draft || draft.id !== selection.server.id)) {
			draft = { ...selection.server };
			allowedIpsText = draft.allowedIps.join(', ');
			dnsText = draft.dns.join(', ');
		}
	});

	async function loadClientKey() {
		if (!draft || !vpn.isNative) return;
		try {
			const { publicKey } = await Vpn.getClientPublicKey(draft.id);
			vpn.clientPublicKey = publicKey;
			keyNotice = publicKey ? '' : 'No key for this server yet.';
		} catch (err) {
			keyNotice = (err as { message?: string })?.message ?? 'Key unavailable.';
		}
	}

	$effect(() => {
		if (draft && vpn.isNative) void loadClientKey();
	});

	function save() {
		if (!draft) return;
		const candidate: VPNServer = {
			...draft,
			allowedIps: allowedIpsText
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean),
			dns: dnsText
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean)
		};
		issues = validateServer(candidate);
		if (issues.length > 0) return;
		draft = candidate;
		const saved = loadSavedServers();
		const idx = saved.findIndex((s) => s.id === draft!.id);
		if (idx >= 0) {
			saved[idx] = draft;
			saveServers(saved);
		}
		selectServer(draft);
		savedNotice = true;
		setTimeout(() => (savedNotice = false), 2000);
	}

	async function copyPublicKey() {
		if (!vpn.clientPublicKey) return;
		try {
			await navigator.clipboard.writeText(vpn.clientPublicKey);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			// Clipboard unavailable; ignore.
		}
	}
</script>

<svelte:head>
	<title>Settings — Youths VPN</title>
</svelte:head>

<main class="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
	<h2 class="text-lg font-semibold text-white">Settings</h2>

	{#if draft}
		<section class="rounded-2xl border border-white/10 bg-white/5 p-4">
			<h3 class="mb-3 text-sm font-semibold text-white">Active Server</h3>
			<div class="grid grid-cols-2 gap-3">
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Name
					<input bind:value={draft.name} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Country
					<input bind:value={draft.country} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					City
					<input bind:value={draft.city} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Host (IP or hostname)
					<input bind:value={draft.address} class="input" placeholder="vpn.example.com" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Port
					<input bind:value={draft.port} type="number" min="1" max="65535" class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Client address
					<input bind:value={draft.clientAddress} class="input" placeholder="10.0.0.2/32" />
				</label>
			</div>
			<div class="mt-3 flex flex-col gap-3">
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Server public key (base64)
					<input bind:value={draft.publicKey} class="input font-mono" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					Allowed IPs (comma separated)
					<input bind:value={allowedIpsText} class="input" />
				</label>
				<label class="flex flex-col gap-1 text-xs text-slate-300">
					DNS (comma separated)
					<input bind:value={dnsText} class="input" />
				</label>
				<div class="grid grid-cols-2 gap-3">
					<label class="flex flex-col gap-1 text-xs text-slate-300">
						MTU
						<input bind:value={draft.mtu} type="number" class="input" />
					</label>
					<label class="flex flex-col gap-1 text-xs text-slate-300">
						Keepalive (s)
						<input bind:value={draft.keepalive} type="number" min="0" max="65535" class="input" />
					</label>
				</div>
			</div>
			{#if issues.length > 0}
				<p class="mt-3 text-xs text-rose-300">{issues[0].message}</p>
			{/if}
			<div class="mt-4 flex items-center gap-3">
				<button
					type="button"
					onclick={save}
					class="rounded-xl bg-emerald-400/90 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
				>
					Save
				</button>
				{#if savedNotice}
					<span class="text-xs text-emerald-300">Saved.</span>
				{/if}
			</div>
		</section>

		<section class="rounded-2xl border border-white/10 bg-white/5 p-4">
			<h3 class="mb-2 text-sm font-semibold text-white">Your client key</h3>
			<p class="text-xs text-slate-400">
				The private key is generated and kept only on this device (Android Keystore). Add the public
				key below to the server's <code class="rounded bg-white/10 px-1">[Peer]</code> section to authorise
				this client.
			</p>
			{#if vpn.clientPublicKey}
				<div class="mt-3 flex items-center gap-2">
					<code
						class="flex-1 truncate rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 font-mono text-xs text-slate-200"
					>
						{vpn.clientPublicKey}
					</code>
					<button
						type="button"
						onclick={copyPublicKey}
						class="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/10"
					>
						{copied ? 'Copied' : 'Copy'}
					</button>
				</div>
			{:else}
				<p class="mt-3 text-xs text-slate-500">
					{#if vpn.isNative}
						{keyNotice || 'Key not available yet.'}
					{:else}
						Only available inside the Android app.
					{/if}
				</p>
			{/if}
		</section>
	{/if}

	<section class="rounded-2xl border border-white/10 bg-white/5 p-4">
		<h3 class="mb-3 text-sm font-semibold text-white">Platform</h3>
		<dl class="flex flex-col gap-2 text-sm">
			<div class="flex items-center justify-between">
				<dt class="text-slate-400">Native app</dt>
				<dd class="text-slate-200">{vpn.isNative ? 'Yes' : 'No'}</dd>
			</div>
			<div class="flex items-center justify-between">
				<dt class="text-slate-400">VPN plugin supported</dt>
				<dd class="text-slate-200">{vpn.isSupported ? 'Yes' : 'No'}</dd>
			</div>
			<div class="flex items-center justify-between">
				<dt class="text-slate-400">WireGuard backend</dt>
				<dd class="text-slate-200">{vpn.backendVersion ?? '—'}</dd>
			</div>
			<div class="flex items-center justify-between">
				<dt class="text-slate-400">Android VPN permission</dt>
				<dd class="text-slate-200 capitalize">{vpn.permission}</dd>
			</div>
		</dl>
		{#if vpn.isNative && vpn.permission !== 'granted'}
			<button
				type="button"
				onclick={() => void requestVpnPermission()}
				class="mt-4 rounded-xl bg-emerald-400/90 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
			>
				Grant VPN permission
			</button>
		{/if}
	</section>

	<p class="text-center text-[11px] text-slate-600">
		Development server profile: {devServer().address}:{devServer().port}
	</p>
</main>
