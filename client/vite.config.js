import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, requests to /api go to the Express server, so the client can use relative URLs.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
