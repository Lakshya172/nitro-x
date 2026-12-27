import { create } from 'zustand'
import type { DisplayOptions } from '../engine/showroom'
export const finishes = [
  ['Volt lime', '#b5ff28'],
  ['Polar white', '#e6e9eb'],
  ['Molten orange', '#ff501b'],
  ['Ion blue', '#308aff'],
  ['Graphite', '#393d45'],
] as const
export const useDisplay = create<DisplayOptions>(() => ({
  quality: window.matchMedia('(pointer: coarse)').matches ? 'automatic' : 'high',
  spin: false,
  color: finishes[0][1],
}))
