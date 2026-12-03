import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Mirrors nginx: /api/auth/* keeps its prefix, every other /api/* has it stripped.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_TARGET || 'http://127.0.0.1:3000';
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api/auth': { target, changeOrigin: true },
        '/api': { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
        '/uploads': { target, changeOrigin: true },
      },
    },
  };
});
