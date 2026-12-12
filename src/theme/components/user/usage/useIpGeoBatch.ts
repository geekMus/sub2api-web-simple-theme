/**
 * useIpGeoBatch —— IP 归属地批量补全
 * -------------------------------------------------------------
 * 明细表和错误表都要「列出本页所有 IP → 一键补全归属地」，逻辑逐字相同。
 * 传入取 IP 的函数（以及失败回调），返回可直接用在模板里的状态。
 */
import { computed, ref } from 'vue'
import { fetchBatch, getEntry } from '@/utils/ipGeoLookup'

export function useIpGeoBatch(
  ips: () => Array<string | null | undefined>,
  onFail?: () => void,
) {
  const geoIps = computed(() =>
    Array.from(new Set(ips().filter((ip): ip is string => Boolean(ip)))),
  )

  const pendingGeoCount = computed(
    () => geoIps.value.filter((ip) => ['idle', 'error'].includes(getEntry(ip).status)).length,
  )

  const geoLoading = ref(false)

  async function runGeoBatch(): Promise<void> {
    geoLoading.value = true
    try {
      const ok = await fetchBatch(geoIps.value)
      if (!ok) onFail?.()
    } finally {
      geoLoading.value = false
    }
  }

  return { geoIps, pendingGeoCount, geoLoading, runGeoBatch }
}
