import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // The lazy 3D chunk (three + react-three-fiber + postprocessing) is ~290 kB gzipped
    // and loads after the start screen paints; the entry chunk stays small.
    chunkSizeWarningLimit: 1200,
  },
});
