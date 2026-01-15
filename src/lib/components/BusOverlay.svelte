<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import * as THREE from 'three';
	import type maplibregl from 'maplibre-gl';
	import type { LatLng, PhantomState } from '$lib/types/tfl';
	
	interface Props {
		map?: maplibregl.Map;
		buses?: PhantomState[];
	}
	
	let { map, buses = [] }: Props = $props();
	
	let canvas: HTMLCanvasElement;
	let renderer: THREE.WebGLRenderer | null = null;
	let scene: THREE.Scene;
	let camera: THREE.PerspectiveCamera;
	let animationId: number;
	let busMarkers: Map<string, THREE.Mesh> = new Map();
	let phantomMarkers: Map<string, THREE.Mesh> = new Map();
	
	// Check for WebGPU support (fallback to WebGL2 for now)
	let useWebGPU = false;
	
	onMount(async () => {
		// Check WebGPU availability
		if ('gpu' in navigator) {
			try {
				const adapter = await (navigator as any).gpu.requestAdapter();
				useWebGPU = !!adapter;
				console.log('[3D] WebGPU available:', useWebGPU);
			} catch {
				console.log('[3D] WebGPU not available, using WebGL2');
			}
		}
		
		initThreeJS();
	});
	
	onDestroy(() => {
		if (animationId) cancelAnimationFrame(animationId);
		renderer?.dispose();
		scene?.clear();
	});
	
	function initThreeJS() {
		// Scene
		scene = new THREE.Scene();
		
		// Camera
		camera = new THREE.PerspectiveCamera(
			75,
			window.innerWidth / window.innerHeight,
			0.1,
			1000
		);
		camera.position.z = 5;
		
		// Renderer - use WebGL2 for now (WebGPU requires Three.js r170+ with specific setup)
		renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: true,
			alpha: true
		});
		renderer.setSize(window.innerWidth, window.innerHeight);
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setClearColor(0x000000, 0);
		
		console.log('[3D] Three.js initialized with WebGL2');
		
		// Lighting
		const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
		scene.add(ambientLight);
		
		const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
		directionalLight.position.set(10, 10, 10);
		scene.add(directionalLight);
		
		// Start render loop
		animate();
		
		// Handle resize
		window.addEventListener('resize', handleResize);
	}
	
	function handleResize() {
		if (!renderer || !camera) return;
		
		camera.aspect = window.innerWidth / window.innerHeight;
		camera.updateProjectionMatrix();
		renderer.setSize(window.innerWidth, window.innerHeight);
	}
	
	function animate() {
		animationId = requestAnimationFrame(animate);
		
		// Update bus markers based on map camera
		if (map && buses.length > 0) {
			updateBusPositions();
		}
		
		renderer?.render(scene, camera);
	}
	
	function latLngToScreenPosition(latlng: LatLng): { x: number; y: number } | null {
		if (!map) return null;
		
		const point = map.project([latlng.lng, latlng.lat]);
		
		// Convert to normalized device coordinates
		return {
			x: (point.x / window.innerWidth) * 2 - 1,
			y: -(point.y / window.innerHeight) * 2 + 1
		};
	}
	
	function updateBusPositions() {
		buses.forEach(bus => {
			// Current bus position marker
			let marker = busMarkers.get(bus.vehicleId);
			if (!marker) {
				marker = createBusMarker(false);
				scene.add(marker);
				busMarkers.set(bus.vehicleId, marker);
			}
			
			const screenPos = latLngToScreenPosition(bus.currentPosition);
			if (screenPos) {
				marker.position.x = screenPos.x * 5;
				marker.position.y = screenPos.y * 5;
				marker.rotation.z = -THREE.MathUtils.degToRad(bus.bearing);
			}
			
			// Phantom position marker (10 seconds ahead)
			let phantom = phantomMarkers.get(bus.vehicleId);
			if (!phantom) {
				phantom = createBusMarker(true);
				scene.add(phantom);
				phantomMarkers.set(bus.vehicleId, phantom);
			}
			
			const phantomScreenPos = latLngToScreenPosition(bus.phantomPosition);
			if (phantomScreenPos) {
				phantom.position.x = phantomScreenPos.x * 5;
				phantom.position.y = phantomScreenPos.y * 5;
				phantom.rotation.z = -THREE.MathUtils.degToRad(bus.bearing);
			}
			
			// Update phantom opacity based on confidence
			const phantomMaterial = phantom.material as THREE.MeshPhongMaterial;
			phantomMaterial.opacity = bus.confidence === 'high' ? 0.6 : bus.confidence === 'medium' ? 0.4 : 0.2;
		});
	}
	
	function createBusMarker(isPhantom: boolean): THREE.Mesh {
		// Simple bus shape - elongated box
		const geometry = new THREE.BoxGeometry(0.15, 0.08, 0.05);
		
		const material = new THREE.MeshPhongMaterial({
			color: isPhantom ? 0x8b5cf6 : 0x10b981,
			transparent: true,
			opacity: isPhantom ? 0.5 : 1.0,
			emissive: isPhantom ? 0x8b5cf6 : 0x10b981,
			emissiveIntensity: 0.3
		});
		
		const mesh = new THREE.Mesh(geometry, material);
		mesh.castShadow = true;
		
		return mesh;
	}
	
	// React to bus updates
	$effect(() => {
		// Remove markers for buses no longer in the list
		const currentIds = new Set(buses.map(b => b.vehicleId));
		
		busMarkers.forEach((marker, id) => {
			if (!currentIds.has(id)) {
				scene.remove(marker);
				busMarkers.delete(id);
			}
		});
		
		phantomMarkers.forEach((marker, id) => {
			if (!currentIds.has(id)) {
				scene.remove(marker);
				phantomMarkers.delete(id);
			}
		});
	});
</script>

<canvas 
	bind:this={canvas} 
	class="three-canvas"
	class:hidden={!map}
></canvas>

<style>
	.three-canvas {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 10;
	}
	
	.hidden {
		display: none;
	}
</style>
