import * as T from 'three'
import { barriers, course } from '../game/grounds'
import { lightRig } from './studio'
import type { Quality } from '../config/quality'

function texture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

function sunset() {
  return new T.Mesh(
    new T.SphereGeometry(880, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
    varying vec3 dir;
    void main(){
     dir=position;
     gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
      fragmentShader: `
   varying vec3 dir;
   float hash(vec2 p){return fract(sin(dot(p,vec2(74.7,39.2)))*43758.54);}
   float noise(vec2 p){
    vec2 i=floor(p),s=smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
   }
   void main(){
    vec3 d=normalize(dir);
    float y=max(0.,d.y);
    vec3 col=mix(vec3(1.,.52,.32),vec3(.34,.29,.53),smoothstep(.02,.23,y));
    col=mix(col,vec3(.045,.084,.19),smoothstep(.12,.54,y));
    float r=distance(d,normalize(vec3(.164,.214,-1.)));
    vec2 p=d.xz*2./(y+.08);
    float cloud=.58*noise(p)+.27*noise(p*2.5)+.15*noise(p*6.);
    col=mix(col,vec3(.19,.16,.33)+.3*exp(-r*3.),smoothstep(.45,.74,cloud)*.7*smoothstep(.05,.3,y));
    col+=vec3(.92,.39,.1)*exp(-r*6.);
    col+=vec3(1.,.93,.63)*(1.-smoothstep(.034,.035,r));
    gl_FragColor=vec4(col,1.);
   }`,
    }),
  )
}

// Every box of the same finish shares one GPU instance batch.
type Box = [number, number, number, number, number, number, number?]
function batch(scene: T.Scene, material: T.Material, items: Box[]) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, items.length)
  const transform = new T.Object3D()
  items.forEach(([x, y, z, w, h, l, yaw = 0], i) => {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, l)
    transform.rotation.y = yaw
    transform.updateMatrix()
    mesh.setMatrixAt(i, transform.matrix)
  })
  scene.add(mesh)
  return mesh
}
const basic = (color: number) => new T.MeshBasicMaterial({ color })
export function createGrounds(scene: T.Scene, quality: Quality) {
  const reduced = quality === 'low' || quality === 'balanced'
  scene.environment = lightRig()
  scene.environmentIntensity = 0.78
  scene.fog = new T.FogExp2(0xc4a5b4, 0.0026)
  scene.add(sunset(), new T.HemisphereLight(0xe8eeff, 0x90849e, 1.65))
  const sun = new T.DirectionalLight(0xffdec1, 1.85)
  sun.position.set(4, 6, -5)
  scene.add(sun)
  let seed = 3446
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const grain = texture(1024, 1024, (ctx) => {
    const data = ctx.createImageData(1024, 1024)
    for (let i = 0; i < data.data.length; i += 4) {
      const v = 30 + rand() * 34 + (rand() > 0.99 ? 26 : 0)
      data.data.set([v - 7, v - 3, v + 7, 255], i)
    }
    ctx.putImageData(data, 0, 0)
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#15122016' : '#aabbdd0d'
      ctx.fillRect(rand() * 1024, rand() * 1024, rand() * 5, rand() * 100)
    }
    for (const x of [80, 156, 405, 495, 650, 722]) {
      ctx.fillStyle = '#11142029'
      ctx.fillRect(x, 0, 18, 1024)
    }
  })
  grain.repeat.set(32, 64)
  const asphalt = new T.Mesh(
    new T.PlaneGeometry(640, 1280),
    new T.MeshStandardMaterial({ map: grain, roughness: 0.87 }),
  )
  asphalt.position.set(0, 0, -120)
  asphalt.rotation.x = -Math.PI / 2
  scene.add(asphalt)
  const walls: Box[] = [],
    green: Box[] = [],
    white: Box[] = [],
    steel: Box[] = [],
    light: Box[] = [],
    glass: Box[] = [],
    warning: Box[] = [],
    curb: Box[] = []
  for (const b of barriers) {
    const { x, z, width, length, yaw } = b
    walls.push([x, 0.726, z, width, 1.46, length, yaw])
    if (b.kind === 'impact') {
      for (let k = -2; k <= 2; k++) {
        warning.push([x + k, 0.755, z, 0.48, 1.48, 3.04])
        white.push([x + k + 0.25, 1.33, z, 0.42, 0.18, 3.05])
      }
      continue
    }
    green.push([x, 1.32, z, 0.698, 0.117, length, yaw], [x, 0.11, z, 0.71, 0.049, length, yaw])
    steel.push([x, 1.46, z, 0.74, 0.072, length, yaw])
    for (const side of [-1, 1]) {
      const dx = side * Math.cos(yaw),
        dz = -side * Math.sin(yaw)
      white.push([x + 1.71 * dx, 0.014, z + 1.71 * dz, 0.15, 0.015, length * 1.04, yaw])
      curb.push([x + 1.02 * dx, 0.008, z + 1.02 * dz, 1.12, 0.01, length * 1.025, yaw])
    }
  }
  batch(scene, new T.MeshStandardMaterial({ color: 0x242837, roughness: 0.78 }), walls)
  for (const offset of [0, course.radius * 2]) {
    for (let z = -303; z < 62; z += 10) {
      for (const side of [-1, 1]) {
        white.push([offset + side * 3.45, 0.022, z, 0.135, 0.012, 4])
        white.push([offset + side * 9.78, 0.023, z, 0.92, 0.01, 4.95])
        steel.push([offset + side * 11, 1.55, z, 0.79, 1.22, 0.2])
      }
    }
    for (let i = 0; i < 9; i++) {
      const z = (offset ? -36 : -245) + (offset ? 1 : -1) * i * 6
      white.push([offset, 0.024, z, 18, 0.009, 0.19])
    }
  }
  for (let i = 0; i < 40; i++)
    white.push([-8.77 + i * 0.45, 0.03, -12 + (i % 2) * 0.45, 0.45, 0.01, 0.45])
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * 5.72,
        z = 4 - i * 9
      white.push(
        [x, 0.021, z, 2.9, 0.012, 0.115],
        [x - 1.4, 0.021, z + 0.57, 0.12, 0.012, 1.15],
        [x + 1.4, 0.021, z + 0.57, 0.12, 0.012, 1.15],
      )
    }
  }
  // Light standards, covered pit boxes and vertical track markers.
  for (const x of [-12, 12, 116, 140]) {
    const side = x === -12 || x === 116 ? 1 : -1
    for (let z = -315; z < 62; z += 32) {
      steel.push([x, 4.65, z, 0.22, 9.3, 0.22], [x + side * 1.75, 9.25, z, 3.68, 0.2, 0.44])
      light.push([x + side * 2.1, 9.11, z, 2.9, 0.087, 0.38])
      green.push([x + side * 0.122, 5, z, 0.05, 3, 0.13])
    }
  }
  for (let j = 0; j < 9; j++) {
    const z = 10 - 14 * j
    steel.push(
      [-22, 3.6, z, 16, 7, 13.98],
      [-21.5, 7.23, z, 18.6, 0.3, 14],
      [-21, 4.32, z, 17, 0.2, 14],
    )
    glass.push([-13.9, 5.71, z, 0.28, 2.22, 13.37], [-13.9, 2.65, z, 0.35, 2.65, 12.9])
    light.push([-12.14, 7.22, z, 0.1, 0.11, 13.47], [-13.5, 4.15, z, 0.14, 0.08, 13.4])
    for (let k = -5; k <= 5; k += 1.5) steel.push([-13.65, 5.6, z + k, 0.24, 2.36, 0.065])
  }
  for (let z = 12; z > -160; z -= 8) {
    steel.push([14.8, 3.6, z, 0.23, 7.2, 0.18])
    green.push([14.8, 5.58, z - 0.89, 0.09, 3.25, 1.63])
    for (const y of [4.84, 5.43, 6.02]) steel.push([14.8, y, z - 0.9, 0.13, 0.32, 1.62])
  }
  const sign = texture(1536, 192, (ctx) => {
    ctx.fillStyle = '#101320'
    ctx.fillRect(0, 0, 1536, 192)
    ctx.fillStyle = '#f3f7ff'
    ctx.font = '900 114px Orbitron, Arial'
    ctx.textAlign = 'center'
    ctx.transform(1, 0, -0.2, 1, 16, 0)
    ctx.fillText('NITRO', 701, 139)
    ctx.fillStyle = '#b5ff28'
    ctx.fillText('-X', 977, 139)
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 46, 0, 22, 192)
      ctx.fillRect(1192 + i * 46, 0, 22, 192)
    }
  })
  const signMaterial = new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide })
  for (const [x, z] of [
    [0, -28],
    [0, -237],
    [128, -130],
  ] as const) {
    for (const side of [-1, 1]) steel.push([x + side * 11, 3.3, z, 0.85, 6.6, 1.1])
    steel.push([x, 7.14, z, 23, 2.85, 0.8])
    green.push([x, 5.73, z, 22.98, 0.11, 1.03])
    const board = new T.Mesh(new T.PlaneGeometry(22.84, 2.57), signMaterial)
    board.position.set(x, 7.16, z + (x ? -0.43 : 0.43))
    if (x) board.rotation.y = Math.PI
    scene.add(board)
  }
  const chevrons = texture(512, 128, (ctx) => {
    ctx.fillStyle = '#101322'
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = '#bbff25'
    ctx.lineWidth = 30
    for (let x = 0; x < 512; x += 128) {
      ctx.beginPath()
      ctx.moveTo(x + 26, 0)
      ctx.lineTo(x + 94, 64)
      ctx.lineTo(x + 26, 128)
      ctx.stroke()
    }
  })
  const arrows = new T.MeshBasicMaterial({ map: chevrons })
  for (const end of [course.near, course.far]) {
    for (let i = 0; i < 12; i++) {
      const angle = ((i + 0.5) * Math.PI) / 12 + (end === course.near ? Math.PI : 0)
      const board = new T.Mesh(new T.PlaneGeometry(9, 2.25), arrows)
      board.position.set(64 - 75 * Math.cos(angle), 2.63, end - 75 * Math.sin(angle))
      board.rotation.y = Math.PI / 2 - angle
      scene.add(board)
    }
  }
  const windows = texture(256, 512, (ctx) => {
    ctx.fillStyle = '#222339'
    ctx.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 256; i += 10)
      for (let j = 0; j < 512; j += 10) {
        ctx.fillStyle = rand() > 0.8 ? (rand() > 0.3 ? '#98cffa' : '#ffc798') : '#383858'
        ctx.fillRect(i, j, 7, 4)
      }
  })
  const skyline: Box[] = []
  for (let i = 0; i < (reduced ? 94 : 190); i++) {
    const x = rand() * 560 - 204,
      z = rand() * 790 - 520
    if (x > -39 && x < 168 && z > -406 && z < 157) continue
    const w = 12 + rand() * 24,
      h = 12 + rand() ** 2 * 86
    skyline.push([x, h / 2, z, w, h, w * 0.86])
    steel.push([x, h + 1, z, w * 0.58, 2, w * 0.54])
    light.push([x, h - 0.82, z, w + 0.01, 0.54, w * 0.86 + 0.01])
  }
  batch(scene, new T.MeshBasicMaterial({ map: windows }), skyline)
  batch(scene, basic(0x1d2131), steel)
  batch(scene, basic(0xacff23), green)
  batch(scene, basic(0xc9cddd), white)
  batch(scene, basic(0xddfaff), light)
  batch(scene, basic(0xff582b), warning)
  batch(scene, basic(0x557c12), curb)
  batch(scene, basic(0x384c68), glass)
}
