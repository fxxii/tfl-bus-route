import { TFL_APP_ID, TFL_APP_KEY } from '$env/static/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { id } = params;

	if (!id) {
		return json({ error: 'Missing stop ID' }, { status: 400 });
	}

	const url = `https://api.tfl.gov.uk/StopPoint/${id}/Arrivals?app_id=${TFL_APP_ID}&app_key=${TFL_APP_KEY}`;

	try {
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error(`TfL API error: ${response.statusText}`);
		}
		const data = await response.json();

		return json(data, {
			headers: {
				'Cache-Control': 'public, max-age=30' // Cache for 30 seconds
			}
		});
	} catch (error) {
		console.error('TfL API Error:', error);
		return json({ error: 'Failed to fetch stop arrivals' }, { status: 500 });
	}
};
