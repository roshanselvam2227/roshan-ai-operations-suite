// A continuous model of the five districts. Local coordinates are in miniature metres.
// Reuse primitive topology. Batch each district into one indexed mesh with vertex colours.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const cube = new T.BoxGeometry()
const smooth = new RoundedBoxGeometry(1, 1, 1, 1, 0.13)
const globe = new T.IcosahedronGeometry(1, 1)
const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 16)
const disc = new T.CylinderGeometry(0.5, 0.5, 1, 40)
const cone = new T.CylinderGeometry(0.12, 0.5, 1, 10)
const wheel = new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2)
const palette = new Map<string, T.Color>()
class Batch {
  xyz: number[] = []
  norm: number[] = []
  colors: number[] = []
  ids: number[] = []
  private p = new T.Vector3()
  private m = new T.Matrix4()
  private n = new T.Matrix3()
  private r = new T.Euler()
  put = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: string,
    yaw = 0,
    shape: T.BufferGeometry = cube,
    ax = 0,
    az = 0,
  ) => {
    if (!palette.has(paint)) palette.set(paint, new T.Color(paint))
    const c = palette.get(paint)!
    const { position: a, normal: n } = shape.attributes
    const count = this.xyz.length / 3
    const m = this.m
      .makeRotationFromEuler(this.r.set(ax, yaw, az, 'YXZ'))
      .scale(this.p.set(w, h, d))
      .setPosition(x, y, z)
    this.n.getNormalMatrix(m)
    for (let j = 0; j < a.count; j++) {
      const v = this.p.fromBufferAttribute(a, j).applyMatrix4(m)
      this.xyz.push(v.x, v.y, v.z)
      const tint = 0.93 + 0.07 * (Math.max(-0.5, Math.min(0.5, a.getY(j))) + 0.5)
      v.fromBufferAttribute(n, j).applyNormalMatrix(this.n)
      this.norm.push(v.x, v.y, v.z)
      this.colors.push(c.r * tint, c.g * tint, c.b * tint)
    }
    if (shape.index) for (let i = 0; i < shape.index.count; i++) this.ids.push(count + shape.index.getX(i))
    else for (let i = 0; i < a.count; i++) this.ids.push(count + i)
  }
  end() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.ids)
    g.computeBoundingSphere()
    return g
  }
}
const white = '#fffdf8',
  cobalt = '#1265ee',
  deep = '#083481',
  coral = '#15bbef',
  ink = '#203044',
  blue = '#537187',
  concrete = '#ced4da',
  steel = '#98abba',
  tyre = '#1e293a',
  cedar = '#dfa66f'
export const spacing = 37
type Sign = {
  x: number
  y: number
  z: number
  w: number
  h: number
  text: string
  turn: number
  shade: string
}
type Shade = [number, number, number, number, number, number]
type Vehicle = [number, number, number, number, string]
export function district(zone: number, night: boolean) {
  const body = new Batch(),
    b = body.put,
    verge = new Batch()
  const signs: Sign[] = [],
    shade: Shade[] = [],
    vehicles: Vehicle[] = [],
    rotors: number[][] = []
  const glass = night ? '#ffd995' : '#6899ad',
    lit = night ? '#fff1ab' : '#def1f9',
    side = night ? '#8cbcdf' : '#93c3d3',
    road = night ? '#36435a' : '#a8b1ba',
    concourse = night ? '#586986' : '#e7e7e2'
  let seed = 291 + zone * 77
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function ao(x: number, z: number, w: number, d: number, k = 0.37, y = 0.065) {
    shade.push([x, y, z, w, d, k])
  }
  function label(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    text = 'Roshan',
    turn = 0,
    color = white,
  ) {
    signs.push({ x, y, z, w, h, text, turn, shade: color })
  }
  function tree(x: number, z: number, s: number) {
    const b = z > 12 ? verge.put : body.put
    const c = ['#30c9a5', '#71d396', '#28b89a', '#67ccba', '#55b692', '#4bbca4'][Math.floor(rnd() * 6)]
    b(x, 0.54 * s, z, 0.095 * s, 1.03 * s, 0.095 * s, '#926c50', 0, cylinder)
    b(x, 1.32 * s, z, 0.6 * s, (0.78 + rnd() * 0.28) * s, 0.6 * s, c, rnd(), globe)
    if (s > 1) b(x + 0.38 * s, 1.16 * s, z + 0.14 * s, 0.34 * s, 0.5 * s, 0.34 * s, c, 0.4, globe)
    ao(x, z, 1.65 * s, 1.65 * s, 0.34)
  }
  function planter(x: number, z: number, w: number) {
    b(x, 0.17, z, w, 0.28, 0.78, white, 0, smooth)
    b(x, 0.34, z, w - 0.14, 0.35, 0.62, '#4aba8e', 0, smooth)
    for (let k = 0; k < w - 1; k += 2) tree(x - w / 2 + 0.7 + k, z, 0.67 + 0.44 * rnd())
    ao(x, z, w * 1.65, 1.9)
  }
  function signal(x: number, z: number) {
    b(x, 1, z, 0.048, 1.94, 0.048, blue, 0, cylinder)
    b(x, 1.94, z + 0.15, 0.1, 0.08, 0.46, ink)
    b(x, 1.885, z + 0.27, 0.1, 0.044, 0.22, lit)
  }
  function plaza(x: number, z: number, w: number, d: number) {
    b(x, 0.052, z, w, 0.09, d, concourse)
    ao(x, z, w * 1.3, d * 1.4, 0.28, 0.01)
  }
  function tower(x: number, z: number, w: number, d: number, floors: number, trims = white) {
    b(x, 0.5, z, w, 0.95, d, glass)
    b(x, 0.53, z, w * 0.3, 1, d + 0.1, ink)
    for (let k = 0; k < floors; k++) {
      const y = 1.04 + k * 1.16
      b(x, y, z, w + 0.45, 0.22, d + 0.46, trims)
      b(x, y + 0.56, z, w, 0.96, d, blue)
      for (let j = 0; j < Math.round(w / 0.56); j++) {
        const count = Math.round(w / 0.56),
          unit = w / count
        b(
          x - w / 2 + (j + 0.5) * unit,
          y + 0.63,
          z + d / 2,
          unit - 0.048,
          0.87,
          0.07,
          rnd() < 0.58 ? glass : rnd() < 0.6 ? side : lit,
        )
      }
      for (let j = 0; j < Math.round(d / 0.57); j++) {
        const count = Math.round(d / 0.57)
        b(
          x + w / 2,
          y + 0.63,
          z - d / 2 + ((j + 0.5) * d) / count,
          0.065,
          0.87,
          d / count - 0.048,
          rnd() < 0.45 ? glass : side,
        )
      }
    }
    const y = 1.04 + floors * 1.16
    b(x, y, z, w + 0.5, 0.27, d + 0.5, white)
    b(x, y + 0.16, z, w - 0.29, 0.15, d - 0.29, concrete)
    b(x - 0.3, y + 0.39, z - 0.38, w * 0.43, 0.45, d * 0.38, white)
    for (let j = -1; j <= 1; j++)
      b(x - 0.3 + w * 0.124 * j, y + 0.63, z - 0.38, 0.32, 0.07, 0.32, steel, 0, cylinder)
    ao(x, z, w * 1.9, d * 1.85, 0.48, 0.11)
    return y
  }
  function solar(x: number, y: number, z: number, cols: number, rows: number) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        b(x + i * 0.75, y, z + j * 1, 0.71, 0.075, 0.94, '#527798', 0, cube, 0.12)
        b(x + i * 0.75, y + 0.04, z + j * 1, 0.018, 0.016, 0.94, '#b0d0e8', 0, cube, 0.12)
      }
  }
  function mill(x: number, z: number, s: number) {
    const y = 6 * s
    b(x, y / 2, z, 0.33 * s, y, 0.33 * s, white, 0, cone)
    b(x, y, z, 0.48 * s, 0.48 * s, 0.72 * s, white, 0.25, smooth)
    rotors.push([x, y, z + 0.42 * s, s])
  }
  function crate(x: number, z: number, k: number) {
    for (let j = 0; j < k; j++) {
      b(x, 0.39 + j * 0.62, z, 0.68, 0.61, 0.66, cedar, 0, smooth)
      b(x, 0.39 + j * 0.62, z, 0.14, 0.62, 0.67, '#f6d393')
      b(x - 0.13, 0.4 + j * 0.62, z + 0.34, 0.16, 0.13, 0.012, white)
    }
    ao(x, z, 1.2, 1.3)
  }
  // Continuous avenue, a landscaped verge and a second road across the factory entrances.
  b(0, -0.32, 0, spacing, 0.64, 92, night ? '#73809b' : '#f1f0e9')
  for (const z of [10, -11]) {
    b(0, 0.01, z, spacing, 0.03, 3.92, road)
    for (const m of [-1, 1]) {
      b(0, 0.048, z + 1.95 * m, spacing, 0.08, 0.13, white)
      b(0, 0.032, z + 1.73 * m, spacing, 0.012, 0.045, white)
    }
    for (let a = -18; a < 18; a += 1.4) b(a, 0.032, z, 0.69, 0.015, 0.065, white)
  }
  b(-13, 0.016, 0, 3.21, 0.033, 19.8, road)
  for (let i = -9; i < 10; i += 1.4) b(-13, 0.044, i, 0.06, 0.014, 0.65, white)
  for (let j = -3; j <= 3; j++) b(-10.7, 0.041, 10 + j * 0.44, 0.84, 0.018, 0.23, white)
  for (let j = -2; j <= 2; j++) {
    signal(j * 6 + 1, 7.94)
    tree(j * 6 + 2.2, 13.12, 0.83 + rnd() * 0.62)
    tree(j * 6 + 3, 14.62, 1.08 + rnd() * 0.9)
    if (j !== -2) tree(j * 6 - 2, 7.67, 0.63 + rnd() * 0.53)
  }
  for (let j = 0; j < 33; j++) {
    const x = rnd() * 36 - 18,
      z = -14 - rnd() * 12
    b(x, 0.06, z, 1.75 + rnd() * 1.5, 0.65 + rnd() * 2.7, 1.9 + rnd() * 2.4, '#cadadb', 0, smooth)
    tree(x, z + 1.55, 0.9 + rnd())
  }
  for (let j = 0; j < 12; j++) {
    tree(-16 + rnd(), j * 2 - 10, 0.69 + rnd())
    tree(13 + rnd() * 3, j * 1.8 - 10, 0.75 + rnd())
  }
  if (zone !== 3) plaza(0.2, -0.45, 21, 16)
  if (zone === 0) {
    // White production hall with recessed bays, loading canopies and cobalt corporate fascia.
    b(-1.5, 2.12, -2.15, 13.8, 4, 8.16, white)
    ao(-1.5, -2, 23, 15, 0.52, 0.109)
    b(-1.5, 0.34, -2.15, 13.96, 0.5, 8.31, steel)
    b(-1.5, 3.57, 1.99, 13.99, 1.06, 0.31, cobalt)
    b(-1.5, 3.045, 1.99, 13.99, 0.085, 0.35, deep)
    b(-1.5, 3.083, 2.173, 13.846, 0.039, 0.048, '#69e4ff')
    label(-1.45, 3.62, 2.155, 4.38, 0.895)
    b(5.45, 3.57, -2.16, 0.19, 1.06, 8.37, cobalt)
    for (let j = 0; j < 39; j++)
      b(-8.3 + j * 0.096, 3.61, 2.158, 0.027, 0.61, 0.027, '#429bff', 0, cube, 0, -0.3)
    b(-1.5, 4.17, -2.15, 14.1, 0.21, 8.53, white)
    for (let j = 0; j < 7; j++) {
      const x = -7.38 + 1.96 * j
      b(x, 4.33, -2.13, 1.77, 0.19, 7.88, '#ebf1f1')
      if (j % 3 === 1) solar(x - 0.4, 4.52, -4.67, 2, 6)
      else
        for (let t = -1; t <= 1; t++) {
          b(x, 4.52, -2.11 + 2.5 * t, 1, 0.22, 1.82, white)
          b(x, 4.64, -2.11 + 2.5 * t, 0.75, 0.06, 1.57, '#bad6df')
        }
    }
    for (let j = 0; j < 6; j++) {
      const x = -7.15 + j * 2.15
      b(x, 1.36, 1.998, 1.76, 2.43, 0.16, ink)
      b(x, 1.35, 2.115, 1.44, 2.16, 0.12, j === 1 || j === 4 ? ink : steel)
      for (let n = 0; n < 10; n++)
        if (j !== 1 && j !== 4) b(x, 0.38 + 0.208 * n, 2.19, 1.37, 0.019, 0.06, concrete)
      b(x, 2.68, 2.46, 2.06, 0.13, 1.16, white)
      b(x, 2.59, 3.05, 1.76, 0.045, 0.08, lit)
      b(x, 2.66, 3.03, 2.06, 0.114, 0.1, cobalt)
      label(x, 2.29, 2.21, 0.61, 0.26, '0' + (j + 1))
      for (const m of [-1, 1]) {
        b(x + 0.93 * m, 0.42, 2.33, 0.08, 0.64, 0.08, '#ffb228', 0, cylinder)
        b(x + 0.93 * m, 0.52, 2.33, 0.085, 0.14, 0.085, ink, 0, cylinder)
        b(x + 0.973 * m, 0.109, 4.41, 0.046, 0.02, 3.36, white)
      }
    }
    for (const i of [0, 2, 5]) vehicles.push([-7.15 + i * 2.15, 0.095, 4.37, -Math.PI / 2, cobalt])
    for (const x of [-4.68, -3.89, 0.9, 1.61]) crate(x, 3.06, 1 + Math.floor(rnd() * 3))
    b(-8.84, 2.11, -2.25, 0.92, 4.2, 8.41, cobalt)
    b(-8.84, 4.29, -2.25, 0.99, 0.21, 8.51, white)
    for (let i = 0; i < 2; i++) {
      const x = -6.9 + 1.89 * i
      b(x, 3.93, -5.4, 1, 7.75, 1, white, 0, cylinder)
      for (let k = 0; k < 2; k++) b(x, 6.77 + k * 0.75, -5.4, 1.026, 0.37, 1.026, cobalt, 0, cylinder)
      b(x, 7.86, -5.4, 1.03, 0.14, 1.03, steel, 0, cylinder)
      b(x, 7.945, -5.4, 0.84, 0.04, 0.84, ink, 0, cylinder)
    }
    tower(7.1, -0.75, 3.28, 5.78, 2)
    b(8.72, 1.83, -2.55, 0.42, 3.61, 1.55, cobalt)
    planter(7.34, 3.04, 3.57)
    planter(7.34, 5.23, 3.57)
    for (let k = 0; k < 3; k++) {
      b(2.9 + k * 1.5, 2.3, -7.4, 1.29, 4.45, 1.29, concrete, 0, cylinder)
      b(2.9 + k * 1.5, 4.6, -7.4, 1.26, 0.38, 1.26, white, 0, cone)
    }
    for (let i = 0; i < 6; i++) tree(-9.86, 1.72 * i - 6, 0.78 + rnd() * 0.7)
    mill(10.5, -9, 0.86)
  } else if (zone === 1) {
    tower(1, -2.43, 5.3, 5.1, 7)
    tower(-5, 0, 4.4, 4.42, 4)
    tower(6.73, 0.92, 4, 4, 2)
    b(3.38, 4.9, 0.24, 0.68, 9.7, 0.5, cobalt)
    b(1, 8.88, 0.26, 5.78, 0.99, 0.2, cobalt)
    label(0.8, 8.92, 0.372, 3.2, 0.74)
    b(-2.15, 3.36, 0.81, 1.5, 1.17, 1.37, glass)
    b(-2.15, 3.96, 0.81, 1.5, 0.14, 1.39, white)
    for (let i = 0; i < 5; i++) b(-0.1, 0.19 + i * 0.12, 2.41 - i * 0.32, 4.88, 0.21, 0.7, white)
    for (let j = 0; j < 3; j++) planter(-4.35 + 4.6 * j, 4.43, 3.44)
    for (let j = 0; j < 4; j++) b(-7 + j * 0.87, 0.11, 5.9, 0.52, 0.056, 1.09, white)
    vehicles.push([5.28, 0.12, 6, 0.1, cobalt])
    mill(9.4, -5, 1.05)
  } else if (zone === 2) {
    // Terraced archive, glazed atrium with timber fins and surrounding gardens.
    const x = -0.28
    tower(x, -3, 13.3, 4.06, 3)
    b(x, 1.47, 1.07, 13.88, 2.8, 4.33, glass)
    b(x, 2.95, 1.06, 14.5, 0.39, 4.76, white)
    for (let i = 0; i < 27; i++) {
      const xx = x + i * 0.52 - 6.76
      if (i < 10 || i > 16) b(xx, 1.49, 3.38, 0.143, 2.77, 0.65, cedar)
    }
    for (let i = 0; i < 10; i++) b(6.86, 1.5, -0.92 + i * 0.45, 0.48, 2.78, 0.14, cedar)
    b(x, 1.46, 3.34, 3.87, 2.8, 0.36, ink)
    b(x, 1.35, 3.56, 2.1, 2.44, 0.12, side)
    b(x, 2.44, 3.85, 3.59, 0.17, 1.45, cobalt)
    for (let j = 0; j < 4; j++) b(x, 0.16 + j * 0.1, 4.73 - j * 0.29, 4, 0.17, 0.46, white)
    for (const m of [-1, 1]) {
      planter(m * 4.87, 4.85, 4.66)
      planter(m * 4.87, 1.55, 3.63)
    }
    b(x, 3.9, 1.2, 3.6, 1.49, 2.5, cobalt)
    label(x, 3.92, 2.47, 2.66, 0.65, 'Library')
    for (let j = 0; j < 8; j++) tree(-8.7 + rnd(), 1.87 * j - 7, 1.2 + rnd() * 0.6)
    vehicles.push([6.58, 0.1, -6.5, 0.25, white])
  } else if (zone === 3) {
    // Container terminal. The water, ship and cranes are illustrative.
    b(0, 0.013, -1.75, 24, 0.062, 15.2, night ? '#2a7195' : '#74cfdc')
    for (let j = 0; j < 143; j++)
      b(rnd() * 23.5 - 11.75, 0.052, rnd() * 14.5 - 8.92, 0.22 + rnd() * 1.07, 0.01, 0.035, side)
    b(0, 0.36, 4.98, 22, 0.58, 5.35, concrete)
    b(-8.3, 0.36, -2.69, 5.36, 0.58, 10.42, concrete)
    for (let j = 0; j < 19; j++) b(-10.5 + j * 1.16, 0.53, 2.26, 0.78, 0.2, 0.14, j % 2 ? '#f7ac36' : ink)
    for (const x of [-3.18, 3.42]) {
      for (const m of [-1, 1])
        for (const l of [-1, 1]) {
          b(x + m * 1.19, 3.43, 4.36 + l * 0.86, 0.27, 5.71, 0.22, cobalt, 0, cube, 0, m * 0.11)
          b(x + m * 1.49, 0.91, 4.36 + l * 0.86, 0.74, 0.47, 0.52, ink)
        }
      b(x, 6.14, 4.42, 2.59, 0.3, 2.7, cobalt)
      b(x, 7.48, 4.75, 0.25, 2.57, 0.27, cobalt)
      for (const s of [-1, 1]) {
        b(x + s * 0.43, 6.42, 1.29, 0.24, 0.36, 10.5, coral)
        b(x + s * 0.2, 7.52, 0.48, 0.04, 0.052, 8.88, steel, 0, cube, -0.27)
      }
      b(x, 5.84, 2.54, 1.21, 0.81, 1.37, white)
      b(x, 5.93, 2.44, 1.26, 0.39, 1.41, blue)
      b(x, 4.37, -1.4, 0.058, 3.76, 0.05, ink)
      b(x, 2.83, -1.4, 0.47, 0.12, 0.24, steel)
    }
    function cargo(x: number, y: number, z: number, c: string) {
      b(x, y, z, 2.12, 0.87, 0.98, c)
      for (let j = 0; j < 10; j++) b(x - 0.91 + 0.2 * j, y, z + 0.51, 0.07, 0.75, 0.04, c)
    }
    b(0.73, 0.6, -2.15, 12, 1.08, 3.49, cobalt, 0, smooth)
    b(0.73, 0.95, -2.15, 12.36, 0.92, 3.48, ink, 0, smooth)
    b(0.73, 1.39, -2.15, 11.62, 0.15, 3.25, white)
    b(-3.79, 2.46, -2.11, 1.33, 2.15, 2.87, white)
    b(-3.8, 3.32, -2.12, 1.7, 0.54, 3.18, glass)
    b(-3.8, 3.66, -2.12, 1.76, 0.16, 3.2, white)
    b(-3.74, 4.12, -2.1, 0.09, 0.88, 0.09, ink)
    label(3.12, 1.04, -0.396, 2.18, 0.55)
    const hues = [cobalt, white, '#219982', '#ff9d2b', '#4382c4']
    for (let n = 0; n < 4; n++)
      for (let f = 0; f < 3; f++) {
        const x = -1.69 + n * 2.15,
          z = -3.16 + f * 1.06
        cargo(x, 1.94, z, hues[(n + f) % 5])
        if (rnd() < 0.44) cargo(x, 2.83, z, hues[(n + f + 2) % 5])
      }
    for (let n = 0; n < 8; n++) cargo(-8.58, 1.11, -6.85 + n * 1.2, hues[n % 5])
    vehicles.push([6.5, 0.65, 5.55, 0, cobalt])
  } else {
    // Comparison laboratory with a central courtyard and two turbines.
    const ring = new T.TorusGeometry(1, 0.082, 8, 48).rotateX(Math.PI / 2)
    for (let j = 0; j < 3; j++) {
      const r = 6.18 - j * 0.38,
        y = 0.36 + j * 1.54
      b(0, y, -0.8, 2 * r, 0.36, 2 * r, white, 0, disc)
      b(0, y + 0.86, -0.8, 2 * r - 0.69, 1.35, 2 * r - 0.69, glass, 0, disc)
      for (let i = 0; i < 40; i++) {
        const a = (Math.PI * i) / 20
        b(Math.sin(a) * (r - 0.28), y + 0.82, -0.8 + Math.cos(a) * (r - 0.28), 0.075, 1.48, 0.16, white, a)
      }
      b(0, y + 0.35, -0.8, r - 0.41, 0.6, r - 0.41, j === 2 ? cobalt : white, 0, ring)
    }
    b(0, 4.92, -0.8, 10.94, 0.29, 10.94, white, 0, disc)
    b(0, 5.08, -0.8, 9.99, 0.1, 9.99, concrete, 0, disc)
    b(0, 5.31, -0.8, 4.1, 0.82, 4.1, white, 0, disc)
    b(0, 5.79, -0.8, 1.99, 1.21, 1.99, side, 0, globe)
    b(0.35, 1.17, 5.12, 3.5, 2.31, 1.31, cobalt)
    label(0.32, 1.48, 5.8, 2.94, 0.66, 'Test Lab')
    b(0.35, 0.67, 5.81, 1.73, 1.11, 0.1, ink)
    for (const m of [-1, 1]) {
      mill(m * 8.54, -3.19, 1.12)
      planter(m * 5.17, 5.86, 4.69)
    }
  }
  return { solid: body.end(), front: verge.end(), signs, shade, vehicles, rotors }
}
export function truck(paint: string) {
  const body = new Batch(),
    b = body.put
  b(0.08, 0.37, 0, 4.09, 0.23, 1.01, ink)
  b(-0.59, 0.99, 0, 3.08, 1.1, 1.09, paint, 0, smooth)
  b(-0.59, 0.98, 0, 2.91, 1.024, 1.101, paint)
  b(-0.59, 0.55, 0, 3.1, 0.096, 1.15, steel)
  b(-0.59, 1.512, 0, 3.03, 0.064, 1.11, paint === cobalt ? '#61aaff' : white)
  b(-0.59, 0.627, 0, 3.07, 0.03, 1.112, paint === cobalt ? '#51ecff' : deep)
  b(-2.117, 1.012, 0, 0.058, 0.98, 0.99, steel)
  b(-2.15, 1.012, 0, 0.022, 0.87, 0.9, paint)
  for (const m of [-1, 1]) {
    b(-2.172, 1.024, 0.23 * m, 0.022, 0.84, 0.024, white)
    b(-2.143, 0.39, 0.393 * m, 0.04, 0.097, 0.18, '#f7482e')
    for (let i = 0; i < 3; i++)
      b(
        -1.916 + i * 0.116,
        1.05,
        0.558 * m,
        0.065,
        0.69,
        0.009,
        ['#3ba5fd', '#58dbf4', '#b5ffff'][i],
        0,
        cube,
        0,
        -0.24,
      )
    b(1.14, 0.73, 0.544 * m, 0.14, 0.44, 0.03, steel)
    b(1.605, 0.779, 0.557 * m, 0.39, 0.044, 0.025, steel)
    b(1.45, 0.714, 0.562 * m, 0.117, 0.047, 0.03, ink)
    b(-0.085, 0.383, 0.493 * m, 0.998, 0.19, 0.095, steel)
    for (let j = 0; j < 4; j++) b(-1.96 + j * 0.92, 0.561, 0.581 * m, 0.092, 0.028, 0.028, '#ffbf48')
  }
  b(1.57, 0.85, 0, 1.04, 1.14, 1.1, paint, 0, smooth)
  b(1.54, 1.34, 0, 0.84, 0.39, 1.07, paint, 0, smooth)
  b(1.69, 1.055, 0, 0.82, 0.46, 1.115, ink, 0, smooth)
  b(1.82, 1.055, 0, 0.043, 0.46, 1.13, paint)
  b(2.09, 0.65, 0, 0.087, 0.35, 0.81, ink)
  for (let i = 0; i < 3; i++) b(2.143, 0.56 + i * 0.1, 0, 0.016, 0.019, 0.752, steel)
  b(2.12, 0.41, 0, 0.12, 0.15, 1.01, steel)
  for (const s of [-1, 1]) {
    b(2.135, 0.48, s * 0.43, 0.13, 0.13, 0.24, '#fff6c2')
    b(1.96, 1.01, s * 0.66, 0.09, 0.24, 0.12, ink)
    b(1.93, 1.14, s * 0.6, 0.06, 0.039, 0.25, ink)
    for (const x of [-1.84, -1.31, 0.84, 1.79]) {
      b(x, 0.267, s * 0.518, 0.51, 0.51, 0.18, tyre, 0, wheel)
      b(x, 0.267, s * 0.615, 0.282, 0.282, 0.066, steel, 0, wheel)
      b(x, 0.267, s * 0.651, 0.14, 0.14, 0.022, white, 0, wheel)
    }
  }
  return body.end()
}
