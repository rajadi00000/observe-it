import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';

const isLib = process.env.BUILD_MODE === 'lib';

export default defineConfig(
  isLib
    ? {
        // ── Library build ────────────────────────────────────────────────────
        plugins: [
          react(),
          dts({
            include: ['src'],
            outDir: 'dist',
            tsconfigPath: './tsconfig.json',
          }),
        ],
        build: {
          lib: {
            entry: resolve(__dirname, 'src/index.ts'),
            name: 'ObserveIt',
            fileName: 'observe-it',
            formats: ['es', 'umd'],
          },
          rollupOptions: {
            external: ['react', 'react/jsx-runtime', 'react-dom'],
            output: {
              globals: {
                react: 'React',
                'react/jsx-runtime': 'ReactJSXRuntime',
                'react-dom': 'ReactDOM',
              },
            },
          },
        },
      }
    : {
        // ── Demo dev server ──────────────────────────────────────────────────
        plugins: [react()],
        root: resolve(__dirname, 'demo'),
        resolve: {
          alias: {
            'observe-it': resolve(__dirname, 'src/index.ts'),
          },
        },
        server: {
          port: 3000,
          open: true,
        },
      },
);
