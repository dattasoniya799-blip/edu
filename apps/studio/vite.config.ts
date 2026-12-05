import { existsSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ANIM_DIST_DIR = path.resolve(__dirname, '../../labs/anim-library/dist');

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/**
 * 开发态静态挂载 /anim/* → labs/anim-library/dist（生产由 nginx 托管同路径 /anim/）
 */
const serveAnimLibraryDev = (): Plugin => ({
  name: 'jingyun-serve-anim-library-dev',
  configureServer(server) {
    server.middlewares.use('/anim', (req, res, next) => {
      const rawUrl = (req.url ?? '/').split('?')[0];
      const rel = rawUrl === '/' ? 'index.html' : rawUrl.replace(/^\/+/, '');
      const fullPath = path.resolve(ANIM_DIST_DIR, rel);
      if (!fullPath.startsWith(ANIM_DIST_DIR) || !existsSync(fullPath)) {
        next();
        return;
      }
      try {
        if (!statSync(fullPath).isFile()) {
          next();
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
        res.end(readFileSync(fullPath));
      } catch {
        next();
      }
    });
  },
});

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
    plugins: [react(), serveAnimLibraryDev(), stripProdMockSw(useMock)],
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
      port: 5177,
      fs: {
        allow: [path.resolve(__dirname, '../..')],
      },
      proxy: {
        '/api': { target: env.VITE_API_TARGET || 'http://localhost:3000', changeOrigin: true },
      },
    },
  };
});
