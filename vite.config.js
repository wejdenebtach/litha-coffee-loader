import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const test = {
  environment: 'jsdom',
  include: ['tests/**/*.test.js'],
};

export default defineConfig(({ mode }) => {
  // `vite build --mode lib` → package npm (dist/)
  if (mode === 'lib') {
    return {
      test,
      build: {
        lib: {
          entry: resolve(__dirname, 'src/index.js'),
          name: 'LithaCoffeeLoader',
          formats: ['es', 'cjs', 'umd'],
          fileName: (format) =>
            ({ es: 'litha-coffee-loader.js', cjs: 'litha-coffee-loader.cjs', umd: 'litha-coffee-loader.umd.js' })[format],
        },
        rollupOptions: { output: { exports: 'named' } },
        sourcemap: true,
        emptyOutDir: true,
      },
    };
  }
  // `vite` / `vite build` → page de démonstration
  return {
    root: resolve(__dirname, 'demo'),
    base: './',
    test: { ...test, root: __dirname },
    build: { outDir: resolve(__dirname, 'dist-demo'), emptyOutDir: true },
  };
});
