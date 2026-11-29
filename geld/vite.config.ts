import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // dezelfde .env als de padelapp (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
  envDir: '..',
  server: {
    port: 5181,
    strictPort: true,
    // ../shared (gedeelde login) mag worden ingelezen
    fs: { allow: ['..'] },
  },
})
