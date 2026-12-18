import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Resolve exactly one trusted project at build/dev time; unused sample apps aren't bundled.
export default defineConfig(({mode}) => {
  const profile = mode==='studio'?'studio':mode==='integration'?'integration':'default';
  return {
    base: './',
    plugins: [react()],
    resolve: { alias: { '@workspace-project': fileURLToPath(new URL('./src/projects/'+profile+'.ts',import.meta.url)) } },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    build: { sourcemap: false, emptyOutDir: true },
    test: { include: ['tests/**/*.test.{ts,tsx}'], environment: 'jsdom', restoreMocks: true },
  };
});
