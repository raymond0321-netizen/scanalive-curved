#!/usr/bin/env node
// Minimal static server for local testing (supports HTTP Range, which iOS needs for <video>).
//   npm run serve                 → http://localhost:8080
//   PORT=9000 npm run serve
//   HTTPS_KEY=key.pem HTTPS_CERT=cert.pem npm run serve   → https (phones need HTTPS for camera)
// Easiest way to test on a phone: run this, then expose it with an HTTPS tunnel, e.g.
//   npx cloudflared tunnel --url http://localhost:8080
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.PORT || 8080)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.tflite': 'application/octet-stream',
}

const handler = (req, res) => {
  let rel
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  } catch {
    res.writeHead(400).end()
    return
  }
  if (rel.endsWith('/')) rel += 'index.html'
  const file = path.join(root, rel)
  if (!file.startsWith(root + path.sep) || rel.includes('/node_modules/') || rel.includes('/.')) {
    res.writeHead(403).end()
    return
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404).end('not found')
      return
    }
    const headers = {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache',
    }
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : st.size - Number(m[2])
      let end = m[1] && m[2] ? Number(m[2]) : st.size - 1
      start = Math.max(0, start)
      end = Math.min(end, st.size - 1)
      if (start > end) {
        res.writeHead(416, {'Content-Range': `bytes */${st.size}`}).end()
        return
      }
      res.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Content-Length': end - start + 1,
      })
      fs.createReadStream(file, {start, end}).pipe(res)
      return
    }
    res.writeHead(200, {...headers, 'Content-Length': st.size})
    if (req.method === 'HEAD') res.end()
    else fs.createReadStream(file).pipe(res)
  })
}

const {HTTPS_KEY, HTTPS_CERT} = process.env
const server = HTTPS_KEY && HTTPS_CERT
  ? https.createServer({key: fs.readFileSync(HTTPS_KEY), cert: fs.readFileSync(HTTPS_CERT)}, handler)
  : http.createServer(handler)

server.listen(port, '0.0.0.0', () => {
  const proto = HTTPS_KEY && HTTPS_CERT ? 'https' : 'http'
  console.log(`serving ${root}\n→ ${proto}://localhost:${port}/`)
  if (proto === 'http') {
    console.log('手機需要 HTTPS 才能開相機：npx cloudflared tunnel --url http://localhost:' + port)
  }
})
