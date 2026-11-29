import signUrl from './assets/clip-sign.png'
import posterUrl from './assets/clip-poster.png'
import handUrl from './assets/clip-hand.png'
import './finale.css'

const FADE_MS = 800
const HOLD_MS = 1300
const REACH_MS = 380
const YANK_MS = 520

export function runPosterEnding(reduce: boolean, fadeIn: boolean) {
  const finale = document.querySelector<HTMLElement>('#finale')
  const sign = document.querySelector<HTMLImageElement>('#sign')
  const poster = document.querySelector<HTMLImageElement>('#poster')
  const hand = document.querySelector<HTMLImageElement>('#hand')
  const status = document.querySelector<HTMLElement>('#clip-status')
  const walk = document.querySelector<HTMLElement>('#walk-scene')
  if (!finale || !poster) return

  if (sign) sign.src = signUrl
  poster.src = posterUrl
  if (hand) hand.src = handUrl

  const end = () => {
    if (status) status.textContent = 'A hand snatches the poster. The clip has ended.'
    finale.classList.add('end')
    finale.setAttribute('aria-hidden', 'true')
  }

  const yank = () => {
    if (reduce) {
      end()
      return
    }
    finale.classList.add('reach')
    window.setTimeout(() => {
      finale.classList.add('yank')
      window.setTimeout(end, YANK_MS)
    }, REACH_MS)
  }

  const hold = () => window.setTimeout(yank, reduce ? 900 : HOLD_MS)

  if (!fadeIn) {
    finale.classList.add('show')
    finale.removeAttribute('aria-hidden')
    hold()
    return
  }

  walk?.setAttribute('aria-hidden', 'true')
  document.body.classList.add('fade-walk')
  if (!reduce) finale.classList.add('fade')
  finale.classList.add('show')
  finale.removeAttribute('aria-hidden')
  window.setTimeout(hold, reduce ? 0 : FADE_MS)
}
