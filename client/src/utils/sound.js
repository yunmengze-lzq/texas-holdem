// 程序化音效系统：用 Web Audio API 生成，无需任何音频文件
// 所有音效都很短小，专为德州扑克设计

let ctx = null
let masterGain = null
let enabled = localStorage.getItem('pokerSound') !== 'off'

function ensureCtx() {
  if (ctx) return ctx
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    masterGain = ctx.createGain()
    masterGain.gain.value = 0.35
    masterGain.connect(ctx.destination)
  } catch (e) { console.warn('AudioContext unavailable', e) }
  return ctx
}

function tone({ freq = 440, dur = 0.15, type = 'sine', gain = 0.3, attack = 0.01, decay = 0.1 }) {
  if (!enabled) return
  const c = ensureCtx(); if (!c) return
  if (c.state === 'suspended') c.resume()
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.value = freq
  g.gain.setValueAtTime(0, c.currentTime)
  g.gain.linearRampToValueAtTime(gain, c.currentTime + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + attack + decay + dur)
  osc.connect(g); g.connect(masterGain)
  osc.start(); osc.stop(c.currentTime + attack + decay + dur + 0.05)
}

// ── 各类音效 ──────────────────────────────────────────
// 📌 操作音效优先级：先尝试 client/public/sfx/{name}.mp3 文件，加载失败则用合成
//    支持的文件名（放进 client/public/sfx/ 即可生效）：
//    - act-fold.mp3   弃牌
//    - act-check.mp3  过牌
//    - act-call.mp3   跟注
//    - act-raise.mp3  加注 / 下注
//    - act-allin.mp3  全押
//    - card-deal.mp3  发牌
//    - card-flip.mp3  翻牌
//    - your-turn.mp3  轮到我提示音
//    - win.mp3 / lose.mp3 / showdown.mp3
export const sounds = {
  cardDeal:  () => playSfx('card-deal',  () => tone({ freq: 800, dur: 0.05, type: 'square', gain: 0.15, decay: 0.05 })),
  cardFlip:  () => playSfx('card-flip',  () => { tone({ freq: 600, dur: 0.06, type: 'triangle', gain: 0.2 }); setTimeout(() => tone({ freq: 900, dur: 0.06, type: 'triangle', gain: 0.2 }), 40) }),
  chipBet:   () => playSfx('act-raise',  () => { tone({ freq: 300, dur: 0.05, type: 'square', gain: 0.2 }); setTimeout(() => tone({ freq: 250, dur: 0.05, type: 'square', gain: 0.2 }), 30) }),
  check:     () => playSfx('act-check',  () => tone({ freq: 350, dur: 0.08, type: 'sine', gain: 0.18 })),
  fold:      () => playSfx('act-fold',   () => tone({ freq: 200, dur: 0.18, type: 'sawtooth', gain: 0.18, decay: 0.15 })),
  call:      () => playSfx('act-call',   () => { tone({ freq: 320, dur: 0.06, type: 'square', gain: 0.2 }); setTimeout(() => tone({ freq: 280, dur: 0.06, type: 'square', gain: 0.2 }), 35) }),
  win:       () => playSfx('win',        () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.15, type: 'triangle', gain: 0.3 }), i * 90)) }),
  lose:      () => playSfx('lose',       () => { [400, 350, 300].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.22 }), i * 120)) }),
  yourTurn:  () => playSfx('your-turn',  () => { tone({ freq: 880, dur: 0.08, type: 'sine', gain: 0.25 }); setTimeout(() => tone({ freq: 1320, dur: 0.1, type: 'sine', gain: 0.25 }), 90) }),
  // ALL-IN 激昂音效
  allin: () => playSfx('act-allin', () => {
    [261, 330, 392, 523].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.18, type: 'square', gain: 0.32 }), i * 100))
    setTimeout(() => {
      const c = ensureCtx(); if (!c) return
      const osc = c.createOscillator(), g = c.createGain()
      osc.type = 'sawtooth'; osc.frequency.value = 110
      g.gain.setValueAtTime(0.15, c.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 1.2)
      osc.connect(g); g.connect(masterGain)
      osc.start(); osc.stop(c.currentTime + 1.3)
    }, 400)
  }),
  showdown: () => playSfx('showdown', () => { [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.28 }), i * 110)) }),
  // 表情包音效
  egg:   () => playSfx('egg',   () => { tone({ freq: 200, dur: 0.06, type: 'square',   gain: 0.3 }); setTimeout(() => tone({ freq: 80, dur: 0.15, type: 'sawtooth', gain: 0.3 }), 60) }),
  rose:  () => playSfx('rose',  () => { [523, 659, 880].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.12, type: 'sine', gain: 0.2 }), i * 70)) }),
  beer:  () => playSfx('beer',  () => { tone({ freq: 600, dur: 0.05, type: 'square', gain: 0.2 }); setTimeout(() => tone({ freq: 400, dur: 0.08, type: 'square', gain: 0.2 }), 50) }),
  clap:  () => playSfx('clap',  () => { for (let i = 0; i < 4; i++) setTimeout(() => tone({ freq: 1000 + Math.random() * 400, dur: 0.04, type: 'square', gain: 0.18 }), i * 80) }),
  poop:  () => playSfx('poop',  () => { tone({ freq: 150, dur: 0.2, type: 'sawtooth', gain: 0.22 }) })
}

// ── 表情包音效播放器：优先文件，回退合成 ────────────────
const sfxCache = {}
function playSfx(name, fallback) {
  if (!enabled) return
  if (sfxCache[name] === false) { fallback(); return }
  try {
    const a = sfxCache[name] || new Audio(`${import.meta.env.BASE_URL}sfx/${name}.mp3`)
    if (!sfxCache[name]) {
      a.addEventListener('error', () => { sfxCache[name] = false }, { once: true })
      sfxCache[name] = a
    }
    a.currentTime = 0
    a.volume = 0.6
    a.play().catch(() => fallback())
  } catch { fallback() }
}

// ── 背景音乐：优先使用本地 mp3 文件，失败时回退到程序化合成 ─
// 把你的音乐放到 client/public/bgm/ 目录下，文件名：
//   normal.mp3   平时大厅/普通对局
//   intense.mp3  ALL-IN / 慢摊牌时的紧张曲
const BGM_FILES = {
  normal:  `${import.meta.env.BASE_URL}bgm/normal.mp3`,
  intense: `${import.meta.env.BASE_URL}bgm/intense.mp3`
}
const BGM_TARGET_VOL = { normal: 0.35, intense: 0.55 }
let htmlBgm = null
let fadeRaf = null

function fadeTo(audio, target, ms = 1500) {
  if (!audio) return
  if (fadeRaf) { clearInterval(fadeRaf); fadeRaf = null }
  const start = audio.volume
  const t0 = performance.now()
  fadeRaf = setInterval(() => {
    const t = (performance.now() - t0) / ms
    if (t >= 1) {
      audio.volume = target
      clearInterval(fadeRaf); fadeRaf = null
      if (target === 0) { try { audio.pause() } catch {} }
    } else {
      audio.volume = Math.max(0, Math.min(1, start + (target - start) * t))
    }
  }, 50)
}

export function startBgm(intense = false) {
  if (!enabled) return
  const which = intense ? 'intense' : 'normal'
  // 尝试用 HTMLAudio 文件播放
  try {
    if (htmlBgm && htmlBgm.dataset.which === which && !htmlBgm.paused) {
      // 已经在放同一首，只调音量
      fadeTo(htmlBgm, BGM_TARGET_VOL[which], 1500)
      return
    }
    // 切换或首次：先停旧的
    if (htmlBgm) { fadeTo(htmlBgm, 0, 600) }
    const a = new Audio(BGM_FILES[which])
    a.loop = true
    a.volume = 0
    a.dataset.which = which
    a.addEventListener('canplaythrough', () => {
      a.play().then(() => fadeTo(a, BGM_TARGET_VOL[which], 1500)).catch(() => {
        // 播放失败 → 回退到合成 BGM
        synthBgm(intense)
      })
    }, { once: true })
    a.addEventListener('error', () => {
      // 文件不存在或解码失败 → 回退到合成 BGM
      synthBgm(intense)
    }, { once: true })
    a.load()
    htmlBgm = a
  } catch {
    synthBgm(intense)
  }
}

export function stopBgm() {
  if (htmlBgm) {
    fadeTo(htmlBgm, 0, 600)
    htmlBgm = null
  }
  synthStop()
}

// ── 程序化合成 BGM 作为后备 ─────────────────────────
let bgmNode = null
let bgmGain = null
function synthBgm(intense) {
  synthStop()
  const c = ensureCtx(); if (!c) return
  if (c.state === 'suspended') c.resume()
  bgmGain = c.createGain()
  bgmGain.gain.setValueAtTime(0, c.currentTime)
  bgmGain.gain.linearRampToValueAtTime(intense ? 0.06 : 0.025, c.currentTime + 1.5)
  bgmGain.connect(masterGain)
  const freqs = intense ? [110, 165, 220] : [98, 147, 196]
  bgmNode = freqs.map(f => {
    const o = c.createOscillator()
    o.type = 'triangle'; o.frequency.value = f
    o.connect(bgmGain); o.start()
    return o
  })
}
function synthStop() {
  if (bgmNode) { try { bgmNode.forEach(o => o.stop()) } catch {} bgmNode = null }
  if (bgmGain) { try { bgmGain.disconnect() } catch {} bgmGain = null }
}

export function setEnabled(v) {
  enabled = v
  localStorage.setItem('pokerSound', v ? 'on' : 'off')
  if (!v) stopBgm()
}
export function isEnabled() { return enabled }
