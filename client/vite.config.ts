import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In dev, the browser talks to one origin (5173); Vite forwards to the two services.
// In production, set VITE_API_URL / VITE_AGENT_URL at build time instead.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', rewrite: (path) => path.replace(/^\/api/, '') },
      '/agent': { target: 'http://localhost:4001', rewrite: (path) => path.replace(/^\/agent/, '') },
    },
  },
});
