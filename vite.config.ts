import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:' + (process.env.PORT ?? 3000),
        configure(proxy) {
          proxy.on('proxyReq', (upstream, _req, res) => {
            res.once('close', () => { if (!res.writableEnded) upstream.destroy(); });
          });
        }
      }
    }
  },
  build: { outDir: '../dist', emptyOutDir: true }
});
