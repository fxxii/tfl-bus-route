/// <reference types="@sveltejs/kit" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly TFL_APP_ID: string;
	readonly TFL_APP_KEY: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
