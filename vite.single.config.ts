import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

function inlineSingleFilePlugin(): Plugin {
  return {
    name: 'inline-single-file',
    enforce: 'post',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist-single')
      const indexPath = path.join(outDir, 'index.html')
      if (!fs.existsSync(indexPath)) return

      let html = fs.readFileSync(indexPath, 'utf8')

      // Remove modulepreload links
      html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '')

      // Inline stylesheet links
      html = html.replace(
        /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
        (fullMatch, href: string) => {
          const cleanHref = href.replace(/^\.\//, '').replace(/^\//, '')
          const cssPath = path.join(outDir, cleanHref)
          if (!fs.existsSync(cssPath)) return fullMatch
          const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style')
          return `<style>${css}</style>`
        }
      )

      // Inline module scripts
      html = html.replace(
        /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
        (fullMatch, src: string) => {
          const cleanSrc = src.replace(/^\.\//, '').replace(/^\//, '')
          const jsPath = path.join(outDir, cleanSrc)
          if (!fs.existsSync(jsPath)) return fullMatch
          const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script')
          return `<script type="module">${js}</script>`
        }
      )

      const target = path.resolve(__dirname, 'Kasa-Acik.html')
      fs.writeFileSync(target, html, 'utf8')
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), inlineSingleFilePlugin()],
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 100 * 1024 * 1024,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
