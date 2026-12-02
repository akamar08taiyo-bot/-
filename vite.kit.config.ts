import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

/**
 * 太陽ポータルの御見積書の部品（src/kit/estimate.tsx）を、1つの JS（dist-kit/taiyo-estimate.js。window.TaiyoEstimate）にまとめる設定。
 * `npm run build:kit`。原本（mitsumori.xltx）・fflate・React（紙を描くだけ）もすべて中に入れるので、アプリは <script src="taiyo-estimate.js"> だけで使える。
 * 見積・提案書作成（taiyo-mitsumori）・チラシ作成（消耗品）（taiyo-shohin-chirashi）・消耗品売上管理（taiyo-uriage-bunseki）のリポジトリに置く
 */
export default defineConfig({
  plugins: [react()],
  assetsInclude: ['**/*.xltx'],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    __KIT_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    outDir: 'dist-kit',
    emptyOutDir: true,
    target: 'es2019',
    lib: {entry: 'src/kit/estimate.tsx', name: 'TaiyoEstimate', formats: ['iife'], fileName: () => 'taiyo-estimate.js'},
  },
});
