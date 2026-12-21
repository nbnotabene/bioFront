import process from 'node:process'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// toolsapi's biofilm service: all film/info-page data (read-only).
// Browsers go through the GET-only proxy behind Cloudflare, so the address is public on every network.
// Not tools.nbinfo.eu: on the server's own LAN it resolves to 192.168.1.71 (split-horizon DNS), and Chrome
// blocks a public site's requests to private addresses (Local Network Access) -> "Kunne ikke hente programmet".
const BIOFILM_API_BASE = 'https://local.svanekebio.dk/biofilm'
// The build fetches its route list directly (not a browser, so no such check)
const BIOFILM_BUILD_BASE = 'https://tools.nbinfo.eu/biofilm'
import Aura from '@primeuix/themes/aura'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
	compatibilityDate: '2025-07-15',
	devServer: {
		host: '192.168.1.71',
		port: 3000
	},
	devtools: { enabled: true },
	app: {
		head: {
			link: [
				{ rel: 'icon', href: '/favicon.ico', type: 'image/x-icon' },
				{ rel: 'manifest', href: '/manifest.webmanifest' },
				// Film data is fetched client-side from biofilm; warm up DNS+TLS while the JS loads
				{ rel: 'preconnect', href: new URL(BIOFILM_API_BASE).origin, crossorigin: '' },
				{ rel: 'stylesheet', href: 'https://fonts.googleapis.com/icon?family=Material+Icons' }
			],
			script: [
				// Keep the browser's install offer if it comes before the app has started: the menu's
				// "Hent Svaneke Bio som app" opens it later (composables/useInstallApp.ts)
				{ innerHTML: "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e})" }
			]
		}
	},
	sourcemap: {
    // Debugging server-side errors in Node logs
    server: true, 

    // Set to false to hide source code and eliminate Vite sourcemap warnings
    client: false 
  },
	modules: [
		'@nuxtjs/tailwindcss',
		'@primevue/nuxt-module'
	],
	tailwindcss: {
		cssPath: '~/assets/css/tailwind.css'
	},
	primevue: {
		options: {
			theme: {
				preset: Aura // Other options include Lara or Nora from @primeuix/themes
			}
		}
	},
	runtimeConfig: {
		public: {
			biofilm: {
				// Override per build via NUXT_PUBLIC_BIOFILM_API_BASE (e.g. the local.svaneke.net preview's same-origin proxy)
				apiBase: BIOFILM_API_BASE
			},
			email: {
				// toolsapi's email service: maillist sign-up (/nyhedsbrev, /tilmeld/{id}). Override: NUXT_PUBLIC_EMAIL_API_BASE
				// Through local.svanekebio.dk for the same reason as BIOFILM_API_BASE (nginx/biofront-email-proxy.conf)
				apiBase: 'https://local.svanekebio.dk/email'
			},
			blogs: {
				// toolsapi's blogs service: the films' reviews (useForomtale.ts). Override: NUXT_PUBLIC_BLOGS_API_BASE
				// Through local.svanekebio.dk for the same reason as BIOFILM_API_BASE (nginx/biofront-blogs-proxy.conf)
				apiBase: 'https://local.svanekebio.dk/blogs'
			},
			// Tooltip on the link "Læs foromtalen", from .env at build time (statichost has no .env: the default)
			foromtale: process.env.FOROMTALE || 'Læs foromtalen af Mette Marie Hasle',
			// Max number of films on /tidligere, from .env at build time like foromtale
			antalGamleFilm: Number(process.env.ANTAL_GAMLE_FILM) || 8
		}
	},
	vite: {
		optimizeDeps: {
			include: [
				'@vue/devtools-core',
				'@vue/devtools-kit',
				'marked',
			]
		},
		build: {
			sourcemap: false,
			rollupOptions: {
				onwarn (warning, warn) {
					// Known upstream quirk: nuxt:module-preload-polyfill doesn't emit a
					// sourcemap for its injected import, which warns even though client
					// sourcemaps are disabled above (sourcemap.client: false).
					if (warning.plugin === 'nuxt:module-preload-polyfill') return
					warn(warning)
				}
			}
		}
	},
	// This enforces Static Site Generation (SSG) mode
	ssr: true,
	nitro: {
		static: true,
	    prerender: {
            concurrency: 1, // Reduces simultaneous API requests
            failOnError: false // Prevents the build from failing entirely if routes crash
        } 
	},
	hooks: {
		// Add a human-readable build time (Danish time) to /_nuxt/builds/latest.json, e.g.
		// "built": "2026-11-24 14:56:20 CET" (Nuxt's outdated-build check only reads `id`),
		// and stamp the build id into sw.js.
		'nitro:init' (nitro) {
			nitro.hooks.hook('close', async () => {
				const file = join(nitro.options.output.publicDir, '_nuxt/builds/latest.json')
				try {
					const manifest = JSON.parse(await readFile(file, 'utf8'))
					manifest.built = new Intl.DateTimeFormat('sv-SE', {
						timeZone: 'Europe/Copenhagen',
						year: 'numeric', month: '2-digit', day: '2-digit',
						hour: '2-digit', minute: '2-digit', second: '2-digit',
						timeZoneName: 'short',
					}).format(new Date(manifest.timestamp))
					await writeFile(file, JSON.stringify(manifest))
					// Stamp the build id into the service worker (see BUILD_ID in public/sw.js)
					const sw = join(nitro.options.output.publicDir, 'sw.js')
					await writeFile(sw, (await readFile(sw, 'utf8')).replace('__BUILD_ID__', manifest.id))
				} catch (error) {
					console.warn('Could not add build time to latest.json / build id to sw.js:', error)
				}
			})
		},
		async 'nitro:config' (nitroConfig) {
			// Always an absolute URL reachable from the build machine, independent of the browser's apiBase
			const apiBase = process.env.BIOFILM_PRERENDER_BASE || BIOFILM_BUILD_BASE

			nitroConfig.prerender ||= {}
			nitroConfig.prerender.routes ||= []
			// Maillist sign-up pages (other lists' /tilmeld/{id} work through the SPA fallback)
			nitroConfig.prerender.routes.push('/nyhedsbrev', '/tilmeld/1', '/tidligere')

			try {
				const pagesResponse = await fetch(`${apiBase}/pages`, { signal: AbortSignal.timeout(5000) })
				if (pagesResponse.ok) {
					const pages = await pagesResponse.json() as { fname: string }[]
					const pageRoutes = pages.map(p => `/pages/${p.fname.replace(/\.html$/, '')}`)
					nitroConfig.prerender.routes.push(...pageRoutes)
				}
			} catch (error) {
				console.warn('Could not prefetch page routes from biofilm during startup:', error)
			}

			try {
				// /films, not /filmakt: past screenings have pages too (linked from /tidligere)
				const filmsResponse = await fetch(`${apiBase}/films`, { signal: AbortSignal.timeout(5000) })
				if (filmsResponse.ok) {
					const films = await filmsResponse.json() as { arr_nr: number }[]
					const filmRoutes = films.map(f => `/arr/${f.arr_nr}`)
					nitroConfig.prerender.routes.push(...filmRoutes)
				}
			} catch (error) {
				console.warn('Could not prefetch film routes from biofilm during startup:', error)
			}
		}
	}
})
