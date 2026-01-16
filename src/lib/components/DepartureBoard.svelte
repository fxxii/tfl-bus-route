<script lang="ts">
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import type { ArrivalPrediction } from '$lib/types/tfl';

	interface Props {
		stopId: string;
		stopName: string;
		onclose: () => void;
	}

	let { stopId, stopName, onclose }: Props = $props();

	let arrivals: ArrivalPrediction[] = $state([]);
	let isLoading = $state(true);
	let error: string | null = $state(null);

	onMount(async () => {
		try {
			const res = await fetch(`/api/tfl/stops/${stopId}/arrivals`);
			if (!res.ok) throw new Error('Failed to load arrivals');
			let data: ArrivalPrediction[] = await res.json();
			// Sort by time to station
			arrivals = data.sort((a, b) => a.timeToStation - b.timeToStation);
		} catch (e) {
			error = 'Could not load data';
		} finally {
			isLoading = false;
		}
	});

	function formatTime(seconds: number): string {
		if (seconds < 60) return 'Due';
		const mins = Math.floor(seconds / 60);
		return `${mins} min`;
	}
</script>

<div class="board-overlay" transition:fade={{ duration: 200 }}>
	<div class="board" transition:fly={{ y: 50, duration: 400 }}>
		<div class="header">
			<div class="title">
				<span class="label">DEPARTURES</span>
				<h2>{stopName.toUpperCase()}</h2>
			</div>
			<button class="close-btn" onclick={onclose}>✕</button>
		</div>

		<div class="content">
			{#if isLoading}
				<div class="loading">LOADING SIGNAL...</div>
			{:else if error}
				<div class="error">{error}</div>
			{:else if arrivals.length === 0}
				<div class="empty">NO DEPARTURES SCHEDULED</div>
			{:else}
				<table class="flight-table">
					<thead>
						<tr>
							<th>ROUTE</th>
							<th>DESTINATION</th>
							<th class="align-right">EST</th>
						</tr>
					</thead>
					<tbody>
						{#each arrivals as arrival}
							<tr>
								<td class="route">{arrival.lineName}</td>
								<td class="dest">{arrival.destinationName}</td>
								<td class="time align-right">{formatTime(arrival.timeToStation)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	</div>
</div>

<style>
	.board-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.7);
		z-index: 1000; /* High z-index */
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
	}

	.board {
		background: #1a1a1a;
		border: 4px solid #333;
		border-radius: 8px;
		width: 100%;
		max-width: 500px;
		color: #eab308; /* Amber/Yellow text */
		font-family: 'Courier New', Courier, monospace;
		box-shadow: 0 20px 50px rgba(0,0,0,0.5), 0 0 20px rgba(234, 179, 8, 0.2);
		overflow: hidden;
	}

	.header {
		background: #000;
		padding: 15px 20px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		border-bottom: 2px solid #333;
	}

	.label {
		display: block;
		font-size: 0.7rem;
		color: #666;
		letter-spacing: 2px;
	}

	h2 {
		margin: 0;
		font-size: 1.2rem;
		text-shadow: 0 0 5px rgba(234, 179, 8, 0.5);
	}

	.close-btn {
		background: none;
		border: 1px solid #333;
		color: #666;
		width: 30px;
		height: 30px;
		border-radius: 4px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 1.2rem;
	}
	
	.close-btn:hover {
		color: white;
		border-color: white;
	}

	.content {
		padding: 20px;
		max-height: 60vh;
		overflow-y: auto;
		background: #101010;
	}

	.flight-table {
		width: 100%;
		border-collapse: collapse;
	}

	th {
		text-align: left;
		font-size: 0.8rem;
		color: #666;
		padding-bottom: 10px;
		border-bottom: 1px dashed #333;
	}

	td {
		padding: 12px 0;
		border-bottom: 1px solid #222;
		font-size: 1.1rem;
	}

	.route {
		font-weight: bold;
		color: #fff;
		width: 60px;
	}

	.dest {
		text-transform: uppercase;
	}

	.time {
		font-weight: bold;
		color: #ef4444; /* Red/Orange for time */
	}
	
	.align-right {
		text-align: right;
	}
	
	.loading, .error, .empty {
		text-align: center;
		padding: 20px;
		color: #666;
	}
</style>
