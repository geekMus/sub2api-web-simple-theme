<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { channelMonitorUserAPI, type UserMonitorView } from '@/api/channelMonitor'
import { getSnapshot, type MonitorSnapshot } from '@/api/channelMonitorV2'
import { getChannelMonitorMode } from '@/utils/featureFlags'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import { formatMonitorNumber, formatMonitorSuccessRate } from '@/theme/components/monitor/monitorFormat'
import Icon from '@/theme/components/icons/Icon.vue'

const { t } = useI18n()
const { statusLabel, formatPercent } = useChannelMonitorFormat()
const mode = computed(getChannelMonitorMode)
const channels = shallowRef<UserMonitorView[]>([])
const snapshot = shallowRef<MonitorSnapshot | null>(null)
const state = shallowRef<'loading' | 'ready' | 'failed'>('loading')
const retryCount = shallowRef(0)
const metrics = computed(() => snapshot.value?.metrics)
const channelPreview = computed(() => channels.value.slice(0, 4))
const channelCounts = computed(() => [
  { status: 'operational', value: channels.value.filter((item) => item.primary_status === 'operational').length },
  { status: 'degraded', value: channels.value.filter((item) => item.primary_status === 'degraded').length },
  { status: 'failed', value: channels.value.filter((item) => item.primary_status === 'failed' || item.primary_status === 'error').length },
])

watch([mode, retryCount], async ([currentMode], _previous, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  state.value = 'loading'
  channels.value = []
  snapshot.value = null
  try {
    if (currentMode === 'v2') {
      const data = await getSnapshot({ range: '90m', platforms: [], groupIds: [], models: [] }, false, controller.signal)
      if (!controller.signal.aborted) snapshot.value = data
    } else {
      const { items } = await channelMonitorUserAPI.list({ signal: controller.signal })
      if (!controller.signal.aborted) channels.value = items ?? []
    }
    if (!controller.signal.aborted) state.value = 'ready'
  } catch {
    if (!controller.signal.aborted) state.value = 'failed'
  }
}, { immediate: true })
</script>

<template>
  <section class="dash-service st-card st-card--pad" :aria-busy="state === 'loading'">
    <header class="dash-service__head">
      <h2 class="st-display-3">{{ t('nav.channelStatus') }}</h2>
      <router-link class="dash-service__link" to="/monitor" :aria-label="t('nav.channelStatus')" :title="t('nav.channelStatus')">
        <Icon name="arrowRight" size="sm" aria-hidden="true" />
      </router-link>
    </header>
    <div v-if="state === 'loading'" class="dash-service__loading" :aria-label="t('common.loading')">
      <span v-for="i in 3" :key="i" class="st-skeleton dash-service__bar"></span>
    </div>
    <div v-else-if="state === 'failed'" class="dash-service__message" role="status">
      <p>{{ t('channelStatus.loadError') }}</p>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="retryCount++">{{ t('common.refresh') }}</button>
    </div>
    <template v-else-if="metrics?.request_count">
      <p class="dash-service__window">{{ t('channelMonitorV2.timeRange') }} · {{ t('channelMonitorV2.ranges.90m') }}</p>
      <dl class="dash-service__metrics">
        <div>
          <dt>{{ t('dashboard.requests') }}</dt>
          <dd class="st-num">{{ formatMonitorNumber(metrics.request_count) }}</dd>
        </div>
        <div>
          <dt>{{ t('channelMonitorV2.metrics.successRate') }}</dt>
          <dd class="st-num">{{ formatMonitorSuccessRate(metrics.success_requests, metrics.request_count) }}</dd>
        </div>
      </dl>
    </template>
    <template v-else-if="channels.length">
      <dl class="dash-service__metrics dash-service__metrics--channels">
        <div v-for="count in channelCounts" :key="count.status">
          <dt>{{ t('monitorCommon.status.' + count.status) }}</dt>
          <dd class="st-num" :class="'dash-service__status--' + count.status">{{ formatMonitorNumber(count.value) }}</dd>
        </div>
      </dl>
      <ul class="dash-service__channels">
        <li v-for="channel in channelPreview" :key="channel.id" class="dash-service__channel">
          <span class="dash-service__name" :title="channel.name">{{ channel.name }}</span>
          <span class="dash-service__status" :class="'dash-service__status--' + channel.primary_status">{{ statusLabel(channel.primary_status) }}</span>
          <span class="st-num dash-service__availability" :title="t('channelStatus.columns.availability7d')">{{ formatPercent(channel.availability_7d) }}</span>
        </li>
      </ul>
    </template>
    <p v-else class="dash-service__message" role="status">{{ t(mode === 'v1' ? 'channelStatus.empty.title' : 'channelMonitorV2.empty.title') }}</p>
  </section>
</template>

<style scoped>
.dash-service { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dash-service__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dash-service__link {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  color: var(--st-ink-2);
}
.dash-service__link:hover { color: var(--st-brand-text); background: var(--st-bg-soft); }
.dash-service__link:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash-service__message { display: grid; justify-items: start; gap: 8px; color: var(--st-ink-2); font-size: 0.85rem; }
.dash-service__loading { display: grid; gap: 8px; }
.dash-service__bar { height: 24px; border-radius: var(--st-r-xs); }
.dash-service__window { color: var(--st-ink-2); font-size: 0.76rem; }
.dash-service__metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.dash-service__metrics > div { padding: 10px; border-radius: var(--st-r-sm); background: var(--st-bg-soft); }
.dash-service__metrics--channels { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.dash-service__metrics dt { color: var(--st-ink-2); font-size: 0.76rem; overflow-wrap: anywhere; }
.dash-service__metrics dd { margin-top: 4px; font-size: 1.12rem; font-weight: 600; }
.dash-service__channels { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.dash-service__channel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--st-line);
  font-size: 0.76rem;
}
.dash-service__channel:last-child { border-bottom: 0; }
.dash-service__name { overflow: hidden; color: var(--st-ink); text-overflow: ellipsis; white-space: nowrap; }
.dash-service__status { color: var(--st-ink-2); }
.dash-service__status--operational { color: var(--st-brand-text); }
.dash-service__status--failed, .dash-service__status--error { color: var(--st-danger); }
.dash-service__availability { color: var(--st-ink-2); text-align: end; }
</style>
