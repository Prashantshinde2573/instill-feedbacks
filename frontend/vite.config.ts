import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api is proxied to the local Apps Script emulator (dev-backend).
// In production, VITE_API_URL points at the deployed Apps Script Web App (/exec URL).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:8787', rewrite: () => '/' } }
  },
  build: { chunkSizeWarningLimit: 900 }
});
