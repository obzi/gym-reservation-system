import { rmSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Cloudflare Pages nastavuje CF_PAGES=1 a běží na kořenu domény, GitHub Pages v podsložce.
const onCloudflare = process.env.CF_PAGES === '1'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // 404.html řeší podstránky na GitHubu. Na Cloudflare by naopak vypnula
    // vestavěné předání všech adres souboru index.html.
    onCloudflare && { name: 'remove-404', closeBundle: () => rmSync('dist/404.html', { force: true }) },
  ],
  base: onCloudflare ? '/' : '/gym-reservation-system/',
})
