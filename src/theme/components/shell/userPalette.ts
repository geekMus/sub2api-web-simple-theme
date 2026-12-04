import { watch } from 'vue'
import { createGlobalState, useLocalStorage } from '@vueuse/core'
import { applyPaletteChange } from '@/utils/theme-transition'

export const paletteOptions = ['blue', 'lime', 'iris'] as const
export type UserPalette = typeof paletteOptions[number]

export const useUserPalette = createGlobalState(() => {
  // Keep preferences saved by the original console picker.
  const palette = useLocalStorage<UserPalette>('st-console-palette', 'blue', {
    writeDefaults: false,
    serializer: {
      read: (value) => value === 'lime' || value === 'iris' ? value : 'blue',
      write: (value) => value,
    },
  })

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    const apply = (value: UserPalette) => {
      root.classList.toggle('st-palette-lime', value === 'lime')
      root.classList.toggle('st-palette-iris', value === 'iris')
    }
    apply(palette.value)
    watch(palette, (value) => applyPaletteChange(() => apply(value)), { flush: 'sync' })
  }

  return palette
})
