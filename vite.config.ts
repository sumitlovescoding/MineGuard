import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

mkdirSync('public/ocr', { recursive: true });
for (const path of [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
]) {
  copyFileSync('node_modules/' + path, 'public/ocr/' + path.split('/').pop());
}
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-shell',
      apply: 'build',
      closeBundle() {
        const files = readdirSync('dist', { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile() && f.name !== 'sw.js')
          .map((f) => f.parentPath.replaceAll('\\', '/').split('dist').pop() + '/' + f.name);
        const template = readFileSync('public/sw.js', 'utf8');
        const hash = createHash('sha256').update(template);
        files.forEach((f) => hash.update(readFileSync('dist' + f)));
        writeFileSync(
          'dist/sw.js',
          template
            .replace('/*FILES*/[]', JSON.stringify(files))
            .replace('VERSION', hash.digest('hex').slice(0, 12)),
        );
      },
    },
  ],
  server: { port: 5173 },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@firebase/') || id.includes('/node_modules/firebase/'))
            return 'firebase';
          if (id.includes('/node_modules/recharts/') || id.includes('/node_modules/d3-')) return 'charts';
        },
      },
    },
    chunkSizeWarningLimit: 1100,
  },
});
