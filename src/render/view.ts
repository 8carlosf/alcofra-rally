import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { vec } from '../world/kit'
import { CROSSINGS } from '../world/roadside'
import { Detail } from './detail'
import { COLOURS, LEAVES, LIT, TIMES, TONES, type Role, type Time } from './looks'
import { aoFragment, depthFragment, finishFragment, screenVertex, shadowFragment, shadowVertex, styleFragment, surfaceFragment, surfaceVertex } from './shaders'

/** The passes that draw the world, and the least detail of plants each needs. */
export const PASSES = { near: 0, far: 2, eye: 0 }
export type Pass = keyof typeof PASSES
/** Something with so many parts that each pass picks the ones it can see, and how much detail each needs. */
interface Picked { scenes: Record<Pass, THREE.Scene>; pick(pass: Pass, camera: THREE.Camera, eye: THREE.Vector3): void }

const colour = (hex: string) => new THREE.Color(hex)
const uniforms = <T extends object>(values: T) => Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) as { [K in keyof T]: { value: T[K] } }
const pass = (fragmentShader: string, u: Record<string, THREE.IUniform>) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: screenVertex, fragmentShader, uniforms: u, depthTest: false, depthWrite: false }))

export class View {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.25, 16000)
  private renderer: THREE.WebGLRenderer
  private surfaces = new THREE.WebGLRenderTarget(1, 1, { count: 3, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private depths = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })
  private aoTarget = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false })
  private image = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  /** Shadows round the camera: sharp ones close by, coarse ones further out. */
  private shadows = [[32, 4096], [220, 2048]].map(([half, size]) => {
    const target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(size, size, THREE.FloatType) })
    return { half, size, target, camera: new THREE.OrthographicCamera(-half, half, half, -half, 0, 900), at: vec(1e9, 0, 0) }
  })
  private shadowMaterial = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: shadowVertex, fragmentShader: shadowFragment, side: THREE.DoubleSide })
  readonly shadowOf: Record<'PLANT' | 'GROUND', THREE.ShaderMaterial>
  private picked: (Picked & { texture: THREE.Texture })[] = []
  private world?: THREE.Object3D
  /** Where the light comes from, and where the sun or moon is drawn. */
  private sun = vec(0, 1, 0)
  private disc = vec(0, 1, 0)
  private air = uniforms(Object.fromEntries(Object.entries(TIMES.day.air).map(([key, hex]) => [key, colour(hex)])))
  private beams = uniforms({ uCar: new THREE.Matrix4(), uLamp: vec(0, 0, 0), uBeam: 0 })
  private blazes = uniforms({ uFire: new THREE.Color(0, 0, 0), uPipes: [vec(0, 0, 0), vec(0, 0, 0)] })
  private strength = 0
  /** The car whose headlights are on: its body, and where on it the left one is. */
  headlights?: { body: THREE.Object3D; lamp: THREE.Vector3 }
  /** The car whose exhaust may be on fire: its body, where its pipes end on it, and the light of the fire. */
  fire?: { body: THREE.Object3D; pipes: THREE.Vector3[]; blaze: THREE.Color }
  private materials = new Map<string, THREE.ShaderMaterial>()
  private detail = new Detail()
  private shared = uniforms({
    uNear: new THREE.Matrix4(), uFar: new THREE.Matrix4(), tNear: this.shadows[0].target.depthTexture, tFar: this.shadows[1].target.depthTexture,
    tNormal: this.surfaces.textures[1], uUnproject: this.camera.projectionMatrixInverse, uCamera: this.camera.matrixWorld, uEye: this.camera.position,
    tPlants: null as THREE.Texture | null, tGround: null as THREE.Texture | null, uSize: new THREE.Vector2(), uPx: 1, uViewProjection: new THREE.Matrix4(),
    uCross: CROSSINGS,
    uTones: TONES.map(role => colour(COLOURS[role])),
    uTarmac: colour(COLOURS.tarmac), uFresh: colour(COLOURS.fresh), uSett: colour(COLOURS.sett), uLine: colour(COLOURS.line), uDry: colour(COLOURS.dry), uEarth: colour(COLOURS.earth), uRock: colour(COLOURS.rock),
  })
  private depthPass = pass(depthFragment, this.shared)
  private aoPass = pass(aoFragment, { ...this.shared, ...uniforms({ tDepth: this.depths.texture }) })
  private stylePass = pass(styleFragment, {
    ...this.shared,
    ...uniforms({ tColour: this.surfaces.textures[0], tInfo: this.surfaces.textures[2], tAo: this.aoTarget.texture, uSunDir: this.sun, uDiscDir: this.disc }),
    ...this.air, ...this.beams, ...this.blazes,
  })
  private blur = { value: 0 }
  private speed = uniforms({ uRush: 0, uTime: 0 })
  private finishPass = pass(finishFragment, { ...this.shared, ...uniforms({ tImage: this.image.texture }), uTilt: this.blur, ...this.speed })

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false })
    // Without 32-bit float targets the outlines and corner shadows get noisy, but still work.
    if (this.renderer.extensions.has('EXT_color_buffer_float')) this.surfaces.textures[1].type = THREE.FloatType
    else this.depths.texture.type = THREE.HalfFloatType
    this.surfaces.textures[2].type = THREE.UnsignedByteType
    this.renderer.setClearColor(0, 0)
    const { tPlants, tGround, uEye } = this.shared, shadowOf = (what: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: shadowVertex, fragmentShader: shadowFragment, uniforms: { tPlants, tGround, uEye }, defines: { [what]: '' }, side: THREE.DoubleSide })
    this.shadowOf = { PLANT: shadowOf('PLANT'), GROUND: shadowOf('GROUND') }
    // Layer 1 is for things too thin to cast a clean shadow.
    this.camera.layers.enable(1)
    this.time('day')
  }

  /** Sets the time of day. */
  time(to: Time) {
    const { sun, disc, beam, air } = TIMES[to]
    this.sun.set(-0.5, sun, 0.62).normalize()
    this.disc.set(-0.5, disc, 0.62).normalize()
    this.strength = beam
    for (const [key, hex] of Object.entries(air)) this.air[key].value.set(hex)
    this.redraw()
  }

  /** The shadows further out are only drawn anew once the camera has moved on, unless this asks for it. */
  private redraw() { for (const { at } of this.shadows) at.set(1e9, 0, 0) }

  /** Takes a world into view in place of the one before. Its ground and plants are picked anew for every pass. */
  show({ scene, ground, plants }: { scene: THREE.Object3D; ground: Picked & { texture: THREE.Texture }; plants: Picked & { texture: THREE.Texture } }) {
    const free = (from: THREE.Object3D) => from.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    if (this.world) { this.scene.remove(this.world); free(this.world) }
    for (const { texture, scenes } of this.picked) { texture.dispose(); Object.values(scenes).forEach(free) }
    this.scene.add(this.world = scene)
    this.redraw()
    // The ground comes first, as it finds the horizon.
    this.picked = [ground, plants]
    this.shared.tPlants.value = plants.texture
    this.shared.tGround.value = ground.texture
  }

  material(role: Role | 'ground' | 'road' | 'mixed' | 'verge', plant = false) {
    const key = plant ? `plant ${role}` : role
    let m = this.materials.get(key)
    if (!m) this.materials.set(key, m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: surfaceVertex, fragmentShader: surfaceFragment, side: THREE.DoubleSide,
      defines: { CROSSINGS: CROSSINGS.length, KIND: role === 'ground' ? 0 : role === 'road' ? 1 : 2, ...(role === 'ground' && { GROUND: '' }), ...((role === 'mixed' || role === 'verge') && { MIXED: '' }), ...(role === 'verge' && { VERGE: '' }), ...(plant && { PLANT: '' }) },
      uniforms: { ...this.shared, ...uniforms({ uColour: colour(COLOURS[role as Role] ?? '#fff'), uLeaf: LEAVES.includes(role as Role) ? 1 : 0, uStone: role === 'granite' ? 1 : 0, uLit: LIT.includes(role as Role) ? 1 : 0 }) },
    }))
    return m
  }

  /** Blurs the top and the bottom of the picture, so that the world looks like a model. 0 is not at all. */
  tilt(much: number) { this.blur.value = much }

  /** Smears the edges of the picture away from the middle, with lines of wind, for speed. 0 is not at all. */
  rush(much: number) { this.speed.uRush.value = much }

  /** Sets the angle of view, in degrees from top to bottom. */
  zoom(fov: number) {
    if (this.camera.fov === fov) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }

  private resize() {
    // More than 1.75 dots a point looks the same, and costs a fifth of the frames.
    const { clientWidth: w, clientHeight: h } = this.canvas, px = Math.min(devicePixelRatio, 1.75) * this.detail.share
    this.renderer.setPixelRatio(px)
    this.renderer.setSize(w, h, false)
    const W = Math.floor(w * px), H = Math.floor(h * px)
    this.surfaces.setSize(W, H); this.image.setSize(W, H); this.aoTarget.setSize(W >> 1, H >> 1); this.depths.setSize(W >> 1, H >> 1)
    this.shared.uSize.value.set(W, H)
    this.shared.uPx.value = px
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Draws the scene, and then the plants and ground that this camera sees. */
  private draw(target: THREE.WebGLRenderTarget, camera: THREE.Camera, pass: Pass) {
    const { renderer, picked } = this
    renderer.setRenderTarget(target)
    this.scene.overrideMaterial = pass === 'eye' ? null : this.shadowMaterial
    renderer.render(this.scene, camera)
    this.scene.overrideMaterial = null
    renderer.autoClear = false
    for (const some of picked) {
      some.pick(pass, camera, this.camera.position)
      renderer.render(some.scenes[pass], camera)
    }
    renderer.autoClear = true
  }

  private castShadows() {
    this.shadows.forEach((shadow, i) => {
      const { half, size, target, camera, at } = shadow, eye = this.camera.position
      // The coarse ones hold still until the camera has moved on a good way.
      if (i && at.distanceTo(eye) < 15) return
      at.copy(eye)
      camera.position.copy(this.sun).multiplyScalar(450).add(eye)
      camera.lookAt(eye)
      camera.updateMatrixWorld()
      // Moves in whole texels, or the edges of shadows would crawl.
      const texel = 2 * half / size, p = camera.position.clone().applyMatrix4(new THREE.Matrix4().extractRotation(camera.matrixWorldInverse))
      camera.translateX(-(p.x % texel)).translateY(-(p.y % texel))
      camera.updateMatrixWorld()
      this.shared[i ? 'uFar' : 'uNear'].value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.draw(target, camera, i ? 'far' : 'near')
    })
  }

  frame(dt: number) {
    if (this.detail.next(dt)) this.resize()
    const { clientWidth, clientHeight } = this.canvas, px = this.shared.uPx.value
    if (this.canvas.width !== Math.floor(clientWidth * px) || this.canvas.height !== Math.floor(clientHeight * px)) this.resize()
    this.camera.updateMatrixWorld()
    this.shared.uViewProjection.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    const { headlights, beams: { uCar, uLamp, uBeam } } = this
    uBeam.value = headlights ? this.strength : 0
    if (headlights) {
      headlights.body.updateWorldMatrix(true, false)
      uCar.value.copy(headlights.body.matrixWorld).invert()
      uLamp.value.copy(headlights.lamp)
    }
    const { fire, blazes: { uFire, uPipes } } = this
    if (fire) {
      fire.body.updateWorldMatrix(true, false)
      // By day fire hardly shows on what the sun lights already.
      uFire.value.copy(fire.blaze).multiplyScalar(0.25 + 0.75 * this.strength)
      ;[fire.pipes[0], fire.pipes.at(-1)!].forEach((pipe, i) => fire.body.localToWorld(uPipes.value[i].copy(pipe).add(vec(0, 0, -0.3))))
    } else uFire.value.setScalar(0)
    this.speed.uTime.value = (this.speed.uTime.value + dt) % 100
    this.castShadows()
    this.draw(this.surfaces, this.camera, 'eye')
    this.renderer.setRenderTarget(this.depths)
    this.depthPass.render(this.renderer)
    this.renderer.setRenderTarget(this.aoTarget)
    this.aoPass.render(this.renderer)
    this.renderer.setRenderTarget(this.image)
    this.stylePass.render(this.renderer)
    this.renderer.setRenderTarget(null)
    this.finishPass.render(this.renderer)
  }

  /** Gives the memory back at once, as a browser allows only a few pictures like this. */
  dispose() { this.renderer.dispose(); this.renderer.forceContextLoss() }
}
