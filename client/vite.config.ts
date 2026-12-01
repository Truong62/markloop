import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Dual-build: `mode` chọn build target.
//  - mode mặc định / 'app'  → build app (dist-app)   deploy app.markloop.tech
//  - mode 'admin'           → build admin (dist-admin) deploy admin.markloop.tech
// Target được expose cho client qua VITE_BUILD_TARGET (mặc định 'app').
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Derive the build target from `mode` so routes.ts picks the admin router.
  // This is the source of truth — don't rely on a VITE_BUILD_TARGET env var being set.
  define: {
    'import.meta.env.VITE_BUILD_TARGET': JSON.stringify(
      mode === 'admin' ? 'admin' : 'app',
    ),
  },
  build: {
    outDir: mode === 'admin' ? 'dist-admin' : 'dist',
  },
}))
