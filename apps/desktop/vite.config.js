import path from 'path';
import { rmSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import multiple from 'vite-plugin-multiple';
import renderer from 'vite-plugin-electron-renderer';

import pkg from './package.json';

const vendor = process.env.VENDOR ?? 'default';
const mainWindowHtml = path.join(
  'html',
  vendor === 'default' ? 'index.html' : `index-${vendor}.html`,
);

// https://vitejs.dev/config/
export default defineConfig(({ command }) => {
  rmSync('dist-electron', { recursive: true, force: true });

  const isServe = command === 'serve';
  const isBuild = command === 'build';
  const sourcemap = isServe || !!process.env.VSCODE_DEBUG;

  return {
    plugins: [
      react(),
      electron([
        {
          // Main-Process entry file of the Electron App.
          entry: 'src/main/index.ts',
          onstart(options) {
            if (process.env.VSCODE_DEBUG) {
              console.log(
                /* For `.vscode/.debug.script.mjs` */ '[startup] Electron App',
              );
            } else {
              options.startup();
            }
          },
          vite: {
            build: {
              sourcemap,
              minify: isBuild,
              outDir: 'dist-electron/main',
              rollupOptions: {
                external: Object.keys(
                  'dependencies' in pkg ? pkg.dependencies : {},
                ),
              },
            },
          },
        },
        {
          entry: 'src/preload/index.ts',
          onstart(options) {
            // Notify the Renderer-Process to reload the page when the Preload-Scripts build is complete,
            // instead of restarting the entire Electron App.
            options.reload();
          },
          vite: {
            build: {
              sourcemap: sourcemap ? 'inline' : undefined, // #332
              minify: isBuild,
              outDir: 'dist-electron/preload',
              rollupOptions: {
                external: Object.keys(
                  'dependencies' in pkg ? pkg.dependencies : {},
                ),
              },
            },
          },
        },
      ]),
      // Use Node.js API in the Renderer-process
      multiple([
        {
          name: 'loading',
          config: 'vite.loading.config.js',
        },
      ]),
      renderer(),
    ],
    // sdk-app-cardano is linked from submodules/sdk. It's CommonJS like the
    // other sdk apps, but outside node_modules vite neither pre-bundles nor
    // converts it unless told to.
    optimizeDeps: {
      include: ['@cypherock/sdk-app-cardano'],
    },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      commonjsOptions: {
        include: [/node_modules/, /submodules\/sdk\//],
      },
      rollupOptions: {
        input: path.join(__dirname, mainWindowHtml),
      },
    },
    server:
      process.env.VSCODE_DEBUG &&
      (() => {
        const url = new URL(pkg.debug.env.VITE_DEV_SERVER_URL);
        return {
          host: url.hostname,
          port: +url.port,
        };
      })(),
    clearScreen: false,
  };
});
