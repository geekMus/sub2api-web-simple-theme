<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import ModelPlazaContent from '@/theme/components/modelPlaza/ModelPlazaContent.vue'
import PlazaCatalog from '@/theme/components/modelPlaza/PlazaCatalog.vue'
import { getModelPlaza, type ModelPlazaResponse } from '@/api/modelPlaza'
import { useAppStore } from '@/stores/app'
import { useMiscCopy } from '@/composables/copy/misc'

const appStore = useAppStore()
const { c } = useMiscCopy()
const consoleShellActive = inject('consoleShellActive', false)
const disabled = computed(() => appStore.cachedPublicSettings?.model_plaza_enabled === false)
const data = shallowRef<ModelPlazaResponse | null>(null)
const loading = shallowRef(false)
const loadFailed = shallowRef(false)
let request: AbortController | undefined

async function loadPlaza() {
  request?.abort()
  if (disabled.value) {
    data.value = null
    loading.value = false
    return
  }
  const controller = new AbortController()
  request = controller
  loading.value = true
  loadFailed.value = false
  try {
    const response = await getModelPlaza({ signal: controller.signal })
    if (!controller.signal.aborted) data.value = response
  } catch {
    if (!controller.signal.aborted) loadFailed.value = true
  } finally {
    if (request === controller) {
      request = undefined
      loading.value = false
    }
  }
}

watch(disabled, loadPlaza, { immediate: true })
onMounted(() => { void appStore.fetchPublicSettings() })
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <UserShell>
    <section class="st-section plaza-page" :class="{ 'plaza-page--console': consoleShellActive }">
      <div class="st-shell">
        <div v-if="disabled" class="st-card st-card--pad plaza-page__disabled" role="status">
          <Icon name="grid" size="lg" aria-hidden="true" />
          <h2 class="st-display-3">{{ c('plaza.disabledTitle') }}</h2>
          <p class="st-body">{{ c('plaza.disabledBody') }}</p>
        </div>
        <PlazaCatalog v-else-if="consoleShellActive" :response="data" :loading="loading" :error="loadFailed" @retry="loadPlaza" />
        <ModelPlazaContent v-else :response="data" :loading="loading" :error="loadFailed" @retry="loadPlaza" />
      </div>
    </section>
  </UserShell>
</template>

<style scoped>
.plaza-page { padding-top: clamp(36px, 5vw, 72px); }
.plaza-page--console { padding-top: clamp(10px, 1vw, 16px); }
.plaza-page__disabled {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding-block: clamp(32px, 7vw, 64px);
  text-align: center;
}
.plaza-page__disabled svg { color: var(--st-brand-text); }
</style>
