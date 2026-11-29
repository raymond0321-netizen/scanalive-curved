// Routes the campaign videos' sound through one AudioContext with two outputs:
//
//   video ──► speaker gain ──► phone speaker      (on/off with the sound button)
//         └─► recorder tap ──► photo/video capture (always on — recordings include the ad's sound)
//
// Browsers only autoplay *muted* video, and a muted <video> feeds silence into Web Audio. So the
// videos start muted, and the first tap anywhere on the page (the sound button, the record
// button, …) unmutes them and resumes the AudioContext. From then on the speaker output is
// controlled only by the speaker gain.

let ctx = null
let speaker = null
let recorderTap = null
const videos = new Set()
let unlocked = false

function ensureContext() {
  if (ctx) return
  const AC = window.AudioContext || window.webkitAudioContext
  ctx = new AC()
  speaker = ctx.createGain()
  speaker.gain.value = 0
  speaker.connect(ctx.destination)
  recorderTap = ctx.createGain()
}

export function attachVideo(video) {
  ensureContext()
  const source = ctx.createMediaElementSource(video)
  source.connect(speaker)
  source.connect(recorderTap)
  videos.add(video)
}

export function setSpeaker(on) {
  ensureContext()
  speaker.gain.value = on ? 1 : 0
}

export function unlockAudio() {
  if (!ctx) return
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
  if (unlocked) return
  unlocked = true
  for (const v of videos) {
    v.muted = false
    if (!v.paused) v.play().catch(() => {})
  }
}

// Options for XRE / ArUi MediaRecorder.configure: record our tap instead of the microphone.
export function recorderAudioConfig() {
  ensureContext()
  return {
    audioContext: ctx,
    requestMic: 'manual',
    configureAudioOutput: ({audioProcessor}) => {
      recorderTap.connect(audioProcessor)
      return audioProcessor
    },
  }
}

// Any user gesture is enough to unlock audio.
for (const type of ['pointerdown', 'touchstart', 'click']) {
  window.addEventListener(type, unlockAudio, {capture: true, passive: true})
}
