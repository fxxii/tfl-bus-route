<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import maplibregl from 'maplibre-gl';
	import BusMap from '$lib/components/BusMap.svelte';
	import StatusPanel from '$lib/components/StatusPanel.svelte';
	import type { RouteGeometry, ArrivalPrediction, BusState, LatLng } from '$lib/types/tfl';
	import { 
		createSplinePath, 
		calculatePathDistances, 
		estimateBusPosition
	} from '$lib/utils/spline';
	import SearchPanel from '$lib/components/SearchPanel.svelte';
	import { fade, fly } from 'svelte/transition';
	import { ThreeLayer } from '$lib/components/ThreeLayer';
	import { getThemeBasedOnTime, type Theme } from '$lib/utils/time';
	import DepartureBoard from '$lib/components/DepartureBoard.svelte';

	let { data } = $props();
	
	// Reactively update lineId when navigation changes
	const lineId = $derived(data.lineId);
	
	// UI State
	let showSearch = $state(false);
	
	// Comparison State
	let secondaryLineId = $state('');
	let secondaryOutboundRoute: RouteGeometry | undefined = $state();
	let secondaryInboundRoute: RouteGeometry | undefined = $state();
	let secondaryBuses: BusState[] = $state([]);
	
	function toggleSearch() {
		showSearch = !showSearch;
	}

	function handleClearComparison() {
		secondaryLineId = '';
		secondaryOutboundRoute = undefined;
		secondaryInboundRoute = undefined;
		secondaryBuses = [];
	}

	async function handleRouteSelect(routeId: string, mode: 'switch' | 'compare') {
		showSearch = false;
		
		// Switch mode: navigate to the new route
		if (mode === 'switch') {
			goto(`/bus/${routeId}`);
			return;
		}
		
		// Compare mode: add as secondary route
		secondaryLineId = routeId;
		
		try {
			const [out, inside] = await Promise.all([
				fetch(`/api/tfl/route?lineId=${routeId}&direction=outbound`).then(r => r.json()),
				fetch(`/api/tfl/route?lineId=${routeId}&direction=inbound`).then(r => r.json())
			]);
			secondaryOutboundRoute = out;
			secondaryInboundRoute = inside;
			
			// Process splines for secondary route
			if (secondaryOutboundRoute?.lineStrings) {
				const processed = processRouteGeometry(secondaryOutboundRoute);
				secOutSpline = processed.spline;
				secOutDistances = processed.distances;
				secOutStopIndices = processed.stopIndices;
			}
			
			if (secondaryInboundRoute?.lineStrings) {
				const processed = processRouteGeometry(secondaryInboundRoute);
				secInSpline = processed.spline;
				secInDistances = processed.distances;
				secInStopIndices = processed.stopIndices;
			}
			
			// Initial fetch
			updateSecondaryBuses();
			
		} catch (e) {
			console.error('Failed to load comparison route', e);
		}
	}
	
	async function updateSecondaryBuses() {
		if (!secondaryLineId) return;
		
		try {
			const res = await fetch(`/api/tfl/arrivals?lineId=${secondaryLineId}`);
			if (res.ok) {
				const arrivals = await res.json();
				const newSecBuses: BusState[] = [];
				const vehicleArrivals = new Map<string, ArrivalPrediction>();
				
				arrivals.forEach((a: ArrivalPrediction) => {
					const existing = vehicleArrivals.get(a.vehicleId);
					if (!existing || a.timeToStation < existing.timeToStation) {
						vehicleArrivals.set(a.vehicleId, a);
					}
				});
				
				for (const p of vehicleArrivals.values()) {
					const isOutbound = p.direction === 'outbound';
					const spline = isOutbound ? secOutSpline : secInSpline;
					const dists = isOutbound ? secOutDistances : secInDistances;
					const stopIndices = isOutbound ? secOutStopIndices : secInStopIndices;
					const route = isOutbound ? secondaryOutboundRoute : secondaryInboundRoute;
					
					if (!spline.length || !route) continue;
					
					const stopSeqIndex = route.stopPointSequences[0].stopPoint.findIndex(
						(s: any) => s.id === p.naptanId
					);
					
					if (stopSeqIndex >= 0) {
						const { position, bearing } = estimateBusPosition(
							spline,
							dists,
							stopIndices[stopSeqIndex],
							p.timeToStation
						);
						
						newSecBuses.push({
							vehicleId: p.vehicleId,
							lineId: p.lineId,
							direction: p.direction,
							destinationName: p.destinationName,
							timeToStation: p.timeToStation,
							destinationType: isOutbound ? 'outbound-secondary' : 'inbound-secondary',
							position,
							bearing
						});
					}
				}
				secondaryBuses = newSecBuses;
			}
		} catch (e) {
			console.error('Error updating secondary buses', e);
		}
	}
	
	let selectedStop: { id: string, name: string } | null = $state(null);
	
	function handleStopClick(stop: { id: string, name: string }) {
		selectedStop = stop;
	}
	
	// Route state - both directions
	let outboundRoute: RouteGeometry | undefined = $state();
	let inboundRoute: RouteGeometry | undefined = $state();
	let buses: BusState[] = $state([]);
	let map: maplibregl.Map | undefined = $state();
	let threeLayer: ThreeLayer | undefined = $state();
	let lastUpdate: Date | null = $state(null);
	let theme: Theme = $state('cyberpunk');
	let isLoading = $state(true);
	let error: string | null = $state(null);
	
	// Filter state
	let showOutbound = $state(true);
	let showInbound = $state(true);
	
	// Spline data for outbound
	let outboundSpline: LatLng[] = [];
	let outboundDistances: number[] = [];
	let outboundStopIndices: number[] = [];
	
	// Spline data for inbound
	let inboundSpline: LatLng[] = [];
	let inboundDistances: number[] = [];
	let inboundStopIndices: number[] = [];
	
	// Secondary Spline data
	let secOutSpline: LatLng[] = [];
	let secOutDistances: number[] = [];
	let secOutStopIndices: number[] = [];
	
	let secInSpline: LatLng[] = [];
	let secInDistances: number[] = [];
	let secInStopIndices: number[] = [];

	// Config
	const POLL_INTERVAL = 15000;

	function processRouteGeometry(route: RouteGeometry) {
		const spline = createSplinePath(route.lineStrings);
		const distances = calculatePathDistances(spline);
		const stopIndices = route.stopPointSequences[0].stopPoint.map(stop => {
			let closestDist = Infinity;
			let closestIndex = 0;
			for (let i = 0; i < spline.length; i++) {
				const dy = stop.lat - spline[i].lat;
				const dx = stop.lon - spline[i].lng;
				const d = dx*dx + dy*dy;
				if (d < closestDist) {
					closestDist = d;
					closestIndex = i;
				}
			}
			return closestIndex;
		});
		
		return { spline, distances, stopIndices };
	}
	
	// Derived generic destination names (e.g. "Walthamstow Central")
	// We'll capture these from the route data once loaded
	let outboundDestinationName = $state('Outbound');
	let inboundDestinationName = $state('Inbound');
	
	// Close search when route changes
	$effect(() => {
		if (lineId) {
			showSearch = false;
			loadRoutes();
		}
	});
	
	let pollId: any;
	
	onMount(() => {
		theme = getThemeBasedOnTime();
		// Initial load is handled by effect
		return () => {
			if (pollId) clearInterval(pollId);
		};
	});
	
	async function loadRoutes() {
		try {
			if (pollId) clearInterval(pollId);
			isLoading = true;
			error = null;
			buses = [];
			outboundRoute = undefined;
			inboundRoute = undefined;
			
			// Fetch both directions in parallel
			const [outboundRes, inboundRes] = await Promise.all([
				fetch(`/api/tfl/route?lineId=${lineId}&direction=outbound`),
				fetch(`/api/tfl/route?lineId=${lineId}&direction=inbound`)
			]);
			
			if (!outboundRes.ok || !inboundRes.ok) {
				throw new Error('Failed to load routes');
			}
			
			outboundRoute = await outboundRes.json();
			inboundRoute = await inboundRes.json();
			
			// Attempt to extract destination names from the last stop of each route
			if (outboundRoute && outboundRoute.stops.length > 0) {
				outboundDestinationName = outboundRoute.stops[outboundRoute.stops.length - 1].name;
			}
			if (inboundRoute && inboundRoute.stops.length > 0) {
				inboundDestinationName = inboundRoute.stops[inboundRoute.stops.length - 1].name;
			}
			
			// Pre-calculate splines for both directions
			if (outboundRoute) {
				outboundSpline = createSplinePath(outboundRoute.coordinates, 20);
				outboundDistances = calculatePathDistances(outboundSpline);
				outboundStopIndices = outboundRoute.coordinates.map((_: LatLng, i: number) => i * 20);
			}
			
			if (inboundRoute) {
				inboundSpline = createSplinePath(inboundRoute.coordinates, 20);
				inboundDistances = calculatePathDistances(inboundSpline);
				inboundStopIndices = inboundRoute.coordinates.map((_: LatLng, i: number) => i * 20);
			}
			
			console.log(`[App] Routes loaded for ${lineId}`);
			
			await pollArrivals();
			// Also update secondary buses if a comparison is active
			await updateSecondaryBuses();
			
			pollId = setInterval(() => {
				pollArrivals();
				updateSecondaryBuses();
			}, POLL_INTERVAL);
			
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load routes';
			console.error('[App] Route load error:', e);
		} finally {
			isLoading = false;
		}
	}
	
	async function pollArrivals() {
		if (!outboundRoute && !inboundRoute) return;
		
		try {
			const res = await fetch(`/api/tfl/arrivals?lineId=${lineId}`);
			if (!res.ok) return;
			
			const arrivals: ArrivalPrediction[] = await res.json();
			buses = processArrivals(arrivals);
			lastUpdate = new Date();
			
			
			// updateMapMarkers call removed

			
		} catch (e) {
			console.error('[App] Arrivals poll error:', e);
		}
	}
	
	// Helper to normalize IDs for matching
	function matchStopId(routeStops: {id: string}[], targetId: string): number {
		return routeStops.findIndex(s => s.id === targetId);
	}

	function processArrivals(arrivals: ArrivalPrediction[]): BusState[] {
		// Group by vehicle
		const vehicleMap = new Map<string, ArrivalPrediction>();
		for (const arrival of arrivals) {
			const existing = vehicleMap.get(arrival.vehicleId);
			if (!existing || arrival.timeToStation < existing.timeToStation) {
				vehicleMap.set(arrival.vehicleId, arrival);
			}
		}
		
		const states: BusState[] = [];
		
		// Build stop lookups
		// We use Map for faster lookup: stopId -> index
		const outboundStopMap = new Map<string, number>();
		if (outboundRoute) outboundRoute.stops.forEach((s, i) => outboundStopMap.set(s.id, i));
		
		const inboundStopMap = new Map<string, number>();
		if (inboundRoute) inboundRoute.stops.forEach((s, i) => inboundStopMap.set(s.id, i));
		
		vehicleMap.forEach((arrival, vehicleId) => {
			let routeType: 'outbound' | 'inbound' | 'other' = 'other';
			let stopIndex = -1;
			
			// Detect direction by checking which route contains the stop
			if (outboundStopMap.has(arrival.naptanId)) {
				routeType = 'outbound';
				stopIndex = outboundStopMap.get(arrival.naptanId)!;
			} else if (inboundStopMap.has(arrival.naptanId)) {
				routeType = 'inbound';
				stopIndex = inboundStopMap.get(arrival.naptanId)!;
			} else {
				// Fallback: Check for similar destination name if stop not found?
				// For now, assume stop match is required for accuracy
				// We can try fallback to 'destinationName' matching if stop match fails, 
				// but stop match is safest for geometry. 
				// The previous debugging showed stop IDs mismatching was the main issue,
				// but with 'all stops' approach we fixed it.
				// Here we check both routes explicitly.
				return;
			}
			
			const route = routeType === 'outbound' ? outboundRoute : inboundRoute;
			const spline = routeType === 'outbound' ? outboundSpline : inboundSpline;
			const distances = routeType === 'outbound' ? outboundDistances : inboundDistances;
			const stopIdxs = routeType === 'outbound' ? outboundStopIndices : inboundStopIndices;
			
			if (!route || spline.length === 0) return;
			
			const current = estimateBusPosition(
				stopIndex,
				arrival.timeToStation,
				spline,
				distances,
				stopIdxs
			);
			
			states.push({
				vehicleId,
				position: current.position,
				bearing: current.bearing,
				destination: arrival.destinationName,
				destinationType: routeType, // 'outbound' or 'inbound'
				nextStop: arrival.stationName,
				timeToStation: arrival.timeToStation
			});
		});
		
		return states;
	}
	
	function handleMapReady(mapInstance: maplibregl.Map) {
		map = mapInstance;
		
		// Initialize 3D layer
		if (!threeLayer) {
			threeLayer = new ThreeLayer();
			// svelte-ignore ignore
			map.addLayer(threeLayer as any);
		}
	}

	function handleStyleLoaded(mapInstance: maplibregl.Map) {
		if (threeLayer && !mapInstance.getLayer(threeLayer.id)) {
			console.log('[App] Re-adding 3D layer after style change');
			// svelte-ignore ignore
			mapInstance.addLayer(threeLayer as any);
		}
	}
	
	// Filtered buses based on user selection
	const filteredBuses = $derived(buses.filter(b => {
		if (b.destinationType === 'outbound' && !showOutbound) return false;
		if (b.destinationType === 'inbound' && !showInbound) return false;
		return true;
	}));
	
	// Re-render markers (3D) when filter or buses change
	$effect(() => {
		if (threeLayer) {
			// Merge primary and secondary buses for display
			const allBuses = [...filteredBuses, ...secondaryBuses];
			threeLayer.updateBuses(allBuses);
			map?.triggerRepaint();
		}
	});
</script>

<svelte:head>
	<title>Route {lineId} - Bus Tracker</title>
</svelte:head>

<main>
	<BusMap 
		outboundRoute={outboundRoute} 
		inboundRoute={inboundRoute} 
		secondaryOutboundRoute={secondaryOutboundRoute}
		secondaryInboundRoute={secondaryInboundRoute}
		{theme}
		onMapReady={handleMapReady} 
		onStyleLoaded={handleStyleLoaded}
		onStopClick={handleStopClick}
	/>
	
	<!-- Status Panel with Click Action -->
	<StatusPanel 
		busCount={filteredBuses.length + secondaryBuses.length}
		walthamstowCount={filteredBuses.filter(b => b.destinationType === 'outbound').length}
		oxfordCount={filteredBuses.filter(b => b.destinationType === 'inbound').length}
		walthamstowLabel={outboundDestinationName}
		oxfordLabel={inboundDestinationName}
		routeName={`Route ${lineId}`}
		secondaryRouteName={secondaryLineId ? `Route ${secondaryLineId}` : undefined}
		{lastUpdate}
		{isLoading}
		{error}
		showWalthamstow={showOutbound}
		showOxford={showInbound}
		onToggleWalthamstow={() => showOutbound = !showOutbound}
		onToggleOxford={() => showInbound = !showInbound}
		onClickRoute={toggleSearch} 
		onClearComparison={handleClearComparison}
	/>

	<!-- Overlay Search -->
	{#if showSearch}
		<div class="search-overlay" transition:fade={{ duration: 200 }}>
			<div class="search-container" transition:fly={{ y: 20, duration: 300 }}>
				<button class="close-btn" onclick={toggleSearch}>✕</button>
				<SearchPanel 
					compact 
					showModeToggle
					currentRoute={lineId}
					onselect={() => showSearch = false}
					onRouteSelect={handleRouteSelect}
				/>
			</div>
		</div>
	{/if}

	<!-- Departure Board Overlay -->
	{#if selectedStop}
		<DepartureBoard 
			stopId={selectedStop.id} 
			stopName={selectedStop.name} 
			onclose={() => selectedStop = null} 
		/>
	{/if}
</main>

<style>
	main {
		position: relative;
		width: 100vw;
		height: 100vh;
		overflow: hidden;
	}
	
	.search-overlay {
		position: absolute;
		inset: 0;
		background: rgba(15, 23, 42, 0.6);
		backdrop-filter: blur(4px);
		z-index: 200;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	
	.search-container {
		position: relative;
	}
	
	.close-btn {
		position: absolute;
		top: -12px;
		right: -12px;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: #ef4444;
		color: white;
		border: 2px solid rgba(255,255,255,0.2);
		font-weight: bold;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 10;
		box-shadow: 0 4px 6px rgba(0,0,0,0.2);
		transition: transform 0.2s;
	}
	
	.close-btn:hover {
		transform: scale(1.1);
	}
</style>
