<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	
	type SearchMode = 'switch' | 'compare';
	
	interface Props {
		compact?: boolean;
		showModeToggle?: boolean;  // Show Switch/Compare toggle
		currentRoute?: string;     // Current route for context
		onselect?: () => void;
		onRouteSelect?: (routeId: string, mode: SearchMode) => void;
	}
	
	let { 
		compact = false, 
		showModeToggle = false,
		currentRoute,
		onselect, 
		onRouteSelect 
	}: Props = $props();
	
	let routeId = $state('');
	let inputEl: HTMLInputElement | undefined = $state();
	let mode: SearchMode = $state('switch');
	
	const POPULAR_ROUTES = ['55', '73', '38', '8', '243'];
	
	function handleSearch(e: Event) {
		e.preventDefault();
		if (routeId.trim()) {
			if (onRouteSelect) {
				onRouteSelect(routeId.trim(), mode);
			} else {
				goto(`/bus/${routeId.trim()}`);
			}
			onselect?.();
		}
	}
	
	function handleQuickSelect(route: string, e: MouseEvent) {
		if (onRouteSelect) {
			e.preventDefault();
			onRouteSelect(route, mode);
		}
		onselect?.();
	}
	
	onMount(() => {
		if (inputEl) inputEl.focus();
	});
</script>

<div class="search-panel" class:compact>
	{#if !compact}
		<div class="logo">
			<span class="icon">🚌</span>
			<h1>Phantom Link</h1>
		</div>
		<p class="subtitle">Real-time interpolated tracking for London Buses</p>
	{/if}
	
	{#if showModeToggle}
		<div class="mode-toggle">
			<button 
				class="mode-btn" 
				class:active={mode === 'switch'}
				onclick={() => mode = 'switch'}
			>
				🔄 Switch Route
			</button>
			<button 
				class="mode-btn" 
				class:active={mode === 'compare'}
				onclick={() => mode = 'compare'}
			>
				⚖️ Compare
			</button>
		</div>
		{#if mode === 'compare' && currentRoute}
			<div class="compare-hint">
				Adding comparison to Route {currentRoute}
			</div>
		{/if}
	{/if}
	
	<form onsubmit={handleSearch} class="search-form">
		<input 
			bind:this={inputEl}
			type="text" 
			bind:value={routeId} 
			placeholder="Enter Route Number (e.g. 55)"
			class="search-input"
		/>
		<button type="submit" class="search-btn">
			{mode === 'compare' ? 'Add' : 'Track'}
		</button>
	</form>
	
	<div class="quick-links">
		<span class="label">Popular Routes:</span>
		<div class="links">
			{#each POPULAR_ROUTES as route}
				<a 
					href="/bus/{route}" 
					class="route-chip" 
					onclick={(e) => handleQuickSelect(route, e)}
				>{route}</a>
			{/each}
		</div>
	</div>
</div>

<style>
	.search-panel {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 3rem;
		border-radius: 24px;
		width: 100%;
		max-width: 500px;
		gap: 1.5rem;
		background: rgba(15, 23, 42, 0.85);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
		transition: all 0.3s ease;
	}
	
	.search-panel.compact {
		padding: 1.5rem;
		gap: 1rem;
		max-width: 400px;
	}
	
	.logo {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}
	
	.logo .icon {
		font-size: 3rem;
	}
	
	h1 {
		font-size: 2.5rem;
		font-weight: 800;
		background: linear-gradient(135deg, white, #94a3b8);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
		color: white;
		margin: 0;
	}
	
	.subtitle {
		color: #94a3b8;
		font-size: 1.1rem;
		text-align: center;
		margin: 0;
	}
	
	/* Mode Toggle */
	.mode-toggle {
		display: flex;
		gap: 0.5rem;
		width: 100%;
	}
	
	.mode-btn {
		flex: 1;
		padding: 0.6rem 1rem;
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		color: #94a3b8;
		font-size: 0.9rem;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s;
	}
	
	.mode-btn:hover {
		background: rgba(255, 255, 255, 0.1);
		color: white;
	}
	
	.mode-btn.active {
		background: rgba(59, 130, 246, 0.2);
		border-color: rgba(59, 130, 246, 0.4);
		color: #60a5fa;
	}
	
	.compare-hint {
		font-size: 0.8rem;
		color: #8b5cf6;
		text-align: center;
	}
	
	.search-form {
		display: flex;
		width: 100%;
		gap: 0.5rem;
	}
	
	.search-input {
		flex: 1;
		padding: 0.75rem 1rem;
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		color: white;
		font-size: 1.1rem;
		outline: none;
		transition: all 0.2s;
	}
	
	.search-input:focus {
		border-color: #3b82f6;
		background: rgba(255, 255, 255, 0.1);
	}
	
	.search-btn {
		padding: 0.75rem 1.5rem;
		border-radius: 12px;
		background: #3b82f6;
		color: white;
		border: none;
		font-weight: 600;
		font-size: 1rem;
		cursor: pointer;
		transition: all 0.2s;
	}
	
	.search-btn:hover {
		background: #2563eb;
		transform: translateY(-1px);
	}
	
	.quick-links {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
	}
	
	.quick-links .label {
		font-size: 0.8rem;
		color: #64748b;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	
	.links {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
		justify-content: center;
	}
	
	.route-chip {
		padding: 0.4rem 0.8rem;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 20px;
		color: #cbd5e1;
		text-decoration: none;
		font-size: 0.9rem;
		font-weight: 500;
		transition: all 0.2s;
	}
	
	.route-chip:hover {
		background: rgba(59, 130, 246, 0.2);
		color: white;
		border-color: rgba(59, 130, 246, 0.3);
	}
</style>
