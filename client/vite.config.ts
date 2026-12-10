import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Third-party code split into long-cached chunks, so app changes don't bust them. */
const VENDOR_CHUNKS: Record<string, string[]> = {
  'vendor-react': ['react', 'react-dom', 'scheduler'],
  'vendor-three': ['three'],
  'vendor-maplibre': ['maplibre-gl'],
};

function vendorChunk(id: string) {
  const path = id.replaceAll('\\', '/');
  if (!path.includes('/node_modules/')) return undefined;
  for (const [chunk, packages] of Object.entries(VENDOR_CHUNKS)) {
    if (packages.some((name) => path.includes(`/node_modules/${name}/`))) return chunk;
  }
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  envDir: '..',
  server: {
    proxy: { '/api': 'http://localhost:8080' },
  },
  build: {
    // maplibre-gl ships as one pre-minified ~1 MB file that cannot be split further.
    // It is lazy-loaded only when the 3D street map is shown, so it never blocks
    // first paint; every other chunk stays well under the 500 kB default.
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: { manualChunks: vendorChunk },
    },
  },
  test: {
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/**'],
      // WebGL/canvas drawing needs a real GPU, which jsdom does not have; the maths behind
      // the ink (inkStroke, inkMotion) and every map/scene helper stay measured.
      exclude: [
        'src/**/*.test.*',
        'src/main.tsx',
        'src/fx/ink.ts',
        'src/fx/inkBrush.ts',
        'src/fx/inkCanvases.ts',
        'src/fx/inkHero.ts',
        'src/fx/inkScenes.ts',
        'src/fx/inkStrokeField.ts',
        'src/fx/inkText.ts',
        'src/fx/useMoltenInk.ts',
        'src/components/globe/**',
        'src/site/command-centre/Map3D.tsx',
      ],
      thresholds: { lines: 85, statements: 85, functions: 80, branches: 78 },
    },
  },
});
