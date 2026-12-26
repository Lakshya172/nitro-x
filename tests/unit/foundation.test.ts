import { describe, expect, it } from 'vitest'
import { profiles, renderScale } from '../../src/config/quality'
import { buildPrototype } from '../../src/engine/prototype'
import { tuning } from '../../src/game/contracts'
import { Box3, Mesh, Vector3 } from 'three'

describe('graphics profiles', () => {
  it('keeps each profile within its DPR cap and the backing buffer budget', () => {
    for (const key of Object.keys(profiles) as Array<keyof typeof profiles>) {
      expect(renderScale(800, 400, 4, key)).toBe(profiles[key].pixelRatio)
      expect(renderScale(800, 400, 0.9, key)).toBe(0.9)
      const ratio = renderScale(3840, 2160, 3, key)
      expect(Math.round(3840 * 2160 * ratio ** 2)).toBeLessThanOrEqual(4_194_304)
    }
  })
  it('batches the prototype and keeps its dimensions in metres', () => {
    const { car } = buildPrototype()
    const size = new Box3().setFromObject(car).getSize(new Vector3())
    expect(size.x).toBeCloseTo(4.76, 1)
    expect(size.y).toBeCloseTo(1.24, 1)
    expect(size.z).toBeCloseTo(2.38, 1)
    expect(car.children.length).toBeLessThanOrEqual(14)
    for (const mesh of car.children) {
      expect(mesh).toBeInstanceOf(Mesh)
      if (mesh instanceof Mesh) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  })
})
it('initializes the Rapier WASM dependency outside the browser entry point', async () => {
  const { default: rapier } = await import('@dimforge/rapier3d-compat')
  await rapier.init()
  const world = new rapier.World({ x: 0, y: -9.81, z: 0 })
  try {
    world.timestep = 1 / tuning.stepHz
    world.step()
    expect(world.timestep).toBeCloseTo(1 / 60)
  } finally {
    world.free()
  }
})
