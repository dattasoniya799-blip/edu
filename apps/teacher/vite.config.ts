import { unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, '../..');

const stripProdMockSw = (useMock: boolean): Plugin => ({
  name: 'jingyun-strip-prod-mock-sw',
  apply: 'build',
  closeBundle() {
    if (useMock) return;
    try {
      unlinkSync(path.resolve(__dirname, 'dist/mockServiceWorker.js'));
    } catch {
      /* ignore if already absent */
    }
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const useMock = env.VITE_USE_MOCK === 'true';
  return {
    base: process.env.VITE_BASE || '/',
    plugins: [react(), stripProdMockSw(useMock)],
    resolve: {
      alias: {
        '@jingyun/contracts': path.resolve(__dirname, '../../packages/contracts/src/index.ts'),
        '@jingyun/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
      },
      dedupe: ['react', 'react-dom'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/katex/')) return 'vendor-katex';
            if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/react-router')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      port: 5174,
      fs: {
        allow: [workspaceRoot],
      },
      proxy: {
        '/api': { target: env.VITE_API_TARGET || 'http://localhost:3000', changeOrigin: true },
        ...(useMock ? {} : {
          '/socket.io': { target: env.VITE_API_TARGET || 'http://localhost:3000', changeOrigin: true, ws: true },
        }),
      },
    },
  };
});
