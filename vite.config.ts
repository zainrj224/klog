import {defineConfig} from 'vite';import react from '@vitejs/plugin-react';import {VitePWA} from 'vite-plugin-pwa';
export default defineConfig({plugins:[react(),VitePWA({registerType:'autoUpdate',includeAssets:['icon.svg'],
manifest:{name:'KLOG — Goldsmith Ledger',short_name:'KLOG',start_url:'/',display:'standalone',background_color:'#1e2329',theme_color:'#1e2329',
icons:[{src:'icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any maskable'}]}})]});
