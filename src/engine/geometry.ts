import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point = [number, number, number]

// Bake static details by finish so each material needs only one draw per pass.
export class Model {
  private batches = new Map<T.Material, T.BufferGeometry[]>()

  add(
    mat: T.Material,
    geometry: T.BufferGeometry,
    [x, y, z]: Point = [0, 0, 0],
    rotation: Point = [0, 0, 0],
  ) {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    mesh.deleteAttribute('uv')
    mesh.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(x, y, z)
    const batch = this.batches.get(mat) ?? []
    batch.push(mesh)
    this.batches.set(mat, batch)
  }

  box(mat: T.Material, size: Point, position: Point, rot?: Point) {
    this.add(mat, new T.BoxGeometry(...size), position, rot)
  }

  line(mat: T.Material, points: Point[], radius = 0.008) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    this.add(mat, new T.TubeGeometry(curve, points.length * 4, radius, 6))
  }

  surface(mat: T.Material, rows: Point[][]) {
    const positions: number[] = []
    const indices: number[] = []
    const width = rows[0]!.length
    for (const [i, row] of rows.entries()) {
      for (const [j, point] of row.entries()) {
        positions.push(...point)
        const k = i * width + j
        if (i && j) indices.push(k - width - 1, k - width, k, k - width - 1, k, k - 1)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    this.add(mat, geometry)
  }

  finish() {
    const group = new T.Group()
    for (const [material, geometries] of this.batches) {
      material.side = T.DoubleSide
      group.add(new T.Mesh(mergeGeometries(geometries), material))
      for (const g of geometries) g.dispose()
    }
    this.batches.clear()
    return group
  }
}
export function sample(count: number) {
  return Array.from({ length: count + 1 }, (_, i) => i / count)
}
