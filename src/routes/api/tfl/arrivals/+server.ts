/**
 * TfL Arrivals API Endpoint
 * GET /api/tfl/arrivals?lineId=55
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getArrivals } from '$lib/services/tfl';

export const GET: RequestHandler = async ({ url }) => {
	const lineId = url.searchParams.get('lineId') ?? '55';
	
	try {
		const arrivals = await getArrivals(lineId);
		
		return json(arrivals, {
			headers: {
				'Cache-Control': 'public, max-age=10' // Cache for 10 seconds
			}
		});
	} catch (error) {
		console.error('[API] Arrivals fetch error:', error);
		return json(
			{ error: 'Failed to fetch arrivals' },
			{ status: 500 }
		);
	}
};
