<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import maplibregl from 'maplibre-gl';
	import type { RouteGeometry, LatLng } from '$lib/types/tfl';
	import { createSplinePath } from '$lib/utils/spline';
	import type { Theme } from '$lib/utils/time';
	
	interface Props {
		outboundRoute?: RouteGeometry;
		inboundRoute?: RouteGeometry;
		secondaryOutboundRoute?: RouteGeometry;
		secondaryInboundRoute?: RouteGeometry;
		theme?: Theme;
		onMapReady?: (map: maplibregl.Map) => void;
		onStyleLoaded?: (map: maplibregl.Map) => void;
		onStopClick?: (stop: { id: string, name: string }) => void;
	}
	
	let { 
		outboundRoute, 
		inboundRoute,
		secondaryOutboundRoute,
		secondaryInboundRoute,
		theme = 'cyberpunk',
		onMapReady,
		onStyleLoaded,
		onStopClick
	}: Props = $props();
	
	let mapContainer: HTMLDivElement;
	let map: maplibregl.Map | null = null;
	let mapLoaded = false;
	
	const LONDON_CENTER: [number, number] = [-0.1276, 51.5074];
	const INITIAL_ZOOM = 12;
	
	const STYLES = {
		light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
		dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
		cyberpunk: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
	};
	
	// Route colors - accessible color scheme (Blue vs Amber)
	const OUTBOUND_COLOR = '#3b82f6'; // Blue - to Walthamstow
	const INBOUND_COLOR = '#f59e0b';  // Amber - to Oxford Circus
	const SECONDARY_OUTBOUND_COLOR = '#8b5cf6'; // Violet
	const SECONDARY_INBOUND_COLOR = '#10b981';  // Emerald
	
	onMount(() => {
		map = new maplibregl.Map({
			container: mapContainer,
			style: STYLES[theme] || STYLES.cyberpunk,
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
			setupLayers();
			mapLoaded = true;
			onMapReady?.(map!);
		});

		// Handle style changes (re-add layers)
		map.on('styledata', () => {
			if (!mapLoaded || !map) return;
			// Check if our layers are missing, implying a style change wiped them
			if (!map.getSource('route-outbound')) {
				console.log('[Map] Style changed, restoring layers...');
				setupLayers();
				onStyleLoaded?.(map);
				updateRoutes();
			}
		});
	});
	
	function setupLayers() {
		if (!map) return;
		
		// Outbound route (to Walthamstow) - Blue
		if (!map.getSource('route-outbound')) {
			map.addSource('route-outbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
		}
		
		if (!map.getLayer('route-outbound-glow')) {
			map.addLayer({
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
		}
		
		if (!map.getLayer('route-outbound-line')) {
			map.addLayer({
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
		}
		
		// Inbound route (to Oxford Circus) - Orange
		if (!map.getSource('route-inbound')) {
			map.addSource('route-inbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
		}
		
		if (!map.getLayer('route-inbound-glow')) {
			map.addLayer({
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
		}
		
		if (!map.getLayer('route-inbound-line')) {
			map.addLayer({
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
		}
		
		// Outbound stops (Blue)
		if (!map.getSource('stops-outbound')) {
			map.addSource('stops-outbound', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
		}
		
		if (!map.getLayer('stops-outbound-circle')) {
			map.addLayer({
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
		}
		
		// Inbound stops (Amber)
		if (!map.getSource('stops-inbound')) {
			map.addSource('stops-inbound', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
		}
		
		if (!map.getLayer('stops-inbound-circle')) {
			map.addLayer({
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
		}

		// SECONDARY ROUTES

		// Secondary Outbound (Violet)
		if (!map.getSource('route-secondary-outbound')) {
			map.addSource('route-secondary-outbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
		}

		if (!map.getLayer('route-secondary-outbound-line')) {
			map.addLayer({
				id: 'route-secondary-outbound-line',
				type: 'line',
				source: 'route-secondary-outbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': SECONDARY_OUTBOUND_COLOR,
					'line-width': 2,
					'line-dasharray': [2, 2], // Dashed for comparison
					'line-opacity': 0.6
				}
			});
		}

		// Secondary Inbound (Emerald)
		if (!map.getSource('route-secondary-inbound')) {
			map.addSource('route-secondary-inbound', {
				type: 'geojson',
				data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
			});
		}

		if (!map.getLayer('route-secondary-inbound-line')) {
			map.addLayer({
				id: 'route-secondary-inbound-line',
				type: 'line',
				source: 'route-secondary-inbound',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				paint: {
					'line-color': SECONDARY_INBOUND_COLOR,
					'line-width': 2,
					'line-dasharray': [2, 2], // Dashed for comparison
					'line-opacity': 0.6
				}
			});
		}
	}
	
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
					properties: { name: stop.name, id: stop.id },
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
					properties: { name: stop.name, id: stop.id },
					geometry: {
						type: 'Point' as const,
						coordinates: [stop.position.lng, stop.position.lat]
					}
				}))
			});
			
			console.log(`[Map] Inbound route: ${inboundRoute.coordinates.length} points`);
		}

		// Secondary Outbound
		const secOutboundSource = map.getSource('route-secondary-outbound') as maplibregl.GeoJSONSource;
		if (secOutboundSource && secondaryOutboundRoute && secondaryOutboundRoute.coordinates.length > 0) {
			const spline = createSplinePath(secondaryOutboundRoute.coordinates, 10);
			secOutboundSource.setData({
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'LineString',
					coordinates: spline.map(p => [p.lng, p.lat])
				}
			});
			secondaryOutboundRoute.coordinates.forEach(c => bounds.extend([c.lng, c.lat]));
		}

		// Secondary Inbound
		const secInboundSource = map.getSource('route-secondary-inbound') as maplibregl.GeoJSONSource;
		if (secInboundSource && secondaryInboundRoute && secondaryInboundRoute.coordinates.length > 0) {
			const spline = createSplinePath(secondaryInboundRoute.coordinates, 10);
			secInboundSource.setData({
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'LineString',
					coordinates: spline.map(p => [p.lng, p.lat])
				}
			});
			secondaryInboundRoute.coordinates.forEach(c => bounds.extend([c.lng, c.lat]));
		}
		
		// Fit bounds if we have data
		if (!bounds.isEmpty()) {
			map.fitBounds(bounds, {
				padding: 60,
				duration: 1000
			});
		}
	}
	
	// Switch theme
	$effect(() => {
		if (map && theme) {
			const styleUrl = STYLES[theme] || STYLES.cyberpunk;
			// Only update if different (MapLibre might handle this optimization but good to be explicit)
			// Actually getStyle().json is complex. Just blindly setStyle is easiest for MVP
			// map.setStyle(styleUrl); 
			// Wait, calling setStyle repeatedly is bad.
			// Let's rely on Svelte's reactivity to only run when theme changes
			// But note: initial load also triggers this.
			// We should check current style? No, style URL isn't easily accessible.
			map.setStyle(styleUrl);
		}
	});

	// Re-run when routes change
	$effect(() => {
		// Access the props to track them
		const _outbound = outboundRoute;
		const _inbound = inboundRoute;
		const _secOut = secondaryOutboundRoute;
		const _secIn = secondaryInboundRoute;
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
