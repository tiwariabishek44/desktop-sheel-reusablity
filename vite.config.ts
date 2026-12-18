import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

function runtimeNotices():Plugin {
  const notices=[
    ['React','./node_modules/react/LICENSE'],
    ['React DOM','./node_modules/react-dom/LICENSE'],
    ['Scheduler','./node_modules/scheduler/LICENSE'],
    ['Nepali Date Utils','./src/vendor/nepali-date-utils/LICENSE'],
  ];
  return {name:'runtime-license-notices',apply:'build',generateBundle(){
    const source=notices.map(([name,path])=>name+'\n'+readFileSync(new URL(path,import.meta.url),'utf8').trim()).join('\n\n'+ '-'.repeat(72)+'\n\n')+'\n';
    this.emitFile({type:'asset',fileName:'THIRD-PARTY-NOTICES.txt',source});
  }};
}

// Resolve exactly one trusted project at build/dev time; unused sample apps aren't bundled.
export default defineConfig(({mode}) => {
  const profile = mode==='studio'?'studio':mode==='integration'?'integration':'default';
  return {
    base: './',
    plugins: [react(),runtimeNotices()],
    resolve: { alias: { '@workspace-project': fileURLToPath(new URL('./src/projects/'+profile+'.ts',import.meta.url)) } },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    build: { sourcemap: false, emptyOutDir: true },
    test: { include: ['tests/**/*.test.{ts,tsx}'], environment: 'jsdom', restoreMocks: true },
  };
});
