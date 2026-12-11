import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 빌드 결과는 file:// 로도 열려야 한다(서버 없이 데모 모드, qa U12). 그래서 상대 경로(base './')와 IIFE 번들,
// type=module·crossorigin 없는 defer 스크립트로 내보낸다(module 스크립트는 file:// 에서 브라우저가 막는다).
const classicScript = () => ({
  name: 'classic-script',
  enforce: 'post',
  transformIndexHtml(html) {
    const scripts = [];
    const rest = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>\s*/g, (_, src) => { scripts.push(src); return ''; });
    return rest.replace('</body>', scripts.map((s) => `  <script defer src="${s}"></script>\n`).join('') + '</body>')
      .replace(/ crossorigin(?=[ >])/g, '');
  },
});

// 개발용: Vite dev 서버(5173)가 /api 를 Spring(3001)로 넘긴다. 운영은 npm run build 결과(dist/)를 Spring이 내보낸다.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), ...(command === 'build' ? [classicScript()] : [])],
  build: { cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
}));
