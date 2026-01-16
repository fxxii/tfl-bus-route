<script lang="ts">
	import { goto } from '$app/navigation';

	interface Props {
		busCount?: number;
		walthamstowCount?: number;
		oxfordCount?: number;
		// Labels for the two directions (defaults to original names for backward compat)
		walthamstowLabel?: string; 
		oxfordLabel?: string;
		routeName?: string;
		lastUpdate?: Date | null;
		isLoading?: boolean;
		error?: string | null;
		showWalthamstow?: boolean;
		showOxford?: boolean;
		onToggleWalthamstow?: () => void;
		onToggleOxford?: () => void;
		onClickRoute?: () => void;
		secondaryRouteName?: string;
		onClearComparison?: () => void;
	}
	
	let { 
		busCount = 0,
		walthamstowCount = 0,
		oxfordCount = 0,
		walthamstowLabel = 'Walthamstow',
		oxfordLabel = 'Oxford Circus',
		routeName = '', 
		lastUpdate = null,
		isLoading = false,
		error = null,
		showWalthamstow = true,
		showOxford = true,
		onToggleWalthamstow,
		onToggleOxford,
		onClickRoute,
		secondaryRouteName,
		onClearComparison
	}: Props = $props();
	
	function formatTime(date: Date): string {
		return date.toLocaleTimeString('en-GB', { 
			hour: '2-digit', 
			minute: '2-digit',
			second: '2-digit'
		});
	}

	function handleClickRoute() {
		if (onClickRoute) {
			onClickRoute();
		} else {
			goto('/');
		}
	}
</script>

<div class="status-panel glass">
	<div class="header">
		<div class="logo">
			<span class="icon">🚌</span>
			<span class="title">Bus Tracker</span>
		</div>
	</div>
	
	{#if secondaryRouteName}
		<div class="route-comparison">
			{#if routeName}
				<button class="route-badge main" onclick={handleClickRoute} title="Change Route">
					{routeName}
				</button>
			{/if}
			<span class="vs">vs</span>
			<span class="route-badge secondary">{secondaryRouteName}</span>
			<button class="clear-btn" onclick={onClearComparison} title="Clear comparison">✕</button>
		</div>
	{/if}
	
	<div class="stats">
		{#if !isLoading && !error && routeName}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div class="stat hero clickable" role="button" tabindex="0" onclick={handleClickRoute}>
			<span class="value">{routeName.replace('Route ', '')}</span>
			<span class="label">Route 🔍</span>
		</div>
		{:else if error}
			<div class="stat error">
				<span class="icon">⚠️</span>
				<span>{error}</span>
			</div>
		{/if}
	</div>
	
	<div class="filters">
		<label class="filter-item" class:dimmed={!showWalthamstow}>
			<span class="color-check walthamstow" class:checked={showWalthamstow}>
				{#if showWalthamstow}✓{/if}
			</span>
			<input 
				type="checkbox" 
				checked={showWalthamstow} 
				onchange={onToggleWalthamstow}
				class="sr-only"
			/>
			<span class="filter-label">{walthamstowLabel}</span>
		</label>
		<label class="filter-item" class:dimmed={!showOxford}>
			<span class="color-check oxford" class:checked={showOxford}>
				{#if showOxford}✓{/if}
			</span>
			<input 
				type="checkbox" 
				checked={showOxford} 
				onchange={onToggleOxford}
				class="sr-only"
			/>
			<span class="filter-label">{oxfordLabel}</span>
		</label>
	</div>
	
	<div class="status-footer">
		{#if !isLoading}
			<div class="active-buses">
				<span class="dot-indicator"></span>
				{busCount} active buses
			</div>
		{:else}
			<div class="loading-state">
				<span class="spinner"></span>
				Loading buses...
			</div>
		{/if}
		
		{#if lastUpdate}
			<div class="separator">•</div>
			<div class="last-update">
				{formatTime(lastUpdate)}
			</div>
		{/if}
	</div>
</div>

<style>
	.status-panel {
		position: absolute;
		top: var(--spacing-md);
		left: var(--spacing-md);
		z-index: 100;
		padding: var(--spacing-lg);
		border-radius: 24px;
		min-width: 240px;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		background: rgba(15, 23, 42, 0.6);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.08);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
	}
	
	.compare-btn {
		background: rgba(255, 255, 255, 0.1);
		border: 1px solid rgba(255, 255, 255, 0.2);
		color: #e2e8f0;
		padding: 0.5rem;
		border-radius: 8px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		font-weight: 600;
		transition: all 0.2s;
	}
	
	.compare-btn:hover {
		background: rgba(255, 255, 255, 0.2);
		border-color: rgba(255, 255, 255, 0.4);
	}
	
	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: 1rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}

	.logo {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 700;
		color: white;
		font-size: 1.1rem;
	}

	.route-badge {
		background: var(--color-primary, #ef4444);
		color: white;
		padding: 0.25rem 0.75rem;
		border-radius: 999px;
		font-weight: 700;
		font-size: 0.9rem;
		border: none;
		cursor: pointer;
		transition: transform 0.2s;
	}
	
	.route-badge.main:hover {
		transform: scale(1.05);
	}

	.comparison-badge {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.vs {
		color: #94a3b8;
		font-size: 0.8rem;
		font-weight: 600;
		font-style: italic;
	}

	.route-badge.secondary {
		background: #8b5cf6; /* Violet for secondary */
		font-size: 0.8rem;
		padding: 0.2rem 0.6rem;
		cursor: default;
	}

	.clear-btn {
		background: none;
		border: none;
		color: #94a3b8;
		cursor: pointer;
		padding: 2px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		font-size: 0.8rem;
		transition: all 0.2s;
	}

	.clear-btn:hover {
		background: rgba(255,255,255,0.1);
		color: white;
	}

	.route-comparison {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}
	
	.stats {
		display: flex;
		justify-content: center;
	}
	
	.stat.hero {
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1;
	}
	
	.stat.hero .value {
		font-size: 3.5rem;
		font-weight: 800;
		background: linear-gradient(135deg, white, #94a3b8);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
		color: white; /* fallback */
		letter-spacing: -0.05em;
	}
	
	.stat.hero .label {
		font-size: 0.8rem;
		color: #64748b;
		text-transform: uppercase;
		letter-spacing: 0.2em;
		font-weight: 600;
		margin-top: 0.25rem;
	}
	
	.stat.hero.clickable {
		cursor: pointer;
		transition: transform 0.2s, opacity 0.2s;
	}
	
	.stat.hero.clickable:hover {
		transform: scale(1.05);
		opacity: 0.9;
	}
	
	.stat.hero.clickable:hover .value {
		text-shadow: 0 0 20px rgba(59, 130, 246, 0.5);
	}
	
	.stat.error {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--color-warning);
	}
	
	.filters {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem 0;
		border-top: 1px solid rgba(255, 255, 255, 0.06);
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
	}
	
	.filter-item {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		font-size: 0.9rem;
		color: #e2e8f0;
		cursor: pointer;
		transition: opacity 0.2s;
	}
	
	.filter-item:hover {
		opacity: 0.9;
	}
	
	.filter-item.dimmed {
		opacity: 0.5;
	}
	
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}
	
	.color-check {
		width: 20px;
		height: 20px;
		border-radius: 6px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 14px;
		font-weight: bold;
		color: white;
		transition: all 0.2s;
		box-shadow: 0 2px 4px rgba(0,0,0,0.1);
	}
	
	.color-check.walthamstow {
		background: #3b82f6;
	}
	
	.color-check.oxford {
		background: #f59e0b;
	}
	
	.color-check:not(.checked) {
		opacity: 0.3;
		background: #334155; /* Neutral when unchecked */
		box-shadow: none;
	}
	
	.filter-label {
		flex: 1;
		font-weight: 500;
	}
	
	.status-footer {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		font-size: 0.75rem;
		color: #94a3b8;
	}
	
	.active-buses {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		color: #cbd5e1;
		font-weight: 500;
	}
	
	.dot-indicator {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: #10b981;
		box-shadow: 0 0 8px rgba(16, 185, 129, 0.4);
	}
	
	.loading-state {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	
	.spinner {
		width: 12px;
		height: 12px;
		border: 2px solid rgba(255,255,255,0.1);
		border-top-color: #3b82f6;
		border-radius: 50%;
		animation: spin 1s linear infinite;
	}
	
	@keyframes spin {
		to { transform: rotate(360deg); }
	}
	
	.separator {
		opacity: 0.3;
	}
	
	.last-update {
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}
</style>
