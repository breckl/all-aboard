import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, defineConfig, type ViteDevServer } from 'vite'

function readBody(req: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function scoresApi() {
  return {
    name: 'scores-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const path = req.url?.split('?')[0]
        if (path !== '/api/scores' && path !== '/api/player' && path !== '/api/progress') {
          next()
          return
        }
        const env = loadEnv(server.config.mode, server.config.root, '')
        if (env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
        try {
          const board = (await server.ssrLoadModule('/server/board.js')) as {
            handleApi: (path: string, method: string, body: unknown) => Promise<{ status: number; body: unknown }>
          }
          const raw = req.method === 'POST' ? await readBody(req) : ''
          let body: unknown = {}
          if (raw) body = JSON.parse(raw) as unknown
          const result = await board.handleApi(path, req.method ?? 'GET', body)
          res.statusCode = result.status
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(result.body))
        } catch {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'The scoreboard is offline.' }))
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [scoresApi()],
  server: {
    port: 8080,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        clip: 'clip.html',
        poster: 'poster.html',
      },
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
})
