/**
 * TfL API Client
 * Server-side service for fetching data from TfL Unified API
 */

import { TFL_APP_ID, TFL_APP_KEY } from '$env/static/private';
import type { RouteSequence, ArrivalPrediction, RouteGeometry, LatLng } from '$lib/types/tfl';

const TFL_BASE_URL = 'https://api.tfl.gov.uk';

/**
 * Build TfL API URL with authentication
 */
function buildUrl(endpoint: string): string {
	const url = new URL(endpoint, TFL_BASE_URL);
	url.searchParams.set('app_id', TFL_APP_ID);
	url.searchParams.set('app_key', TFL_APP_KEY);
	return url.toString();
}

/**
 * Fetch route geometry for a bus line
 * @param lineId - TfL line ID (e.g., "55")
 * @param direction - 'inbound' or 'outbound'
 */
export async function getRouteSequence(
	lineId: string,
	direction: 'inbound' | 'outbound' = 'outbound'
): Promise<RouteGeometry> {
	const url = buildUrl(`/Line/${lineId}/Route/Sequence/${direction}`);
	
	console.log(`[TfL] Fetching route sequence for line ${lineId} (${direction})`);
	
	const response = await fetch(url);
	
	if (!response.ok) {
		throw new Error(`TfL API error: ${response.status} ${response.statusText}`);
	}
	
	const data: RouteSequence = await response.json();
	
	// Extract coordinates from stop points
	const stopSequence = data.stopPointSequences[0];
	if (!stopSequence) {
		throw new Error(`No stop sequence found for line ${lineId}`);
	}
	
	const coordinates: LatLng[] = stopSequence.stopPoint.map(stop => ({
		lat: stop.lat,
		lng: stop.lon
	}));
	
	const stops = stopSequence.stopPoint.map(stop => ({
		id: stop.id,
		name: stop.name,
		position: { lat: stop.lat, lng: stop.lon }
	}));
	
	return {
		lineId: data.lineId,
		direction: direction,
		coordinates,
		stops
	};
}

/**
 * Fetch live arrivals for a bus line
 * @param lineId - TfL line ID (e.g., "55")
 */
export async function getArrivals(lineId: string): Promise<ArrivalPrediction[]> {
	const url = buildUrl(`/Line/${lineId}/Arrivals`);
	
	console.log(`[TfL] Fetching arrivals for line ${lineId}`);
	
	const response = await fetch(url);
	
	if (!response.ok) {
		throw new Error(`TfL API error: ${response.status} ${response.statusText}`);
	}
	
	const data: ArrivalPrediction[] = await response.json();
	
	console.log(`[TfL] Received ${data.length} arrival predictions`);
	
	return data;
}

/**
 * Extract unique bus positions from arrivals data
 * Groups by vehicleId and takes the nearest stop prediction
 */
export function extractBusPositions(
	arrivals: ArrivalPrediction[],
	routeGeometry: RouteGeometry
): Map<string, { stopIndex: number; timeToStation: number; destination: string; nextStop: string }> {
	const busMap = new Map<string, { stopIndex: number; timeToStation: number; destination: string; nextStop: string }>();
	
	// Create stop lookup
	const stopIndexMap = new Map<string, number>();
	routeGeometry.stops.forEach((stop, index) => {
		stopIndexMap.set(stop.id, index);
	});
	
	// Group arrivals by vehicle
	for (const arrival of arrivals) {
		const stopIndex = stopIndexMap.get(arrival.naptanId);
		if (stopIndex === undefined) continue;
		
		const existing = busMap.get(arrival.vehicleId);
		
		// Keep the prediction for the nearest stop
		if (!existing || arrival.timeToStation < existing.timeToStation) {
			busMap.set(arrival.vehicleId, {
				stopIndex,
				timeToStation: arrival.timeToStation,
				destination: arrival.destinationName,
				nextStop: arrival.stationName
			});
		}
	}
	
	return busMap;
}
