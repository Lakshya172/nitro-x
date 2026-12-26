import * as T from 'three'

// HDR strip lights for the bodywork and glass, independent of camera position.
export function lightRig() {
  const width = 512,
    height = 256
  const data = new Float32Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const azimuth = ((i % width) / width) * Math.PI * 2
    const altitude = (Math.floor(i / width) / height - 0.5) * Math.PI
    const u = Math.abs(Math.sin(azimuth * 3))
    let light = 0.026 + Math.max(0, Math.sin(altitude)) * 0.29
    if (altitude > 0.48 && altitude < 0.64 && u < 0.96) light = 2.4
    if (altitude > 1.08 && altitude < 1.25) light = 1.3
    if (altitude > 0.04 && altitude < 0.19 && u < 0.79) light = 1.0
    if (altitude > -0.39 && altitude < -0.33) light = 0.48
    const windowBand =
      altitude > 0.22 && altitude < 0.32 && Math.cos(azimuth * 18) > 0.57 ? 0.68 : 0
    data.set(
      [light * 0.91 + windowBand * 0.48, light + windowBand * 0.74, light * 1.1 + windowBand, 1],
      i * 4,
    )
  }
  const texture = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.needsUpdate = true
  return texture
}

function wallTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 3072
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  const wash = c.createRadialGradient(1536, 680, 80, 1536, 680, 1536)
  wash.addColorStop(0, '#50595b')
  wash.addColorStop(0.48, '#202629')
  wash.addColorStop(1, '#0b0f12')
  c.fillStyle = wash
  c.fillRect(0, 0, 3072, 1024)
  // Cast concrete joints and anchor points.
  for (let x = 0; x < 3072; x += 384) {
    c.fillStyle = '#060b0d99'
    c.fillRect(x, 0, 3, 1024)
    c.fillStyle = '#fafaff22'
    c.fillRect(x + 3, 0, 2, 1024)
    for (const offset of [24, 360])
      for (const y of [200, 465, 542, 852]) {
        c.beginPath()
        c.arc(x + offset, y, 4, 0, Math.PI * 2)
        c.fillStyle = '#02050488'
        c.fill()
      }
  }
  c.fillStyle = '#080a0a66'
  c.fillRect(0, 504, 3072, 3)
  c.fillRect(0, 882, 3072, 142)
  c.save()
  c.transform(1, 0, -0.49, 1, 430, 0)
  for (const x of [1240, 1410, 1580]) {
    c.fillStyle = '#111519'
    c.fillRect(x, 0, 119, 1024)
  }
  c.restore()
  let seed = 58
  const pixels = c.getImageData(0, 0, 3072, 1024)
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const noise = (seed / 2147483648) * 10
    for (let j = i; j < i + 3; j++) pixels.data[j] = pixels.data[j]! + noise
  }
  c.putImageData(pixels, 0, 0)
  // Recessed light rails at the edges of the bay.
  for (const mirror of [false, true]) {
    c.save()
    if (mirror) c.transform(-1, 0, 0, 1, 3072, 0)
    for (const x of [855, 925, 995]) {
      c.save()
      c.transform(1, 0, -0.49, 1, 309, 0)
      c.fillStyle = '#101418'
      c.fillRect(x - 8, 0, 42, 885)
      c.fillStyle = '#bcff32'
      c.shadowColor = '#a2ff21'
      c.shadowBlur = 73
      c.fillRect(x, 0, 22, 876)
      c.shadowBlur = 17
      c.fillRect(x + 3, 0, 16, 876)
      c.restore()
    }
    c.fillStyle = '#070a0b'
    c.fillRect(0, 930, 3072, 46)
    c.shadowColor = '#e0faff'
    c.shadowBlur = 32
    c.fillStyle = '#ecfcff'
    for (let x = 0; x < 1500; x += 384) c.fillRect(x + 13, 946, 358, 10)
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function createStudio(scene: T.Scene) {
  scene.background = new T.Color(0x090c0d)
  scene.environment = lightRig()
  const key = new T.DirectionalLight(0xfffcf3, 1.28)
  key.position.set(-4, 6, 2)
  const edge = new T.DirectionalLight(0xe2f4ff, 1.4)
  edge.position.set(1, 3, -4)
  scene.add(key, edge, new T.HemisphereLight(0xffffff, 0x777788, 0.56))
  const wall = new T.Mesh(
    new T.PlaneGeometry(22, 22 / 3),
    new T.MeshBasicMaterial({ map: wallTexture() }),
  )
  wall.position.set(0, 11 / 3, -5)
  scene.add(wall)
  const target = new T.WebGLRenderTarget(1, 1)
  const uniforms = {
    reflection: { value: target.texture },
    resolution: { value: new T.Vector2() },
    angle: { value: 0 },
    reflecting: { value: true },
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(100, 100),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
 varying vec3 pos;
 void main(){
  pos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
      fragmentShader: `
 varying vec3 pos;
 uniform sampler2D reflection;
 uniform vec2 resolution;
 uniform float angle;
 uniform bool reflecting;
 float noise(vec2 p) {
  vec3 v=fract(vec3(p.xyx)*.1031);
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
 }
 void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  float grit=noise(floor(pos.xz*390.));
  float mark=noise(floor(pos.xz*vec2(42.,190.)));
  float grain=mark*.45+grit*.55;
  vec3 color=vec3(.017,.020,.022)*(.65+.7*grain);
  float joints=min(abs(fract(pos.x/3.+.5)-.5),abs(fract(pos.z/3.+.5)-.5));
  color*=.65+.35*smoothstep(.0,.002,joints);
  float dist=length(pos.xz);
  float ring=abs(dist-2.98);
  float tick=fract(atan(pos.z,pos.x)*22.9183);
  color+=(1.-smoothstep(.002,.012,ring))*vec3(.19)*grain;
  if(dist>3.023&&dist<3.09&&tick<.12)color+=.12*grain;
  if(reflecting){
    vec2 ripple=(vec2(mark,grit)-.5)*vec2(.004,.011);
    vec3 reflected=vec3(0.);
    for(int i=-3;i<=3;i++){
      reflected+=texture2D(reflection,uv+ripple+vec2(0.,float(i)*.004)).rgb;
    }
    color+=reflected*(.105+grain*.078)/7.;
  }
  vec2 car=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*pos.xz;
  float shadow=length(max(abs(car)-vec2(1.78,.66),0.));
  color*=.034+.966*smoothstep(.12,.92,shadow);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
 }`,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  return { uniforms, floor, target, environment: scene.environment, wall: wall.material.map! }
}
