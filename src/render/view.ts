import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { vec } from '../world/kit'
import { CROSSINGS } from '../world/roadside'
import { AIR, COLOURS, type Role } from './looks'
import { aoFragment, finishFragment, screenVertex, shadowFragment, shadowVertex, styleFragment, surfaceFragment, surfaceVertex } from './shaders'

/** What each kind of ground looks like. The order matches KINDS in tools/bake.py. */
const TONES: Role[] = ['grass', 'dry', 'earth', 'litter', 'heath', 'field', 'rock', 'vine', 'woods']
const LEAVES: Role[] = ['eucalyptus', 'pine', 'oak', 'olive', 'bush', 'heather', 'bracken', 'vine', 'dry']

const colour = (hex: string) => new THREE.Color(hex)
const uniforms = <T extends object>(values: T) => Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) as { [K in keyof T]: { value: T[K] } }
const pass = (fragmentShader: string, u: Record<string, THREE.IUniform>) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: screenVertex, fragmentShader, uniforms: u, depthTest: false, depthWrite: false }))

export class View {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.25, 16000)
  private renderer: THREE.WebGLRenderer
  private surfaces = new THREE.WebGLRenderTarget(1, 1, { count: 3, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private aoTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private image = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  /** Shadows round the camera: sharp ones close by, coarse ones further out. */
  private shadows = [[32, 4096], [220, 2048]].map(([half, size]) => {
    const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.FloatType) })
    return { half, size, target, camera: new THREE.OrthographicCamera(-half, half, half, -half, 0, 900), at: vec(1e9, 0, 0) }
  })
  private shadowMaterial = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: shadowVertex, fragmentShader: shadowFragment, uniforms: { uEye: { value: this.camera.position } }, side: THREE.DoubleSide })
  private sun = vec(-0.5, 0.72, 0.62).normalize()
  private materials = new Map<string, THREE.ShaderMaterial>()
  /** Share of the full resolution. Drops when the machine cannot keep up. */
  detail = 1
  private slow = 0
  private shared = uniforms({
    uNear: new THREE.Matrix4(), uFar: new THREE.Matrix4(), tNear: this.shadows[0].target.depthTexture, tFar: this.shadows[1].target.depthTexture,
    tNormal: this.surfaces.textures[1], uUnproject: this.camera.projectionMatrixInverse, uCamera: this.camera.matrixWorld, uEye: this.camera.position,
    uSize: new THREE.Vector2(), uPx: 1, uViewProjection: new THREE.Matrix4(),
    uCross: CROSSINGS,
    uTones: TONES.map(role => colour(COLOURS[role])),
    uTarmac: colour(COLOURS.tarmac), uFresh: colour(COLOURS.fresh), uLine: colour(COLOURS.line), uDry: colour(COLOURS.dry), uEarth: colour(COLOURS.earth), uRock: colour(COLOURS.rock),
  })
  private aoPass = pass(aoFragment, this.shared)
  private stylePass = pass(styleFragment, {
    ...this.shared,
    ...uniforms({ tColour: this.surfaces.textures[0], tInfo: this.surfaces.textures[2], tAo: this.aoTarget.texture, uSunDir: this.sun, uDiscDir: vec(this.sun.x, 0.24, this.sun.z) }),
    ...uniforms(Object.fromEntries(Object.entries(AIR).map(([key, hex]) => [key, colour(hex)]))),
  })
  private finishPass = pass(finishFragment, { ...this.shared, ...uniforms({ tImage: this.image.texture }) })

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false })
    // Without 32-bit float targets the outlines and corner shadows get noisy, but still work.
    if (this.renderer.extensions.has('EXT_color_buffer_float')) this.surfaces.textures[1].type = THREE.FloatType
    this.renderer.setClearColor(0, 0)
    // Layer 1 is for things too thin to cast a clean shadow.
    this.camera.layers.enable(1)
  }

  material(role: Role | 'ground' | 'road') {
    let m = this.materials.get(role)
    if (!m) this.materials.set(role, m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: surfaceVertex, fragmentShader: surfaceFragment, side: THREE.DoubleSide,
      defines: { CROSSINGS: CROSSINGS.length, KIND: role === 'ground' ? 0 : role === 'road' ? 1 : 2 },
      uniforms: { ...this.shared, ...uniforms({ uColour: colour(COLOURS[role as Role] ?? '#fff'), uLeaf: LEAVES.includes(role as Role) ? 1 : 0, uStone: role === 'granite' ? 1 : 0 }) },
    }))
    return m
  }

  /** Sets the angle of view, in degrees from top to bottom. */
  zoom(fov: number) {
    if (this.camera.fov === fov) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas, px = Math.min(devicePixelRatio, 2) * this.detail
    this.renderer.setPixelRatio(px)
    this.renderer.setSize(w, h, false)
    const W = Math.floor(w * px), H = Math.floor(h * px)
    this.surfaces.setSize(W, H); this.image.setSize(W, H); this.aoTarget.setSize(W >> 1, H >> 1)
    this.shared.uSize.value.set(W, H)
    this.shared.uPx.value = px
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private castShadows() {
    this.scene.overrideMaterial = this.shadowMaterial
    this.shadows.forEach((shadow, i) => {
      const { half, size, target, camera, at } = shadow, eye = this.camera.position
      // The coarse ones hold still until the camera has moved on a good way.
      if (i && at.distanceTo(eye) < 30) return
      at.copy(eye)
      camera.position.copy(this.sun).multiplyScalar(450).add(eye)
      camera.lookAt(eye)
      camera.updateMatrixWorld()
      // Moves in whole texels, or the edges of shadows would crawl.
      const texel = 2 * half / size, p = camera.position.clone().applyMatrix4(new THREE.Matrix4().extractRotation(camera.matrixWorldInverse))
      camera.translateX(-(p.x % texel)).translateY(-(p.y % texel))
      camera.updateMatrixWorld()
      this.shared[i ? 'uFar' : 'uNear'].value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.renderer.setRenderTarget(target)
      this.renderer.render(this.scene, camera)
    })
    this.scene.overrideMaterial = null
  }

  frame(dt: number) {
    // About a second and a half below 28 frames a second is a struggle, a single hitch is not. Long gaps are a hidden tab.
    this.slow = dt > 0.2 ? this.slow : Math.max(0, this.slow + (dt > 0.036 ? dt : -dt))
    if (this.slow > 1.5 && this.detail > 0.5) { this.detail -= 0.17; this.slow = 0; this.resize() }
    const { clientWidth, clientHeight } = this.canvas, px = this.shared.uPx.value
    if (this.canvas.width !== Math.floor(clientWidth * px) || this.canvas.height !== Math.floor(clientHeight * px)) this.resize()
    this.camera.updateMatrixWorld()
    this.shared.uViewProjection.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    this.castShadows()
    this.renderer.setRenderTarget(this.surfaces)
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(this.aoTarget)
    this.aoPass.render(this.renderer)
    this.renderer.setRenderTarget(this.image)
    this.stylePass.render(this.renderer)
    this.renderer.setRenderTarget(null)
    this.finishPass.render(this.renderer)
  }

  dispose() { this.renderer.dispose() }
}
