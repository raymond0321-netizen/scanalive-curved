// Curved-surface version of scanalive: open the camera once, and any registered bottle label
// (CYLINDER / CONICAL target — flat ones still work too) plays its video wrapped around the
// bottle.
//
// Every campaign is configured in a single XRE.XrController.configure({imageTargetData}) call so
// the visitor never has to pick one. Only one target is shown at a time (first seen wins until
// it is lost) — similar labels in a series can otherwise be reported simultaneously and stack two
// videos on the same bottle.
import './curved-target-video.js'
import './stable-image-target.js'
import {fetchAllImageTargetCampaigns} from './campaign-config.js'
import {setupMediaRecorder} from './media-recorder-setup.js'
import {attachVideo, setSpeaker, unlockAudio} from './audio.js'
import {savedTune, setupTunePanel, withArcAngle} from './tune-panel.js'
import {checkSupport, prepareVideo, showMessage, t, watchCamera, whenWeixinReady} from './compat.js'

const hintEl = document.getElementById('hint')

window.addEventListener('mediarecorder-previewopened', () => { hintEl.style.display = 'none' })
window.addEventListener('mediarecorder-previewclosed', () => { hintEl.style.display = '' })

// Localized texts (Simplified Chinese on zh-CN phones, Traditional otherwise).
hintEl.querySelector('.scan').textContent = t('scan')
hintEl.querySelector('.ok').textContent = t('found')

// For CYLINDER / CONICAL targets the engine already reports the geometry of the whole printed
// label (verified: a 180° label comes back as arcLengthRadians = π even though only a 3:4 crop
// of it is tracked), so no scaling is needed. For flat targets the plane is the tracked crop,
// so scale it up to the full image like the flat scanalive page does. For landscape images the
// crop is stored rotated, so the image's horizontal axis is the crop's *height*.
function labelScale(type, p) {
  if (type !== 'PLANAR' || !p || !p.width || !p.height) return {arcScale: 1, heightScale: 1}
  return p.isRotated
    ? {arcScale: p.originalHeight / p.height, heightScale: p.originalWidth / p.width}
    : {arcScale: p.originalWidth / p.width, heightScale: p.originalHeight / p.height}
}

// Speaker on/off. The ad's sound always goes into recordings regardless (see audio.js).
const soundBtn = document.getElementById('sound-toggle')
soundBtn.textContent = t('soundOff')
let soundOn = false
soundBtn.addEventListener('click', () => {
  unlockAudio()
  soundOn = !soundOn
  setSpeaker(soundOn)
  soundBtn.textContent = t(soundOn ? 'soundOn' : 'soundOff')
})

const anchorsByName = new Map()
let activeTarget = null
// How long a target stays on screen after the engine loses it (see stable-image-target.js).
const HOLD_MS = 800

function buildTargetEntity(campaign) {
  const video = document.createElement('video')
  video.id = `reaction-video-${campaign.id}`
  video.loop = true
  video.muted = true
  prepareVideo(video)
  // Must be set explicitly: these elements are created after <a-assets> is parsed, so A-Frame's
  // own crossorigin fix-up never runs and a cross-origin video would render black.
  video.crossOrigin = 'anonymous'
  video.preload = 'auto'
  video.src = campaign.video_url
  document.getElementById('scanalive-assets').appendChild(video)
  try {
    attachVideo(video)
  } catch (err) {
    console.warn('[scanalive] audio routing unavailable:', err)
  }

  const {arcScale, heightScale} = labelScale(campaign.type, campaign.properties)

  const anchor = document.createElement('a-entity')
  anchor.setAttribute('stable-image-target', {name: campaign.name, holdMs: HOLD_MS})
  const entity = document.createElement('a-entity')
  entity.setAttribute('curved-target-video', {
    video: `#${video.id}`,
    wrap: campaign.wrap || 'label',
    arcScale: campaign.arcScale || arcScale,
    heightScale: campaign.heightScale || heightScale,
    offsetY: campaign.offsetY || 0,
    arcOffset: campaign.arcOffset || 0,
    aspect: campaign.aspect || 0,
    radiusScale: campaign.radiusScale || 1,
  })
  anchor.appendChild(entity)
  document.querySelector('a-scene').appendChild(anchor)
  anchorsByName.set(campaign.name, {anchor, video, entity})

  // Only the active target may be drawn. Gate the property itself, so nothing that sets
  // .visible later can show a second target on top of the first.
  const obj = anchor.object3D
  let own = obj.visible
  Object.defineProperty(obj, 'visible', {
    configurable: true,
    get: () => own && (activeTarget === null || activeTarget === campaign.name),
    set: (v) => { own = v },
  })
}

const DEBUG = new URLSearchParams(location.search).has('debug')
let dbgEl = null
function debugLine(text) {
  if (!DEBUG) return
  if (!dbgEl) {
    dbgEl = document.createElement('div')
    dbgEl.id = 'debug'
    document.body.appendChild(dbgEl)
  }
  dbgEl.textContent = text
}

const isShown = (anchor) => {
  const c = anchor.components && anchor.components['stable-image-target']
  return !!(c && c.shown)
}

function tickExclusive() {
  // First shown target wins and keeps the screen until it is really gone (hold expired).
  if (activeTarget && !isShown(anchorsByName.get(activeTarget).anchor)) activeTarget = null
  if (!activeTarget) {
    for (const [name, {anchor}] of anchorsByName) {
      if (isShown(anchor)) { activeTarget = name; break }
    }
  }
  for (const [name, {video}] of anchorsByName) {
    if (name === activeTarget) {
      if (video.paused) video.play().catch(() => {})
    } else if (!video.paused) {
      video.pause()
    }
  }
  hintEl.classList.toggle('found', !!activeTarget)
  soundBtn.hidden = !activeTarget
  if (DEBUG) {
    const parts = [...anchorsByName].map(([name, {anchor}]) => {
      const c = anchor.components['stable-image-target']
      return `${name}:${c && c.tracking ? 'tracking' : c && c.shown ? 'hold' : '-'}`
    })
    debugLine(`active=${activeTarget} ${parts.join(' ')} lost=${lostCount}`)
  }
  requestAnimationFrame(tickExclusive)
}

let lostCount = 0
function wireExclusiveTargets() {
  const scene = document.querySelector('a-scene')
  if (DEBUG) {
    scene.addEventListener('xrimagefound', e => console.log('[scanalive] found', e.detail.name))
    scene.addEventListener('xrimagelost', () => { lostCount++ })
  }
  requestAnimationFrame(tickExclusive)
}

function mountScene() {
  const tpl = document.getElementById('scene-template')
  document.body.appendChild(tpl.content.cloneNode(true))
  return document.querySelector('a-scene')
}

async function onxrloaded() {
  watchCamera(mountScene())
  let campaigns
  try {
    campaigns = await fetchAllImageTargetCampaigns()
  } catch {
    showMessage(t('loadFailTitle'), t('loadFailBody'), {reload: true})
    return
  }
  if (!campaigns.length) {
    showMessage(t('emptyTitle'), t('emptyBody'))
    return
  }

  const tuning = new URLSearchParams(location.search).has('tune')
  if (tuning) {
    // Values dragged in the ?tune panel on this phone override the published ones.
    campaigns = campaigns.map(c => ({...c, ...(savedTune(c.name) || {})}))
  }

  campaigns.forEach(buildTargetEntity)
  // WeChat: prime every video inside the bridge callback so later play() calls are allowed.
  whenWeixinReady(() => {
    for (const {video} of anchorsByName.values()) {
      video.play().then(() => { if (anchorsByName.get(activeTarget)?.video !== video) video.pause() })
        .catch(() => {})
    }
  })
  wireExclusiveTargets()
  setupMediaRecorder().catch(err => console.warn('[scanalive] media recorder:', err))

  // A campaign may carry a tuned wrap angle (from the ?tune panel) on top of the generated target.
  const propsOf = c => (c.arcAngle && c.type === 'CYLINDER' ? withArcAngle(c.properties, c.arcAngle) : c.properties)
  XRE.XrController.configure({
    imageTargetData: campaigns.map(c => ({
      name: c.name,
      type: c.type,
      imagePath: c.imagePath,
      properties: propsOf(c),
    })),
  })

  if (tuning) {
    const campaign = campaigns[0]
    setupTunePanel({
      campaign: {...campaign, properties: propsOf(campaign)},
      videoEntity: anchorsByName.get(campaign.name).entity,
    })
  }
}

// Register before checking window.XRE: with check-then-listen, 'xrloaded' can fire in between
// and is lost forever.
// Check the browser first; on unsupported browsers / in-app web views explain what to do
// instead of starting the engine.
const supported = checkSupport()
let ran = false
function runOnce() {
  if (ran || !supported) return
  ran = true
  onxrloaded()
}
window.addEventListener('xrloaded', runOnce)
if (window.XRE) runOnce()
