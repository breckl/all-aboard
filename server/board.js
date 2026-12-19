import { neon } from '@neondatabase/serverless'

const NAME_PATTERN = /^[\p{L}\p{N}]+(?:[ '\-][\p{L}\p{N}]+)*$/u

function db() {
  const url = globalThis.process?.env?.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  return neon(url)
}

let schemaReady = false

async function ensureSchema() {
  if (schemaReady) return
  const sql = db()
  await sql`
    ALTER TABLE players
    ADD COLUMN IF NOT EXISTS has_gold boolean NOT NULL DEFAULT false
  `
  schemaReady = true
}

export function cleanName(value) {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  if (!NAME_PATTERN.test(name) || name.length > 16) return null
  return name
}

function nameKey(name) {
  return name.toLowerCase()
}

function cleanLevel(value) {
  const level = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(level) || level < 1 || level > 10) return null
  return level
}

function cleanScore(value) {
  const score = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(score) || score < 0 || score > 999999) return null
  return score
}

function asPlayer(row) {
  return {
    name: String(row.name),
    score: Number(row.score),
    lastLevel: Number(row.last_level),
    hasGold: Boolean(row.has_gold),
  }
}

export async function signIn(name) {
  await ensureSchema()
  const sql = db()
  const key = nameKey(name)
  const inserted = await sql`
    INSERT INTO players (name, name_key)
    VALUES (${name}, ${key})
    ON CONFLICT (name_key) DO NOTHING
    RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
  `
  if (inserted.length > 0) return { player: asPlayer(inserted[0]), created: true }
  const existing = await sql`
    SELECT name, score::int AS score, last_level::int AS last_level, has_gold
    FROM players
    WHERE name_key = ${key}
  `
  if (!existing.length) throw new Error('Player was not saved')
  return { player: asPlayer(existing[0]), created: false }
}

export async function savePlayer(name, score, lastLevel, hasGold) {
  await ensureSchema()
  const sql = db()
  const key = nameKey(name)
  if (score === null && lastLevel === null && !hasGold) return null
  let rows
  if (score !== null && lastLevel !== null && hasGold) {
    rows = await sql`
      UPDATE players
      SET score = GREATEST(score, ${score}),
          last_level = ${lastLevel},
          has_gold = true,
          updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else if (score !== null && hasGold) {
    rows = await sql`
      UPDATE players
      SET score = GREATEST(score, ${score}),
          has_gold = true,
          updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else if (lastLevel !== null && hasGold) {
    rows = await sql`
      UPDATE players
      SET last_level = ${lastLevel},
          has_gold = true,
          updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else if (hasGold) {
    rows = await sql`
      UPDATE players
      SET has_gold = true, updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else if (score !== null && lastLevel !== null) {
    rows = await sql`
      UPDATE players
      SET score = GREATEST(score, ${score}), last_level = ${lastLevel}, updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else if (score !== null) {
    rows = await sql`
      UPDATE players
      SET score = GREATEST(score, ${score}), updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  } else {
    rows = await sql`
      UPDATE players
      SET last_level = ${lastLevel}, updated_at = now()
      WHERE name_key = ${key}
      RETURNING name, score::int AS score, last_level::int AS last_level, has_gold
    `
  }
  return rows.length ? asPlayer(rows[0]) : null
}

export async function rankedPlayers() {
  await ensureSchema()
  const sql = db()
  const rows = await sql`
    SELECT name, score::int AS score, last_level::int AS last_level, has_gold
    FROM players
    ORDER BY score DESC, name ASC
  `
  return rows.map((row) => asPlayer(row))
}

export async function handleApi(path, method, body) {
  if (path === '/api/scores' && method === 'GET') {
    return { status: 200, body: { scores: await rankedPlayers() } }
  }
  const data = typeof body === 'object' && body ? body : {}
  const name = cleanName(data.name)
  if (path === '/api/player' && method === 'POST') {
    if (!name) return { status: 400, body: { error: 'Type your name.' } }
    return { status: 200, body: await signIn(name) }
  }
  if ((path === '/api/progress' || path === '/api/scores') && method === 'POST') {
    const hasScore = data.score !== undefined
    const hasLevel = data.lastLevel !== undefined
    const hasGold = data.hasGold === true
    const score = hasScore ? cleanScore(data.score) : null
    const lastLevel = hasLevel ? cleanLevel(data.lastLevel) : null
    if (
      !name ||
      (!hasScore && !hasLevel && !hasGold) ||
      (hasScore && score === null) ||
      (hasLevel && lastLevel === null)
    ) {
      return { status: 400, body: { error: 'That progress could not be saved.' } }
    }
    const player = await savePlayer(name, score, lastLevel, hasGold)
    if (!player) return { status: 404, body: { error: 'That name is not on the scoreboard.' } }
    return { status: 200, body: { player, scores: await rankedPlayers() } }
  }
  return { status: 405, body: { error: 'Method not allowed.' } }
}
