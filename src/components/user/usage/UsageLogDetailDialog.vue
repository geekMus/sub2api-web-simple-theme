<template>
  <BaseDialog
    :show="show"
    :title="c('usage.detail.title')"
    :eyebrow="c('usage.detail.eyebrow')"
    width="normal"
    @close="emit('close')"
  >
    <div v-if="log" class="ulog">
      <header class="ulog__head">
        <span class="ulog__model">{{ log.model || '—' }}</span>
        <span class="ulog__time st-num">{{ formatTime(log.created_at) }}</span>
      </header>
      <p class="ulog__lede">{{ c('usage.detail.lede') }}</p>

      <!-- 费用：最关心的先看 -->
      <section class="ulog__sec">
        <h4 class="ulog__sec-title">{{ c('usage.detail.secCost') }}</h4>
        <dl class="ulog__grid">
          <div class="ulog__row ulog__row--strong">
            <dt>{{ c('usage.detail.actualCost') }}</dt>
            <dd class="st-num">{{ money(log.actual_cost) }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.totalCost') }}</dt>
            <dd class="st-num">{{ money(log.total_cost) }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.inputCost') }}</dt>
            <dd class="st-num">{{ money(log.input_cost) }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.outputCost') }}</dt>
            <dd class="st-num">{{ money(log.output_cost) }}</dd>
          </div>
          <div v-if="log.cache_creation_cost > 0" class="ulog__row">
            <dt>{{ c('usage.detail.cacheCreateCost') }}</dt>
            <dd class="st-num">{{ money(log.cache_creation_cost) }}</dd>
          </div>
          <div v-if="log.cache_read_cost > 0" class="ulog__row">
            <dt>{{ c('usage.detail.cacheReadCost') }}</dt>
            <dd class="st-num">{{ money(log.cache_read_cost) }}</dd>
          </div>
          <div v-if="(log.image_input_cost ?? 0) + (log.image_output_cost ?? 0) > 0" class="ulog__row">
            <dt>{{ c('usage.detail.imageCost') }}</dt>
            <dd class="st-num">{{ money((log.image_input_cost ?? 0) + (log.image_output_cost ?? 0)) }}</dd>
          </div>
          <div v-if="log.rate_multiplier && log.rate_multiplier !== 1" class="ulog__row">
            <dt>{{ c('usage.detail.rateMultiplier') }}</dt>
            <dd class="st-num">×{{ log.rate_multiplier }}</dd>
          </div>
        </dl>
      </section>

      <!-- Token -->
      <section class="ulog__sec">
        <h4 class="ulog__sec-title">{{ c('usage.detail.secTokens') }}</h4>
        <dl class="ulog__grid">
          <div class="ulog__row">
            <dt>{{ c('usage.detail.inputTokens') }}</dt>
            <dd class="st-num">{{ num(log.input_tokens) }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.outputTokens') }}</dt>
            <dd class="st-num">{{ num(log.output_tokens) }}</dd>
          </div>
          <div v-if="log.cache_creation_tokens > 0" class="ulog__row">
            <dt>{{ c('usage.detail.cacheCreate') }}</dt>
            <dd class="st-num">{{ num(log.cache_creation_tokens) }}</dd>
          </div>
          <div v-if="log.cache_read_tokens > 0" class="ulog__row">
            <dt>{{ c('usage.detail.cacheRead') }}</dt>
            <dd class="st-num">{{ num(log.cache_read_tokens) }}</dd>
          </div>
          <div v-if="(log.image_input_tokens ?? 0) + (log.image_output_tokens ?? 0) > 0" class="ulog__row">
            <dt>{{ c('usage.detail.imageTokens') }}</dt>
            <dd class="st-num">{{ num((log.image_input_tokens ?? 0) + (log.image_output_tokens ?? 0)) }}</dd>
          </div>
        </dl>
      </section>

      <!-- 性能 -->
      <section class="ulog__sec">
        <h4 class="ulog__sec-title">{{ c('usage.detail.secPerf') }}</h4>
        <dl class="ulog__grid">
          <div class="ulog__row">
            <dt>{{ c('usage.detail.duration') }}</dt>
            <dd class="st-num">{{ log.duration_ms != null ? num(log.duration_ms) + ' ms' : '—' }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.firstToken') }}</dt>
            <dd class="st-num">{{ log.first_token_ms != null ? num(log.first_token_ms) + ' ms' : '—' }}</dd>
          </div>
          <div class="ulog__row">
            <dt>{{ c('usage.detail.stream') }}</dt>
            <dd>{{ log.stream ? c('usage.detail.yes') : c('usage.detail.no') }}</dd>
          </div>
        </dl>
      </section>

      <!-- 请求 -->
      <section class="ulog__sec">
        <h4 class="ulog__sec-title">{{ c('usage.detail.secRequest') }}</h4>
        <dl class="ulog__grid">
          <div v-if="log.response_model && log.response_model !== log.model" class="ulog__row">
            <dt>{{ c('usage.detail.responseModel') }}</dt>
            <dd class="ulog__mono">{{ log.response_model }}</dd>
          </div>
          <div v-if="log.api_key?.name" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.key') }}</dt>
            <dd>{{ log.api_key.name }}</dd>
          </div>
          <div v-if="log.group?.name" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.group') }}</dt>
            <dd>{{ log.group.name }}</dd>
          </div>
          <div v-if="log.reasoning_effort" class="ulog__row">
            <dt>{{ c('usage.detail.reasoning') }}</dt>
            <dd>{{ log.reasoning_effort }}</dd>
          </div>
          <div v-if="log.service_tier" class="ulog__row">
            <dt>{{ c('usage.detail.serviceTier') }}</dt>
            <dd>{{ log.service_tier }}</dd>
          </div>
          <div v-if="log.inbound_endpoint" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.endpoint') }}</dt>
            <dd class="ulog__mono">{{ log.inbound_endpoint }}</dd>
          </div>
          <div v-if="log.upstream_endpoint" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.upstreamEndpoint') }}</dt>
            <dd class="ulog__mono">{{ log.upstream_endpoint }}</dd>
          </div>
          <div v-if="log.billing_mode" class="ulog__row">
            <dt>{{ c('usage.detail.billingMode') }}</dt>
            <dd>{{ log.billing_mode }}</dd>
          </div>
          <div v-if="log.ip_address" class="ulog__row">
            <dt>{{ c('usage.detail.ip') }}</dt>
            <dd class="ulog__mono">{{ log.ip_address }}</dd>
          </div>
          <div v-if="log.user_agent" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.userAgent') }}</dt>
            <dd class="ulog__mono ulog__mono--wrap">{{ log.user_agent }}</dd>
          </div>
          <div v-if="log.request_id" class="ulog__row ulog__row--wide">
            <dt>{{ c('usage.detail.requestId') }}</dt>
            <dd class="ulog__mono ulog__mono--wrap">{{ log.request_id }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <template #footer>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('close')">
        {{ c('usage.detail.close') }}
      </button>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useBillingCopy } from '@/composables/copy/billing'
import type { UsageLog } from '@/types'

defineProps<{ show: boolean; log: UsageLog | null }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const { c } = useBillingCopy()

function money(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount)) return '$0'
  if (amount === 0) return '$0'
  // 金额按量级选精度：>=1 保留 4 位，>=0.01 保留 6 位，更小的保留 8 位，避免显示成一串 0
  const abs = Math.abs(amount)
  const precision = abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8
  const fixed = amount.toFixed(Math.min(Math.max(precision, 2), 8))
  const trimmed = fixed.replace(/0+$/, '').replace(/\.$/, '')
  return '$' + (trimmed || '0')
}

function num(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString('en-US')
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
</script>

<style scoped>
.ulog { display: flex; flex-direction: column; gap: 20px; }
.ulog__head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.ulog__model { font-family: var(--st-font-display); font-size: 1.05rem; font-weight: 600; color: var(--st-ink); letter-spacing: -0.02em; overflow-wrap: anywhere; }
.ulog__time { flex: none; font-size: 0.76rem; color: var(--st-ink-3); }
.ulog__lede { margin: -12px 0 0; font-size: 0.82rem; color: var(--st-ink-3); }

.ulog__sec { display: flex; flex-direction: column; gap: 8px; padding-top: 14px; border-top: 1px solid var(--st-line); }
.ulog__sec:first-of-type { padding-top: 0; border-top: 0; }
.ulog__sec-title { margin: 0; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); }

.ulog__grid { display: grid; grid-template-columns: 1fr; gap: 1px; margin: 0; }
.ulog__row { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 7px 2px; }
.ulog__row dt { flex: none; font-size: 0.8rem; color: var(--st-ink-3); }
.ulog__row dd { margin: 0; min-width: 0; text-align: right; font-size: 0.84rem; color: var(--st-ink); white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
/* 长文本字段（分组 / 密钥名 / 端点 / UA / 请求 ID）独占整行，避免在双列网格里溢到邻列 */
.ulog__row--wide { grid-column: 1 / -1; align-items: flex-start; }
.ulog__row--wide dd { text-align: right; }
.ulog__row--strong dd { font-size: 1rem; font-weight: 600; color: var(--st-brand-text); }
.ulog__mono { font-family: var(--st-font-mono); font-size: 0.76rem !important; color: var(--st-ink-2) !important; }
.ulog__mono--wrap { overflow-wrap: anywhere; word-break: break-all; }

@media (min-width: 560px) {
  .ulog__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 24px; }
  .ulog__row { border-bottom: 1px solid color-mix(in srgb, var(--st-line) 55%, transparent); }
}
</style>
