import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import seoPages from './seo-pages.js';
import localAdmin from './admin-backend/vite-plugin.mjs';

export default defineConfig({
  plugins: [react(), seoPages(), localAdmin()],
});
