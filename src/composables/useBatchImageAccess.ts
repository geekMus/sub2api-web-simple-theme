import { computed, ref } from 'vue'
import { keysAPI } from '@/api/keys'
import { useAuthStore } from '@/stores/auth'
import type { ApiKey } from '@/types'

const loaded = ref(false)
const loading = ref(false)
const hasAllowedBatchImageKey = ref(false)
const checkedUserId = ref<number>()
let pendingLoad: Promise<boolean> | null = null
const pageSize = 100

function keyAllowsBatchImage(key: ApiKey): boolean {
  return (
    key.status === 'active' &&
    key.group?.platform === 'gemini' &&
    key.group?.allow_batch_image_generation === true
  )
}

async function findAllowedKey(): Promise<boolean> {
  for (let page = 1; ; page += 1) {
    const response = await keysAPI.list(page, pageSize, {
      status: 'active',
      sort_by: 'created_at',
      sort_order: 'desc'
    })
    const items = response.items ?? []
    if (items.some(keyAllowsBatchImage)) return true
    if (page >= response.pages || items.length === 0) return false
  }
}

async function loadBatchImageAccess(force = false): Promise<boolean> {
  const authStore = useAuthStore()
  const userId = authStore.isAuthenticated ? authStore.user?.id : undefined
  if (checkedUserId.value !== userId || userId === undefined) {
    checkedUserId.value = userId
    hasAllowedBatchImageKey.value = false
    loaded.value = false
    loading.value = false
    pendingLoad = null
  }
  if (userId === undefined) return false
  if (pendingLoad) return pendingLoad
  if (loaded.value && !force) return hasAllowedBatchImageKey.value

  loading.value = true
  const request = findAllowedKey()
    .then(allowed => {
      if (pendingLoad !== request || !authStore.isAuthenticated || authStore.user?.id !== userId) return false
      hasAllowedBatchImageKey.value = allowed
      loaded.value = true
      return allowed
    })
    .catch(() => {
      if (pendingLoad === request) {
        hasAllowedBatchImageKey.value = false
        loaded.value = false
      }
      return false
    })
    .finally(() => {
      if (pendingLoad === request) {
        loading.value = false
        pendingLoad = null
      }
    })
  pendingLoad = request
  return request
}

export function useBatchImageAccess() {
  const authStore = useAuthStore()
  const isCurrentUser = computed(() => authStore.isAuthenticated &&
    checkedUserId.value !== undefined && authStore.user?.id === checkedUserId.value)

  return {
    canUseBatchImage: computed(() => isCurrentUser.value && hasAllowedBatchImageKey.value),
    batchImageAccessLoaded: computed(() => isCurrentUser.value && loaded.value),
    batchImageAccessLoading: computed(() => isCurrentUser.value && loading.value),
    refreshBatchImageAccess: loadBatchImageAccess,
  }
}
