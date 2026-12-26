import * as T from 'three'
import { circuit } from '../game/grounds'
import { canvasMap, randomSource } from './circuit'

function dusk() {
  const mesh = new T.Mesh(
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
   float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 p){
    vec2 i=floor(p),s=smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
   }
   void main(){
    vec3 d=normalize(dir);
    float y=max(0.,d.y);
    vec3 col=mix(vec3(.99,.54,.36),vec3(.32,.27,.57),smoothstep(.01,.205,y));
    col=mix(col,vec3(.022,.049,.16),smoothstep(.13,.47,y));
    float r=distance(d,normalize(vec3(.17,.167,-1.)));
    vec2 p=d.xz*vec2(2.4,7.9)/(y+.22);
    float cloud=.52*noise(p)+.28*noise(p*2.5)+.14*noise(p*6.)+.06*noise(p*14.);
    col=mix(col,vec3(.115,.135,.29)+.34*exp(-r*4.),smoothstep(.4,.71,cloud)*.67*smoothstep(.028,.26,y));
    col+=vec3(.92,.39,.18)*exp(-r*7.);
    col+=vec3(1.,.93,.63)*(1.-smoothstep(.031,.032,r));
    gl_FragColor=vec4(mix(vec3(.16,.14,.23),col,smoothstep(-.035,0.,d.y)),1.);
   }`,
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

export type Box = [number, number, number, number, number, number, number?, number?]
export function batch(scene: T.Scene, material: T.Material, items: Box[]) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, items.length)
  const transform = new T.Object3D()
  items.forEach(([x, y, z, w, h, l, yaw = 0, roll = 0], i) => {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, l)
    transform.rotation.set(0, yaw, roll, 'YXZ')
    transform.updateMatrix()
    mesh.setMatrixAt(i, transform.matrix)
  })
  scene.add(mesh)
  return mesh
}
export const basic = (color: number) => new T.MeshBasicMaterial({ color })
function facade(index: number) {
  const random = randomSource()
  return canvasMap(512, 1024, (ctx) => {
    const shade = ctx.createLinearGradient(0, 0, 400, 1000)
    shade.addColorStop(0, '#0e172e')
    shade.addColorStop(0.6, '#1b213d')
    shade.addColorStop(1, '#070d1c')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 512, 1024)
    const lit = ['#a5ddff', '#5b80ab', '#ffd09f', '#7094ae', '#ebeafe']
    for (let j = 0; j < 1024; j += 16) {
      const tint = lit[Math.floor(random() * lit.length)]!
      const on = random() > 0.64
      for (let x = 0; x < 512; x += 16) {
        ctx.fillStyle = random() > (on ? 0.44 : 0.92) ? tint : '#30354a'
        ctx.globalAlpha = 0.25 + random() * 0.67
        ctx.fillRect(x + 1, j + 1, 13, 7)
      }
    }
    ctx.globalAlpha = 1
    for (let i = 0; i < 512; i += index === 1 ? 64 : 128) {
      ctx.fillStyle = '#111429'
      ctx.fillRect(i, 0, 7, 1024)
    }
    const accent = ['#42def7', '#c25cff', '#ff6f86'][index]!
    ctx.fillStyle = accent
    ctx.shadowColor = accent
    ctx.shadowBlur = 16
    ctx.fillRect(0, 22, 512, 6)
    if (index !== 2) ctx.fillRect(16, 12, 5, 830)
    if (index === 1) for (let i = 1; i < 5; i++) ctx.fillRect(0, 26 + i * 14, 512, 4)
  })
}
export function skyline(scene: T.Scene) {
  scene.add(dusk())
  const blocks = canvasMap(256, 256, (ctx) => {
    ctx.fillStyle = '#0a0e1d'
    ctx.fillRect(0, 0, 256, 256)
    for (let x = 0; x < 256; x += 64)
      for (let z = 0; z < 256; z += 128) {
        ctx.fillStyle = '#1b1c34'
        ctx.fillRect(x + 5, z + 6, 54, 115)
        ctx.fillStyle = '#5e5172'
        ctx.fillRect(x + 4, z + 8, 1, 102)
        ctx.fillStyle = '#f3a674'
        ctx.fillRect(x + 7, z + 5, 3, 1)
      }
  })
  blocks.repeat.set(32, 32)
  const base = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshBasicMaterial({ map: blocks }))
  base.rotation.x = -Math.PI / 2
  base.position.set(200, -18, -180)
  scene.add(base)
  const random = randomSource()
  const groups: Box[][] = [[], [], []]
  const roof: Box[] = [],
    antenna: Box[] = [],
    detail: Box[] = [],
    district: Box[] = []
  for (let x = -440; x < 865; x += 43)
    for (let z = -910; z < 600; z += 43) {
      const px = x + random() * 15,
        pz = z + random() * 15
      const setback = Math.abs(circuit.project(px, pz).offset)
      if (setback < 55 || random() < 0.26) continue
      const w = 15 + random() * 19,
        h = 25 + Math.pow(random(), 2) * Math.min(192, setback * 0.96)
      if (setback > 300) {
        district.push([px, h * 0.5 - 22, pz, w, h + 40, w])
        continue
      }
      const k = Math.floor(random() * 3)
      groups[k]!.push([px, h * 0.5 - 10, pz, w, h + 20, w * 0.92])
      roof.push(
        [px, h + 0.7, pz, w + 0.4, 1.4, w * 0.92 + 0.4],
        [px, h + 2.4, pz, w * 0.69, 2.4, w * 0.62],
      )
      if (h > 84) {
        antenna.push([px, h + 10, pz, 0.53, 19, 0.53])
        detail.push([px, h + 19, pz, 0.72, 1.8, 0.72])
      }
    }
  const far = batch(scene, basic(0x111a34), district)
  const rooftops = batch(scene, basic(0x131628), roof)
  const aerial = batch(scene, basic(0x131628), antenna)
  const beacons = batch(scene, basic(0xff485d), detail)
  groups.forEach((items, i) => batch(scene, new T.MeshBasicMaterial({ map: facade(i) }), items))

  return (tier: number) => {
    far.visible = tier > 0
    rooftops.visible = tier > 0
    aerial.visible = beacons.visible = tier >= 2
  }
}
