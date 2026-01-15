<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import maplibregl from 'maplibre-gl';
	import type { RouteGeometry, LatLng } from '$lib/types/tfl';
	import { createSplinePath } from '$lib/utils/spline';
	
	interface Props {
		outboundRoute?: RouteGeometry;
		inboundRoute?: RouteGeometry;
		onMapReady?: (map: maplibregl.Map) => void;
	}
	
	let { outboundRoute, inboundRoute, onMapReady }: Props = $props();
	
	let mapContainer: HTMLDivElement;
	let map: maplibregl.Map | null = null;
	let mapLoaded = false;
	
	const LONDON_CENTER: [number, number] = [-0.1276, 51.5074];
	const INITIAL_ZOOM = 12;
	const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
	
	// Route colors - accessible color scheme (Blue vs Amber)
	const OUTBOUND_COLOR = '#3b82f6'; // Blue - to Walthamstow
	const INBOUND_COLOR = '#f59e0b';  // Amber - to Oxford Circus
	
	onMount(() => {
		map = new maplibregl.Map({
			container: mapContainer,
			style: MAP_STYLE,
			center: LONDON_CENTER,
			zoom: INITIAL_ZOOM,
			pitch: 45,
			bearing: -17.6,
			antialias: true
		});
		
		map.addControl(new maplibregl.NavigationControl(), 'top-right');
		map.addControl(new maplibregl.ScaleControl(), 'bottom-left');
		
		map.on('load', () => {
			console.log('[Map] MapLibre loaded');
			
			// Outbound route (to Walthamstow) - Blue
			map!.addSource('route-outbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
			
			map!.addLayer({
				id: 'route-outbound-glow',
				type: 'line',
				source: 'route-outbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': OUTBOUND_COLOR,
					'line-width': 10,
					'line-blur': 6,
					'line-opacity': 0.15
				}
			});
			
			map!.addLayer({
				id: 'route-outbound-line',
				type: 'line',
				source: 'route-outbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': OUTBOUND_COLOR,
					'line-width': 2,
					'line-opacity': 0.4
				}
			});
			
			// Inbound route (to Oxford Circus) - Orange
			map!.addSource('route-inbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
			
			map!.addLayer({
				id: 'route-inbound-glow',
				type: 'line',
				source: 'route-inbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': INBOUND_COLOR,
					'line-width': 10,
					'line-blur': 6,
					'line-opacity': 0.15
				}
			});
			
			map!.addLayer({
				id: 'route-inbound-line',
				type: 'line',
				source: 'route-inbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': INBOUND_COLOR,
					'line-width': 2,
					'line-opacity': 0.4
				}
			});
			
			// Outbound stops (Blue)
			map!.addSource('stops-outbound', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
			
			map!.addLayer({
				id: 'stops-outbound-circle',
				type: 'circle',
				source: 'stops-outbound',
				paint: {
					'circle-radius': 3,
					'circle-color': OUTBOUND_COLOR,
					'circle-opacity': 0.3,
					'circle-stroke-width': 1,
					'circle-stroke-color': OUTBOUND_COLOR,
					'circle-stroke-opacity': 0.5
				}
			});
			
			// Inbound stops (Amber)
			map!.addSource('stops-inbound', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
			
			map!.addLayer({
				id: 'stops-inbound-circle',
				type: 'circle',
				source: 'stops-inbound',
				paint: {
					'circle-radius': 3,
					'circle-color': INBOUND_COLOR,
					'circle-opacity': 0.3,
					'circle-stroke-width': 1,
					'circle-stroke-color': INBOUND_COLOR,
					'circle-stroke-opacity': 0.5
				}
			});
			
			mapLoaded = true;
			onMapReady?.(map!);
			
			// Update routes if data already available
			updateRoutes();
		});
	});
	
	onDestroy(() => {
		map?.remove();
	});
	
	function updateRoutes() {
		if (!map || !mapLoaded) return;
		
		const outboundSource = map.getSource('route-outbound') as maplibregl.GeoJSONSource;
		const inboundSource = map.getSource('route-inbound') as maplibregl.GeoJSONSource;
		const outboundStopsSource = map.getSource('stops-outbound') as maplibregl.GeoJSONSource;
		const inboundStopsSource = map.getSource('stops-inbound') as maplibregl.GeoJSONSource;
		
		if (!outboundSource || !inboundSource || !outboundStopsSource || !inboundStopsSource) return;
		
		const bounds = new maplibregl.LngLatBounds();
		
		// Update outbound route
		if (outboundRoute && outboundRoute.coordinates.length > 0) {
			const spline = createSplinePath(outboundRoute.coordinates, 10);
			outboundSource.setData({
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'LineString',
					coordinates: spline.map(p => [p.lng, p.lat])
				}
			});
			outboundRoute.coordinates.forEach(c => bounds.extend([c.lng, c.lat]));
			
			// Update outbound stops
			outboundStopsSource.setData({
				type: 'FeatureCollection',
				features: outboundRoute.stops.map(stop => ({
					type: 'Feature' as const,
					properties: { name: stop.name },
					geometry: {
						type: 'Point' as const,
						coordinates: [stop.position.lng, stop.position.lat]
					}
				}))
			});
			
			console.log(`[Map] Outbound route: ${outboundRoute.coordinates.length} points`);
		}
		
		// Update inbound route
		if (inboundRoute && inboundRoute.coordinates.length > 0) {
			const spline = createSplinePath(inboundRoute.coordinates, 10);
			inboundSource.setData({
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'LineString',
					coordinates: spline.map(p => [p.lng, p.lat])
				}
			});
			inboundRoute.coordinates.forEach(c => bounds.extend([c.lng, c.lat]));
			
			// Update inbound stops
			inboundStopsSource.setData({
				type: 'FeatureCollection',
				features: inboundRoute.stops.map(stop => ({
					type: 'Feature' as const,
					properties: { name: stop.name },
					geometry: {
						type: 'Point' as const,
						coordinates: [stop.position.lng, stop.position.lat]
					}
				}))
			});
			
			console.log(`[Map] Inbound route: ${inboundRoute.coordinates.length} points`);
		}
		
		// Fit bounds if we have data
		if (!bounds.isEmpty()) {
			map.fitBounds(bounds, {
				padding: 60,
				duration: 1000
			});
		}
	}
	
	// Re-run when routes change
	$effect(() => {
		// Access the props to track them
		const _outbound = outboundRoute;
		const _inbound = inboundRoute;
		updateRoutes();
	});
</script>

<div class="map-container" bind:this={mapContainer}></div>

<style>
	.map-container {
		width: 100%;
		height: 100%;
		position: absolute;
		top: 0;
		left: 0;
	}
</style>
