import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	optimizeDeps: {
		exclude: ['three']
	},
	ssr: {
		noExternal: ['three', 'maplibre-gl']
	}
});
