import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base is set for the GitHub Pages deploy of the static demo
// (https://fliccione.github.io/wardrobe-auditor/); dev and tests are unaffected.
export default defineConfig({
  plugins: [react()],
  base: process.env.DEPLOY_BASE ?? '/',
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
