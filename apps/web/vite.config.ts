/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Em dev, /api/* é repassado para a API. Assim o front usa caminhos relativos
    // e não precisamos lidar com CORS.
    proxy: {
      '/api': {
        // 127.0.0.1 e não localhost: no Windows, localhost tenta IPv6 primeiro e cada
        // requisição perde ~200 ms até cair no IPv4.
        target: 'http://127.0.0.1:3333',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
