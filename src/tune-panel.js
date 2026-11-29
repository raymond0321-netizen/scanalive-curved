// On-device fit tuning: open the page with ?tune, point at the real bottle, and drag the sliders
// until the video sits exactly on the sticker. "複製設定" copies the values (JSON) to send back,
// and they are also remembered on this phone so a reload keeps them.
//
// 包覆角度 (wrap angle) changes the tracking target itself — how much of the bottle's
// circumference the sticker covers. The engine caches a target once configured (verified: a
// second configure() with a new angle is ignored), so that slider saves and reloads the page on
// release. The others only move / resize the video on the detected surface, live.

const SLIDERS = [
  {key: 'arcAngle', label: '包覆角度', unit: '°', min: 40, max: 220, step: 1},
  {key: 'offsetY', label: '上下位移', unit: '', min: -0.3, max: 0.3, step: 0.005},
  {key: 'heightScale', label: '高度', unit: '×', min: 0.7, max: 1.3, step: 0.005},
  {key: 'arcScale', label: '寬度', unit: '×', min: 0.7, max: 1.3, step: 0.005},
  {key: 'arcOffset', label: '左右旋轉', unit: '°', min: -20, max: 20, step: 0.5},
  {key: 'radiusScale', label: '曲面半徑', unit: '×', min: 0.8, max: 1.2, step: 0.005},
]

const STORE_KEY = 'scanalive-tune-v1'

function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {} } catch { return {} }
}
function save(v) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(v)) } catch { /* private mode */ }
}

// Rebuild a cylinder target's properties for a new wrap angle, keeping the label's own size.
export function withArcAngle(properties, arcAngle) {
  const w = properties.targetCircumferenceTop
  const c = (w * 360) / arcAngle
  return {...properties, arcAngle, cylinderCircumferenceTop: c, cylinderCircumferenceBottom: c}
}

// Values saved on this phone for a campaign (applied before the engine is configured).
export function savedTune(name) {
  return load()[name] || null
}

export function setupTunePanel({campaign, videoEntity}) {
  const values = {
    arcAngle: campaign.properties.arcAngle,
    offsetY: campaign.offsetY || 0,
    heightScale: campaign.heightScale || 1,
    arcScale: campaign.arcScale || 1,
    arcOffset: campaign.arcOffset || 0,
    radiusScale: campaign.radiusScale || 1,
  }

  const panel = document.createElement('div')
  panel.id = 'tune-panel'
  const title = document.createElement('div')
  title.className = 'tune-title'
  title.textContent = `調整貼合：${campaign.title || campaign.name}`
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.textContent = '收合'
  toggle.addEventListener('click', () => {
    panel.classList.toggle('collapsed')
    toggle.textContent = panel.classList.contains('collapsed') ? '展開' : '收合'
  })
  title.append(toggle)
  panel.append(title)

  const persist = () => {
    const all = load()
    all[campaign.name] = values
    save(all)
  }

  const applyVideo = () => {
    videoEntity.setAttribute('curved-target-video', {
      offsetY: values.offsetY,
      heightScale: values.heightScale,
      arcScale: values.arcScale,
      arcOffset: values.arcOffset,
      radiusScale: values.radiusScale,
    })
  }

  for (const s of SLIDERS) {
    const row = document.createElement('label')
    row.className = 'tune-row'
    const name = document.createElement('span')
    name.textContent = s.label
    const input = document.createElement('input')
    input.type = 'range'
    input.min = s.min
    input.max = s.max
    input.step = s.step
    input.value = values[s.key]
    const out = document.createElement('output')
    const show = () => { out.textContent = `${(+values[s.key]).toFixed(s.step < 1 ? 3 : 0)}${s.unit}` }
    show()
    input.addEventListener('input', () => {
      values[s.key] = +input.value
      show()
      if (s.key !== 'arcAngle') {
        applyVideo()
        persist()
      }
    })
    if (s.key === 'arcAngle') {
      input.addEventListener('change', () => {
        persist()
        location.reload()
      })
    }
    row.append(name, input, out)
    panel.append(row)
  }

  const actions = document.createElement('div')
  actions.className = 'tune-actions'
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.textContent = '複製設定'
  const status = document.createElement('span')
  copy.addEventListener('click', async () => {
    const text = JSON.stringify({target: campaign.name, ...values})
    try {
      await navigator.clipboard.writeText(text)
      status.textContent = '已複製，貼給開發者即可'
    } catch {
      status.textContent = text
    }
  })
  const reset = document.createElement('button')
  reset.type = 'button'
  reset.textContent = '重設'
  reset.addEventListener('click', () => {
    const all = load()
    delete all[campaign.name]
    save(all)
    location.reload()
  })
  actions.append(copy, reset, status)
  panel.append(actions)
  document.body.append(panel)

}
