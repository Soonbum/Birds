import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages 하위 경로(/Birds/)에서도 열리도록 상대 경로를 쓴다
// android 모드는 앱에 담을 화면: 오래된 태블릿의 WebView 에서도 돌도록 낮은 문법으로 바꾼다
export default defineConfig(({ mode }) => ({ base: './', plugins: [react()], build: { chunkSizeWarningLimit: 1200, ...(mode === 'android' && { outDir: 'dist-android', target: 'chrome90' }) } }));
