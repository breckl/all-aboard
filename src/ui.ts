import Phaser from 'phaser'
import goldBarArt from './assets/gold-bar.png'
import { hideChamber, initChamber, showChamber } from './chamber'
import { controls, queueJump, queueShoot, releaseHeld } from './controls'

export type FailReason =
  | 'gap'
  | 'bullet'
  | 'side'
  | 'miss'
  | 'bomb'
  | 'time'
  | 'win'
  | 'cactus'
  | 'bush'
  | 'rock'
  | 'ride'
  | 'duel'
  | 'outgunned'

type Handlers = {
  onPlay?: () => void
  onRestart?: () => void
  onAgain?: () => void
  onMenu?: () => void
  onTogglePause?: () => void
  onFront?: () => void
  onJumpLevel?: (level: LevelId) => void
  onForceGold?: () => void
}

type Mode = 'welcome' | 'name' | 'menu' | 'play' | 'paused' | 'over' | 'level'
export type LevelId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

/** Player-facing name. Train stretches are Level 1–7; minigames use their titles. */
export function levelLabel(level: LevelId) {
  switch (level) {
    case 1:
      return 'Level 1'
    case 2:
      return 'Level 2'
    case 3:
      return 'Level 3'
    case 4:
      return 'Target Practice'
    case 5:
      return 'Level 4'
    case 6:
      return 'Keep Riding'
    case 7:
      return 'Level 5'
    case 8:
      return 'The Final Draw'
    case 9:
      return 'Level 6'
    case 10:
      return 'Level 7'
  }
}

const LEVEL_CODE = 'football forever'
const CLEARED_KEY = 'all-aboard-cleared'
const CAMPAIGN: LevelId[] = [1, 2, 3, 4, 5, 6, 7, 9, 10, 8]

let mode: Mode = 'welcome'
let codeLevel: LevelId | null = null
let codeReturn: HTMLElement | null = null
let codeMisses = 0
const NAME_KEY = 'roof-run-name'
let riderName = ''
let riderScore = 0
let riderLevel: LevelId = 1
/** Level the player is actually in. Play Again uses this, not the saved continue point. */
let runLevel: LevelId = 1
let runScore = 0
let riderGold = false
let ready = false
let boarded = false
let goldCancel: (() => void) | null = null
let shootEnabled = false
let jumpEnabled = true
let moveEnabled = true
let handlers: Handlers = {}
let countdownTimer: ReturnType<typeof setInterval> | null = null
let resumeTimer: ReturnType<typeof setTimeout> | null = null

function isAmelia() {
  return riderName.trim().toLowerCase() === 'amelia'
}

function clearedStorageKey() {
  return `${CLEARED_KEY}:${riderName.trim().toLowerCase()}`
}

function readCleared(): Set<LevelId> {
  const cleared = new Set<LevelId>()
  if (!riderName) return cleared
  try {
    const raw = localStorage.getItem(clearedStorageKey())
    if (raw) {
      for (const value of JSON.parse(raw) as unknown[]) {
        if (typeof value === 'number' && CAMPAIGN.includes(value as LevelId)) cleared.add(value as LevelId)
      }
    }
  } catch {
    /* Keep what we inferred from continue progress. */
  }
  // Anything before the continue stage was cleared on the way here.
  const at = CAMPAIGN.indexOf(riderLevel)
  for (let i = 0; i < at; i++) cleared.add(CAMPAIGN[i])
  return cleared
}

function writeCleared(cleared: Set<LevelId>) {
  if (!riderName) return
  try {
    localStorage.setItem(clearedStorageKey(), JSON.stringify([...cleared].sort((a, b) => a - b)))
  } catch {
    /* Unlock still works for this visit. */
  }
}

export function markLevelCleared(level: LevelId) {
  const cleared = readCleared()
  if (cleared.has(level)) return
  cleared.add(level)
  writeCleared(cleared)
  refreshLevelUnlocks()
}

export function clearLevelProgress() {
  if (!riderName) return
  try {
    localStorage.removeItem(clearedStorageKey())
  } catch {
    /* Ignore. */
  }
  refreshLevelUnlocks()
}

const TRAIN_LEVELS: LevelId[] = [1, 2, 3, 5, 7, 9, 10]
const MINIGAMES: LevelId[] = [4, 6, 8]

export function isLevelUnlocked(level: LevelId) {
  if (isAmelia()) return true
  return readCleared().has(level)
}

function refreshLevelUnlocks() {
  let trains = 0
  let minis = 0
  for (const level of CAMPAIGN) {
    const show = isLevelUnlocked(level)
    const menuBtn = document.getElementById(`menu-level-${level}`) as HTMLButtonElement | null
    if (menuBtn) {
      menuBtn.hidden = !show
      if (show && TRAIN_LEVELS.includes(level)) trains += 1
      if (show && MINIGAMES.includes(level)) minis += 1
    }
    const jumpBtn = document.getElementById(`jump-level-${level}`) as HTMLButtonElement | null
    if (jumpBtn) jumpBtn.hidden = !show
  }

  must('menu-levels-label').hidden = trains === 0
  must('menu-levels').hidden = trains === 0
  must('menu-minigames').hidden = minis === 0
  must('pause-levels-label').hidden = trains === 0
  must('pause-levels').hidden = trains === 0
  must('pause-minigames').hidden = minis === 0
}

function must<T extends HTMLElement>(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing #${id}`)
  return element as T
}

function clearCountdown() {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  const el = document.getElementById('level-countdown')
  if (el) {
    el.hidden = true
    el.textContent = ''
  }
}

function clearResumeTimer() {
  if (resumeTimer !== null) {
    clearTimeout(resumeTimer)
    resumeTimer = null
  }
}

/** Visual 5–1 countdown during the level intro pause. */
function startCountdown(from = 5) {
  clearCountdown()
  const el = must<HTMLElement>('level-countdown')
  let n = from
  el.hidden = false
  el.textContent = String(n)
  countdownTimer = setInterval(() => {
    n -= 1
    if (n <= 0) {
      clearCountdown()
      return
    }
    el.textContent = String(n)
  }, 1000)
}

export function setHandlers(next: Handlers) {
  handlers = next
}

export function releaseInput() {
  clearStrokes()
  releaseHeld()
}

export function setScore(score: number) {
  const scoreEl = must<HTMLElement>('score')
  const wrap = must<HTMLElement>('score-wrap')
  scoreEl.textContent = String(score)
  wrap.classList.remove('bump')
  void wrap.offsetWidth
  wrap.classList.add('bump')
}

export function livesLeft(lives: number) {
  const snapped = Math.max(0, Math.round(lives * 2) / 2)
  const whole = Math.floor(snapped)
  const half = snapped - whole >= 0.5
  if (snapped <= 0) return '0 lives left'
  if (whole === 0 && half) return 'Half a life left'
  if (!half) return whole === 1 ? '1 life left' : `${whole} lives left`
  if (whole === 1) return '1 and a half lives left'
  return `${whole} and a half lives left`
}

export function setLives(lives: number) {
  const wrap = must<HTMLElement>('lives-wrap')
  wrap.hidden = false
  const snapped = Math.max(0, Math.round(lives * 2) / 2)
  const hearts = wrap.querySelectorAll<HTMLElement>('.heart')
  hearts.forEach((heart, index) => {
    const fill = snapped - index
    const half = fill >= 0.5 && fill < 1
    const filled = fill >= 1
    heart.textContent = filled || half ? '♥' : '♡'
    heart.classList.toggle('half', half)
    heart.classList.toggle('lost', !filled && !half)
  })
  must('lives-text').textContent = livesLeft(snapped)
  const youHealth = Math.max(0, Math.min(5, Math.round(snapped)))
  const youMeter = must<HTMLElement>('you-health')
  const youText = youHealth === 1 ? '1 life left' : `${youHealth} lives left`
  youMeter.setAttribute('aria-valuenow', String(youHealth))
  youMeter.setAttribute('aria-valuetext', youText)
  must<HTMLElement>('you-health-fill').style.width = `${(youHealth / 5) * 100}%`
  must('you-lives-count').textContent = String(youHealth)
  wrap.classList.remove('bump')
  void wrap.offsetWidth
  wrap.classList.add('bump')
}

export function setBanditLives(lives: number) {
  const wrap = must<HTMLElement>('bandit-lives-wrap')
  wrap.hidden = false
  const snapped = Math.max(0, Math.min(10, Math.round(lives)))
  const meter = must<HTMLElement>('bandit-health')
  const text = snapped === 1 ? '1 life left' : `${snapped} lives left`
  meter.setAttribute('aria-valuenow', String(snapped))
  meter.setAttribute('aria-valuetext', text)
  must<HTMLElement>('bandit-health-fill').style.width = `${(snapped / 10) * 100}%`
  must('bandit-lives-count').textContent = String(snapped)
  wrap.classList.remove('bump')
  void wrap.offsetWidth
  wrap.classList.add('bump')
}

function hideName() {
  must('name-card').hidden = true
}

function hideLevelCode() {
  must('level-code').hidden = true
  codeLevel = null
  hideName()
  must('board-card').hidden = true
  must('help-card').hidden = true
}

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

function showName() {
  mode = 'name'
  releaseInput()
  setShootReady(false)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('score-wrap').hidden = true
  must('lives-wrap').hidden = true
  hideDuelHud()
  hideHint()
  must('level-code').hidden = true
  const error = must('name-error')
  error.hidden = true
  const input = must<HTMLInputElement>('player-name')
  input.value = savedName()
  input.removeAttribute('aria-invalid')
  must('name-card').removeAttribute('aria-describedby')
  must('name-card').hidden = false
  input.focus()
  announce('Type your name. Use the same name to continue your game.')
}

function rememberPlayer(player: BoardRow) {
  riderName = player.name
  riderScore = player.score
  riderLevel = player.lastLevel
  riderGold = Boolean(player.hasGold)
  try {
    localStorage.setItem(NAME_KEY, player.name)
  } catch {
    /* The name still works for this visit. */
  }
}

let startOnLevelOne = false

/** True once, after the intro clip asks to begin Level 1. */
export function consumeLevelOneStart() {
  const start = startOnLevelOne
  startOnLevelOne = false
  return start
}

function notePlayRequest() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('play') !== '1') return
  startOnLevelOne = true
  boarded = true
  params.delete('play')
  const query = params.toString()
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
  history.replaceState(null, '', next)
  const welcome = document.getElementById('welcome')
  if (welcome) welcome.hidden = true
  delete document.documentElement.dataset.play
}

/** Load the saved name so score updates still attach to this player. */
export async function resumeSavedPlayer() {
  const name = savedName()
  if (!name) return
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 2500)
  try {
    const response = await fetch('/api/player', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('offline')
    const data = (await response.json()) as { player?: BoardRow }
    if (!data.player) throw new Error('offline')
    rememberPlayer(data.player)
  } catch {
    riderName = name
  } finally {
    window.clearTimeout(timer)
  }
}

async function acceptName() {
  const input = must<HTMLInputElement>('player-name')
  const go = must<HTMLButtonElement>('name-go')
  const name = input.value.trim().replace(/\s+/g, ' ')
  const ok = /^[\p{L}\p{N}]+(?:[ '\-][\p{L}\p{N}]+)*$/u.test(name) && name.length <= 16
  const error = must('name-error')
  if (!ok) {
    error.hidden = false
    error.textContent = name ? 'Use letters and numbers, up to 16 characters.' : 'Type your name.'
    input.setAttribute('aria-invalid', 'true')
    must('name-card').setAttribute('aria-describedby', 'name-error')
    announce(error.textContent)
    input.focus()
    return
  }
  go.disabled = true
  try {
    const response = await fetch('/api/player', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    if (!response.ok) throw new Error('offline')
    const data = (await response.json()) as { player?: BoardRow; created?: boolean }
    if (!data.player) throw new Error('offline')
    rememberPlayer(data.player)
    if (data.created) {
      const url = new URL('clip.html', window.location.href)
      url.searchParams.set('intro', '1')
      window.location.assign(url.href)
      return
    }
    showMenu()
    announce(`Welcome back ${data.player.name}. ${levelLabel(data.player.lastLevel)}.`)
  } catch {
    error.hidden = false
    error.textContent = 'Could not save your name. Try again.'
    input.setAttribute('aria-invalid', 'true')
    must('name-card').setAttribute('aria-describedby', 'name-error')
    announce(error.textContent)
    input.focus()
  } finally {
    go.disabled = false
  }
}

type BoardRow = { name: string; score: number; lastLevel: LevelId; hasGold?: boolean }

function renderBoard(scores: BoardRow[]) {
  const list = must('board-list')
  list.replaceChildren()
  for (const [index, row] of scores.entries()) {
    const item = document.createElement('li')
    const you = row.name.toLowerCase() === riderName.toLowerCase()
    if (you) item.className = 'you'
    const label = document.createElement('span')
    label.className = 'board-name'
    label.append(`${index + 1}. ${row.name}${you ? ' (you)' : ''}`)
    if (row.hasGold || (you && riderGold)) {
      const badge = document.createElement('img')
      badge.className = 'board-gold'
      badge.src = goldBarArt
      badge.alt = 'Legendary gold bar'
      badge.width = 28
      badge.height = 28
      label.append(badge)
    }
    const level = document.createElement('span')
    level.textContent = levelLabel(row.lastLevel)
    const points = document.createElement('span')
    points.textContent = String(row.score)
    item.append(label, level, points)
    list.append(item)
  }
  must('board-empty').hidden = scores.length > 0
}

async function loadBoard() {
  const status = must('board-status')
  try {
    const response = await fetch('/api/scores')
    if (!response.ok) throw new Error('offline')
    const data = (await response.json()) as { scores?: BoardRow[] }
    renderBoard(Array.isArray(data.scores) ? data.scores : [])
    status.hidden = true
  } catch {
    status.hidden = false
  }
}

export function continueLevel() {
  return riderLevel
}

/** Remember the level that is on screen, including the score it started with. */
export function beginRun(level: LevelId, score: number) {
  runLevel = level
  runScore = score
}

export function currentRun() {
  return { level: runLevel, score: runScore }
}

export function continueScore() {
  return riderScore
}

let progressTimer = 0
let progressQueued: { score?: number; lastLevel?: LevelId; hasGold?: boolean } | null = null

function flushProgress() {
  window.clearTimeout(progressTimer)
  progressTimer = 0
  const queued = progressQueued
  progressQueued = null
  if (!queued || !riderName) return
  const body: { name: string; score?: number; lastLevel?: LevelId; hasGold?: boolean } = { name: riderName }
  if (queued.score !== undefined) body.score = queued.score
  if (queued.lastLevel) body.lastLevel = queued.lastLevel
  if (queued.hasGold) body.hasGold = true
  void fetch('/api/progress', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    /* The next save can try again. */
  })
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushProgress()
  })
}

export function saveProgress(update: { score?: number; lastLevel?: LevelId; hasGold?: boolean }) {
  if (!riderName) return
  const lastLevel = update.lastLevel
  const score = update.score
  if (lastLevel) riderLevel = lastLevel
  if (score !== undefined && score > riderScore) riderScore = score
  if (update.hasGold) riderGold = true
  const sendScore = score !== undefined && score >= riderScore ? score : undefined
  const sendGold = update.hasGold || progressQueued?.hasGold || undefined
  if (sendScore === undefined && !lastLevel && !sendGold) return
  progressQueued = {
    score: sendScore ?? progressQueued?.score,
    lastLevel: lastLevel ?? progressQueued?.lastLevel,
    hasGold: sendGold || progressQueued?.hasGold,
  }
  if (lastLevel || sendGold) {
    flushProgress()
    return
  }
  window.clearTimeout(progressTimer)
  progressTimer = window.setTimeout(flushProgress, 800)
}

/** Pause overlay until Continue. Keeps the gold find message up. */
export function showGoldFound(onContinue: () => void) {
  goldCancel = onContinue
  const art = must<HTMLImageElement>('gold-card-art')
  if (!art.src) art.src = goldBarArt
  must('gold-card').hidden = false
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('pause-card').hidden = true
  must<HTMLButtonElement>('gold-continue').focus()
  announce('Congratulations you earned a 5% chance gold bar your score will be added with +1500 points.')
}

function hideGoldFound() {
  must('gold-card').hidden = true
  must<HTMLButtonElement>('pause-btn').hidden = false
  const done = goldCancel
  goldCancel = null
  done?.()
}

export function publishScore(score: number) {
  const line = must('over-board')
  if (!riderName || score < 1) {
    line.hidden = true
    return
  }
  void fetch('/api/progress', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: riderName, score }),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error('offline')
      const data = (await response.json()) as { player?: BoardRow; scores?: BoardRow[] }
      if (data.player) rememberPlayer(data.player)
      renderBoard(Array.isArray(data.scores) ? data.scores : [])
      line.hidden = false
      line.textContent = `Saved for ${riderName}.`
    })
    .catch(() => {
      line.hidden = false
      line.textContent = 'Could not save this score.'
    })
}

function describeLevelCode() {
  const dialog = must('level-code')
  const ids = ['level-code-error', 'level-code-hint'].filter((id) => !must(id).hidden)
  if (ids.length) dialog.setAttribute('aria-describedby', ids.join(' '))
  else dialog.removeAttribute('aria-describedby')
}

function rejectLevelCode() {
  codeMisses += 1
  must('level-code-error').hidden = false
  const showHint = codeMisses >= 2
  must('level-code-hint').hidden = !showHint
  const input = must<HTMLInputElement>('level-code-input')
  input.setAttribute('aria-invalid', 'true')
  describeLevelCode()
  announce(showHint ? 'That code is not right. Hint: the final whistle never blows.' : 'That code is not right.')
  input.focus()
}

function submitLevelCode() {
  if (codeLevel === null) return
  const typed = must<HTMLInputElement>('level-code-input').value.trim().toLowerCase()
  if (typed !== LEVEL_CODE) {
    rejectLevelCode()
    return
  }
  const level = codeLevel
  hideLevelCode()
  handlers.onJumpLevel?.(level)
}

function cancelLevelCode() {
  const back = codeReturn
  hideLevelCode()
  back?.focus()
  announce('Staying here.')
}

function hideDuelHud() {
  must('duel-end').hidden = true
  must('credits').hidden = true
  must('bandit-lives-wrap').hidden = true
  must('lives-label-text').textContent = 'Lives'
  must('you-lives-count').hidden = true
  must('you-health').hidden = true
  must<HTMLElement>('lives-wrap').querySelector<HTMLElement>('.hearts')!.hidden = false
  must('lives-text').hidden = false
  must('hud').classList.remove('duel')
  must('controls').classList.remove('duel')
}

export function announce(message: string) {
  must<HTMLElement>('live').textContent = message
}

export function showHint(message?: string) {
  const hint = must<HTMLElement>('hint')
  if (message) hint.textContent = message
  hint.hidden = false
}

export function hideHint() {
  must<HTMLElement>('hint').hidden = true
}

export function markReady() {
  ready = true
  const play = must<HTMLButtonElement>('play-btn')
  play.disabled = false
  if (play.textContent === 'Loading') {
    if (riderLevel > 1) {
      const label = levelLabel(riderLevel)
      play.textContent = label.startsWith('Level') ? `Continue ${label}` : `Continue · ${label}`
      play.setAttribute('aria-label', `Continue from ${label}`)
    } else {
      play.textContent = 'Play'
      play.setAttribute('aria-label', 'Play from Level 1')
    }
  }
}

/** Phones, tablets, and iPad. A mouse or trackpad stays on the keyboard instructions. */
export function usesTouchControls() {
  const ua = navigator.userAgent
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (iPad || /iPhone|iPod|Android|Mobile/i.test(ua)) return true
  return window.matchMedia('(pointer: coarse)').matches
}

function controlHelpText() {
  const touch = usesTouchControls()
  if (shootEnabled && jumpEnabled && moveEnabled) {
    return touch
      ? 'Swipe left or right to move. Tap to shoot. Swipe up to jump.'
      : 'Arrow keys move. F shoots. Spacebar jumps.'
  }
  if (shootEnabled && jumpEnabled) {
    return touch ? 'Tap to shoot. Swipe up to jump.' : 'F shoots. Spacebar jumps.'
  }
  if (shootEnabled && moveEnabled) {
    return touch ? 'Swipe left or right to move. Tap to shoot.' : 'Arrow keys move. Spacebar or F shoots.'
  }
  if (shootEnabled) return touch ? 'Tap to shoot.' : 'Spacebar or F shoots.'
  if (jumpEnabled && moveEnabled) {
    return touch ? 'Swipe left or right to move. Swipe up to jump.' : 'Arrow keys move. Spacebar jumps.'
  }
  if (jumpEnabled) return touch ? 'Swipe up to jump.' : 'Spacebar jumps.'
  if (moveEnabled) return touch ? 'Swipe left or right to move.' : 'Arrow keys move.'
  return ''
}

function refreshControlHelp() {
  const help = must('control-help')
  const text = controlHelpText()
  help.textContent = text
  help.hidden = !text
}

function refreshMenuCopy() {
  const touch = usesTouchControls()
  must('menu-board').textContent = touch
    ? 'Chase the train, then swipe up three times within 5 seconds to jump on.'
    : 'Chase the train, then press Space three times within 5 seconds to jump on.'
  must('menu-move').textContent = touch
    ? 'Swipe left and right to dodge bullets.'
    : 'Move left and right to dodge bullets.'
  must('menu-controls').textContent = touch
    ? 'Swipe left or right to move. Swipe up to jump.'
    : 'Press the spacebar to jump. Arrow keys move left and right.'
}

function openHelp() {
  refreshMenuCopy()
  must('help-card').hidden = false
  must<HTMLElement>('help-title').focus()
  announce('Instructions.')
}

function closeHelp() {
  must('help-card').hidden = true
  must<HTMLButtonElement>('help-btn').focus()
}

export function setJumpEnabled(on: boolean) {
  jumpEnabled = on
  refreshControlHelp()
}

export function setShootReady(on: boolean, _reload = false) {
  shootEnabled = on
  const pad = must('controls')
  pad.classList.toggle('shooting', on)
  pad.classList.remove('reloading')
  if (on) showChamber()
  else {
    hideChamber()
    setRangeTime(null)
  }
  setGunLoaded(true)
  refreshControlHelp()
}

export function setGunLoaded(_loaded: boolean) {
  /* Chamber HUD tracks rounds; kept for call-site compatibility. */
}

/** Show a top progress bar for timed range rounds. `ratio` is 1 full → 0 empty. */
export function setRangeTime(ratio: number | null) {
  const bar = must<HTMLElement>('range-bar')
  const fill = must<HTMLElement>('range-bar-fill')
  if (ratio === null) {
    bar.hidden = true
    fill.style.transform = 'scaleX(1)'
    return
  }
  const value = Math.max(0, Math.min(1, ratio))
  bar.hidden = false
  bar.setAttribute('aria-valuenow', String(Math.round(value * 100)))
  fill.style.transform = `scaleX(${value})`
}

/** Wordless ride clear meter. Pass null to hide. */
export function setRideProgress(cleared: number | null, goal = 10) {
  const bar = must<HTMLElement>('ride-progress')
  const fill = must<HTMLElement>('ride-progress-fill')
  if (cleared === null) {
    bar.hidden = true
    fill.style.width = '0%'
    return
  }
  const value = Math.max(0, Math.min(goal, cleared))
  const ratio = goal > 0 ? value / goal : 0
  bar.hidden = false
  bar.setAttribute('aria-valuemax', String(goal))
  bar.setAttribute('aria-valuenow', String(value))
  fill.style.width = `${ratio * 100}%`
}

export function openFront() {
  if (boarded) showMenu()
  else showWelcome()
}

export function resetFront() {
  boarded = false
}

function showWelcome() {
  mode = 'welcome'
  releaseInput()
  setShootReady(false)
  setRideProgress(null)
  must('gold-card').hidden = true
  goldCancel = null
  must('welcome').hidden = false
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('score-wrap').hidden = true
  must('lives-wrap').hidden = true
  hideDuelHud()
  hideLevelCode()
  hideHint()
  must<HTMLButtonElement>('welcome-start').focus()
  announce('All aboard.')
}

function dismissWelcome() {
  if (boarded) return
  boarded = true
  must('welcome').hidden = true
  showName()
}

export function showMenu() {
  mode = 'menu'
  releaseInput()
  setShootReady(false)
  setRideProgress(null)
  must('gold-card').hidden = true
  goldCancel = null
  must('welcome').hidden = true
  must('menu').hidden = false
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('score-wrap').hidden = true
  must('lives-wrap').hidden = true
  hideDuelHud()
  hideLevelCode()
  must('restart-card').hidden = true
  hideHint()
  refreshMenuCopy()
  const play = must<HTMLButtonElement>('play-btn')
  play.disabled = !ready
  if (!ready) play.textContent = 'Loading'
  else if (riderLevel > 1) {
    const label = levelLabel(riderLevel)
    play.textContent = label.startsWith('Level') ? `Continue ${label}` : `Continue · ${label}`
    play.setAttribute('aria-label', `Continue from ${label}`)
  } else {
    play.textContent = 'Play'
    play.setAttribute('aria-label', 'Play from Level 1')
  }
  refreshLevelUnlocks()
  void loadBoard()
}

function setMoveEnabled(on: boolean) {
  moveEnabled = on
  refreshControlHelp()
}

export function showRide(announceStart = false) {
  mode = 'play'
  releaseInput()
  setShootReady(false)
  setJumpEnabled(true)
  setMoveEnabled(false)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = false
  must('score-wrap').hidden = false
  must('lives-wrap').hidden = false
  hideDuelHud()
  hideLevelCode()
  const pause = must<HTMLButtonElement>('pause-btn')
  pause.hidden = false
  pause.textContent = 'Pause'
  pause.setAttribute('aria-pressed', 'false')
  if (announceStart) {
    showHint(usesTouchControls() ? 'Swipe up to jump. Clear 10 for +5 each.' : 'Spacebar jumps. Clear 10 for +5 each.')
    announce(
      usesTouchControls()
        ? 'Keep Riding. Swipe up to jump. Each clear is worth 5 points. Clear 10 to finish.'
        : 'Keep Riding. Press the spacebar to jump. Each clear is worth 5 points. Clear 10 to finish.',
    )
  }
}

export function showDuel(announceStart = false) {
  mode = 'play'
  releaseInput()
  const controlsEl = must('controls')
  setMoveEnabled(false)
  setJumpEnabled(true)
  setShootReady(true, false)
  setRangeTime(null)
  setRideProgress(null)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  controlsEl.hidden = false
  must('score-wrap').hidden = false
  must('lives-wrap').hidden = false
  must('bandit-lives-wrap').hidden = false
  must('lives-label-text').textContent = 'You'
  must('you-lives-count').hidden = false
  must('you-health').hidden = false
  must<HTMLElement>('lives-wrap').querySelector<HTMLElement>('.hearts')!.hidden = true
  must('lives-text').hidden = true
  must('hud').classList.add('duel')
  hideLevelCode()
  const pause = must<HTMLButtonElement>('pause-btn')
  pause.hidden = false
  pause.textContent = 'Pause'
  pause.setAttribute('aria-pressed', 'false')
  if (announceStart) {
    hideHint()
    announce(
      usesTouchControls()
        ? 'Duel. You have 5 lives. The bandit has 10. Tap to shoot. Swipe up to jump and dodge.'
        : 'Duel. You have 5 lives. The bandit has 10. Press F to shoot. Spacebar to jump and dodge.',
    )
  }
}

export function showPlay(announceStart: boolean) {
  mode = 'play'
  setMoveEnabled(true)
  setRideProgress(null)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = false
  setJumpEnabled(true)
  must('score-wrap').hidden = false
  must('lives-wrap').hidden = false
  hideDuelHud()
  hideLevelCode()
  const pause = must<HTMLButtonElement>('pause-btn')
  pause.hidden = false
  pause.textContent = 'Pause'
  pause.setAttribute('aria-pressed', 'false')
  const active = document.activeElement
  if (active instanceof HTMLElement && active.closest('#menu, #name-card, #help-card, #board-card, #restart-card, #over-card, #pause-card, #level-card, #level-code, #duel-end, #credits')) {
    active.blur()
  }
  if (announceStart) {
    announce(
      usesTouchControls()
        ? 'Chase the train. Swipe to move. Swipe up to jump. When you catch up, swipe up 3 times within 5 seconds to jump on.'
        : 'Chase the train. Press the spacebar to jump. When you catch up, press it 3 times within 5 seconds to jump on.',
    )
  }
}

export function showLevel(title: string, detail: string, poster = false, help = '') {
  mode = 'level'
  releaseInput()
  hideHint()
  setShootReady(false)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  hideDuelHud()
  hideLevelCode()
  const card = must<HTMLElement>('level-card')
  card.hidden = false
  const heading = must<HTMLElement>('level-title')
  heading.textContent = title
  must('level-detail').textContent = detail
  const helpLine = must('level-help')
  helpLine.textContent = help
  helpLine.hidden = !help
  card.setAttribute('aria-describedby', help ? 'level-detail level-help' : 'level-detail')
  must('wanted').hidden = !poster
  startCountdown(5)
  heading.focus()
  const spoken = [title, detail, help].filter(Boolean).join('. ')
  announce(poster ? `${spoken}. Wanted. Dead or alive. Starting in 5.` : `${spoken}. Starting in 5.`)
}

export function hideLevel() {
  clearResumeTimer()
  clearCountdown()
  must('level-card').hidden = true
  must('level-help').hidden = true
  must('wanted').hidden = true
}

/** 3–1 countdown after Resume, then continue the current scene. */
export function showResumeCountdown(onDone: () => void) {
  mode = 'level'
  releaseInput()
  hideHint()
  setShootReady(false)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  hideLevelCode()
  const card = must<HTMLElement>('level-card')
  card.hidden = false
  const heading = must<HTMLElement>('level-title')
  heading.textContent = 'Get ready'
  must('level-detail').textContent = ''
  must('wanted').hidden = true
  startCountdown(3)
  heading.focus()
  announce('Get ready. Starting in 3.')
  clearResumeTimer()
  resumeTimer = setTimeout(() => {
    resumeTimer = null
    clearCountdown()
    must('level-card').hidden = true
    must('wanted').hidden = true
    onDone()
  }, 3000)
}

export function showPaused(_showLevels = true) {
  mode = 'paused'
  releaseInput()
  hideLevelCode()
  refreshLevelUnlocks()
  must('pause-card').hidden = false
  must('controls').hidden = true
  const pause = must<HTMLButtonElement>('pause-btn')
  pause.hidden = false
  pause.textContent = 'Resume'
  pause.setAttribute('aria-pressed', 'true')
  must<HTMLButtonElement>('resume-btn').focus()
  announce('Paused.')
}

export function showDuelEnd(result: 'win' | 'lose') {
  mode = 'over'
  releaseInput()
  setShootReady(false)
  setRideProgress(null)
  hideHint()
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('over-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('score-wrap').hidden = true
  must('lives-wrap').hidden = true
  hideDuelHud()
  hideLevelCode()
  const card = must<HTMLElement>('duel-end')
  const title = must<HTMLElement>('duel-end-title')
  const detail = must<HTMLElement>('duel-end-detail')
  const again = must<HTMLButtonElement>('duel-again')
  const credits = must<HTMLButtonElement>('duel-credits')
  const menu = must<HTMLButtonElement>('duel-menu')
  card.hidden = false
  must('credits').hidden = true
  card.classList.toggle('won', result === 'win')
  card.classList.toggle('lost', result === 'lose')
  if (result === 'win') {
    title.textContent = 'YEE HAW'
    detail.hidden = false
    detail.textContent = 'you win'
    card.setAttribute('aria-describedby', 'duel-end-detail')
    again.hidden = true
    credits.hidden = false
    menu.hidden = false
    credits.focus()
    announce('YEE HAW. you win.')
    return
  }
  title.textContent = 'Wasted!'
  detail.hidden = true
  detail.textContent = ''
  card.removeAttribute('aria-describedby')
  again.hidden = false
  credits.hidden = true
  menu.hidden = true
  again.focus()
  announce('Wasted! Try again.')
}

export function showOver(result: { score: number; title: string; reason: string }) {
  mode = 'over'
  releaseInput()
  setShootReady(false)
  setRideProgress(null)
  must('welcome').hidden = true
  must('menu').hidden = true
  must('pause-card').hidden = true
  must('level-card').hidden = true
  must('controls').hidden = true
  must('pause-btn').hidden = true
  must('score-wrap').hidden = true
  must('lives-wrap').hidden = true
  hideDuelHud()
  hideLevelCode()
  hideHint()
  const card = must<HTMLElement>('over-card')
  card.hidden = false
  must('over-title').textContent = result.title
  must('over-reason').textContent = result.reason
  must('over-score').textContent = `Score ${result.score}`
  must('over-board').hidden = true
  must<HTMLButtonElement>('again-btn').focus()
}

const SWIPE_PX = 28

type Stroke = {
  x: number
  y: number
  dx: number
  dy: number
  swiped: boolean
  axis: 'none' | 'x' | 'up' | 'down'
}

const strokes = new Map<number, Stroke>()

function clearStrokes() {
  strokes.clear()
}

function isControlTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  if (target.closest('button, a, input, textarea, select, label')) return true
  const panel = target.closest('.card, .level-code, .welcome')
  return panel instanceof HTMLElement && !panel.hidden
}

function gestureBlocked() {
  return mode !== 'play' || !must('gold-card').hidden
}

function syncTouchMove() {
  if (!moveEnabled) return
  let left = false
  let right = false
  let active = false
  for (const stroke of strokes.values()) {
    if (stroke.axis !== 'x') continue
    active = true
    if (stroke.dx <= -SWIPE_PX) left = true
    else if (stroke.dx >= SWIPE_PX) right = true
  }
  if (!active) return
  controls.touchMove = left || right
  controls.left = left
  controls.right = right
}

function releaseTouchMove() {
  for (const stroke of strokes.values()) {
    if (stroke.axis === 'x') return
  }
  controls.touchMove = false
  controls.left = false
  controls.right = false
}

function finishStroke(id: number) {
  const stroke = strokes.get(id)
  if (!stroke) return
  strokes.delete(id)
  if (stroke.axis === 'x') releaseTouchMove()
  if (gestureBlocked()) return
  if (stroke.axis === 'up' && jumpEnabled) {
    queueJump()
    return
  }
  if (!stroke.swiped && shootEnabled) queueShoot()
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse') return
  if (gestureBlocked() || isControlTarget(event.target)) return
  strokes.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
    dx: 0,
    dy: 0,
    swiped: false,
    axis: 'none',
  })
}

function onPointerMove(event: PointerEvent) {
  const stroke = strokes.get(event.pointerId)
  if (!stroke) return
  stroke.dx = event.clientX - stroke.x
  stroke.dy = event.clientY - stroke.y
  if (!stroke.swiped && Math.hypot(stroke.dx, stroke.dy) >= SWIPE_PX) {
    stroke.swiped = true
    if (Math.abs(stroke.dx) >= Math.abs(stroke.dy)) stroke.axis = 'x'
    else stroke.axis = stroke.dy < 0 ? 'up' : 'down'
  }
  if (stroke.axis === 'x') syncTouchMove()
}

function onPointerEnd(event: PointerEvent) {
  if (!strokes.has(event.pointerId)) return
  finishStroke(event.pointerId)
}

function bindGestures() {
  window.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerEnd)
  window.addEventListener('pointercancel', onPointerEnd)
}

export function initUi() {
  notePlayRequest()
  const play = must<HTMLButtonElement>('play-btn')
  const again = must<HTMLButtonElement>('again-btn')
  const menu = must<HTMLButtonElement>('menu-btn')
  const pause = must<HTMLButtonElement>('pause-btn')
  const resume = must<HTMLButtonElement>('resume-btn')

  play.addEventListener('click', () => handlers.onPlay?.())
  must<HTMLButtonElement>('welcome-start').addEventListener('click', () => dismissWelcome())
  must<HTMLButtonElement>('help-btn').addEventListener('click', () => openHelp())
  must<HTMLButtonElement>('help-close').addEventListener('click', () => closeHelp())
  must<HTMLButtonElement>('gold-continue').addEventListener('click', () => hideGoldFound())
  again.addEventListener('click', () => handlers.onAgain?.())
  menu.addEventListener('click', () => handlers.onMenu?.())
  must<HTMLButtonElement>('duel-again').addEventListener('click', () => handlers.onAgain?.())
  must<HTMLButtonElement>('duel-credits').addEventListener('click', () => {
    must('duel-end').hidden = true
    must('credits').hidden = false
    must<HTMLElement>('credits-title').focus()
    announce('Credits. Directed by Amelia LeSueur. Produced by Grok. Introduced by Breck.')
  })
  must<HTMLButtonElement>('duel-menu').addEventListener('click', () => handlers.onMenu?.())
  must<HTMLButtonElement>('credits-menu').addEventListener('click', () => handlers.onMenu?.())
  pause.addEventListener('click', () => handlers.onTogglePause?.())
  resume.addEventListener('click', () => handlers.onTogglePause?.())
  let lastLevelPick = 0
  const pickLevel = (level: LevelId, from: 'menu' | 'pause') => {
    if (!isLevelUnlocked(level)) return
    if (from === 'menu' && must('menu').hidden) return
    if (from === 'pause' && must('pause-card').hidden) return
    const now = performance.now()
    if (now - lastLevelPick < 500) return
    lastLevelPick = now
    hideLevelCode()
    handlers.onJumpLevel?.(level)
  }
  ;([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const).forEach((level) => {
    for (const [id, from] of [
      [`jump-level-${level}`, 'pause'],
      [`menu-level-${level}`, 'menu'],
    ] as const) {
      const button = must<HTMLButtonElement>(id)
      let pressed: number | null = null
      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return
        pressed = event.pointerId
      })
      button.addEventListener('pointercancel', () => {
        pressed = null
      })
      // A touch on these buttons sometimes never fires click.
      button.addEventListener('pointerup', (event) => {
        if (pressed !== event.pointerId) return
        pressed = null
        if (event.pointerType === 'mouse' || event.button !== 0) return
        pickLevel(level, from)
      })
      button.addEventListener('click', () => pickLevel(level, from))
    }
  })
  must<HTMLFormElement>('level-code-form').addEventListener('submit', (event) => {
    event.preventDefault()
    submitLevelCode()
  })
  must<HTMLButtonElement>('level-code-cancel').addEventListener('click', () => cancelLevelCode())
  must<HTMLFormElement>('name-form').addEventListener('submit', (event) => {
    event.preventDefault()
    if (mode !== 'name') return
    acceptName()
  })

  initChamber()
  bindGestures()

  window.addEventListener('keydown', (event) => {
    const target = event.target instanceof Element ? event.target : null
    const onButton = Boolean(target?.closest('button'))

    if (!must('gold-card').hidden) {
      // Stay up until Continue is pressed.
      event.preventDefault()
      return
    }

    if (!must('help-card').hidden) {
      if (event.code === 'Escape') {
        event.preventDefault()
        closeHelp()
      }
      return
    }

    if (!must('board-card').hidden) {
      if (event.code === 'Escape') {
        event.preventDefault()
        must('board-card').hidden = true
      }
      return
    }

    if (!must('restart-card').hidden) {
      if (event.code === 'Escape') {
        event.preventDefault()
        must('restart-card').hidden = true
      }
      return
    }

    if (!must('level-code').hidden) {
      if (event.code === 'Escape') {
        event.preventDefault()
        cancelLevelCode()
      }
      return
    }

    if (mode === 'welcome' && event.code === 'Space' && !event.repeat) {
      event.preventDefault()
      dismissWelcome()
      return
    }

    if (
      (event.code === 'Escape' || event.code === 'KeyP') &&
      (mode === 'play' || mode === 'paused') &&
      !event.repeat
    ) {
      event.preventDefault()
      handlers.onTogglePause?.()
      return
    }

    if (mode !== 'play') return

    if (event.code === 'ArrowLeft') {
      controls.left = true
      event.preventDefault()
    } else if (event.code === 'ArrowRight') {
      controls.right = true
      event.preventDefault()
    } else if (event.code === 'Space' && !onButton && !event.repeat) {
      if (jumpEnabled) queueJump()
      else if (shootEnabled) queueShoot()
      event.preventDefault()
    } else if (event.code === 'KeyF' && shootEnabled && !onButton && !event.repeat) {
      queueShoot()
      event.preventDefault()
    } else if (event.code === 'KeyG' && !onButton && !event.repeat) {
      handlers.onForceGold?.()
      event.preventDefault()
    }
  })

  window.addEventListener('keyup', (event) => {
    if (event.code === 'ArrowLeft') controls.left = false
    if (event.code === 'ArrowRight') controls.right = false
  })

  window.addEventListener('blur', releaseInput)

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'play') handlers.onTogglePause?.()
  })
}

export function bindOverlay(game: Phaser.Game) {
  const overlay = must<HTMLElement>('overlay')
  const app = must<HTMLElement>('app')

  const place = () => {
    const canvas = game.canvas
    if (!canvas) return
    canvas.setAttribute('aria-hidden', 'true')
    const canvasBox = canvas.getBoundingClientRect()
    const appBox = app.getBoundingClientRect()
    if (canvasBox.width < 2 || canvasBox.height < 2) return
    overlay.style.left = `${canvasBox.left - appBox.left}px`
    overlay.style.top = `${canvasBox.top - appBox.top}px`
    overlay.style.width = `${canvasBox.width}px`
    overlay.style.height = `${canvasBox.height}px`
    overlay.classList.add('ready')
  }

  game.scale.on('resize', place)
  window.addEventListener('resize', place)
  requestAnimationFrame(place)
  window.setTimeout(place, 50)
  window.setTimeout(place, 300)
}
