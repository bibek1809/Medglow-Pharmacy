/**
 * Gold and pale blue dust that forms one shape after another: the logo, foam bubbles, a serum drop,
 * a swirl of cream and the sun. Plain WebGL, so no extra package has to be downloaded.
 */
export type DustView = {
  shape: number // 0 to 4; 1.5 is halfway between the second and the third shape
  time: number // seconds
  centre: [number, number] // middle of the shape, in pixels from the top left
  radius: number // size of the shape, in pixels
  pointer: [number, number]
}

const VERTEX = `
attribute vec3 a; attribute vec3 b; attribute vec4 h;
uniform float k, T, radius, dpr; uniform vec2 size, centre, pointer;
varying vec4 tint;
void main() {
  float own = clamp(k * 1.45 - h.x * 0.45, 0.0, 1.0);
  own = own * own * (3.0 - 2.0 * own);
  vec3 p = mix(a, b, own);
  float loose = sin(own * 3.14159);
  float turn = loose * (1.1 + h.y);
  p.xy = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xy * (1.0 + loose * (h.z - 0.35) * 0.9);
  p += 0.016 * vec3(sin(T * 0.9 + h.x * 40.0), cos(T * 0.7 + h.y * 40.0), sin(T * 0.8 + h.z * 40.0));
  float sway = 0.32 * sin(T * 0.35);
  p.xz = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * p.xz;
  float near = 3.4 / (3.4 - p.z);
  vec2 at = centre + vec2(p.x, -p.y) * radius * near;
  vec2 away = at - pointer;
  float reach = radius * 0.3;
  at += normalize(away + 0.001) * reach * 0.45 * exp(-dot(away, away) / (reach * reach));
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
  gl_PointSize = dpr * (1.7 + 3.6 * h.w * h.w * h.w) * near * clamp(radius / 260.0, 0.75, 1.3);
  float twinkle = 0.6 + 0.4 * sin(T * (1.0 + h.y * 2.0) + h.z * 60.0);
  vec3 gold = mix(vec3(0.86, 0.64, 0.30), vec3(1.0, 0.90, 0.68), h.w);
  vec3 colour = h.y > 0.74 ? vec3(0.50, 0.70, 0.95) : gold;
  tint = vec4(colour, twinkle * (0.62 + 0.6 * h.w) * clamp(near, 0.5, 1.2));
}`
const FRAGMENT = `
precision mediump float;
varying vec4 tint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float light = smoothstep(1.0, 0.1, d) * tint.a;
  gl_FragColor = vec4(tint.rgb * light, light);
}`

/** The same "random" numbers on every visit. */
function randomFrom(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
}
type Point = [number, number, number]
const TURN = Math.PI * 2

function onBall(random: () => number, radius: number): Point {
  const z = random() * 2 - 1
  const angle = random() * TURN
  const flat = Math.sqrt(1 - z * z)
  return [Math.cos(angle) * flat * radius, Math.sin(angle) * flat * radius, z * radius]
}

// x, y, depth, size of each foam bubble. The middle stays free for the product.
const BUBBLES = [[-0.8, 0.5, 0.1, 0.3], [-0.95, -0.15, -0.2, 0.2], [-0.62, -0.72, 0.25, 0.26], [0.82, 0.62, -0.1, 0.24], [0.98, 0.05, 0.2, 0.32], [0.7, -0.7, 0, 0.36], [-0.45, 0.98, -0.2, 0.15], [0.42, 1.02, 0.1, 0.18], [-0.98, 0.92, 0, 0.1], [0.1, -1.05, 0.2, 0.13], [1.12, -0.42, -0.2, 0.1], [-1.15, 0.2, 0.1, 0.09]]

const SHAPES: ((random: () => number) => Point)[] = [
  // Used until the logo picture has loaded: a ring.
  (random) => { const angle = random() * TURN; const wide = 0.92 + (random() - 0.5) * 0.12; return [Math.cos(angle) * wide, Math.sin(angle) * wide, (random() - 0.5) * 0.15] },
  // Foam
  (random) => {
    let pick = random() * BUBBLES.reduce((sum, bubble) => sum + bubble[3], 0)
    const [x, y, z, size] = BUBBLES.find((bubble) => (pick -= bubble[3]) <= 0) || BUBBLES[0]
    // Mostly the rim, the way light catches a soap bubble.
    if (random() < 0.62) { const angle = random() * TURN; const rim = size * (0.97 + random() * 0.05); return [x + Math.cos(angle) * rim, y + Math.sin(angle) * rim, z] }
    const [bx, by, bz] = onBall(random, size)
    return [x + bx, y + by, z + bz]
  },
  // A drop of serum around the bottle
  (random) => {
    const along = Math.acos(1 - 2 * random())
    const angle = random() * TURN
    const wide = Math.sin(along) * Math.pow(Math.sin(along / 2), 1.5) * 1.12
    const inside = random() < 0.9 ? 1 : random()
    return [Math.cos(angle) * wide * inside, Math.cos(along) * 1.16 + 0.1, Math.sin(angle) * wide * inside]
  },
  // Cream that swirls upwards
  (random) => {
    const along = random()
    const angle = along * TURN * 3 + 0.6
    const wide = 1.12 - along * 0.5
    const band = (random() + random() - 1) * 0.13 * Math.sin(along * Math.PI)
    const depth = Math.sin(angle) * wide
    // Tilted towards the visitor, so the turns show as ovals.
    return [Math.cos(angle) * wide, along * 1.9 - 0.95 + band - depth * 0.24, depth * 0.85]
  },
  // The sun
  (random) => {
    if (random() < 0.58) return onBall(random, 0.5)
    const ray = Math.floor(random() * 14)
    const long = ray % 2 ? 0.2 : 0.42
    const along = random()
    const angle = (ray / 14) * TURN + (random() - 0.5) * 0.11 * (1 - along)
    const wide = 0.62 + along * long
    return [Math.cos(angle) * wide, Math.sin(angle) * wide, (random() - 0.5) * 0.06]
  },
]

/** Points spread over the dark parts of the logo picture. */
async function logoPoints(address: string) {
  const picture = new Image()
  picture.src = address
  await picture.decode()
  const side = 150
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []
  context.fillStyle = '#fff'
  context.fillRect(0, 0, side, side)
  context.drawImage(picture, 0, 0, side, side)
  const { data } = context.getImageData(0, 0, side, side)
  const found: [number, number][] = []
  for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
    const at = (y * side + x) * 4
    if (data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11 < 205) found.push([(x / side) * 2 - 1, 1 - (y / side) * 2])
  }
  return found
}

export function createDust(canvas: HTMLCanvasElement, count: number, logo: string) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  if (!program) return null
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)

  const fill = (data: Float32Array) => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    return buffer
  }
  // One grain in nine is loose dust that fills the whole background.
  const isLoose = (index: number) => index % 9 === 0
  const shapeBuffer = (shape: (random: () => number) => Point, seed: number) => {
    const random = randomFrom(seed)
    const loose = randomFrom(99)
    const data = new Float32Array(count * 3)
    for (let index = 0; index < count; index += 1) data.set(isLoose(index) ? [(loose() - 0.5) * 8, (loose() - 0.5) * 4.6, (loose() - 0.5) * 2] : shape(random), index * 3)
    return fill(data)
  }
  const buffers = SHAPES.map((shape, index) => shapeBuffer(shape, 11 + index * 7))
  const random = randomFrom(5)
  const own = fill(Float32Array.from({ length: count * 4 }, random))
  logoPoints(logo).then((points) => {
    if (points.length < 50 || gl.isContextLost()) return
    gl.deleteBuffer(buffers[0])
    buffers[0] = shapeBuffer((next) => { const [x, y] = points[Math.floor(next() * points.length)]; return [x + (next() - 0.5) * 0.014, y + (next() - 0.5) * 0.014, (next() - 0.5) * 0.1] }, 3)
  }).catch(() => { /* the ring stays */ })

  const place = (name: string) => gl.getUniformLocation(program, name)
  const uniform = { k: place('k'), T: place('T'), radius: place('radius'), dpr: place('dpr'), size: place('size'), centre: place('centre'), pointer: place('pointer') }
  const attribute = (name: string, buffer: WebGLBuffer | null, size: number) => {
    const at = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0)
  }

  return {
    draw({ shape, time, centre, radius, pointer }: DustView) {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr) }
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const from = Math.min(buffers.length - 2, Math.max(0, Math.floor(shape)))
      attribute('a', buffers[from], 3)
      attribute('b', buffers[from + 1], 3)
      attribute('h', own, 4)
      gl.uniform1f(uniform.k, shape - from)
      gl.uniform1f(uniform.T, time)
      gl.uniform1f(uniform.radius, radius)
      gl.uniform1f(uniform.dpr, dpr)
      gl.uniform2f(uniform.size, width, height)
      gl.uniform2f(uniform.centre, ...centre)
      gl.uniform2f(uniform.pointer, ...pointer)
      gl.drawArrays(gl.POINTS, 0, count)
    },
    stop() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
