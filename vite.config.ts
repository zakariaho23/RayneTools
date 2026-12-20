import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// Custom plugin to ensure index.html works cleanly in Adobe CEP without type="module" / CORS restrictions
function cepPlugin(): Plugin {
  return {
    name: 'vite-plugin-cep',
    // Keep native ES modules during `vite dev`; CEP only needs the transform
    // for the static production build.
    apply: 'build',
    transformIndexHtml(html: string) {
      return html
        .replace(/<script\s+type=["']module["']\s+crossorigin\s+/gi, '<script ')
        .replace(/<script\s+crossorigin\s+type=["']module["']\s+/gi, '<script ')
        .replace(/<script\s+type=["']module["']\s+/gi, '<script ')
        .replace(/\s+crossorigin(?=[\s>])/gi, '');
    },
  };
}

// Vite config for Web Panel (React + Tailwind for CEP)
export default defineConfig({
  plugins: [react(), cepPlugin()],
  root: path.resolve(__dirname, 'src/panel'),
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist/panel'),
    emptyOutDir: true,
    target: 'chrome74',
    assetsDir: 'assets',
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'src/panel/index.html'),
      output: {
        format: 'iife',
        name: 'RayneToolsPanel',
        inlineDynamicImports: true,
        entryFileNames: 'assets/index.js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
  server: {
    port: 3000,
    open: true,
  },
});
