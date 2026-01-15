<script lang="ts">
	import { onMount } from 'svelte';
	import maplibregl from 'maplibre-gl';
	import BusMap from '$lib/components/BusMap.svelte';
	import StatusPanel from '$lib/components/StatusPanel.svelte';
	import type { RouteGeometry, ArrivalPrediction, BusState, LatLng } from '$lib/types/tfl';
	import { 
		createSplinePath, 
		calculatePathDistances, 
		estimateBusPosition
	} from '$lib/utils/spline';
	
	// Route state - both directions
	let outboundRoute: RouteGeometry | undefined = $state();
	let inboundRoute: RouteGeometry | undefined = $state();
	let buses: BusState[] = $state([]);
	let map: maplibregl.Map | undefined = $state();
	let lastUpdate: Date | null = $state(null);
	let isLoading = $state(true);
	let error: string | null = $state(null);
	
	// Filter state
	let showWalthamstow = $state(true);
	let showOxford = $state(true);
	
	// Spline data for outbound (to Walthamstow)
	let outboundSpline: LatLng[] = [];
	let outboundDistances: number[] = [];
	let outboundStopIndices: number[] = [];
	
	// Spline data for inbound (to Oxford Circus)
	let inboundSpline: LatLng[] = [];
	let inboundDistances: number[] = [];
	let inboundStopIndices: number[] = [];
	
	// Config
	const LINE_ID = '55';
	const POLL_INTERVAL = 15000;
	
	// Destination colors - accessible color scheme (Blue vs Amber for colorblind-friendly contrast)
	const DESTINATION_COLORS = {
		'walthamstow': { fill: '#3b82f6', stroke: '#1d4ed8' },     // Blue
		'oxford-circus': { fill: '#f59e0b', stroke: '#d97706' },   // Amber
		'other': { fill: '#6b7280', stroke: '#374151' }             // Gray
	};
	
	function getDestinationType(destination: string): 'walthamstow' | 'oxford-circus' | 'other' {
		const lower = destination.toLowerCase();
		// Outbound direction (towards Walthamstow end)
		if (lower.includes('walthamstow') || lower.includes('leyton') || lower.includes('bakers arms')) {
			return 'walthamstow';
		}
		// Inbound direction (towards Oxford Circus end)
		if (lower.includes('oxford') || lower.includes('titchfield') || lower.includes('great portland')) {
			return 'oxford-circus';
		}
		return 'other';
	}
	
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
	
	onMount(() => {
		loadRoutes();
		const pollId = setInterval(pollArrivals, POLL_INTERVAL);
		return () => clearInterval(pollId);
	});
	
	async function loadRoutes() {
		try {
			isLoading = true;
			error = null;
			
			// Fetch both directions in parallel
			const [outboundRes, inboundRes] = await Promise.all([
				fetch(`/api/tfl/route?lineId=${LINE_ID}&direction=outbound`),
				fetch(`/api/tfl/route?lineId=${LINE_ID}&direction=inbound`)
			]);
			
			if (!outboundRes.ok || !inboundRes.ok) {
				throw new Error('Failed to load routes');
			}
			
			outboundRoute = await outboundRes.json();
			inboundRoute = await inboundRes.json();
			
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
			
			console.log(`[App] Routes loaded: ${outboundRoute?.stops.length} outbound, ${inboundRoute?.stops.length} inbound stops`);
			
			await pollArrivals();
			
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
			const res = await fetch(`/api/tfl/arrivals?lineId=${LINE_ID}`);
			if (!res.ok) return;
			
			const arrivals: ArrivalPrediction[] = await res.json();
			buses = processArrivals(arrivals);
			lastUpdate = new Date();
			
			console.log(`[App] Updated ${buses.length} buses`);
			updateMapMarkers();
			
		} catch (e) {
			console.error('[App] Arrivals poll error:', e);
		}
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
		
		console.log(`[Debug] Unique vehicles: ${vehicleMap.size}`);
		
		// Debug: log sample destinations
		const destinations = new Set<string>();
		vehicleMap.forEach(a => destinations.add(a.destinationName));
		console.log(`[Debug] Destinations:`, Array.from(destinations));
		
		// Debug: log sample IDs to see format
		const firstArrival = Array.from(vehicleMap.values())[0];
		if (firstArrival && outboundRoute) {
			console.log(`[Debug] Sample arrival naptanId:`, firstArrival.naptanId);
			console.log(`[Debug] ALL outbound stop ids:`, outboundRoute.stops.map(s => s.id));
		}
		if (inboundRoute) {
			console.log(`[Debug] ALL inbound stop ids:`, inboundRoute.stops.map(s => s.id));
		}
		// Log all arrival naptanIds
		const allNaptanIds = Array.from(vehicleMap.values()).map(a => a.naptanId);
		console.log(`[Debug] ALL arrival naptanIds:`, allNaptanIds);
		
		const states: BusState[] = [];
		let matchedCount = 0;
		let unmatchedCount = 0;
		
		// Build combined stop lookup from both routes
		const allStops: Array<{id: string; route: 'outbound' | 'inbound'; index: number}> = [];
		if (outboundRoute) {
			outboundRoute.stops.forEach((s, i) => allStops.push({id: s.id, route: 'outbound', index: i}));
		}
		if (inboundRoute) {
			inboundRoute.stops.forEach((s, i) => allStops.push({id: s.id, route: 'inbound', index: i}));
		}
		
		vehicleMap.forEach((arrival, vehicleId) => {
			// Find stop in either route
			const stopMatch = allStops.find(s => s.id === arrival.naptanId);
			
			if (!stopMatch) {
				unmatchedCount++;
				return;
			}
			
			const isOutbound = stopMatch.route === 'outbound';
			const destType = getDestinationType(arrival.destinationName);
			
			const route = isOutbound ? outboundRoute : inboundRoute;
			const spline = isOutbound ? outboundSpline : inboundSpline;
			const distances = isOutbound ? outboundDistances : inboundDistances;
			const stopIdxs = isOutbound ? outboundStopIndices : inboundStopIndices;
			
			if (!route || spline.length === 0) {
				unmatchedCount++;
				return;
			}
			
			matchedCount++;
			
			const current = estimateBusPosition(
				stopMatch.index,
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
				destinationType: destType,
				nextStop: arrival.stationName,
				timeToStation: arrival.timeToStation
			});
		});
		
		console.log(`[Debug] Matched: ${matchedCount}, Unmatched: ${unmatchedCount}`);
		
		return states;
	}
	
	function updateMapMarkers() {
		if (!map) return;
		
		const busSource = map.getSource('buses') as maplibregl.GeoJSONSource | undefined;
		
		if (!busSource) {
			loadArrowIcon(map, 'arrow-walthamstow', DESTINATION_COLORS.walthamstow.fill, DESTINATION_COLORS.walthamstow.stroke);
			loadArrowIcon(map, 'arrow-oxford-circus', DESTINATION_COLORS['oxford-circus'].fill, DESTINATION_COLORS['oxford-circus'].stroke);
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
						'walthamstow', 'arrow-walthamstow',
						'oxford-circus', 'arrow-oxford-circus',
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
		console.log('[App] Map ready');
	}
	
	// Filtered buses based on user selection
	const filteredBuses = $derived(buses.filter(b => {
		if (b.destinationType === 'walthamstow' && !showWalthamstow) return false;
		if (b.destinationType === 'oxford-circus' && !showOxford) return false;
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
	<title>Bus Tracker - Route {LINE_ID}</title>
</svelte:head>

<main>
	<BusMap 
		outboundRoute={outboundRoute} 
		inboundRoute={inboundRoute} 
		onMapReady={handleMapReady} 
	/>
	<StatusPanel 
		busCount={filteredBuses.length}
		walthamstowCount={buses.filter(b => b.destinationType === 'walthamstow').length}
		oxfordCount={buses.filter(b => b.destinationType === 'oxford-circus').length}
		routeName="Route {LINE_ID}"
		{lastUpdate}
		{isLoading}
		{error}
		{showWalthamstow}
		{showOxford}
		onToggleWalthamstow={() => showWalthamstow = !showWalthamstow}
		onToggleOxford={() => showOxford = !showOxford}
	/>
</main>

<style>
	main {
		position: relative;
		width: 100vw;
		height: 100vh;
		overflow: hidden;
	}
</style>
