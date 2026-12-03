<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { useClipboard } from '@/composables/useClipboard'
import {
  channelDisplayName,
  parseContactInfo,
  type ContactChannel,
} from '@/theme/utils/contactChannels'
import Icon from '@/theme/components/icons/Icon.vue'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'

type ContactVariant = 'card' | 'inline' | 'compact'

const props = withDefaults(defineProps<{ variant?: ContactVariant }>(), { variant: 'card' })

const appStore = useAppStore()
const { t, locale } = useI18n()
const { copyToClipboard } = useClipboard()

const isZh = computed(() => String(locale.value ?? '').toLowerCase().startsWith('zh'))
const lc = (zh: string, en: string) => (isZh.value ? zh : en)

onMounted(() => {
  // 公开设置通常已由外壳/页面预取；单独使用本组件时兜底拉一次
  if (!appStore.cachedPublicSettings) void appStore.fetchPublicSettings()
})

const parsed = computed(() => parseContactInfo(appStore.cachedPublicSettings?.contact_info))
const hasChannels = computed(() => parsed.value.channels.length > 0)
const visible = computed(() => (props.variant === 'card' ? hasChannels.value || !!parsed.value.text : hasChannels.value))

const nameOf = (channel: ContactChannel) => channelDisplayName(channel, isZh.value)
const idLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('群号', 'Group ID') : lc('微信号', 'WeChat ID')
const copyLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('复制群号', 'Copy group ID') : lc('复制微信号', 'Copy WeChat ID')
const joinLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('加入 QQ 群', 'Join QQ group') : lc('打开链接', 'Open link')
const qrAlt = (channel: ContactChannel) => `${nameOf(channel)} ${lc('二维码', 'QR code')}`

const copiedKey = ref('')
let copyTimer: ReturnType<typeof setTimeout> | null = null
async function copyId(channel: ContactChannel) {
  if (!channel.id) return
  const ok = await copyToClipboard(channel.id, lc('已复制', 'Copied'))
  if (!ok) return
  copiedKey.value = channel.kind
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copiedKey.value = ''
    copyTimer = null
  }, 1600)
}

const preview = ref<{ src: string; title: string } | null>(null)
function openQrPreview(channel: ContactChannel) {
  if (!channel.qr) return
  preview.value = { src: channel.qr, title: `${nameOf(channel)} · ${lc('二维码', 'QR code')}` }
}
</script>

<template>
  <section
    v-if="visible"
    class="cc"
    :class="[`cc--${variant}`, { 'st-card': variant !== 'inline', 'st-card--pad': variant === 'card' }]"
    :aria-label="lc('客服联系方式', 'Support contact')"
  >
    <header v-if="variant === 'card'" class="cc__head">
      <span class="cc__head-glyph" aria-hidden="true"><Icon name="chat" size="md" /></span>
      <div class="cc__head-copy">
        <p class="cc__head-title">{{ t('common.contactSupport') }}</p>
        <p class="cc__head-hint">{{ lc('遇到问题？直接联系，我们尽快回复。', 'Stuck somewhere? Reach out and we will get back to you.') }}</p>
      </div>
    </header>

    <div v-if="hasChannels" class="cc__channels">
      <article v-for="channel in parsed.channels" :key="channel.kind" class="cc__channel">
        <div class="cc__info">
          <span class="cc__glyph" aria-hidden="true">
            <Icon :name="channel.kind === 'qq' ? 'users' : 'chatBubble'" :size="variant === 'card' ? 'md' : 'sm'" />
          </span>
          <div class="cc__meta">
            <p class="cc__name">{{ nameOf(channel) }}</p>
            <p v-if="channel.id" class="cc__id">
              <span class="cc__id-label">{{ idLabel(channel) }}</span>
              <span class="cc__id-value st-num">{{ channel.id }}</span>
            </p>
          </div>
        </div>

        <div class="cc__actions">
          <button v-if="channel.id" type="button" class="st-btn st-btn--quiet st-btn--sm cc__action" @click="copyId(channel)">
            <Icon :name="copiedKey === channel.kind ? 'check' : 'clipboard'" size="xs" aria-hidden="true" />
            <span class="cc__action-text">{{ copiedKey === channel.kind ? lc('已复制', 'Copied') : copyLabel(channel) }}</span>
          </button>
          <button
            v-if="channel.qr && variant !== 'card'"
            type="button"
            class="st-btn st-btn--quiet st-btn--sm cc__action"
            :aria-label="qrAlt(channel)"
            @click="openQrPreview(channel)"
          >
            <Icon name="eye" size="xs" aria-hidden="true" />
            <span class="cc__action-text">{{ lc('二维码', 'QR code') }}</span>
          </button>
          <a
            v-if="channel.url"
            class="st-btn st-btn--primary st-btn--sm cc__action"
            :href="channel.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="externalLink" size="xs" aria-hidden="true" />
            <span class="cc__action-text">{{ joinLabel(channel) }}</span>
          </a>
        </div>

        <button
          v-if="channel.qr && variant === 'card'"
          type="button"
          class="cc__qr"
          :aria-label="qrAlt(channel)"
          @click="openQrPreview(channel)"
        >
          <img :src="channel.qr" :alt="qrAlt(channel)" loading="lazy" />
          <span class="cc__qr-hint">{{ lc('点击查看大图', 'Click to enlarge') }}</span>
        </button>
      </article>
    </div>

    <p v-if="parsed.text" class="cc__text">{{ parsed.text }}</p>

    <BaseDialog
      :show="!!preview"
      :title="preview?.title || ''"
      width="narrow"
      close-on-click-outside
      @close="preview = null"
    >
      <img v-if="preview" :src="preview.src" :alt="preview.title" class="cc__preview" />
    </BaseDialog>
  </section>
</template>

<style scoped>
.cc { min-width: 0; }
.cc--card { display: flex; flex-direction: column; gap: 14px; }

/* 卡片头：说明这块是联系方式 */
.cc__head { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.cc__head-glyph {
  display: grid;
  place-items: center;
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.cc__head-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.cc__head-title { margin: 0; color: var(--st-ink); font-size: 0.9rem; font-weight: 650; }
.cc__head-hint { margin: 0; color: var(--st-ink-3); font-size: 0.78rem; line-height: 1.6; }

.cc__channels { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.cc__channel { min-width: 0; }
.cc__info { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cc__glyph { flex: none; color: var(--st-brand-text); }
.cc__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.cc__name { margin: 0; color: var(--st-ink); font-size: 0.82rem; font-weight: 600; line-height: 1.35; }
.cc__id { margin: 0; color: var(--st-ink-2); font-size: 0.76rem; line-height: 1.4; overflow-wrap: anywhere; }
.cc__id-label { color: var(--st-ink-3); margin-inline-end: 2px; }
.cc__id-value { color: var(--st-ink-2); font-weight: 600; }
.cc__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.cc__text { margin: 0; color: var(--st-ink-2); font-size: 0.8rem; line-height: 1.7; white-space: pre-line; overflow-wrap: anywhere; }

/* 个人资料：大卡片，二维码直接可见 */
.cc--card .cc__channel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 12px 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg-soft);
}
.cc--card .cc__info { flex: 1 1 220px; }
.cc--card .cc__actions { flex: 1 1 auto; justify-content: flex-end; }
.cc--card .cc__qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  flex: none;
  width: 104px;
  padding: 6px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
  cursor: zoom-in;
}
.cc--card .cc__qr img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  height: auto;
  border-radius: 4px;
  background: #fff;
  object-fit: contain;
}
.cc__qr-hint { color: var(--st-ink-3); font-size: 0.68rem; line-height: 1.3; text-align: center; }

/* API 密钥页：和端点提示同一行的小条 */
.cc--inline .cc__channel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
}
.cc--inline .cc__info { flex: 1 1 auto; }
.cc--inline .cc__actions { flex: none; justify-content: flex-end; }

/* 仪表盘：横幅右侧的紧凑卡片 */
.cc--compact {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 48px;
  padding: 9px 8px 9px 10px;
  border-radius: var(--st-r-md);
  color: var(--st-ink-2);
  font-size: 0.8rem;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.cc--compact:hover { background: var(--st-bg-soft); border-color: var(--st-brand-line); }
.cc--compact .cc__channel { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
.cc--compact .cc__info { flex: 1; gap: 6px; }
.cc--compact .cc__meta { flex: 1; flex-direction: row; align-items: baseline; gap: 8px; overflow: hidden; }
.cc--compact .cc__name { flex: none; color: var(--st-ink-2); font-size: 0.8rem; font-weight: 500; }
.cc--compact .cc__id { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc--compact .cc__id-label { display: none; }
.cc--compact .cc__id-value { color: var(--st-ink); }
.cc--compact .cc__actions { flex: none; gap: 2px; }
.cc--compact .cc__action {
  width: 30px;
  height: 30px;
  min-width: 30px;
  padding: 0;
  border: none;
  border-radius: var(--st-r-xs);
  background: transparent;
  color: var(--st-brand-text);
}
.cc--compact .cc__action-text { display: none; }
.cc--compact .cc__action:hover { background: var(--st-brand-soft); }

.cc__preview { display: block; max-width: 100%; max-height: 70vh; margin-inline: auto; border-radius: var(--st-r-sm); }

@media (max-width: 639px) {
  .cc--card .cc__actions,
  .cc--inline .cc__actions { width: 100%; justify-content: flex-start; }
  .cc--card .cc__action,
  .cc--inline .cc__action { min-height: 40px; }
  .cc--compact .cc__action { min-height: 30px; }
}
</style>
