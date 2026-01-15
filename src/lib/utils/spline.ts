/**
 * Catmull-Rom Spline Interpolation
 * Creates smooth curves through a series of control points
 */

import type { LatLng } from '$lib/types/tfl';

/**
 * Catmull-Rom interpolation between four points
 * @param t - Parameter 0-1 between p1 and p2
 * @param p0 - Control point before start
 * @param p1 - Start point
 * @param p2 - End point
 * @param p3 - Control point after end
 * @param alpha - Curve tension (0.5 = centripetal, 0 = uniform, 1 = chordal)
 */
function catmullRom(
	t: number,
	p0: number,
	p1: number,
	p2: number,
	p3: number,
	alpha: number = 0.5
): number {
	const t2 = t * t;
	const t3 = t2 * t;
	
	// Centripetal Catmull-Rom coefficients
	const a = -alpha * t3 + 2 * alpha * t2 - alpha * t;
	const b = (2 - alpha) * t3 + (alpha - 3) * t2 + 1;
	const c = (alpha - 2) * t3 + (3 - 2 * alpha) * t2 + alpha * t;
	const d = alpha * t3 - alpha * t2;
	
	return a * p0 + b * p1 + c * p2 + d * p3;
}

/**
 * Create a spline path from an array of coordinates
 * @param coordinates - Array of lat/lng points
 * @param resolution - Number of interpolated points per segment
 */
export function createSplinePath(
	coordinates: LatLng[],
	resolution: number = 10
): LatLng[] {
	if (coordinates.length < 2) return coordinates;
	if (coordinates.length === 2) return coordinates;
	
	const result: LatLng[] = [];
	const n = coordinates.length;
	
	for (let i = 0; i < n - 1; i++) {
		// Get four control points (clamp at boundaries)
		const p0 = coordinates[Math.max(0, i - 1)];
		const p1 = coordinates[i];
		const p2 = coordinates[Math.min(n - 1, i + 1)];
		const p3 = coordinates[Math.min(n - 1, i + 2)];
		
		// Add interpolated points
		for (let j = 0; j < resolution; j++) {
			const t = j / resolution;
			result.push({
				lat: catmullRom(t, p0.lat, p1.lat, p2.lat, p3.lat),
				lng: catmullRom(t, p0.lng, p1.lng, p2.lng, p3.lng)
			});
		}
	}
	
	// Add final point
	result.push(coordinates[n - 1]);
	
	return result;
}

/**
 * Calculate cumulative distances along a path
 * Returns array of distances from start to each point
 */
export function calculatePathDistances(path: LatLng[]): number[] {
	const distances: number[] = [0];
	
	for (let i = 1; i < path.length; i++) {
		const d = haversineDistance(path[i - 1], path[i]);
		distances.push(distances[i - 1] + d);
	}
	
	return distances;
}

/**
 * Find position along path at a given distance from start
 * @param path - Spline path
 * @param distances - Cumulative distances
 * @param targetDistance - Distance from start in meters
 */
export function getPositionAtDistance(
	path: LatLng[],
	distances: number[],
	targetDistance: number
): { position: LatLng; bearing: number; index: number } {
	const totalLength = distances[distances.length - 1];
	const clampedDistance = Math.max(0, Math.min(targetDistance, totalLength));
	
	// Binary search for segment
	let low = 0;
	let high = distances.length - 1;
	
	while (low < high - 1) {
		const mid = Math.floor((low + high) / 2);
		if (distances[mid] <= clampedDistance) {
			low = mid;
		} else {
			high = mid;
		}
	}
	
	const segmentStart = distances[low];
	const segmentEnd = distances[high];
	const segmentLength = segmentEnd - segmentStart;
	const t = segmentLength > 0 ? (clampedDistance - segmentStart) / segmentLength : 0;
	
	const p1 = path[low];
	const p2 = path[high];
	
	const position: LatLng = {
		lat: p1.lat + t * (p2.lat - p1.lat),
		lng: p1.lng + t * (p2.lng - p1.lng)
	};
	
	const bearing = calculateBearing(p1, p2);
	
	return { position, bearing, index: low };
}

/**
 * Haversine distance between two points in meters
 */
export function haversineDistance(p1: LatLng, p2: LatLng): number {
	const R = 6371000; // Earth radius in meters
	const dLat = toRad(p2.lat - p1.lat);
	const dLng = toRad(p2.lng - p1.lng);
	
	const a =
		Math.sin(dLat / 2) * Math.sin(dLat / 2) +
		Math.cos(toRad(p1.lat)) *
			Math.cos(toRad(p2.lat)) *
			Math.sin(dLng / 2) *
			Math.sin(dLng / 2);
	
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	
	return R * c;
}

/**
 * Calculate bearing from p1 to p2 in degrees
 */
export function calculateBearing(p1: LatLng, p2: LatLng): number {
	const dLng = toRad(p2.lng - p1.lng);
	const lat1 = toRad(p1.lat);
	const lat2 = toRad(p2.lat);
	
	const y = Math.sin(dLng) * Math.cos(lat2);
	const x =
		Math.cos(lat1) * Math.sin(lat2) -
		Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
	
	return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function toRad(deg: number): number {
	return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
	return (rad * 180) / Math.PI;
}

/**
 * Estimate position between two stops based on time
 * @param currentStopIndex - Index of next stop in route
 * @param timeToStation - Seconds until arrival at next stop
 * @param path - Spline path
 * @param distances - Cumulative distances
 * @param stopIndices - Indices of stops in the spline path
 */
export function estimateBusPosition(
	currentStopIndex: number,
	timeToStation: number,
	path: LatLng[],
	distances: number[],
	stopIndices: number[],
	averageSpeed: number = 5 // m/s (~18 km/h for London bus)
): { position: LatLng; bearing: number } {
	if (currentStopIndex === 0 || currentStopIndex >= stopIndices.length) {
		const fallbackIdx = Math.min(currentStopIndex, path.length - 1);
		return {
			position: path[fallbackIdx],
			bearing: 0
		};
	}
	
	// Distance from current stop to next stop
	const nextStopPathIdx = stopIndices[currentStopIndex];
	const stopDistance = distances[nextStopPathIdx];
	
	// Estimate current distance based on time remaining
	const estimatedDistanceRemaining = timeToStation * averageSpeed;
	const currentDistance = Math.max(0, stopDistance - estimatedDistanceRemaining);
	
	return getPositionAtDistance(path, distances, currentDistance);
}
