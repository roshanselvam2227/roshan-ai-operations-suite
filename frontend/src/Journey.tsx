import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as T from 'three'
import { district, spacing, truck } from './districts'
import { useShell, tools } from './ui'

function texture(text: string, color: string) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 120
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.font = 'italic 900 106px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 256, 68, 493)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function Sign({
  text,
  w,
  h,
  shade = '#ffffff',
  turn = 0,
  x,
  y,
  z,
}: {
  text: string
  w: number
  h: number
  shade?: string
  turn?: number
  x: number
  y: number
  z: number
}) {
  const tex = useMemo(() => texture(text, shade), [text, shade])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[x, y, z]} rotation-y={turn}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
function shadowTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, '#0e1936ea')
  g.addColorStop(0.43, '#1020367c')
  g.addColorStop(1, '#17294300')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
const shadeTex = shadowTex()
function Contacts({ list }: { list: ReturnType<typeof district>['shade'] }) {
  const g = useMemo(() => {
    const pts: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      colors: number[] = []
    for (const [x, y, z, w, d, opacity] of list) {
      const offset = pts.length / 3
      for (const [i, j] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ]) {
        pts.push(x + (i - 0.5) * w, y, z + (j - 0.5) * d)
        uv.push(i, j)
        colors.push(1, 1, 1, opacity)
      }
      index.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
    geo.setIndex(index)
    return geo
  }, [list])
  return (
    <mesh geometry={g}>
      <meshBasicMaterial vertexColors map={shadeTex} transparent depthWrite={false} />
    </mesh>
  )
}
function poolMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.25, '#ffffffae')
  g.addColorStop(0.57, '#ffffff35')
  g.addColorStop(1, '#fff0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
const radiance = poolMap()
function Glow({
  x,
  y,
  z,
  w,
  d,
  color,
  power = 0.72,
  vertical = false,
}: {
  x: number
  y: number
  z: number
  w: number
  d: number
  color: string
  power?: number
  vertical?: boolean
}) {
  return (
    <mesh position={[x, y, z]} rotation-x={vertical ? 0 : -Math.PI / 2}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial
        color={color}
        map={radiance}
        transparent
        depthWrite={false}
        blending={T.AdditiveBlending}
        opacity={power}
      />
    </mesh>
  )
}
function Lights({ i }: { i: number }) {
  return (
    <>
      {Array.from({ length: 5 }, (_, j) => (
        <group key={j} position-x={(j - 2) * 6 + 1}>
          <Glow x={0} y={0.12} z={8.79} w={3.9} d={4.9} color="#ffe7ac" power={0.64} />
          <Glow x={0} y={1.86} z={8.25} w={0.67} d={0.67} vertical color="#fff2b7" />
        </group>
      ))}
      {i === 0 && (
        <>
          <Glow x={-1.4} y={3.13} z={2.28} w={16.9} d={1.38} color="#40cfff" power={0.48} vertical />
          {Array.from({ length: 6 }, (_, j) => (
            <group key={j} position-x={-7.15 + j * 2.15}>
              <Glow x={0} y={0.15} z={3.9} w={3.55} d={4.6} color="#7fd8ff" power={0.93} />
              <Glow x={0} y={2.54} z={3.19} w={2.7} d={0.64} color="#adf0ff" vertical />
            </group>
          ))}
        </>
      )}
    </>
  )
}
function Lorry({ paint = '#1265ee', night = false }: { paint?: string; night?: boolean }) {
  const g = useMemo(() => truck(paint), [paint])
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.042, 0]}>
        <planeGeometry args={[6.3, 2.34]} />
        <meshBasicMaterial map={shadeTex} transparent depthWrite={false} />
      </mesh>
      {night && (
        <>
          <Glow x={-0.59} y={0.024} z={0} w={4.8} d={2.1} color="#0e7aff" power={0.72} />
          {[-1, 1].map((m) => (
            <group key={m}>
              <Glow x={3.09} y={0.05} z={m * 0.42} w={2.88} d={1.38} color="#b4eeff" power={0.92} />
              <Glow
                x={2.148}
                y={0.5}
                z={m * 0.44}
                w={0.73}
                d={0.57}
                color="#c2faff"
                power={0.99}
                vertical
              />
            </group>
          ))}
        </>
      )}
      <mesh castShadow receiveShadow geometry={g}>
        <meshLambertMaterial vertexColors />
      </mesh>
      {[-1, 1].map((m) => (
        <Sign
          key={m}
          x={-0.434}
          y={1.04}
          z={m * 0.556}
          turn={m === -1 ? Math.PI : 0}
          w={1.93}
          h={0.55}
          text="Roshan"
          shade={paint === '#fffdf8' ? '#005cdf' : '#ffffff'}
        />
      ))}
    </>
  )
}
function Neighbourhood({ i, dark, ride }: { i: number; dark: boolean; ride?: Ride['ride'] }) {
  const data = useMemo(() => district(i, dark), [i, dark])
  const foreground = useRef<T.Mesh>(null)
  const rotors = useRef<(T.Group | null)[]>([])
  useFrame((_, dt) => {
    if (foreground.current) {
      const m = foreground.current
      m.position.y = T.MathUtils.damp(m.position.y, ride && ride !== 'off' ? -5 : 0, 9, Math.min(dt, 0.18))
    }
    if (ride === 'pause') return
    for (const rotor of rotors.current) if (rotor) rotor.rotation.z += Math.min(dt, 0.15) * 0.41
  })
  return (
    <group position-x={i * spacing}>
      <mesh geometry={data.solid} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh ref={foreground} geometry={data.front} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      <Contacts list={data.shade} />
      {dark && <Lights i={i} />}
      {data.signs.map((s, j) => (
        <Sign key={j} {...s} />
      ))}
      {data.vehicles.map(([x, y, z, turn, paint], j) => (
        <group key={j} position={[x, y, z]} rotation-y={turn}>
          <Lorry paint={paint} night={dark} />
        </group>
      ))}
      {data.rotors.map(([x, y, z, s], j) => (
        <group position={[x, y, z]} scale={s} key={j} rotation-y={0.28}>
          <group
            ref={(g) => {
              rotors.current[j] = g
            }}
            rotation-z={0.35}
          >
            {[0, 1, 2].map((n) => (
              <group rotation-z={(n * Math.PI * 2) / 3} key={n}>
                <mesh position={[0, 1.55, 0]}>
                  <cylinderGeometry args={[0.038, 0.162, 3.2, 7]} />
                  <meshLambertMaterial color="#ffffff" />
                </mesh>
              </group>
            ))}
            <mesh>
              <sphereGeometry args={[0.26, 10, 8]} />
              <meshLambertMaterial color="#ff302c" />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  )
}
type Input = { yaw: number; pitch: number; zoom: number; moving: boolean }
type Ride = { ride?: 'off' | 'play' | 'pause'; arrive?: (n: number, end: boolean) => void }
type Props = Ride & {
  step: number
  input: React.RefObject<Input>
  pin: React.RefObject<HTMLAnchorElement | null>
  ready: () => void
  failed: () => void
  visible: boolean
  quiet: boolean
  dark: boolean
  lite: boolean
}
const levels = [1.85, 3.5, 1.88, 2.83, 2.16]
function Film({
  ride = 'off',
  arrive,
  step,
  input,
  pin,
  ready,
  failed,
  visible,
  quiet,
  dark,
  lite,
}: Props) {
  const { camera, size, gl, invalidate, setDpr } = useThree()
  const slow = useRef({ frames: 0, seconds: 0, adjusted: false })
  const sun = useRef<T.DirectionalLight>(null),
    aim = useMemo(() => new T.Object3D(), [])
  const track = useRef({
    from: step,
    to: step,
    pos: step,
    elapsed: 1,
    zoom: 1,
    yaw: 0,
    pitch: 0,
    loaded: false,
    time: 0,
    sunPos: -100,
  })
  const heroTruck = useRef<T.Group>(null)
  const trip = useRef({ x: 0, blend: 0, previous: -1, started: false })
  const traffic = useRef<(T.Group | null)[]>([])
  const ctr = useMemo(() => new T.Vector3(), [])
  const cam = camera as T.OrthographicCamera
  useEffect(() => {
    const onLoss = (e: Event) => {
      e.preventDefault()
      failed()
    }
    gl.domElement.addEventListener('webglcontextlost', onLoss)
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
    let id = 0,
      prev = 0
    const tick = (t: number) => {
      if (
        t - prev >=
        (ride === 'play' || input.current.moving || track.current.elapsed < 1 ? 15 : lite ? 58 : 30)
      ) {
        invalidate()
        prev = t
      }
      id = requestAnimationFrame(tick)
    }
    if (!quiet && visible) id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      gl.domElement.removeEventListener('webglcontextlost', onLoss)
    }
  }, [gl, quiet, invalidate, input, failed, visible, dark, ride])
  useEffect(() => {
    input.current.moving = false
    input.current.yaw = 0
    input.current.zoom = 1
    input.current.pitch = 0
    invalidate()
  }, [step, invalidate, input])
  useFrame((_, delta) => {
    const state = track.current,
      ctrl = input.current,
      dt = Math.min(delta, 0.18)
    const stats = slow.current
    if (!quiet && !stats.adjusted && visible && delta < 1 && stats.frames++ > 4) {
      stats.seconds += delta
      if (stats.frames > 16) {
        if (stats.seconds > 1.25) {
          setDpr(0.8)
          stats.adjusted = true
        }
        stats.frames = 0
        stats.seconds = 0
      }
    }
    if (state.to !== step) {
      state.from = state.pos
      state.to = step
      state.elapsed = 0
    }
    state.elapsed = quiet
      ? 1
      : Math.min(1, state.elapsed + dt / (0.91 + Math.abs(state.from - step) * 0.13))
    const u = state.elapsed,
      e = u * u * u * (10 + u * (6 * u - 15))
    const run = trip.current
    const riding = ride !== 'off' && !quiet
    if (riding && !run.started) {
      run.x = step * spacing - 1
      run.started = true
      run.previous = step
    }
    if (!riding) run.started = false
    run.blend = quiet ? 0 : T.MathUtils.damp(run.blend, riding ? 1 : 0, 4.5, dt)
    const close = run.blend
    if (ride === 'play' && close > 0.5) {
      run.x = Math.min(4 * spacing, run.x + dt * 5.15)
      const current = Math.max(0, Math.round(run.x / spacing))
      if (run.x === 4 * spacing || current !== run.previous) {
        run.previous = current
        arrive?.(current, run.x === 4 * spacing)
      }
    }
    const flight = Math.sin(Math.PI * e) * (1 - close)
    state.pos = T.MathUtils.lerp(state.from, step, e)
    const pos = T.MathUtils.lerp(state.pos * spacing, run.x, close)
    const speed = quiet ? 1 : 1 - Math.exp(-dt * 17)
    for (const k of ['yaw', 'pitch', 'zoom'] as const) state[k] = T.MathUtils.lerp(state[k], ctrl[k], speed)
    const yaw =
      0.59 +
      state.yaw +
      flight * 0.26 +
      Math.sin((state.pos * Math.PI) / 2) * 0.07 +
      close * (-0.31 + 0.26 * Math.sin(run.x * 0.072))
    const tilt = 0.5 + state.pitch + flight * 0.21 - close * (0.22 + 0.064 * Math.cos(run.x * 0.082))
    const area = Math.min(size.width / 34.5, size.height / 20.8)
    cam.zoom = area * state.zoom * (1 - 0.29 * flight) * (1 + close * 1.41)
    const offset = (size.width * (0.183 - 0.155 * close)) / cam.zoom
    const focus = T.MathUtils.lerp(
      levels[Math.floor(state.pos)] ?? 1.85,
      levels[Math.ceil(state.pos)] ?? 1.85,
      state.pos % 1,
    )
    ctr.set(
      pos - Math.cos(yaw) * offset,
      T.MathUtils.lerp(focus + 0.42, 1.18, close),
      Math.sin(yaw) * offset + close * 10.81,
    )
    cam.position
      .set(Math.sin(yaw) * Math.cos(tilt) * 55, Math.sin(tilt) * 55, Math.cos(yaw) * Math.cos(tilt) * 55)
      .add(ctr)
    cam.lookAt(ctr)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (
      sun.current &&
      (Math.abs(state.sunPos - pos) > 0.2 ||
        (state.sunPos !== pos && u === 1) ||
        (close > 0.005 && close < 0.995))
    ) {
      sun.current.position.set(pos - 12, 23, 14)
      aim.position.set(pos, 0, 0)
      aim.updateMatrixWorld()
      state.sunPos = pos
      gl.shadowMap.needsUpdate = true
    }
    if (!quiet && ride !== 'pause') state.time += dt
    for (const [j, v] of traffic.current.entries())
      if (v) {
        v.visible = close < 0.025 || j % 2 === 1
        const m = j % 2 === 0 ? 1 : -1
        v.position.x = ((state.time * m * (1.72 + j * 0.08) + j * 18 - 1 - pos + 3700 + 37) % 74) - 37 + pos
      }
    if (heroTruck.current) {
      heroTruck.current.position.x = run.x
      heroTruck.current.visible = close > 0.01
    }
    if (pin.current) {
      const projected = ctr.set(pos + 4.35, levels[step] + 4.37, -0.6).project(cam)
      pin.current.style.left = Math.min(88, Math.max(53, 50 + projected.x * 50)) + '%'
      pin.current.style.top = Math.min(72, Math.max(18, 50 - projected.y * 50)) + '%'
      pin.current.style.opacity = flight > 0.1 ? '0' : '1'
      pin.current.style.pointerEvents = flight > 0.1 ? 'none' : 'auto'
    }
    if (!state.loaded) {
      state.loaded = true
      requestAnimationFrame(ready)
    }
  })
  return (
    <>
      <group ref={heroTruck} visible={false} position={[0, 0.045, 10.81]}>
        <Lorry night={dark} />
      </group>
      <color attach="background" args={[dark ? '#091225' : '#f3f4ef']} />
      <fog attach="fog" args={[dark ? '#0b1831' : '#f4f6f6', 63, 82]} />
      <hemisphereLight
        intensity={dark ? 1.23 : 2.18}
        color={dark ? '#9db7ff' : '#f6faff'}
        groundColor={dark ? '#46558f' : '#dbd2cb'}
      />
      <primitive object={aim} />
      <directionalLight
        ref={sun}
        target={aim}
        color={dark ? '#ffbc99' : '#fff4da'}
        intensity={dark ? 1.1 : 2.21}
        castShadow
        shadow-camera-right={18}
        shadow-camera-left={-18}
        shadow-camera-top={17}
        shadow-camera-bottom={-17}
        shadow-camera-near={0.5}
        shadow-camera-far={74}
        shadow-normalBias={0.025}
        shadow-bias={-0.00016}
        shadow-mapSize-width={lite ? 1024 : 2048}
        shadow-mapSize-height={lite ? 1024 : 2048}
        shadow-radius={3}
      />
      <directionalLight
        position={[6, 12, -10]}
        intensity={dark ? 1.08 : 0.54}
        color={dark ? '#759eff' : '#c3ebff'}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <Neighbourhood key={i} i={i} dark={dark} ride={ride} />
      ))}
      {[0, 1, 2, 3].map((j) => (
        <group
          key={j}
          ref={(g) => {
            traffic.current[j] = g
          }}
          position={[0, 0.045, j % 2 === 0 ? 10.81 : 9.19]}
          rotation-y={j % 2 === 0 ? 0 : Math.PI}
        >
          <Lorry paint={j === 3 ? '#fffdf8' : '#1265ee'} night={dark} />
        </group>
      ))}
    </>
  )
}
class Boundary extends Component<{ children: ReactNode; failed: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch() {
    this.props.failed()
  }
  render() {
    return this.state.broken ? null : this.props.children
  }
}
export default function Journey({
  step,
  zoom,
  reset,
  fail,
  shown,
  pin,
  ride,
  arrive,
}: Ride & {
  step: number
  zoom: number
  reset: number
  fail: () => void
  shown: () => void
  pin: Props['pin']
}) {
  const { quiet, dark } = useShell()
  const host = useRef<HTMLDivElement>(null)
  const input = useRef<Input>({ yaw: 0, pitch: 0, zoom: 1, moving: false })
  const [visible, set] = useState(true)
  const refresh = useRef<() => void>(() => {})
  const start = useRef([0, 0, 0, 0])
  const lite = useMemo(
    () =>
      innerWidth < 900 ||
      navigator.hardwareConcurrency <= 6 ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4,
    [],
  )
  useEffect(() => {
    const box = host.current!
    let onScreen = true
    const check = () => set(!document.hidden && onScreen)
    const observer = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting
      check()
    })
    observer.observe(box)
    document.addEventListener('visibilitychange', check)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  useEffect(() => {
    input.current.zoom = zoom
    refresh.current()
  }, [zoom])
  useEffect(() => {
    Object.assign(input.current, { yaw: 0, pitch: 0, moving: false })
    refresh.current()
  }, [reset])
  return (
    <div
      className="journey"
      ref={host}
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = [e.clientX, e.clientY, input.current.yaw, input.current.pitch]
        input.current.moving = true
      }}
      onPointerMove={(e) => {
        if (!input.current.moving) return
        const [x, y, yaw, pitch] = start.current
        input.current.yaw = T.MathUtils.clamp(yaw + (x - e.clientX) * 0.005, -1.25, 0.96)
        input.current.pitch = T.MathUtils.clamp(pitch + (e.clientY - y) * 0.003, -0.19, 0.54)
        refresh.current()
      }}
      onPointerCancel={() => (input.current.moving = false)}
      onPointerUp={(e) => {
        const [x, y] = start.current
        const box = e.currentTarget.getBoundingClientRect()
        if (
          (ride === 'off' || !ride) &&
          input.current.moving &&
          Math.abs(x - e.clientX) + Math.abs(y - e.clientY) < 4 &&
          Math.abs((x - box.left) / box.width - 0.68) < 0.2 &&
          Math.abs((y - box.top) / box.height - 0.5) < 0.17
        )
          location.hash = tools[step + 1].key
        input.current.moving = false
      }}
    >
      <Boundary failed={fail}>
        <Canvas
          orthographic
          frameloop={visible ? 'demand' : 'never'}
          shadows="soft"
          dpr={lite ? 1 : 1.18}
          gl={{ antialias: false, powerPreference: 'high-performance' }}
          onCreated={(state) => {
            refresh.current = () => state.invalidate()
          }}
        >
          <Film
            {...{ step, input, pin, dark, quiet, visible, lite, ride, arrive }}
            ready={shown}
            failed={fail}
          />
        </Canvas>
      </Boundary>
    </div>
  )
}
