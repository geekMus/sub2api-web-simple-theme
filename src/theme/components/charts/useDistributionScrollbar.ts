import { useResizeObserver } from '@vueuse/core'
import { shallowRef } from 'vue'

export function useDistributionScrollbar() {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)
  const distributionScrollbar = shallowRef('0px')

  useResizeObserver(distributionBody, ([{ target }]) => {
    const body = target as HTMLTableSectionElement
    distributionScrollbar.value = (body.offsetWidth - body.clientWidth) + 'px'
  })

  return { distributionBody, distributionScrollbar }
}
