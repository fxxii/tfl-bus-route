<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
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
	
	let { data } = $props();
	
	// Reactively update lineId when navigation changes
	const lineId = $derived(data.lineId);
	
	// UI State
	let showSearch = $state(false);
	
	function toggleSearch() {
		showSearch = !showSearch;
	}
	
	// Route state - both directions
	let outboundRoute: RouteGeometry | undefined = $state();
	let inboundRoute: RouteGeometry | undefined = $state();
	let buses: BusState[] = $state([]);
	let map: maplibregl.Map | undefined = $state();
	let lastUpdate: Date | null = $state(null);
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
	
	// Config
	const POLL_INTERVAL = 15000;
	
	// Destination colors - accessible color scheme
	// Blue = Outbound, Amber = Inbound
	const DESTINATION_COLORS = {
		'outbound': { fill: '#3b82f6', stroke: '#1d4ed8' },     // Blue
		'inbound': { fill: '#f59e0b', stroke: '#d97706' },      // Amber
		'other': { fill: '#6b7280', stroke: '#374151' }         // Gray
	};
	
	// Derived generic destination names (e.g. "Walthamstow Central")
	// We'll capture these from the route data once loaded
	let outboundDestinationName = $state('Outbound');
	let inboundDestinationName = $state('Inbound');
	
	function loadArrowIcon(mapInstance: maplibregl.Map, id: string, fillColor: string, strokeColor: string): Promise<void> {
		return new Promise((resolve) => {
			const svg = `
				<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
					<path d="M24 4 L38 36 L24 28 L10 36 Z" 
						fill="${fillColor}" 
						stroke="${strokeColor}" 
						stroke-width="2" 
						stroke-linejoin="round"/>
				</svg>
			`;
			const img = new Image(48, 48);
			img.onload = () => {
				mapInstance.addImage(id, img);
				resolve();
			};
			img.onerror = () => resolve();
			img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
		});
	}
	
	// Close search when route changes
	$effect(() => {
		if (lineId) {
			showSearch = false;
			loadRoutes();
		}
	});
	
	let pollId: any;
	
	onMount(() => {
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
			pollId = setInterval(pollArrivals, POLL_INTERVAL);
			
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
			
			updateMapMarkers();
			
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
	
	function updateMapMarkers() {
		if (!map) return;
		
		const busSource = map.getSource('buses') as maplibregl.GeoJSONSource | undefined;
		
		if (!busSource) {
			loadArrowIcon(map, 'arrow-outbound', DESTINATION_COLORS.outbound.fill, DESTINATION_COLORS.outbound.stroke);
			loadArrowIcon(map, 'arrow-inbound', DESTINATION_COLORS.inbound.fill, DESTINATION_COLORS.inbound.stroke);
			loadArrowIcon(map, 'arrow-other', DESTINATION_COLORS.other.fill, DESTINATION_COLORS.other.stroke);
			
			map.addSource('buses', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
			
			map.addLayer({
				id: 'bus-markers',
				type: 'symbol',
				source: 'buses',
				layout: {
					'icon-image': [
						'match',
						['get', 'destinationType'],
						'outbound', 'arrow-outbound',
						'inbound', 'arrow-inbound',
						'arrow-other'
					],
					'icon-size': 0.7,
					'icon-rotate': ['get', 'bearing'],
					'icon-rotation-alignment': 'map',
					'icon-allow-overlap': true
				}
			});
		}
		
		const busFeatures = buses.map(bus => ({
			type: 'Feature' as const,
			properties: { 
				vehicleId: bus.vehicleId, 
				bearing: bus.bearing,
				destinationType: bus.destinationType,
				destination: bus.destination
			},
			geometry: {
				type: 'Point' as const,
				coordinates: [bus.position.lng, bus.position.lat]
			}
		}));
		
		(map.getSource('buses') as maplibregl.GeoJSONSource)?.setData({
			type: 'FeatureCollection',
			features: busFeatures
		});
	}
	
	function handleMapReady(mapInstance: maplibregl.Map) {
		map = mapInstance;
	}
	
	// Filtered buses based on user selection
	const filteredBuses = $derived(buses.filter(b => {
		if (b.destinationType === 'outbound' && !showOutbound) return false;
		if (b.destinationType === 'inbound' && !showInbound) return false;
		return true;
	}));
	
	// Re-render markers when filter changes
	$effect(() => {
		if (map && filteredBuses) {
			updateMapMarkersFiltered();
		}
	});
	
	function updateMapMarkersFiltered() {
		if (!map) return;
		const busSource = map.getSource('buses') as maplibregl.GeoJSONSource | undefined;
		if (!busSource) return;
		
		const busFeatures = filteredBuses.map(bus => ({
			type: 'Feature' as const,
			properties: { 
				vehicleId: bus.vehicleId, 
				bearing: bus.bearing,
				destinationType: bus.destinationType,
				destination: bus.destination
			},
			geometry: {
				type: 'Point' as const,
				coordinates: [bus.position.lng, bus.position.lat]
			}
		}));
		
		busSource.setData({
			type: 'FeatureCollection',
			features: busFeatures
		});
	}
</script>

<svelte:head>
	<title>Route {lineId} - Bus Tracker</title>
</svelte:head>

<main>
	<BusMap 
		outboundRoute={outboundRoute} 
		inboundRoute={inboundRoute} 
		onMapReady={handleMapReady} 
	/>
	
	<!-- Status Panel with Click Action -->
	<StatusPanel 
		busCount={filteredBuses.length}
		walthamstowCount={buses.filter(b => b.destinationType === 'outbound').length}
		oxfordCount={buses.filter(b => b.destinationType === 'inbound').length}
		walthamstowLabel={outboundDestinationName}
		oxfordLabel={inboundDestinationName}
		routeName="Route {lineId}"
		{lastUpdate}
		{isLoading}
		{error}
		showWalthamstow={showOutbound}
		showOxford={showInbound}
		onToggleWalthamstow={() => showOutbound = !showOutbound}
		onToggleOxford={() => showInbound = !showInbound}
		onClickRoute={toggleSearch} 
	/>

	<!-- Overlay Search -->
	{#if showSearch}
		<div class="search-overlay" transition:fade={{ duration: 200 }}>
			<div class="search-container" transition:fly={{ y: 20, duration: 300 }}>
				<button class="close-btn" onclick={toggleSearch}>✕</button>
				<SearchPanel compact onselect={() => showSearch = false} />
			</div>
		</div>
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
