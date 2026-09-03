import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        output: {
          format: 'es',
        },
        // webtorrent 含原生模块，禁止打进产物以免绝对路径写死
        external: ['webtorrent', 'electron-mpv-video', 'electron-mpv-video/main'],
      },
    },
  },
  preload: {
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/preload/index.mjs'),
        },
        output: {
          format: 'es',
        },
        external: ['electron-mpv-video', 'electron-mpv-video/preload'],
      },
    },
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
      },
    },
    plugins: [
      vue({
        template: {
          compilerOptions: {
            isCustomElement: (tag) => tag === 'mpv-video',
          },
        },
      }),
    ],
  },
})
