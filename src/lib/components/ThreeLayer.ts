import maplibregl from 'maplibre-gl';
import * as THREE from 'three';
import type { BusState, LatLng } from '$lib/types/tfl';

export class ThreeLayer implements maplibregl.CustomLayerInterface {
	id = '3d-buses';
	type: 'custom' = 'custom';
	renderingMode: '3d' = '3d';
	
	private map: maplibregl.Map | undefined;
	private camera: THREE.Camera;
	private scene: THREE.Scene;
	private renderer: THREE.WebGLRenderer | undefined;
	
	// Single mesh per bus (arrow marker that scales with zoom)
	private busMeshes: Map<string, { mesh: THREE.Group, type: string }> = new Map();
	private currentZoom: number = 12;
	
	constructor() {
		this.camera = new THREE.Camera();
		this.scene = new THREE.Scene();
		
		const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
		this.scene.add(ambientLight);
		
		const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
		directionalLight.position.set(0, 0, 100);
		this.scene.add(directionalLight);
	}
	
	onAdd(map: maplibregl.Map, gl: WebGLRenderingContext) {
		this.map = map;
		this.currentZoom = map.getZoom();
		
		map.on('zoom', () => {
			this.currentZoom = map.getZoom();
			this.updateScales();
		});
		
		this.renderer = new THREE.WebGLRenderer({
			canvas: map.getCanvas(),
			context: gl,
			antialias: true
		});
		this.renderer.autoClear = false;
	}
	
	// Update all marker scales based on zoom
	private updateScales() {
		for (const [id, data] of this.busMeshes) {
			const metersPerUnit = maplibregl.MercatorCoordinate.fromLngLat(
				this.map!.unproject([this.map!.getCanvas().width/2, this.map!.getCanvas().height/2]),
				0
			).meterInMercatorCoordinateUnits();
			
			// Calculate visual size: larger when zoomed out
			const visualSize = this.getVisualSize();
			const scale = (visualSize * metersPerUnit) / 40;
			data.mesh.scale.set(scale, scale, scale);
		}
		this.map?.triggerRepaint();
	}
	
	// Calculate visual size in meters based on zoom
	private getVisualSize(): number {
		// At zoom 15+: 15m (small)
		// At zoom 12: 80m
		// At zoom 9: 300m
		const zoomDiff = Math.max(0, 15 - this.currentZoom);
		return 15 * Math.pow(1.8, zoomDiff);
	}
	
	updateBuses(buses: BusState[]) {
		const activeIds = new Set<string>();
		
		for (const bus of buses) {
			activeIds.add(bus.vehicleId);
			let data = this.busMeshes.get(bus.vehicleId);
			
			if (!data) {
				const mesh = this.createArrowMesh(bus.destinationType);
				this.scene.add(mesh);
				data = { mesh, type: bus.destinationType };
				this.busMeshes.set(bus.vehicleId, data);
			}
			
			// Position
			const modelOrigin = maplibregl.MercatorCoordinate.fromLngLat(
				{ lng: bus.position.lng, lat: bus.position.lat }, 
				0
			);
			data.mesh.position.set(modelOrigin.x, modelOrigin.y, modelOrigin.z);
			
			// Rotation (bearing)
			data.mesh.rotation.z = -bus.bearing * (Math.PI / 180);
			
			// Scale based on zoom
			const metersPerUnit = modelOrigin.meterInMercatorCoordinateUnits();
			const visualSize = this.getVisualSize();
			const scale = (visualSize * metersPerUnit) / 40;
			data.mesh.scale.set(scale, scale, scale);
		}
		
		// Remove stale buses
		for (const [id, data] of this.busMeshes) {
			if (!activeIds.has(id)) {
				this.scene.remove(data.mesh);
				this.busMeshes.delete(id);
			}
		}
		
		this.map?.triggerRepaint();
	}

	render(gl: WebGLRenderingContext, matrix: number[] | Float32Array) {
		if (!this.renderer) return;

		const m = new THREE.Matrix4().fromArray(matrix as number[]);
		this.camera.projectionMatrix = m;
		
		this.renderer.resetState();
		this.renderer.render(this.scene, this.camera);
		
		this.map?.triggerRepaint();
	}
	
	private getColors(type: string): { color: number, glowColor: number } {
		let color = 0x6b7280;
		let glowColor = 0xffffff;
		
		if (type === 'outbound' || type === 'outbound-secondary') {
			color = 0x3b82f6;
			glowColor = 0x60a5fa;
		} else if (type === 'inbound' || type === 'inbound-secondary') {
			color = 0xf59e0b;
			glowColor = 0xffb020;
		}

		if (type.includes('secondary')) {
			color = 0x8b5cf6;
			glowColor = 0xa78bfa;
		}
		
		return { color, glowColor };
	}
	
	// GPS-style arrow marker
	private createArrowMesh(type: string): THREE.Group {
		const group = new THREE.Group();
		const { color, glowColor } = this.getColors(type);
		
		// Arrow shape pointing up (+Y)
		const shape = new THREE.Shape();
		
		const w = 15;  // Half width
		const h = 30;  // Full height
		
		// Simple arrow/chevron
		shape.moveTo(0, h);         // Tip
		shape.lineTo(-w, -h/3);     // Left wing
		shape.lineTo(0, 0);         // Center notch
		shape.lineTo(w, -h/3);      // Right wing
		shape.closePath();
		
		const extrudeSettings = {
			depth: 3,
			bevelEnabled: true,
			bevelThickness: 1,
			bevelSize: 1,
			bevelSegments: 1
		};
		
		const arrowGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
		
		const material = new THREE.MeshPhongMaterial({
			color: color,
			shininess: 100,
			opacity: 0.95,
			transparent: true,
			emissive: color,
			emissiveIntensity: 0.4
		});
		
		const arrow = new THREE.Mesh(arrowGeo, material);
		arrow.position.z = 2;
		group.add(arrow);
		
		// Glow outline
		const edgeGeo = new THREE.EdgesGeometry(arrowGeo);
		const edgeMat = new THREE.LineBasicMaterial({ 
			color: glowColor, 
			linewidth: 2,
			transparent: true,
			opacity: 0.9
		});
		const edges = new THREE.LineSegments(edgeGeo, edgeMat);
		edges.position.z = 2;
		group.add(edges);
		
		return group;
	}
}
