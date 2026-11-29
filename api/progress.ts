import { handleApi } from '../server/board.js'

type ApiRequest = { method?: string; body?: unknown }
type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void }

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    const result = await handleApi('/api/progress', req.method ?? 'POST', req.body)
    res.status(result.status).json(result.body)
  } catch {
    res.status(500).json({ error: 'The scoreboard is offline.' })
  }
}
