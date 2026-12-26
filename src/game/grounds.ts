// A closed stadium-shaped proving ground. Forward at spawn is world -Z.
export const course = { radius: 64, halfWidth: 11, near: 62, far: -308 }
const { radius, halfWidth, near, far } = course
export interface Barrier {
  x: number
  z: number
  yaw: number
  length: number
  width: number
  kind: 'wall' | 'impact'
}
export function boundaries() {
  const boxes: Barrier[] = []
  for (const side of [-1, 1]) {
    for (const x of [side * halfWidth, 2 * radius + side * halfWidth])
      boxes.push({
        x,
        z: (near + far) / 2,
        yaw: 0,
        length: near - far + 0.1,
        width: 0.65,
        kind: 'wall',
      })
    const count = 48
    for (const end of [near, far]) {
      const r = radius + halfWidth * side
      for (let i = 0; i < count; i++) {
        const yaw = ((i + 0.5) * Math.PI) / count + (end === far ? Math.PI : 0)
        boxes.push({
          x: radius - r * Math.cos(yaw),
          z: end + r * Math.sin(yaw),
          yaw,
          length: 2 * r * Math.tan(Math.PI / (2 * count)) + 0.08,
          width: 0.65,
          kind: 'wall',
        })
      }
    }
  }
  for (const [x, z] of [
    [-7, -110],
    [7, -165],
    [2 * radius - 7, -185],
    [2 * radius + 7, -75],
  ] as const)
    boxes.push({ x, z, yaw: 0, length: 3, width: 5, kind: 'impact' })
  return boxes
}
export const barriers = boundaries()
