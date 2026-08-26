// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: 'http://localhost:4321',
  vite: {
    server: {
      allowedHosts: ['.cnb.run'],
    },
    resolve: {
      alias: {
        '@data': '/workspace/data',
      },
    },
  },
});
