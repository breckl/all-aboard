import '@fontsource/lilita-one'
import '@fontsource/rye/latin-400.css'
import '@fontsource/smokum/latin-400.css'
import Phaser from 'phaser'
import homeScreen from './assets/home-screen.jpg'
import banditPoster from './assets/bandit-poster.png'
import { GAME_HEIGHT, GAME_WIDTH } from './config'
import { Boot } from './scenes/Boot'
import { GameOver } from './scenes/GameOver'
import { Menu } from './scenes/Menu'
import { Play } from './scenes/Play'
import { Duel } from './scenes/Duel'
import { Ride } from './scenes/Ride'
import { bindOverlay, initUi } from './ui'
import './style.css'

const welcomePhoto = document.querySelector<HTMLImageElement>('#welcome-photo')
if (welcomePhoto) welcomePhoto.src = homeScreen

const wantedPhoto = document.querySelector<HTMLImageElement>('#wanted-photo')
if (wantedPhoto) wantedPhoto.src = banditPoster

initUi()

const game = new Phaser.Game({
  type: Phaser.AUTO,
  title: 'All Aboard',
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#000000',
  banner: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  scene: [Boot, Menu, Play, Ride, Duel, GameOver],
  render: {
    pixelArt: true,
    roundPixels: true,
  },
})

bindOverlay(game)
