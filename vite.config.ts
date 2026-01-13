import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Map process.env to import.meta.env for compatibility
    // Note: In Vite, you should use VITE_ prefix for client-side env vars
    'process.env.GITHUB_REPO': JSON.stringify(process.env.GITHUB_REPO || process.env.VITE_GITHUB_REPO || ''),
    'process.env.GITHUB_TOKEN': JSON.stringify(process.env.GITHUB_TOKEN || process.env.VITE_GITHUB_TOKEN || ''),
    'process.env.DEVIN_API_KEY': JSON.stringify(process.env.DEVIN_API_KEY || process.env.VITE_DEVIN_API_KEY || ''),
  },
  server: {
    proxy: {
      '/api/devin': {
        target: 'https://api.devin.ai/v1',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/devin/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            // Forward the Authorization header from the request
            const authHeader = req.headers.authorization
            if (authHeader) {
              proxyReq.setHeader('Authorization', authHeader)
            }
          })
        },
      },
    },
  },
})
