import * as T from 'three'
import { circuit, deck, ribbon, type Strip } from '../game/grounds'

export function canvasMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}
export function randomSource() {
  let seed = 87211
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function film() {
  const random = randomSource()
  return canvasMap(1024, 1024, (ctx) => {
    const data = ctx.createImageData(1024, 1024)
    for (let i = 0; i < data.data.length; i += 4) {
      const grain = 30 + random() * 125 + (random() > 0.97 ? 68 : 0)
      data.data[i] = grain
      data.data[i + 1] = grain
      data.data[i + 2] = grain
      data.data[i + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    for (let j = 0; j < 8200; j++) {
      ctx.fillStyle = random() > 0.4 ? '#0b0a121e' : '#d9e9ff0e'
      ctx.fillRect(random() * 1024, random() * 1024, random() * 10, random() * 64)
    }
    for (const x of [143, 220, 468, 544, 789, 867]) {
      for (let k = 0; k < 32; k++) {
        ctx.fillStyle = '#0607100b'
        ctx.fillRect(x + random() * 20 - 10, 0, random() * 13, 1024)
      }
    }
  })
}

export function stripMesh(data: Strip, material: T.Material) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(data.positions, 3))
  geo.setAttribute('uv', new T.BufferAttribute(data.uv, 2))
  geo.setIndex(new T.BufferAttribute(data.indices, 1))
  geo.computeVertexNormals()
  // Copy an averaged normal to both rows at the UV seam.
  const n = geo.getAttribute('normal')
  for (let i = 0; i < 2; i++) {
    const last = n.count - 2 + i
    const v = new T.Vector3()
      .fromBufferAttribute(n, i)
      .add(new T.Vector3().fromBufferAttribute(n, last))
      .normalize()
    n.setXYZ(i, v.x, v.y, v.z)
    n.setXYZ(last, v.x, v.y, v.z)
  }
  return new T.Mesh(geo, material)
}

export function addRoad(scene: T.Scene) {
  const quality = { value: 2 }
  const [start, end] = circuit.spec.tunnel
  const material = new T.ShaderMaterial({
    uniforms: {
      asphalt: { value: film() },
      quality,
      halfWidth: { value: circuit.halfWidth },
      tunnel: { value: new T.Vector2(start, end) },
      lengthM: { value: circuit.length },
      repeats: { value: deck.road.uv.at(-1) },
    },
    vertexShader: `
  varying vec2 coords;
  varying vec3 pos;
  varying vec3 N;
  void main(){coords=uv;pos=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
  `,
    fragmentShader: `
  varying vec2 coords;
  varying vec3 pos;
  varying vec3 N;
  uniform sampler2D asphalt;
  uniform float quality,lengthM,repeats,halfWidth;
  uniform vec2 tunnel;
  float stripe(float d,float r){float aa=max(.008,fwidth(d)*.7);return 1.-smoothstep(r-aa,r+aa,d);}
  void main(){
    float s=coords.y*lengthM/repeats;
    float x=(coords.x*2.-1.)*halfWidth;
    float edge=halfWidth-abs(x);
    float dist=length(cameraPosition-pos);
    float dark=smoothstep(tunnel.x-6.,tunnel.x+6.,s)*(1.-smoothstep(tunnel.y-6.,tunnel.y+6.,s));
    float grit=texture2D(asphalt,coords).r;
    if(quality>0.)grit+=.48*texture2D(asphalt,coords*vec2(5.,3.)).r;
    vec3 col=vec3(.145,.158,.219)*(.68+grit*1.77);
    col*=mix(1.,.49,dark);
    vec3 ray=normalize(pos-cameraPosition);
    vec3 r=reflect(ray,normalize(N));
    float flare=exp(-abs(r.x-.21+grit*.08)*12.)*smoothstep(.35,1.,-r.z);
    float lamps=pow(.5+.5*cos(s*.34),5.);
    float ripple=clamp(grit*2.95,.04,1.);
    col+=vec3(.38,.21,.16)*flare*ripple*(1.-dark);
    col+=vec3(.09,.125,.235)*lamps*ripple*(.42+1.3*dark);
    if(quality>=2.){
      float city=texture2D(asphalt,vec2(r.x*1.6,r.z*.05+grit*.026)).r;
      col+=city*vec3(.19,.21,.35)*ripple;
    }
    col+=vec3(.21,.48,.016)*exp(-edge*.65)*ripple;
    col+=vec3(.05,.3,.64)*dark*exp(-abs(edge-4.)*.62)*ripple;
    float dash=smoothstep(.05,.16,fract(coords.y*2.))*(1.-smoothstep(.5,.58,fract(coords.y*2.)));
    float markings=max(stripe(abs(edge-1.49),.09),stripe(abs(abs(x)-3.55),.076)*dash);
    float kerb=1.-smoothstep(1.14,1.18,edge);
    vec3 curbColor=mix(vec3(.08,.095,.125),vec3(.75,.81,.84),step(.5,fract(coords.y*4.)));
    col=mix(col,curbColor*(.74+grit),kerb);
    col=mix(col,vec3(.85,.88,.92)*(.68+grit),markings);
    col=mix(col,vec3(.235,.225,.32),1.-exp(-dist*dist*.000024));
    gl_FragColor=vec4(col,1.);
  }`,
  })
  scene.add(stripMesh(deck.road, material))
  const wallMap = canvasMap(1024, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#090e1d')
    g.addColorStop(0.28, '#313449')
    g.addColorStop(1, '#0e111c')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 1024, 128)
    ctx.fillStyle = '#060917'
    for (let i = 0; i < 1024; i += 256) {
      ctx.fillRect(i, 0, 4, 128)
      ctx.fillRect(i + 24, 48, 12, 12)
    }
    ctx.fillStyle = '#adb1c5'
    ctx.fillRect(0, 111, 1024, 3)
  })
  wallMap.center.set(0.5, 0.5)
  wallMap.rotation = Math.PI / 2
  const wall = new T.MeshBasicMaterial({ map: wallMap, side: T.DoubleSide })
  const bright = new T.MeshBasicMaterial({ color: 0xa3ff26, side: T.DoubleSide })
  const top = new T.MeshBasicMaterial({ color: 0x657285, side: T.DoubleSide })
  // Additive feathering stays local to the rail, avoiding a full-frame bloom pass.
  const glow = new T.MeshBasicMaterial({
    forceSinglePass: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    map: canvasMap(64, 4, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 64, 0)
      g.addColorStop(0, '#b5ff2800')
      g.addColorStop(0.5, '#b5ff28ab')
      g.addColorStop(1, '#b5ff2800')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 4)
    }),
  })
  scene.add(stripMesh(deck.left, wall), stripMesh(deck.right, wall))
  const fascia = new T.MeshBasicMaterial({ color: 0x171b31, side: T.DoubleSide })
  const halos: T.Mesh[] = []
  for (const sign of [-1, 1]) {
    const e = sign * circuit.halfWidth
    const face = e - sign * 0.035
    scene.add(
      stripMesh(ribbon(circuit, e, e, -2.6, -0.2), fascia),
      stripMesh(ribbon(circuit, e, e + sign * 0.36, 1.48), top),
      stripMesh(ribbon(circuit, face, face, 1.19, 1.34), bright),
      stripMesh(ribbon(circuit, face, face, 0.075, 0.126), bright),
    )
    const flare = stripMesh(ribbon(circuit, face, face, 0.82, 1.7), glow)
    scene.add(flare)
    halos.push(flare)
  }
  return (tier: number) => {
    quality.value = tier
    glow.opacity = tier === 3 ? 0.95 : 0.6
    for (const h of halos) h.visible = tier >= 2
  }
}
