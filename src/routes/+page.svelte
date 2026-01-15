<script lang="ts">
	import BusMap from '$lib/components/BusMap.svelte';
	import SearchPanel from '$lib/components/SearchPanel.svelte';
	import type { RouteGeometry, ArrivalPrediction, BusState, LatLng } from '$lib/types/tfl';
	import { onMount } from 'svelte';
	import { 
		createSplinePath, 
		calculatePathDistances, 
		estimateBusPosition
	} from '$lib/utils/spline';

	// Background map logic (Route 55 visual)
	const BACKGROUND_LINE_ID = '55';
	let outboundRoute: RouteGeometry | undefined = $state();
	let inboundRoute: RouteGeometry | undefined = $state();
	let map: maplibregl.Map | undefined = $state();
	let buses: BusState[] = $state([]);
	
	// Spline data
	let outboundSpline: LatLng[] = [];
	let outboundDistances: number[] = [];
	let outboundStopIndices: number[] = [];
	let inboundSpline: LatLng[] = [];
	let inboundDistances: number[] = [];
	let inboundStopIndices: number[] = [];
	
	function getDestinationType(destination: string): 'outbound' | 'inbound' | 'other' {
		const lower = destination.toLowerCase();
		if (lower.includes('walthamstow') || lower.includes('leyton')) return 'outbound';
		if (lower.includes('oxford')) return 'inbound';
		return 'other';
	}
	
	onMount(() => {
		loadBackgroundRoutes();
		const interval = setInterval(pollBackgroundArrivals, 15000);
		return () => clearInterval(interval);
	});
	
	async function loadBackgroundRoutes() {
		try {
			const [outboundRes, inboundRes] = await Promise.all([
				fetch(`/api/tfl/route?lineId=${BACKGROUND_LINE_ID}&direction=outbound`),
				fetch(`/api/tfl/route?lineId=${BACKGROUND_LINE_ID}&direction=inbound`)
			]);
			
			if (outboundRes.ok && inboundRes.ok) {
				outboundRoute = await outboundRes.json();
				inboundRoute = await inboundRes.json();
				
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
				pollBackgroundArrivals();
			}
		} catch (e) {
			console.error('Background map error', e);
		}
	}
	
	async function pollBackgroundArrivals() {
		if (!outboundRoute && !inboundRoute) return;
		try {
			const res = await fetch(`/api/tfl/arrivals?lineId=${BACKGROUND_LINE_ID}`);
			if (res.ok) {
				buses = processArrivals(await res.json());
				updateMapMarkers();
			}
		} catch (e) { console.error(e); }
	}
	
	function processArrivals(arrivals: ArrivalPrediction[]): BusState[] {
		// Simplified processing for background map
		// Group by vehicle
		const vehicleMap = new Map<string, ArrivalPrediction>();
		for (const arrival of arrivals) {
			const existing = vehicleMap.get(arrival.vehicleId);
			if (!existing || arrival.timeToStation < existing.timeToStation) {
				vehicleMap.set(arrival.vehicleId, arrival);
			}
		}
		
		const states: BusState[] = [];
		const allStops: Array<{id: string; route: 'outbound' | 'inbound'; index: number}> = [];
		if (outboundRoute) outboundRoute.stops.forEach((s, i) => allStops.push({id: s.id, route: 'outbound', index: i}));
		if (inboundRoute) inboundRoute.stops.forEach((s, i) => allStops.push({id: s.id, route: 'inbound', index: i}));
		
		vehicleMap.forEach((arrival, vehicleId) => {
			const stopMatch = allStops.find(s => s.id === arrival.naptanId);
			if (!stopMatch) return;
			
			const isOutbound = stopMatch.route === 'outbound';
			const spline = isOutbound ? outboundSpline : inboundSpline;
			const distances = isOutbound ? outboundDistances : inboundDistances;
			const stopIdxs = isOutbound ? outboundStopIndices : inboundStopIndices;
			
			if (spline.length === 0) return;
			
			const current = estimateBusPosition(stopMatch.index, arrival.timeToStation, spline, distances, stopIdxs);
			
			states.push({
				vehicleId,
				position: current.position,
				bearing: current.bearing,
				destination: arrival.destinationName,
				destinationType: isOutbound ? 'outbound' : 'inbound',
				nextStop: arrival.stationName,
				timeToStation: arrival.timeToStation
			});
		});
		return states;
	}
	
	function updateMapMarkers() {
		if (!map) return;
		const busSource = map.getSource('buses') as any;
		if (busSource) {
			busSource.setData({
				type: 'FeatureCollection',
				features: buses.map(bus => ({
					type: 'Feature',
					properties: { 
						destinationType: bus.destinationType,
						bearing: bus.bearing 
					},
					geometry: {
						type: 'Point',
						coordinates: [bus.position.lng, bus.position.lat]
					}
				}))
			});
		} else {
			// Init markers if needed (simplified for background)
			// BusMap handles initial sources, we just update
		}
	}
	
	function handleMapReady(mapInstance: any) {
		map = mapInstance;
		
		// Add simple circle layer for buses for background effect (no icons needed to keep it clean)
		mapInstance.addSource('buses', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
		mapInstance.addLayer({
			id: 'background-buses',
			type: 'circle',
			source: 'buses',
			paint: {
				'circle-radius': 4,
				'circle-color': [
					'match', ['get', 'destinationType'],
					'outbound', '#3b82f6',
					'inbound', '#f59e0b',
					'#ffffff'
				],
				'circle-stroke-width': 1,
				'circle-stroke-color': '#ffffff'
			}
		});
	}
</script>

<svelte:head>
	<title>Phantom Link - Live Bus Tracker</title>
</svelte:head>

<main class="landing">
	<div class="map-background">
		<BusMap 
			outboundRoute={outboundRoute} 
			inboundRoute={inboundRoute}
			onMapReady={handleMapReady}
		/>
	</div>
	
	<div class="content-overlay">
		<SearchPanel />
	</div>
</main>

<style>
	.landing {
		position: relative;
		width: 100vw;
		height: 100vh;
		overflow: hidden;
		background: #0f172a;
	}
	
	.map-background {
		position: absolute;
		inset: 0;
		opacity: 0.6; /* Dim the map slightly so search pops */
		filter: grayscale(30%) contrast(1.1);
		pointer-events: none; /* Make map non-interactive background */
	}
	
	.content-overlay {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 10;
		backdrop-filter: blur(2px);
	}
</style>
