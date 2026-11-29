// <a-entity curved-target-video="video: #vid; wrap: label; arcScale: 1.33; heightScale: 1.0">
// placed inside an <the stock named-image-target component>.
//
// Builds a mesh that matches the detected target's real shape — an open cylinder or cone slice
// for CYLINDER / CONICAL targets, a plane for flat ones — and maps the video onto it, so the
// video hugs the bottle instead of floating in front of it as a flat card.
//
// wrap:
//   label — the whole printed label  ← default
//           (curved targets: exactly the engine's reported geometry; flat targets: the tracked
//           crop scaled up by arcScale / heightScale, which app.js computes)
//   crop  — flat targets only: just the tracked 3:4 crop (same as label for curved targets)
//   full  — a full 360° band around the bottle at label height
//
// Placement (move the video off the label, e.g. onto another printed area of the bottle):
//   offsetY   — shift the video's centre up (+) / down (−), in label heights
//   arcOffset — rotate the video's centre around the bottle, in degrees (+ = to the right)
//   radiusScale — make the surface slightly fatter (>1) or thinner (<1) than the tracked one
//   aspect    — video width / height; when > 0 the arc is derived from the height so the video
//               is not stretched (overrides arcScale)
//
// The far side of the band is never drawn over the near side: the mesh is single-sided, so
// faces pointing away from the camera are culled — no occluder needed.

const FADE_MS = 600

AFRAME.registerComponent('curved-target-video', {
  schema: {
    video: {type: 'selector'},
    wrap: {type: 'string', default: 'label', oneOf: ['crop', 'label', 'full']},
    arcScale: {type: 'number', default: 1},
    heightScale: {type: 'number', default: 1},
    offsetY: {type: 'number', default: 0},
    arcOffset: {type: 'number', default: 0},
    aspect: {type: 'number', default: 0},
    radiusScale: {type: 'number', default: 1},
    segments: {type: 'int', default: 96},
  },

  init() {
    const video = this.data.video
    this.texture = new THREE.VideoTexture(video)
    if ('colorSpace' in this.texture) this.texture.colorSpace = THREE.SRGBColorSpace
    else this.texture.encoding = THREE.sRGBEncoding
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0,
      side: THREE.FrontSide,
      toneMapped: false,
    })
    this.mesh = null
    this.fadeStart = null
    this.lastGeometry = null

    this.onGeometry = ({detail}) => {
      this.lastGeometry = detail
      this.rebuild()
    }
    this.onFound = () => {
      this.fadeStart = performance.now()
    }
    this.onLost = () => {
      this.fadeStart = null
      this.material.opacity = 0
    }

    const target = this.el.parentNode
    target.addEventListener('aruiimagegeometry', this.onGeometry)
    target.addEventListener('aruifound', this.onFound)
    target.addEventListener('aruilost', this.onLost)
  },

  update(old) {
    if (old && this.lastGeometry) this.rebuild()
  },

  rebuild() {
    const g = this.lastGeometry
    if (!g) return
    const geometry = this.createGeometry(g)
    if (!geometry) return
    if (this.mesh) {
      this.mesh.geometry.dispose()
      this.mesh.geometry = geometry
    } else {
      this.mesh = new THREE.Mesh(geometry, this.material)
      this.el.setObject3D('mesh', this.mesh)
    }
    this.mesh.position.y = this.data.offsetY * (g.type === 'FLAT' ? g.scaledHeight : g.height)
  },

  createGeometry(g) {
    const {wrap, arcScale, heightScale, offsetY, arcOffset, aspect, radiusScale, segments} = this.data
    const labelMode = wrap !== 'crop'
    const hScale = labelMode ? heightScale : 1

    if (g.type === 'FLAT') {
      const h = g.scaledHeight * hScale
      const w = aspect > 0 ? h * aspect : g.scaledWidth * (labelMode ? arcScale : 1)
      const plane = new THREE.PlaneGeometry(w, h)
      plane.translate((arcOffset / 90) * g.scaledWidth, 0, 0)
      return plane
    }

    if (g.type !== 'CYLINDRICAL' && g.type !== 'CONICAL') return null

    // Radii at the top / bottom of the (possibly moved and resized) band, following the taper of
    // the bottle (no-op for cylinders, where radiusTop === radiusBottom).
    const slope = (g.radiusTop - g.radiusBottom) / g.height
    const mid = ((g.radiusTop + g.radiusBottom) / 2 + slope * offsetY * g.height) * radiusScale
    const height = g.height * hScale
    const radiusTop = mid + (slope * radiusScale * height) / 2
    const radiusBottom = mid - (slope * radiusScale * height) / 2

    let arc = aspect > 0
      ? (height * aspect) / mid
      : (g.arcLengthRadians * (labelMode ? arcScale : 1)) / radiusScale
    if (wrap === 'full' || arc >= Math.PI * 2) arc = Math.PI * 2

    // Centre the band on the target's +Z axis (the side facing the viewer when the label was
    // detected). three.js cylinders start theta at +Z and go towards +X, so u runs left→right
    // when seen from outside: the video is not mirrored.
    const thetaStart = 2 * Math.PI - arc / 2 + THREE.MathUtils.degToRad(arcOffset)
    return new THREE.CylinderGeometry(
      radiusTop, radiusBottom, height, segments, 1, true, thetaStart, arc
    )
  },

  tick() {
    if (this.fadeStart === null) return
    const t = Math.min(1, (performance.now() - this.fadeStart) / FADE_MS)
    this.material.opacity = t * t * (3 - 2 * t)  // smoothstep
    if (t === 1) this.fadeStart = null
  },

  remove() {
    const target = this.el.parentNode
    target.removeEventListener('aruiimagegeometry', this.onGeometry)
    target.removeEventListener('aruifound', this.onFound)
    target.removeEventListener('aruilost', this.onLost)
    if (this.mesh) {
      this.mesh.geometry.dispose()
      this.el.removeObject3D('mesh')
    }
    this.material.dispose()
    this.texture.dispose()
  },
})
