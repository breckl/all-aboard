import '@fontsource/rye/latin-400.css'
import './poster.css'
import { runPosterEnding } from './finale'

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
runPosterEnding(reduce, false)
