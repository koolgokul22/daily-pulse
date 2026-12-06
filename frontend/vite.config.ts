import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // The API only allows this origin (CORS_ORIGINS), so fail rather than move to another port.
  server: { port: 5173, strictPort: true },
})
