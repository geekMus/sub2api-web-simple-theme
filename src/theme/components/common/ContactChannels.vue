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

const appStore = useAppStore()
const { locale } = useI18n()
const { copyToClipboard } = useClipboard()

const isZh = computed(() => String(locale.value ?? '').toLowerCase().startsWith('zh'))
const lc = (zh: string, en: string) => (isZh.value ? zh : en)

onMounted(() => {
  // 公开设置通常已由外壳/页面预取；单独使用本组件时兜底拉一次
  if (!appStore.cachedPublicSettings) void appStore.fetchPublicSettings()
})

const parsed = computed(() => parseContactInfo(appStore.cachedPublicSettings?.contact_info))
const visible = computed(() => parsed.value.channels.length > 0 || !!parsed.value.text)

const nameOf = (channel: ContactChannel) => channelDisplayName(channel, isZh.value)
const copyLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('复制群号', 'Copy group ID') : lc('复制微信号', 'Copy WeChat ID')
const joinLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('加入 QQ 群', 'Join QQ group') : lc('打开链接', 'Open link')
const qrLabel = (channel: ContactChannel) =>
  `${nameOf(channel)} ${lc('二维码', 'QR code')}`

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
  preview.value = { src: channel.qr, title: qrLabel(channel) }
}
</script>

<template>
  <section v-if="visible" class="cc" :aria-label="lc('客服联系方式', 'Support contact')">
    <div class="cc__channels">
      <div v-for="channel in parsed.channels" :key="channel.kind" class="cc__channel">
        <span class="cc__glyph" aria-hidden="true">
          <Icon :name="channel.kind === 'qq' ? 'users' : 'chatBubble'" size="sm" />
        </span>
        <p class="cc__meta">
          <span class="cc__name">{{ nameOf(channel) }}</span>
          <span v-if="channel.id" class="cc__id st-num">{{ channel.id }}</span>
        </p>
        <span class="cc__actions">
          <button
            v-if="channel.id"
            type="button"
            class="cc__btn"
            :aria-label="copyLabel(channel)"
            :title="copyLabel(channel)"
            @click="copyId(channel)"
          >
            <Icon :name="copiedKey === channel.kind ? 'check' : 'clipboard'" size="xs" aria-hidden="true" />
          </button>
          <button
            v-if="channel.qr"
            type="button"
            class="cc__btn"
            :aria-label="qrLabel(channel)"
            :title="qrLabel(channel)"
            @click="openQrPreview(channel)"
          >
            <Icon name="eye" size="xs" aria-hidden="true" />
          </button>
          <a
            v-if="channel.url"
            class="cc__btn"
            :href="channel.url"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="joinLabel(channel)"
            :title="joinLabel(channel)"
          >
            <Icon name="externalLink" size="xs" aria-hidden="true" />
          </a>
        </span>
      </div>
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
/* 统一的一行联系方式：图标 + 名称 + 号码 + 操作按钮。
   仪表盘、API 密钥、兑换码、充值中心四处共用同一个外观。 */
.cc {
  display: flex;
  align-items: center;
  gap: 10px 12px;
  min-width: 0;
  min-height: 48px;
  padding: 9px 10px 9px 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
}
.cc__channels { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
.cc__channel { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cc__glyph { display: inline-flex; flex: none; color: var(--st-brand-text); }
.cc__meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
}
.cc__name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--st-ink-2);
  font-size: 0.8rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__id {
  flex: none;
  color: var(--st-ink);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}
.cc__actions { display: flex; align-items: center; gap: 2px; flex: none; }
.cc__btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--st-r-xs);
  background: transparent;
  color: var(--st-brand-text);
  text-decoration: none;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.cc__btn:hover { background: var(--st-brand-soft); }
.cc__btn:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.cc__text {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--st-ink-2);
  font-size: 0.8rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.cc__preview { display: block; max-width: 100%; max-height: 70vh; margin-inline: auto; border-radius: var(--st-r-sm); }

@media (max-width: 479px) {
  .cc { padding-inline: 10px; }
  .cc__meta { gap: 6px; }
}
</style>
