import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { useShell } from './ui'
import type { Data } from './lib'
import './world.css'

// All dimensions are in local scene units. Static solids are merged per clickable
// object so the factory can use hundreds of details with few draw calls.
type Plot = {
  x: number
  z: number
  y: number
  label: string
  url: string
  color: string
  shape: T.BufferGeometry
}
function builder() {
  const parts: T.BufferGeometry[] = []
  function put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    angle = 0,
    kind = 'box',
  ) {
    const g =
      kind === 'box'
        ? new T.BoxGeometry(w, h, d).toNonIndexed()
        : new T.CylinderGeometry(w, w, h, 12).toNonIndexed()
    const c = new T.Color(color),
      colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.rotateY(angle)
    g.translate(x, y, z)
    parts.push(g)
  }
  return { put, finish: () => mergeGeometries(parts) }
}
const steel = '#577398',
  wall = '#e4ecff',
  trim = '#a5bbdc',
  glass = '#305887',
  roof = '#829cc2',
  asphalt = '#364b6a'
function company(dark: boolean, low: number) {
  const plots: Plot[] = []
  const { put: b, finish } = builder()
  b(0, -0.55, 0, 17, 0.62, 13, '#364f7c')
  b(0, -0.24, 0, 17.03, 0.09, 13.03, '#4ba8ff')
  b(0, -0.12, 0, 17, 0.22, 13, dark ? '#556b89' : '#99b3cf')
  for (const z of [-0.25, 5.65, -5.6]) {
    b(0, 0.005, z, 16.95, 0.025, 1.36, asphalt)
    for (let a = -8; a <= 8; a++) b(a, 0.027, z, 0.49, 0.022, 0.05, '#bdcee8')
  }
  for (const x of [-7.6, 7.6, -1.65, 3.65]) {
    b(x, 0.025, 0, 1.36, 0.04, 12.95, asphalt)
    for (let a = -6; a <= 6; a++) b(x, 0.052, a, 0.05, 0.018, 0.5, '#e1efff')
  }
  for (const x of [-6.8, -2.5, -0.8, 2.8, 4.5, 6.85]) {
    for (const z of [-4.7, 4.6]) {
      b(x, 0.16, z, 0.09, 0.34, 0.09, asphalt)
      b(x, 0.56, z, 0.22, 0.55, 0.22, '#209278', 0, 'round')
      b(x, 0.85, z, 0.14, 0.27, 0.14, '#45bf95', 0, 'round')
    }
  }
  for (let i = 0; i < 7; i++) {
    b(-2.55, 0.03, -0.77 + i * 0.17, 0.48, 0.02, 0.075, '#d5deed')
    b(3.15 + i * 0.17, 0.07, 4.7, 0.075, 0.02, 0.43, '#dde7f5')
    b(-6.7 + i * 1.1, 0.09, 5.03, 0.76, 0.05, 0.045, '#77dbff')
  }
  for (const x of [-5.8, -3.5, 0.1, 2.45, 5.6]) {
    b(x, 0.16, -4.59, 1.6, 0.32, 0.3, '#2f947e')
    for (let j = -2; j <= 2; j++) b(x + j * 0.3, 0.13, 4.75, 0.28, 0.28, 0.28, '#50b794', 0, 'round')
  }
  // Main production hall, gantries, ventilators, sawtooth roof lights and stacks.
  b(-4.63, 0.96, -2.86, 4.02, 1.92, 3.18, wall)
  for (let j = 0; j < 5; j++) {
    const x = -6.2 + j * 0.8
    b(x, 1.99, -2.86, 0.75, 0.2, 3.34, roof)
    b(x, 2.13, -2.86, 0.43, 0.1, 3.14, '#8ddfff')
    b(x, 1.19, -1.23, 0.65, 0.49, 0.08, '#4476af')
    b(x, 0.53, -1.23, 0.62, 0.71, 0.08, steel)
  }
  for (const x of [-6.12, -5.18]) {
    b(x, 2.72, -3.96, 0.22, 1.55, 0.22, trim, 0, 'round')
    b(x, 3.29, -3.96, 0.225, 0.18, 0.22, '#f5894c', 0, 'round')
    b(x, 3.53, -3.96, 0.24, 0.1, 0.24, steel, 0, 'round')
  }
  b(-4.62, 1.68, -1.21, 4.1, 0.13, 0.2, '#59c5ff')
  const colors = ['#ffc06a', '#53e1b2', '#65b5ff', '#ae8fff', '#ff8bad']
  function place(
    i: number,
    x: number,
    z: number,
    w: number,
    d: number,
    floors: number,
    label: string,
    url: string,
  ) {
    const { put: p, finish: build } = builder(),
      color = colors[i],
      h = floors * 0.86 + 0.18
    p(0, 0.085, 0, w + 0.36, 0.17, d + 0.36, trim)
    p(0, h / 2 + 0.1, 0, w, h, d, wall)
    for (let f = 0; f < floors; f++) {
      const y = f * 0.86 + 0.61
      p(0, y, 0, w + 0.04, 0.55, d + 0.04, glass)
      for (let n = 0; n < Math.floor(w / 0.5); n++) {
        const a = n * 0.5 - w / 2 + 0.33
        p(a, y, d / 2 + 0.04, 0.38, 0.415, 0.04, (n + f) % 4 === 0 ? color : '#719bd4')
        p(a, y, -d / 2 - 0.04, 0.38, 0.415, 0.04, (n + f) % 4 === 0 ? color : '#719bd4')
      }
      for (let n = 0; n < Math.floor(d / 0.5); n++)
        p(
          w / 2 + 0.045,
          y,
          n * 0.5 - d / 2 + 0.29,
          0.04,
          0.405,
          0.38,
          (n + f) % 3 === 0 ? color : '#87afdb',
        )
      p(0, y + 0.34, 0, w + 0.16, 0.15, d + 0.16, trim)
    }
    p(0, h + 0.12, 0, w + 0.24, 0.12, d + 0.24, color)
    p(0, h + 0.23, 0, w + 0.28, 0.14, d + 0.28, wall)
    p(0, h + 0.32, 0, w - 0.1, 0.06, d - 0.1, roof)
    if (i === 0) {
      for (let j = -1; j < 2; j++) {
        p(j * 1.1, 0.68, d / 2 + 0.09, 0.89, 1, 0.1, asphalt)
        for (let k = 0; k < 6; k++) p(j * 1.1, 0.29 + k * 0.147, d / 2 + 0.15, 0.82, 0.118, 0.05, steel)
        p(j * 1.1, 1.27, d / 2 + 0.21, 1, 0.13, 0.4, color)
        p(j * 1.1, h + 0.4, 0, 0.76, 0.15, d - 0.38, glass)
        for (let k = 0; k < 5; k++) p(j * 1.1, h + 0.49, -1.1 + k * 0.55, 0.7, 0.03, 0.49, '#629ad4')
      }
      for (let j = 0; j < 5; j++) p(-1.75 + j * 0.48, 0.36, d / 2 + 0.58, 0.41, 0.51, 0.41, '#ffc980')
    } else {
      p(0, 0.56, d / 2 + 0.08, 0.77, 0.97, 0.12, glass)
      p(0, 1.12, d / 2 + 0.28, 1.19, 0.09, 0.66, color)
      p(-w * 0.17, h + 0.5, 0, w * 0.44, 0.38, d * 0.55, trim)
      for (let n = 0; n < 3; n++) p(-w * 0.3 + 0.22 * n, h + 0.72, 0, 0.11, 0.08, d * 0.5, steel)
      if (i === 3) {
        p(0.63, h + 0.85, 0, 0.045, 1.1, 0.045, wall)
        p(0.63, h + 1.4, 0, 0.09, 0.14, 0.09, color, 0, 'round')
        for (let j = -1; j <= 1; j++) p(0.81, h + 0.56, j * 0.61, 0.43, 0.15, 0.43, glass, 0, 'round')
      }
    }
    plots.push({ x, z, y: h + (i === 3 ? 1.7 : 0.9), shape: build(), color, label, url })
  }
  place(0, -4.63, 2.52, 3.94, 2.8, 2, 'Stock · ' + low + ' low', 'inventory')
  place(1, 0.95, -2.92, 3.08, 2.71, 4, 'Data office', 'analyst')
  place(2, 0.82, 2.78, 3.18, 2.52, 2, 'Library', 'knowledge')
  place(3, 5.73, -2.53, 1.85, 2.95, 3, 'Assistant', 'workflow')
  place(4, 5.71, 2.68, 1.95, 2.69, 1, 'Test lab', 'benchmark')
  return { plots, land: finish() }
}
function warehouse(items: Data[], dark: boolean) {
  const { put: b, finish } = builder()
  b(0, -0.4, 0, 16.4, 0.55, 12.5, steel)
  b(0, -0.1, 0, 16.4, 0.16, 12.5, dark ? '#607998' : '#c5d3e9')
  const plots = items.map((p, i) => {
    const x = ((i % 5) - 2) * 3.05,
      z = (Math.floor(i / 5) - 1.5) * 3.15,
      y = 2.14
    const color = p.risk ? '#fe585d' : p.low || p.due ? '#ffb046' : p.excess ? '#7d8cfa' : '#33dbac'
    const { put: r, finish: build } = builder()
    for (const side of [-1, 1])
      for (const end of [-1, 1]) r(side * 1.27, 1, end * 0.64, 0.08, 2, 0.08, asphalt)
    for (const h of [0.14, 1.04, 1.92]) {
      r(0, h, 0, 2.66, 0.12, 1.4, steel)
      r(0, h, 0.71, 2.68, 0.16, 0.06, color)
    }
    for (let k = 0; k < Math.min(6, Math.ceil((6 * p.available) / Math.max(p.target, 1))); k++) {
      const col = ((k % 3) - 1) * 0.8,
        level = k > 2 ? 1.46 : 0.58
      r(col, level, 0, 0.72, 0.66, 1.05, '#deaa75')
      r(col, level, 0.53, 0.42, 0.2, 0.03, '#fff7e4')
      r(col, level + 0.34, 0, 0.16, 0.03, 1.05, '#f5ce9d')
    }
    b(x, 0.01, z + 1.05, 2.42, 0.02, 0.06, '#fff4ba')
    return { x, y, z, color, shape: build(), url: 'inventory/' + p.code, label: p.code }
  })
  return { plots, land: finish() }
}
function Truck({ side, quiet }: { side: number; quiet: boolean }) {
  const group = useRef<T.Group>(null)
  const shape = useMemo(() => {
    const { put, finish } = builder()
    put(0, 0.14, 0, 1.32, 0.22, 0.58, '#172635')
    put(-0.22, 0.43, 0, 0.9, 0.55, 0.61, wall)
    put(0.47, 0.35, 0, 0.42, 0.38, 0.57, '#127aff')
    put(0.49, 0.49, 0, 0.34, 0.23, 0.56, glass)
    put(0.48, 0.64, 0, 0.37, 0.07, 0.59, '#52a8ff')
    for (const x of [-0.41, 0.48])
      for (const z of [-0.29, 0.29]) put(x, 0.14, z, 0.23, 0.26, 0.08, '#12234b')
    return finish()
  }, [])
  useFrame((_, dt) => {
    if (!quiet && group.current)
      group.current.position.x =
        ((group.current.position.x + 7.95 + Math.min(0.08, dt) * 0.92 * side + 15.9) % 15.9) - 7.95
  })
  return (
    <group
      ref={group}
      position={[-side * 2, 0.065, side === 1 ? 5.65 : -0.25]}
      rotation-y={side === 1 ? 0 : Math.PI}
    >
      <mesh castShadow geometry={shape}>
        <meshStandardMaterial vertexColors />
      </mesh>
    </group>
  )
}
type Config = {
  items?: Data[]
  low: number
  labels: React.RefObject<(HTMLAnchorElement | null)[]>
  controls: React.RefObject<OrbitControls | null>
  visible: boolean
  lite: boolean
  dark: boolean
  quiet: boolean
  fail: () => void
}
function Scene({ items, low, labels, controls, visible, lite, dark, quiet, fail }: Config) {
  const { camera, gl, size, invalidate } = useThree()
  const [hot, hover] = useState('')
  const world = useMemo(() => (items ? warehouse(items, dark) : company(dark, low)), [items, low, dark])
  useEffect(() => {
    const cam = camera as T.OrthographicCamera
    const center = new T.Vector3(0, items ? 0.6 : 1, 0)
    if (items) cam.position.set(3, 18, 16)
    else cam.position.set(10, 17, 24)
    cam.zoom = Math.min(size.width / (items ? 20 : 21), size.height / (items ? 14.5 : 14.25))
    cam.lookAt(center)
    cam.updateProjectionMatrix()
    const c = new OrbitControls(cam, gl.domElement)
    controls.current = c
    c.target.copy(center)
    c.enablePan = false
    c.enableDamping = false
    c.minPolarAngle = 0.23
    c.maxPolarAngle = 1.19
    c.minZoom = cam.zoom * 0.66
    c.maxZoom = cam.zoom * 1.9
    c.update()
    c.saveState()
    c.addEventListener('change', () => invalidate())
    gl.domElement.addEventListener('webglcontextlost', fail)
    invalidate()
    return () => {
      c.dispose()
      gl.domElement.removeEventListener('webglcontextlost', fail)
    }
  }, [camera, gl, size.width, size.height, invalidate, items, controls, fail])
  const point = useMemo(() => new T.Vector3(), [])
  const last = useRef('')
  useEffect(() => {
    if (!visible) return
    invalidate()
    if (quiet || items) return
    const timer = window.setInterval(() => invalidate(), lite ? 65 : 34)
    return () => clearInterval(timer)
  }, [visible, quiet, items, invalidate, lite])
  useFrame(() => {
    if (!visible) return
    camera.updateMatrixWorld()
    const sig =
      camera.matrixWorld.elements.join() +
      camera.projectionMatrix.elements.join() +
      size.width +
      ',' +
      size.height
    if (last.current === sig) return
    last.current = sig
    const occupied: { x: number; y: number; w: number; h: number }[] = []
    world.plots.forEach((p, i) => {
      const el = labels.current[i]
      if (!el) return
      point.set(p.x, p.y, p.z).project(camera)
      const w = el.offsetWidth,
        h = el.offsetHeight
      const x = Math.round(
        Math.max(w / 2 + 3, Math.min(size.width - w / 2 - 3, ((point.x + 1) * size.width) / 2)),
      )
      const top = Math.round(((1 - point.y) * size.height) / 2 - h * 0.94)
      const y = [0, 10, -10, 20, -20, 32, -32, 44, -44, 60, -60]
        .map((d) => top + d)
        .find(
          (y) =>
            y > 1 &&
            y + h < size.height - 3 &&
            !occupied.some(
              (r) => Math.abs(x - r.x) < (r.w + w) / 2 + 5 && Math.abs(y - r.y) < Math.max(h, r.h) + 4,
            ),
        )
      if (y === undefined || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) {
        el.style.visibility = 'hidden'
        return
      }
      occupied.push({ x, y, w, h })
      el.style.transform = 'translate(' + (x - w / 2) + 'px,' + y + 'px)'
      el.style.visibility = 'visible'
    })
  })
  return (
    <>
      <hemisphereLight
        intensity={dark ? 1.65 : 2.05}
        color={dark ? '#b4d6ff' : '#ffffff'}
        groundColor="#849bd7"
      />
      <directionalLight
        position={[4, 16, 7]}
        intensity={dark ? 1.7 : 2.05}
        castShadow={!lite}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-8, 5, -6]} color="#7baaff" intensity={1.5} />
      <mesh geometry={world.land} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </mesh>
      {world.plots.map((p) => (
        <mesh
          geometry={p.shape}
          key={p.url}
          position={[p.x, 0, p.z]}
          castShadow
          receiveShadow
          onPointerOver={() => hover(p.url)}
          onPointerOut={() => hover('')}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta < 5) location.hash = p.url
          }}
        >
          <meshStandardMaterial
            vertexColors
            roughness={0.72}
            emissive={p.color}
            emissiveIntensity={hot === p.url ? 0.39 : 0.045}
          />
        </mesh>
      ))}
      {!items && (
        <>
          <Truck side={1} quiet={quiet} />
          <Truck side={-1} quiet={quiet} />
        </>
      )}
    </>
  )
}
class Boundary extends Component<{ children: ReactNode; fail: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch() {
    this.props.fail()
  }
  render() {
    return this.state.broken ? null : this.props.children
  }
}
export default function World({ items, low = 0, focus }: { focus?: string; items?: Data[]; low?: number }) {
  const { dark, quiet, setScene } = useShell()
  const host = useRef<HTMLDivElement>(null),
    controls = useRef<OrbitControls | null>(null),
    labels = useRef<(HTMLAnchorElement | null)[]>([])
  const [visible, set] = useState(true),
    [failed, breakView] = useState(() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2')
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        return !gl
      } catch {
        return true
      }
    })
  const fail = useMemo(() => () => breakView(true), [])
  const lite = useMemo(
    () =>
      navigator.hardwareConcurrency <= 6 ||
      window.innerWidth < 900 ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4,
    [],
  )
  useEffect(() => {
    const observer = new IntersectionObserver((e) => set(e[0].isIntersecting && !document.hidden))
    observer.observe(host.current!)
    const vis = () =>
      set(
        !document.hidden &&
          !!host.current?.getClientRects().length &&
          host.current.getBoundingClientRect().top < innerHeight &&
          host.current.getBoundingClientRect().bottom > 0,
      )
    document.addEventListener('visibilitychange', vis)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  function adjust(factor: number) {
    const c = controls.current
    if (!c) return
    if (!factor) {
      c.reset()
      return
    }
    const cam = c.object as T.OrthographicCamera
    cam.zoom = Math.max(c.minZoom, Math.min(c.maxZoom, cam.zoom * factor))
    cam.updateProjectionMatrix()
    c.update()
    c.dispatchEvent({ type: 'change' })
  }
  const names = items
    ? items.map((i) => [
        i.code,
        'inventory/' + i.code,
        i.risk ? 'red' : i.low || i.due ? 'amber' : i.excess ? 'violet' : 'green',
      ])
    : [
        ['Stock · ' + low + ' low', 'inventory', 'amber'],
        ['Data office', 'analyst', 'green'],
        ['Library', 'knowledge', 'blue'],
        ['Assistant', 'workflow', 'violet'],
        ['Test lab', 'benchmark', 'pink'],
      ]
  return (
    <div className={'world ' + (items ? 'racks' : '')} ref={host}>
      {failed ? (
        <div className="fallback">
          <p>3D is unavailable on this device. All tools work in 2D.</p>
          <button onClick={() => setScene(false)}>Use 2D</button>
        </div>
      ) : (
        <>
          <Boundary fail={fail}>
            <Canvas
              orthographic
              shadows={!lite}
              frameloop={visible ? 'demand' : 'never'}
              dpr={lite ? 1 : 1.35}
              gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
              fallback={<p>Choose 2D to explore this view.</p>}
              onCreated={(state) => state.gl.setClearColor(0x000000, 0)}
            >
              <Scene {...{ dark, quiet, low, items, visible, lite, labels, controls, fail }} />
            </Canvas>
          </Boundary>
          <div className="labels">
            {names.map(([label, url, tone], i) => (
              <a
                key={url}
                ref={(el) => {
                  labels.current[i] = el
                }}
                className={'pin ' + tone+(focus===label?' chosenBin':'')}
                href={'#' + url}
                aria-label={
                  items
                    ? label +
                      ' · ' +
                      items[i].status +
                      (items[i].risk ? ' · shortage risk' : items[i].due ? ' · reorder now' : '')
                    : label
                }
              >
                <i />
                {label}
                {items &&
                  (items[i].risk
                    ? ' !'
                    : items[i].low || items[i].due
                      ? ' ↓'
                      : items[i].excess
                        ? ' ↑'
                        : '')}
              </a>
            ))}
          </div>
          <div className="mapbar">
            <button title="Zoom in" aria-label="Zoom in" onClick={() => adjust(1.23)}>
              <ZoomIn />
            </button>
            <button title="Zoom out" aria-label="Zoom out" onClick={() => adjust(0.81)}>
              <ZoomOut />
            </button>
            <button title="Reset view" onClick={() => adjust(0)}>
              <RotateCcw />
              Reset view
            </button>
          </div>
        </>
      )}
    </div>
  )
}
