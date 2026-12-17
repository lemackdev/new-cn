import { preview } from 'vite';
const server = await preview({
  root: 'website',
  build: { outDir: 'out' },
  preview: { strictPort: true },
});
server.printUrls();
