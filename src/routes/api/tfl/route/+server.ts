/**
 * TfL Route Geometry API Endpoint
 * GET /api/tfl/route?lineId=55&direction=outbound
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRouteSequence } from '$lib/services/tfl';

export const GET: RequestHandler = async ({ url }) => {
	const lineId = url.searchParams.get('lineId') ?? '55';
	const direction = (url.searchParams.get('direction') ?? 'outbound') as 'inbound' | 'outbound';
	
	try {
		const routeGeometry = await getRouteSequence(lineId, direction);
		
		return json(routeGeometry, {
			headers: {
				'Cache-Control': 'public, max-age=86400' // Cache for 24 hours
			}
		});
	} catch (error) {
		console.error('[API] Route fetch error:', error);
		return json(
			{ error: 'Failed to fetch route geometry' },
			{ status: 500 }
		);
	}
};
