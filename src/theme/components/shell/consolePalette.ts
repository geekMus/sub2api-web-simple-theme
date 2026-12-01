import { onBeforeUnmount, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'

export type ConsolePalette = 'blue' | 'lime' | 'iris'

const paletteClasses = ['st-palette-lime', 'st-palette-iris']

export function useConsolePalette() {
  const palette = useLocalStorage<ConsolePalette>('st-console-palette', 'blue', {
    writeDefaults: false,
    serializer: {
      read: (value) => value === 'lime' || value === 'iris' ? value : 'blue',
      write: (value) => value,
    },
  })

  // The console mounts once across route changes. Charts already watch the root class.
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    watch(palette, (value) => {
      root.classList.toggle('st-palette-lime', value === 'lime')
      root.classList.toggle('st-palette-iris', value === 'iris')
    }, { immediate: true, flush: 'sync' })
    onBeforeUnmount(() => root.classList.remove(...paletteClasses))
  }

  return palette
}
