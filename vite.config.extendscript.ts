import { defineConfig } from 'vite';
import path from 'path';

// Vite config for compiling ExtendScript host engine into dist/index.jsx
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: false,
    lib: {
      entry: path.resolve(__dirname, 'src/main/index.ts'),
      name: 'RayneToolsHost',
      formats: ['iife'],
      fileName: () => 'index.jsx',
    },
    target: 'es2015',
    minify: false, // Keep readable for AE debugging and ExtendScript compatibility
    rollupOptions: {
      output: {
        extend: true,
        banner: '/* RayneTools 1.1 Host ExtendScript Engine - Built for Adobe After Effects */\n',
      },
    },
  },
});
