export type Theme = 'light' | 'dark' | 'cyberpunk';

export function getThemeBasedOnTime(): Theme {
	const hour = new Date().getHours();
	// London "Night" approximate: 6 PM to 6 AM
	if (hour >= 18 || hour < 6) {
		return 'cyberpunk'; // or 'dark', but let's default to our cool new mode at night
	}
	return 'light';
}
