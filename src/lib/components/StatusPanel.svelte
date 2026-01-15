<script lang="ts">
	interface Props {
		busCount?: number;
		walthamstowCount?: number;
		oxfordCount?: number;
		routeName?: string;
		lastUpdate?: Date | null;
		isLoading?: boolean;
		error?: string | null;
		showWalthamstow?: boolean;
		showOxford?: boolean;
		onToggleWalthamstow?: () => void;
		onToggleOxford?: () => void;
	}
	
	let { 
		busCount = 0,
		walthamstowCount = 0,
		oxfordCount = 0,
		routeName = '', 
		lastUpdate = null,
		isLoading = false,
		error = null,
		showWalthamstow = true,
		showOxford = true,
		onToggleWalthamstow,
		onToggleOxford
	}: Props = $props();
	
	function formatTime(date: Date): string {
		return date.toLocaleTimeString('en-GB', { 
			hour: '2-digit', 
			minute: '2-digit',
			second: '2-digit'
		});
	}
</script>

<div class="status-panel glass">
	<div class="header">
		<div class="logo">
			<span class="icon">🚌</span>
			<span class="title">Bus Tracker</span>
		</div>
		{#if routeName}
			<span class="route-badge">{routeName}</span>
		{/if}
	</div>
	
	<div class="stats">
		{#if isLoading}
			<div class="stat loading">
				<span class="spinner"></span>
				<span>Loading...</span>
			</div>
		{:else if error}
			<div class="stat error">
				<span class="icon">⚠️</span>
				<span>{error}</span>
			</div>
		{:else}
			<div class="stat">
				<span class="value">{busCount}</span>
				<span class="label">Active Buses</span>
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
			<span class="filter-label">Walthamstow ({walthamstowCount})</span>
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
			<span class="filter-label">Oxford Circus ({oxfordCount})</span>
		</label>
	</div>
	
	{#if lastUpdate}
		<div class="last-update">
			Updated {formatTime(lastUpdate)}
		</div>
	{/if}
</div>

<style>
	.status-panel {
		position: absolute;
		top: var(--spacing-md);
		left: var(--spacing-md);
		z-index: 100;
		padding: var(--spacing-md);
		border-radius: var(--radius-lg);
		min-width: 200px;
	}
	
	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--spacing-md);
		padding-bottom: var(--spacing-sm);
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}
	
	.logo {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
	}
	
	.logo .icon {
		font-size: 1.25rem;
	}
	
	.title {
		font-weight: 600;
		font-size: 1rem;
		background: linear-gradient(135deg, var(--color-accent-primary), var(--color-accent-secondary));
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
	}
	
	.route-badge {
		background: var(--color-accent-primary);
		color: white;
		padding: 0.15rem 0.5rem;
		border-radius: var(--radius-sm);
		font-size: 0.75rem;
		font-weight: 600;
	}
	
	.stats {
		display: flex;
		gap: var(--spacing-lg);
		margin-bottom: var(--spacing-md);
	}
	
	.stat {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
	}
	
	.stat .value {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}
	
	.stat .label {
		font-size: 0.7rem;
		color: var(--color-text-secondary);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	
	.stat.loading, .stat.error {
		flex-direction: row;
		align-items: center;
		gap: var(--spacing-sm);
	}
	
	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid var(--color-text-secondary);
		border-top-color: var(--color-accent-primary);
		border-radius: 50%;
		animation: spin 1s linear infinite;
	}
	
	@keyframes spin {
		to { transform: rotate(360deg); }
	}
	
	.stat.error {
		color: var(--color-warning);
	}
	
	.filters {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-sm);
		border-top: 1px solid rgba(255, 255, 255, 0.1);
	}
	
	.filter-item {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		font-size: 0.85rem;
		color: var(--color-text-primary);
		cursor: pointer;
		transition: opacity 0.2s;
	}
	
	.filter-item:hover {
		opacity: 0.85;
	}
	
	.filter-item.dimmed {
		opacity: 0.5;
	}
	
	.filter-item.dimmed .color-check {
		opacity: 0.4;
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
		border-radius: 4px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 14px;
		font-weight: bold;
		color: white;
		transition: all 0.2s;
	}
	
	.color-check.walthamstow {
		background: #3b82f6;
		box-shadow: 0 0 8px rgba(59, 130, 246, 0.4);
	}
	
	.color-check.oxford {
		background: #f59e0b;
		box-shadow: 0 0 8px rgba(245, 158, 11, 0.4);
	}
	
	.color-check:not(.checked) {
		opacity: 0.3;
	}
	
	.filter-label {
		flex: 1;
	}
	
	.last-update {
		margin-top: var(--spacing-sm);
		padding-top: var(--spacing-sm);
		font-size: 0.65rem;
		color: var(--color-text-secondary);
		text-align: right;
		opacity: 0.7;
	}
</style>
