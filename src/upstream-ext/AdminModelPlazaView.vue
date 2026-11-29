<template>
  <!-- 管理端模型广场：套上游 AppLayout，内容复用上游 ModelPlazaContent（内嵌形态） -->
  <AppLayout>
    <ModelPlazaContent :response="data" :loading="loading" :error="loadFailed" embedded @retry="loadPlaza" />
  </AppLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppLayout from '@/upstream/components/layout/AppLayout.vue'
import ModelPlazaContent from '@/upstream/components/modelPlaza/ModelPlazaContent.vue'
import { getModelPlaza, type ModelPlazaResponse } from '@/api/modelPlaza'

/**
 * 管理端内嵌形态（属于 upstream-ext：我们对上游区的少量扩展）。
 *
 * 上游的 ModelPlazaView 自己用 `?embedded=1` 兼着做管理端内嵌形态，那会让一个用户端页面
 * 同时持有管理端外壳。这里把它拆成独立的管理端页面，用户端页面只走用户端外壳。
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
