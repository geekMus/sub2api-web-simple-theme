<template>
  <div class="gs" :class="{ 'gs--ready': ready }">
    <canvas ref="canvasRef" class="gs__canvas" aria-hidden="true"></canvas>
    <span class="gs__halo" aria-hidden="true"></span>
  </div>
</template>

<script setup lang="ts">
/**
 * 首屏主视觉：three-globe（https://github.com/vasturiano/three-globe，MIT）。
 * 地球本体、大气光、飞线流动动画全部由该库渲染，这里只传入航线数据与尺寸。
 * three / three-globe 均动态加载，不进入首屏主包；WebGL 不可用时退回静态光晕。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
let dispose: (() => void) | null = null

function brandHex(): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--st-brand').trim()
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw) ? (raw.startsWith('#') ? raw : '#' + raw) : '#7ee0ff'
}

/** 飞线：从各地上游收敛到一处网关 */
const HUB: [number, number] = [31.2, 121.5]
const SOURCES: Array<[number, number]> = [
  [37.77, -122.42], [40.71, -74.0], [51.5, -0.12], [48.85, 2.35],
  [35.68, 139.69], [1.35, 103.82], [19.07, 72.87], [-33.86, 151.2],
  [55.75, 37.61], [-23.55, -46.63], [25.2, 55.27], [43.65, -79.38],
]

onMounted(async () => {
  const canvas = canvasRef.value
  if (!canvas) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let THREE: typeof import('three')
  let ThreeGlobe: new (opts?: Record<string, unknown>) => import('three').Object3D & Record<string, any>
  try {
    const [three, globe] = await Promise.all([import('three'), import('three-globe')])
    THREE = three
    ThreeGlobe = (globe.default ?? globe) as unknown as typeof ThreeGlobe
  } catch {
    return
  }

  let renderer: import('three').WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    return
  }

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 4000)
  camera.position.set(0, 58, 430)
  camera.lookAt(0, 0, 0)

  scene.add(new THREE.AmbientLight(0xffffff, 1.1))
  const key = new THREE.DirectionalLight(0xffffff, 0.9)
  key.position.set(1, 1, 1)
  scene.add(key)

  const globe = new ThreeGlobe()
    .globeMaterial(
      new THREE.MeshPhongMaterial({
        color: new THREE.Color(brandHex()).multiplyScalar(0.16),
        emissive: new THREE.Color(brandHex()).multiplyScalar(0.05),
        shininess: 18,
        transparent: true,
        opacity: 0.94,
      }),
    )
    .showGraticules(true)
    .atmosphereColor(brandHex())
    .atmosphereAltitude(0.2)
    .arcsData(SOURCES.map(([lat, lng], i) => ({ id: i, from: [lat, lng], to: HUB })))
    .arcColor(() => brandHex())
    .arcAltitude(0.22)
    .arcStroke(0.45)
    .arcDashLength(0.42)
    .arcDashGap(0.18)
    .arcDashAnimateTime(2600)
    .arcsTransitionDuration(0)
    .pointsData([{ lat: HUB[0], lng: HUB[1], size: 0.9 }])
    .pointColor(() => brandHex())
    .pointAltitude(0.01)
    .pointRadius(0.9)

  scene.add(globe)

  const resize = (): void => {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  const pointer = { x: 0, y: 0 }
  const onPointer = (e: PointerEvent): void => {
    pointer.x = (e.clientX / window.innerWidth - 0.5) * 0.35
    pointer.y = (e.clientY / window.innerHeight - 0.5) * 0.25
  }
  if (!reduce) window.addEventListener('pointermove', onPointer, { passive: true })

  let raf = 0
  const clock = new THREE.Clock()
  let targetY = 0
  const tick = (): void => {
    const t = clock.getElapsedTime()
    if (!reduce) {
      targetY = -t * 0.055 + pointer.x
      globe.rotation.y += targetY * 0.004 + 0.0016
      globe.rotation.x += (0.18 + pointer.y - globe.rotation.x) * 0.02
    }
    renderer.render(scene, camera)
    raf = requestAnimationFrame(tick)
  }
  tick()
  ready.value = true

  dispose = () => {
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', resize)
    window.removeEventListener('pointermove', onPointer)
    globe.traverse((o: import('three').Object3D) => {
      const m = o as import('three').Mesh
      m.geometry?.dispose()
      const mat = m.material as import('three').Material | import('three').Material[] | undefined
      if (Array.isArray(mat)) mat.forEach(x => x.dispose())
      else mat?.dispose()
    })
    renderer.dispose()
  }
})

onBeforeUnmount(() => {
  dispose?.()
  dispose = null
})
</script>

<style scoped>
.gs { position: relative; width: min(100%, 520px); aspect-ratio: 1 / 1; margin-inline: auto; display: grid; place-items: center; }
.gs__canvas { width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 1s var(--st-ease); }
.gs--ready .gs__canvas { opacity: 1; }
.gs__halo {
  position: absolute; inset: 14%;
  border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--st-brand) 28%, transparent), transparent 74%);
  filter: blur(34px);
  z-index: -1;
}
@media (max-width: 1023px) { .gs { width: min(100%, 380px); } }
@media (prefers-reduced-motion: reduce) { .gs__canvas { transition: none; } }
</style>
