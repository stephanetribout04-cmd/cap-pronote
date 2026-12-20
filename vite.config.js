import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev:api` starts the Express API on port 3000; Vite serves the UI on
// 5173 and forwards /api calls to it. Production uses `npm run build` then
// `npm start` (Express serves both the API and dist/ on port 3000).
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
      },
    },
  },
});
