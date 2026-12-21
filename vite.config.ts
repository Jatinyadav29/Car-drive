import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Vite copies all of public/ into dist; the raw car GLBs (hundreds of MB) must not ship. */
const dropRawCarModels = (): Plugin => ({
  name: 'drop-raw-car-models',
  apply: 'build',
  closeBundle() {
    fs.rmSync(path.resolve(import.meta.dirname, 'dist/models/cars/source'), { recursive: true, force: true });
  },
});

export default defineConfig({
  plugins: [react(), dropRawCarModels()],
  build: {
    // The lazy 3D chunk (three + react-three-fiber + postprocessing) is ~290 kB gzipped
    // and loads after the start screen paints; the entry chunk stays small.
    chunkSizeWarningLimit: 1200,
  },
});
