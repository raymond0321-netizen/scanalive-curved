// Tap to take a photo, press-and-hold to record (same behaviour as the flat scanalive page).
// Recordings carry the ad video's sound (not the microphone) — see audio.js.
import {recorderAudioConfig} from './audio.js'
import {t} from './compat.js'

// Put a white logo at assets/logo-white.png to bake a watermark into the exported media.
export async function setupMediaRecorder() {
  const watermark = 'assets/logo-white.png'
  const hasWatermark = await fetch(watermark, {method: 'HEAD'}).then(r => r.ok).catch(() => false)

  ArUi.MediaRecorder.configure({
    maxDurationMs: 15000,
    enableEndCard: false,
    ...recorderAudioConfig(),
    ...(hasWatermark ? {
      watermarkImageUrl: watermark,
      watermarkLocation: 'topLeft',
      watermarkMaxWidth: 32,
      watermarkMaxHeight: 10,
    } : {}),
  })
  ArUi.MediaRecorder.initRecordButton()
  ArUi.MediaRecorder.initMediaPreview({actionButtonShareText: t('share')})
}
