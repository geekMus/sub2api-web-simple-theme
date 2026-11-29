<template>
  <!-- 管理端模型广场：由管理端路由承载，套 AppLayout，不依赖用户端外壳 -->
  <AppLayout>
    <ModelPlazaContent :response="data" :loading="loading" :error="loadFailed" embedded @retry="loadPlaza" />
  </AppLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import ModelPlazaContent from '@/components/modelPlaza/ModelPlazaContent.vue'
import { getModelPlaza, type ModelPlazaResponse } from '@/api/modelPlaza'

/**
 * 管理端内嵌形态。
 *
 * 以前这件事由用户端的 views/ModelPlazaView.vue 用 ?embedded=1 兼着做，导致
 * 「用户端页面 import 管理端 AppLayout」这条越界，也让同一个页面同时属于两端。
 * 现在拆开：用户端 /model-plaza 只走 UserShell，管理端走 /admin/model-plaza。
 */
const data = ref<ModelPlazaResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)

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
  void loadPlaza()
})
</script>
