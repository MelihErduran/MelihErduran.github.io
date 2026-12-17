// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://meliherduran.github.io',
  // One request for the whole page: never split the CSS into its own file.
  build: { inlineStylesheets: 'always' },
});
