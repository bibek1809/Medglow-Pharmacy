'use client'

import { useEffect, useRef, type Ref } from 'react'
import type { Body, Pack } from '@/lib/shelf'

/** Turns the product: yaw to the side, pitch forward, both in degrees. */
export type Turn = (yaw: number, pitch?: number) => void

const ROWS = 150
const AROUND = 72 // points around the body in each row
const LIGHT = [-0.38, 0.46, 0.8]

const VERTEX = `#version 300 es
in vec3 place; in vec3 normal; in vec3 look;
uniform vec2 turn; uniform vec3 size;
out vec3 at; out vec3 rest; out vec3 now;
vec3 spin(vec3 p) {
  p = vec3(p.x * cos(turn.x) + p.z * sin(turn.x), p.y, p.z * cos(turn.x) - p.x * sin(turn.x));
  return vec3(p.x, p.y * cos(turn.y) - p.z * sin(turn.y), p.z * cos(turn.y) + p.y * sin(turn.y));
}
void main() {
  vec3 p = spin(place);
  gl_Position = vec4(p.x / size.x, p.y / size.y, -p.z / size.z, 1.0);
  at = look; rest = normal; now = spin(normal);
}`

// The front is the photo. The sides take the colour at the edge of the photo, so no label is invented.
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 at; in vec3 rest; in vec3 now;
uniform sampler2D photo; uniform vec3 light;
out vec4 color;
// How far the photo is made smaller here.
float smaller(vec2 p) {
  vec2 size = vec2(textureSize(photo, 0)), x = dFdx(p) * size, y = dFdy(p) * size;
  return max(0.0, 0.5 * log2(max(dot(x, x), dot(y, y))) - 0.5);
}
void main() {
  vec4 c = textureLod(photo, at.xy, max(smaller(at.xy), at.z * 5.0));
  if (c.a < 0.35) discard;
  c.rgb /= c.a;
  vec3 a = normalize(rest), b = normalize(now);
  float shade = 1.0 + 0.5 * (dot(b, light) - mix(dot(a, light), 0.62, at.z));
  vec3 shine = normalize(light + vec3(0.0, 0.0, 1.0));
  float gloss = max(0.0, pow(max(dot(b, shine), 0.0), 36.0) - pow(max(dot(a, shine), 0.0), 36.0)) * 0.16;
  color = vec4(min(vec3(1.0), c.rgb * clamp(shade, 0.42, 1.18) + gloss), 1.0);
}`

const ease = (value: number) => { const t = Math.min(1, Math.max(0, value)); return t * t * (3 - 2 * t) }

/** Where each body begins and ends in every row of the photo. */
function readOutline(image: HTMLImageElement, pack: Pack) {
  const { naturalWidth: width, naturalHeight: height } = image
  const paper = document.createElement('canvas')
  paper.width = width
  paper.height = height
  const pen = paper.getContext('2d', { willReadFrequently: true })
  if (!pen) return null
  pen.drawImage(image, 0, 0)
  const { data } = pen.getImageData(0, 0, width, height)
  const { bodies, split } = pack.shape
  return {
    width,
    height,
    outlines: bodies.map((_, part) => {
      const rows: { y: number; left: number; right: number }[] = []
      for (let row = 0; row < ROWS; row++) {
        const y = Math.round((row * (height - 1)) / (ROWS - 1))
        let from = 0
        let to = width - 1
        if (split) {
          const step = (y / (height - 1)) * (split.length - 1)
          const index = Math.min(split.length - 2, Math.floor(step))
          const line = split[index] + (split[index + 1] - split[index]) * (step - index)
          if (part === 0) to = Math.floor(line); else from = Math.ceil(line)
        }
        const solid = (x: number) => data[(y * width + x) * 4 + 3] > 128
        while (from <= to && !solid(from)) from++
        while (to >= from && !solid(to)) to--
        if (to - from > 3) rows.push({ y, left: from, right: to + 1 })
      }
      // One ragged row must not make a fold in the body.
      const middle = (key: 'left' | 'right', index: number) => [-2, -1, 0, 1, 2].map((move) => rows[Math.min(rows.length - 1, Math.max(0, index + move))][key]).sort((a, b) => a - b)[2]
      return rows.map((row, index) => ({ y: row.y, left: middle('left', index), right: middle('right', index) }))
    }),
  }
}

/** Half the depth of the body in each row. */
function readDepth(rows: { left: number; right: number }[], { kind, depth }: Body) {
  const half = rows.map((row) => (row.right - row.left) / 2)
  const widest = Math.max(...half)
  return half.map((value, index) => {
    const down = index / Math.max(1, rows.length - 1)
    if (kind === 'tube') return value * (0.05 + (depth - 0.05) * ease((down - 0.03) / 0.72)) // flat where it is sealed, round at the cap
    if (kind === 'box') return widest * depth
    if (kind === 'pack') return widest * depth * (0.35 + 0.65 * Math.min(ease(down / 0.22), ease((1 - down) / 0.14)))
    // A cap or a pump is round, the bottle under it can be flatter.
    const flat = ease((value / widest - 0.45) / 0.4)
    return value * (0.95 + (depth - 0.95) * flat)
  })
}

function buildMesh(image: HTMLImageElement, pack: Pack) {
  const read = readOutline(image, pack)
  if (!read) return null
  const { width, height, outlines } = read
  const points: number[] = []
  const normals: number[] = []
  const looks: number[] = []
  const faces: number[] = []
  let deepest = 1
  outlines.forEach((rows, part) => {
    if (rows.length < 4) return
    const body = pack.shape.bodies[part]
    const depths = readDepth(rows, body)
    const square = body.kind === 'box' ? 14 : body.kind === 'pack' ? 3.4 : 2.1
    const first = points.length / 3
    const rings = [0, ...rows.keys(), rows.length - 1] // the first and the last ring close the top and the bottom
    rings.forEach((row, ring) => {
      const { y, left, right } = rows[row]
      const closed = ring === 0 || ring === rings.length - 1
      const half = (right - left) / 2
      const centre = (right + left) / 2
      deepest = Math.max(deepest, depths[row])
      for (let step = 0; step <= AROUND; step++) {
        const angle = (step / AROUND) * Math.PI * 2 - Math.PI
        const bend = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square)
        const across = bend(Math.sin(angle))
        const front = bend(Math.cos(angle))
        const size = closed ? 0 : 1
        points.push(centre + across * half * size - width / 2, height / 2 - y, front * depths[row] * size)
        // A little inside the edge, where the photo is sure to show the product.
        const round = body.kind !== 'box'
        const side = round ? 1 - ease(front / 0.45) : front < 0.97 && Math.abs(across) > 0.985 || front < 0 ? 1 : 0
        const edge = Math.min(round ? 0.95 : 0.99, Math.max(0.5, 1 - 4 / half))
        const look = front < 0 ? Math.sign(across || 1) * edge : Math.max(-edge, Math.min(edge, across))
        looks.push((centre + look * half) / width, Math.min(height - 4, Math.max(4, y)) / height, closed ? 1 : side)
      }
    })
    const line = AROUND + 1
    const corner = (ring: number, step: number) => (first + ring * line + step) * 3
    for (let ring = 0; ring < rings.length; ring++) {
      for (let step = 0; step <= AROUND; step++) {
        const before = corner(ring, step === 0 ? AROUND - 1 : step - 1)
        const after = corner(ring, step === AROUND ? 1 : step + 1)
        const above = corner(Math.max(0, ring - 1), step)
        const below = corner(Math.min(rings.length - 1, ring + 1), step)
        const a = [0, 1, 2].map((axis) => points[after + axis] - points[before + axis])
        const b = [0, 1, 2].map((axis) => points[above + axis] - points[below + axis])
        const normal = ring === 0 ? [0, 1, 0] : ring === rings.length - 1 ? [0, -1, 0] : [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
        const length = Math.hypot(...normal) || 1
        normals.push(normal[0] / length, normal[1] / length, normal[2] / length)
        if (ring && step) {
          const here = first + ring * line + step
          faces.push(here, here - 1, here - line, here - 1, here - line - 1, here - line)
        }
      }
    }
  })
  return { width, height, deepest, points, normals, looks, faces }
}

/** Draws the product as a solid body on its own canvas. Returns null when the browser cannot do this. */
function createSolid(image: HTMLImageElement, pack: Pack) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  const mesh = gl && buildMesh(image, pack)
  if (!gl || !mesh) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  for (const [name, values] of [['place', mesh.points], ['normal', mesh.normals], ['look', mesh.looks]] as const) {
    const slot = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.faces), gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.enable(gl.DEPTH_TEST)
  // Room around the photo for the sides that come into view.
  const reach = Math.hypot(mesh.width / 2, mesh.deepest) + 2
  const tall = mesh.height / 2 + mesh.deepest * 0.45 + 2
  const length = Math.hypot(...LIGHT)
  gl.uniform3f(gl.getUniformLocation(program, 'size'), reach, tall, Math.hypot(reach, tall) * 1.1)
  gl.uniform3f(gl.getUniformLocation(program, 'light'), LIGHT[0] / length, LIGHT[1] / length, LIGHT[2] / length)
  const turnSlot = gl.getUniformLocation(program, 'turn')
  const wide = (reach * 2) / mesh.width
  const high = (tall * 2) / mesh.height
  Object.assign(canvas.style, { position: 'absolute', maxWidth: 'none', width: `${wide * 100}%`, height: `${high * 100}%`, left: `${(1 - wide) * 50}%`, top: `${(1 - high) * 50}%` })
  return {
    canvas,
    draw(yaw: number, pitch: number) {
      const dots = Math.min(2, window.devicePixelRatio || 1)
      const width = Math.max(1, Math.round(canvas.clientWidth * dots))
      const height = Math.max(1, Math.round(canvas.clientHeight * dots))
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
      gl.viewport(0, 0, width, height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform2f(turnSlot, (yaw * Math.PI) / 180, (pitch * Math.PI) / 180)
      gl.drawElements(gl.TRIANGLES, mesh.faces.length, gl.UNSIGNED_INT, 0)
    },
    end() { canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

/** The whole product with its depth, made from its photo. Until it is ready, and in old browsers, the photo itself shows. */
export function SolidProduct({ pack, alt, className, turn, box }: { pack: Pack; alt: string; className: string; turn: Ref<Turn>; box?: Ref<HTMLSpanElement> }) {
  const holder = useRef<HTMLSpanElement>(null)
  const photo = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const image = photo.current
    const place = holder.current
    if (!image || !place) return
    let solid: ReturnType<typeof createSolid> = null
    let gone = false
    let yaw = 0
    let pitch = 0
    const show: Turn = (side, forward = 0) => { yaw = side; pitch = forward; solid?.draw(yaw, pitch) }
    if (typeof turn === 'function') turn(show); else if (turn) turn.current = show
    const ready = () => {
      if (gone || solid) return
      try { solid = createSolid(image, pack) } catch { solid = null }
      if (!solid) return
      place.append(solid.canvas)
      solid.draw(yaw, pitch)
      image.style.opacity = '0'
    }
    if (image.complete && image.naturalWidth) ready(); else image.addEventListener('load', ready)
    const watch = new ResizeObserver(() => solid?.draw(yaw, pitch))
    watch.observe(place)
    return () => {
      gone = true
      watch.disconnect()
      image.removeEventListener('load', ready)
      image.style.opacity = ''
      solid?.end()
    }
  }, [pack, turn])

  return (
    <span ref={box} className={className}>
      <span ref={holder} className="relative block size-full">
        <img ref={photo} src={pack.photo} alt={alt} width={pack.width} height={pack.height} draggable={false} className="block size-full max-w-none" />
      </span>
    </span>
  )
}
