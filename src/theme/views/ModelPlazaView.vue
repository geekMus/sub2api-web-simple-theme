<template>
  <!-- 用户端模型广场：只走用户端外壳。管理端内嵌形态见 views/admin/ModelPlazaView.vue -->
  <UserShell>
    <section class="st-section plaza-page" :class="{ 'plaza-page--console': consoleShellActive }">
      <div class="st-shell">
        <PlazaCatalog v-if="consoleShellActive" :response="data" :loading="loading" :error="loadFailed" @retry="loadPlaza" />
        <ModelPlazaContent v-else :response="data" :loading="loading" :error="loadFailed" @retry="loadPlaza" />
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { inject, onMounted, ref } from 'vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import ModelPlazaContent from '@/theme/components/modelPlaza/ModelPlazaContent.vue'
import PlazaCatalog from '@/theme/components/modelPlaza/PlazaCatalog.vue'
import { getModelPlaza, type ModelPlazaResponse } from '@/api/modelPlaza'
import { useAppStore } from '@/stores/app'

const appStore = useAppStore()
const consoleShellActive = inject('consoleShellActive', false)

const data = ref<ModelPlazaResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)

/** 首屏与错误态重试共用同一份加载逻辑。 */
async function loadPlaza() {
  loading.value = true
  loadFailed.value = false
  try {
    data.value = await getModelPlaza()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  // 独立形态导航条需要站点名/Logo；有 __APP_CONFIG__ 注入时同步命中缓存。
  void appStore.fetchPublicSettings()
  void loadPlaza()
})
</script>

<style scoped>
.plaza-page { padding-top: clamp(36px, 5vw, 72px); }
.plaza-page--console { padding-top: 0; }
</style>
