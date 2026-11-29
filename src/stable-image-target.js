// <a-entity stable-image-target="name: babulong; holdMs: 1500">
//
// Drop-in replacement for the stock named-image-target component that does not flicker:
//
// * Hold: when the engine reports the target lost, the content stays at its last pose for
//   `holdMs`. If the target comes back within that time nothing visible happens — no hide, no
//   fade-in restart, the video keeps playing. Transparent bottles with reflections lose tracking
//   for a few frames all the time; without this every dropout blinks the video.
// * Smoothing: the pose eases towards each new engine pose (time constant `smoothMs`) instead of
//   jumping, which removes most of the jitter.
// * Visibility is driven only by found / lost (+ hold), never by how often `xrimageupdated`
//   arrives — the engine sends few updates while the bottle is held still.
//
// Emits the same events as the stock named-image-target component, so curved-target-video works unchanged:
//   aruiimagegeometry (detail = geometry), aruifound, aruilost
// and exposes `this.shown` / `this.tracking` for the page logic.

const GEOMETRY_FIELDS = [
  'type', 'height', 'radiusTop', 'radiusBottom', 'arcLengthRadians', 'arcStartRadians',
  'scaledWidth', 'scaledHeight',
]

AFRAME.registerComponent('stable-image-target', {
  schema: {
    name: {type: 'string'},
    holdMs: {type: 'number', default: 1500},
    smoothMs: {type: 'number', default: 30},
  },

  init() {
    this.geometry = {}
    this.shown = false      // content visible (tracking, or within the hold window)
    this.tracking = false   // engine currently reports the target
    this.lostAt = 0
    this.targetPos = new THREE.Vector3()
    this.targetQuat = new THREE.Quaternion()
    this.targetScale = 1
    this.el.object3D.visible = false

    const mine = fn => ({detail}) => {
      if (detail && detail.name === this.data.name) fn(detail)
    }

    this.onScanning = ({detail}) => {
      for (const t of detail.imageTargets || []) {
        if (t.name === this.data.name) this.checkGeometry({type: t.type, ...t.geometry})
      }
    }
    this.onFound = mine((d) => {
      this.checkGeometry(d)
      this.setTargetPose(d)
      this.tracking = true
      if (!this.shown) {
        // First appearance (or after a real loss): snap, don't glide in from the old pose.
        this.applyPose(1)
        this.shown = true
        this.el.object3D.visible = true
        this.el.emit('aruifound', {}, false)
      }
    })
    this.onUpdated = mine((d) => {
      this.setTargetPose(d)
      if (!this.tracking) this.tracking = true
    })
    this.onLost = mine(() => {
      this.tracking = false
      this.lostAt = performance.now()
    })

    const scene = this.el.sceneEl
    scene.addEventListener('xrimagescanning', this.onScanning)
    scene.addEventListener('xrimagefound', this.onFound)
    scene.addEventListener('xrimageupdated', this.onUpdated)
    scene.addEventListener('xrimagelost', this.onLost)
  },

  checkGeometry(g) {
    let changed = false
    for (const f of GEOMETRY_FIELDS) {
      if (this.geometry[f] !== g[f]) {
        this.geometry[f] = g[f]
        changed = true
      }
    }
    if (changed) this.el.emit('aruiimagegeometry', this.geometry, false)
  },

  setTargetPose(d) {
    this.targetPos.copy(d.position)
    this.targetQuat.copy(d.rotation)
    this.targetScale = d.scale
  },

  applyPose(alpha) {
    const o = this.el.object3D
    o.position.lerp(this.targetPos, alpha)
    o.quaternion.slerp(this.targetQuat, alpha)
    const s = o.scale.x + (this.targetScale - o.scale.x) * alpha
    o.scale.set(s, s, s)
  },

  tick(time, dt) {
    if (!this.shown) return
    if (!this.tracking && performance.now() - this.lostAt > this.data.holdMs) {
      this.shown = false
      this.el.object3D.visible = false
      this.el.emit('aruilost', {}, false)
      return
    }
    const alpha = this.data.smoothMs > 0 ? 1 - Math.exp(-(dt || 16) / this.data.smoothMs) : 1
    this.applyPose(alpha)
  },

  remove() {
    const scene = this.el.sceneEl
    scene.removeEventListener('xrimagescanning', this.onScanning)
    scene.removeEventListener('xrimagefound', this.onFound)
    scene.removeEventListener('xrimageupdated', this.onUpdated)
    scene.removeEventListener('xrimagelost', this.onLost)
  },
})
