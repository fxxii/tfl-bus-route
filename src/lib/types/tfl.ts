/**
 * TfL API TypeScript Interfaces
 * Based on TfL Unified API: https://api.tfl.gov.uk/
 */

/** Geographic coordinate */
export interface LatLng {
	lat: number;
	lng: number;
}

/** TfL Line Route Sequence Response */
export interface RouteSequence {
	lineId: string;
	lineName: string;
	direction: 'inbound' | 'outbound';
	orderedLineRoutes: OrderedRoute[];
	stopPointSequences: StopPointSequence[];
}

export interface OrderedRoute {
	name: string;
	naptanIds: string[];
	serviceType: string;
}

export interface StopPointSequence {
	lineId: string;
	lineName: string;
	direction: string;
	branchId: number;
	nextBranchIds: number[];
	prevBranchIds: number[];
	stopPoint: StopPoint[];
}

export interface StopPoint {
	parentId: string;
	stationId: string;
	icsId: string;
	topMostParentId: string;
	modes: string[];
	stopType: string;
	zone: string;
	id: string;
	name: string;
	lat: number;
	lon: number;
}

/** TfL Line Arrivals Prediction */
export interface ArrivalPrediction {
	id: string;
	operationType: number;
	vehicleId: string;
	naptanId: string;
	stationName: string;
	lineId: string;
	lineName: string;
	platformName: string;
	direction: string;
	bearing: string;
	destinationNaptanId: string;
	destinationName: string;
	timestamp: string;
	timeToStation: number;
	currentLocation: string;
	towards: string;
	expectedArrival: string;
	timeToLive: string;
	modeName: string;
}

/** Bus vehicle position (derived from arrivals) */
export interface BusPosition {
	vehicleId: string;
	lineId: string;
	position: LatLng;
	bearing: number;
	destination: string;
	timeToStation: number;
	nextStopName: string;
	lastUpdated: Date;
}

/** Route geometry for rendering */
export interface RouteGeometry {
	lineId: string;
	direction: 'inbound' | 'outbound';
	coordinates: LatLng[];
	stops: {
		id: string;
		name: string;
		position: LatLng;
	}[];
    // Properties from TFL API that we use
    lineStrings?: [number, number][][];
    stopPointSequences?: any[];
}

/** Bus state for visualization */
export interface BusState {
	vehicleId: string;
	position: LatLng;
	bearing: number;
	destination: string;
    // Allow extended types for secondary routes
	destinationType: 'outbound' | 'inbound' | 'other' | 'outbound-secondary' | 'inbound-secondary';
	nextStop: string;
	timeToStation: number;
}
