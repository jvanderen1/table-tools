import { gzipSync } from "node:zlib";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// Project Pages need a repo base path. Override with BASE_PATH=/ for custom domains.
const base = process.env.BASE_PATH ?? "/table-tools/";

// Enforce the same budgets in local production builds and the required CI check.
function budget(name: string, bytes: number, limitKiB: number) {
  const size = (bytes / 1024).toFixed(1);
  console.log(`${name} ${size} KiB / ${limitKiB} KiB`);
  if (!bytes || bytes > limitKiB * 1024)
    throw new Error(`${name} outside budget (${size} KiB)`);
}

export default defineConfig({
  plugins: [
    // React Compiler, via the Oxc port. A fatal diagnostic fails the build.
    react({ compiler: { logDiagnostics: !!process.env.CI } }),
    tailwindcss(),
    {
      name: "play-download-budget",
      // Count each static dependency once, including the lazy tool and Play entries.
      writeBundle(_, bundle) {
        const files = new Set<string>();
        let total = 0;
        function include(file: string) {
          if (files.has(file)) return;
          const chunk = bundle[file];
          if (!chunk || chunk.type !== "chunk")
            throw new Error(`Missing JS chunk: ${file}`);
          files.add(file);
          total += gzipSync(chunk.code).byteLength;
          chunk.imports.forEach(include);
        }
        for (const entry of [
          "/index.html",
          "/gary-grapplesauce-combat/Tool.tsx",
          "/gary-grapplesauce-combat/screens/Play.tsx",
        ]) {
          const root = Object.values(bundle).find(
            (c) => c.type === "chunk" && c.facadeModuleId?.endsWith(entry),
          );
          if (!root) throw new Error(`Missing entry for size check: ${entry}`);
          include(root.fileName);
        }
        budget("Play JavaScript (gzip)", total, 193);
      },
    },
    VitePWA({
      // public/site.webmanifest stays the manifest so the installed app keeps its identity
      manifest: false,
      // src/UpdatePrompt.tsx registers the worker: it applies updates on an
      // untouched launch, otherwise asks first so a reload never lands mid-fight
      registerType: "prompt",
      injectRegister: false,
      workbox: {
        // The sheet uses the base Latin subsets. Cache other scripts and
        // extended Latin on demand through the font route below.
        globPatterns: [
          "**/*.{js,css,html,ico,png,jpg,webmanifest}",
          "**/*-latin-wght-normal-*.woff2",
        ],
        // A service worker install must not download the optional viewer, even
        // when the app starts directly on Gary's sheet.
        globIgnores: [
          // Older bookmarks may still use these aliases. The document uses the
          // 16 and 32 px favicons and the manifest lists the install icons.
          "favicon.png",
          "favicon-48.png",
          "**/firebase-*.js",
          "assets/{DiceBox,three}-*.js",
          "assets/GaryCompanion-*.{js,css}",
          "assets/Gary*-*.{jpg,png}",
        ],
        manifestTransforms: [
          async (entries) => {
            const bytes = entries.reduce((sum, entry) => sum + entry.size, 0);
            budget("Offline install", bytes, 1325);
            const icons = entries.filter((entry) =>
              /(?:^|\/)(?:favicon[^/]*|icon-\d+|apple-touch-icon)\.(?:png|ico)$/.test(
                entry.url,
              ),
            );
            budget(
              "Offline icons",
              icons.reduce((sum, entry) => sum + entry.size, 0),
              200,
            );
            return { manifest: entries };
          },
        ],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        // Prompt mode waits for SKIP_WAITING. Claiming clients lets the
        // waiting worker take this page so Reload can refresh into it.
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin && /\/assets\/(?:DiceBox|three)-[^/]+\.js$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "animated-dice",
              matchOptions: { ignoreVary: true },
              expiration: { maxEntries: 4 },
            },
          },
          // The lazy chunk, its stylesheet and artwork share a bounded cache.
          {
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin &&
              /\/assets\/Gary(?:Companion-[^/]+\.(?:js|css)|[^/]*-[^/]+\.(?:jpg|png|webp|glb|bin))$/.test(
                url.pathname,
              ),
            handler: "CacheFirst",
            options: {
              cacheName: "gary-reactions",
              // On first install, CACHE_URLS fetches without the Origin header
              // of module preloads. These same-origin, hashed files are identical.
              matchOptions: { ignoreVary: true },
              expiration: { maxEntries: 12 },
            },
          },
          {
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin && /\/assets\/firebase-[^/]+\.js$/.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "firebase-sdk", expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith(".woff2"),
            handler: "CacheFirst",
            options: { cacheName: "fonts" },
          },
        ],
      },
    }),
  ],
  base,
  build: {
    // Resolve chunk IDs in index.html so editing a page won't rehash its importers.
    chunkImportMap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: "srdItems", test: /\/srdItems\.json$/ },
            { name: "firebase-auth", test: /node_modules\/@firebase\/auth\// },
            { name: "firebase-firestore", test: /node_modules\/@firebase\/firestore\// },
            // Shared icons otherwise turn into dozens of tiny page dependencies.
            { name: "icons", test: /node_modules\/lucide-react\//, minShareCount: 2 },
            // The npm build of DiceBox inlines Three.js and Cannon in one oversized
            // file. The pinned 0.0.12 source lets Vite split the renderer from physics.
            { name: "three", test: /node_modules\/three\// },
          ],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
