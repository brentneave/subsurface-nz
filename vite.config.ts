import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Relative base: the same build works at /subsurface-nz/ on Pages and anywhere else.
export default defineConfig({ base: './', plugins: [react()], build: { chunkSizeWarningLimit: 1600 } })
