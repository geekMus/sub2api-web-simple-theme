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
const idLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('群号', 'group ID') : lc('微信号', 'WeChat ID')
const joinLabel = (channel: ContactChannel) =>
  channel.kind === 'qq' ? lc('加群', 'Join') : lc('打开链接', 'Open')
const qrLabel = () => lc('二维码', 'QR code')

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
  }, 1800)
}

const preview = ref<{ src: string; title: string } | null>(null)
function openQrPreview(channel: ContactChannel) {
  if (!channel.qr) return
  preview.value = { src: channel.qr, title: `${nameOf(channel)} · ${qrLabel()}` }
}
</script>

<template>
  <section v-if="visible" class="contact-row" :aria-label="lc('客服联系方式', 'Support contact')">
    <div class="contact-row__channels">
      <div v-for="channel in parsed.channels" :key="channel.kind" class="contact-row__channel">
        <span class="contact-row__glyph" aria-hidden="true">
          <Icon :name="channel.kind === 'qq' ? 'users' : 'chatBubble'" size="sm" />
        </span>
        <span class="contact-row__name">{{ nameOf(channel) }}</span>

        <!-- 号码即复制入口：点号码复制，号码后显示已复制状态 -->
        <template v-if="channel.id">
          <button
            type="button"
            class="contact-row__id"
            :title="lc('点击复制', 'Click to copy')"
            :aria-label="`${lc('复制', 'Copy')} ${idLabel(channel)} ${channel.id}`"
            @click="copyId(channel)"
          >
            {{ channel.id }}
          </button>
          <span v-if="copiedKey === channel.kind" class="contact-row__copied" role="status">
            <Icon name="check" size="xs" aria-hidden="true" />
            {{ lc('已复制', 'Copied') }}
          </span>
        </template>

        <!-- 只有二维码和链接需要按钮，带图标 + 文字，避免看不出是做什么的 -->
        <span v-if="channel.qr || channel.url" class="contact-row__actions">
          <button
            v-if="channel.qr"
            type="button"
            class="contact-row__act"
            :title="`${nameOf(channel)} ${qrLabel()}`"
            @click="openQrPreview(channel)"
          >
            <Icon name="qrCode" size="xs" aria-hidden="true" />
            {{ qrLabel() }}
          </button>
          <a
            v-if="channel.url"
            class="contact-row__act"
            :href="channel.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="channel.kind === 'qq' ? lc('加入 QQ 群', 'Join QQ group') : lc('打开链接', 'Open link')"
          >
            <Icon name="externalLink" size="xs" aria-hidden="true" />
            {{ joinLabel(channel) }}
          </a>
        </span>
      </div>
    </div>

    <p v-if="parsed.text" class="contact-row__text">{{ parsed.text }}</p>

    <BaseDialog
      :show="!!preview"
      :title="preview?.title || ''"
      width="narrow"
      close-on-click-outside
      @close="preview = null"
    >
      <img v-if="preview" :src="preview.src" :alt="preview.title" class="contact-row__preview" />
    </BaseDialog>
  </section>
</template>

<style scoped>
/* 统一的一行联系方式：图标 + 渠道名 + 可点击复制的号码 + 二维码/链接按钮。
   仪表盘、API 密钥、兑换码、充值中心共用；后续加微信群等渠道直接复用同一行结构。 */
.contact-row {
  display: flex;
  align-items: center;
  gap: 10px 12px;
  min-width: 0;
  min-height: 48px;
  padding: 9px 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
}
.contact-row__channels { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
.contact-row__channel { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; }
.contact-row__glyph { display: inline-flex; flex: none; color: var(--st-brand-text); }
.contact-row__name {
  flex: none;
  color: var(--st-ink-2);
  font-size: 0.8rem;
  font-weight: 500;
  white-space: nowrap;
}

/* 号码本身是复制按钮：无边框，悬停给品牌色反馈 */
.contact-row__id {
  flex: none;
  min-width: 0;
  max-width: 100%;
  padding: 1px 4px;
  margin-inline: -4px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--st-ink);
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.contact-row__id:hover { color: var(--st-brand-text); background: var(--st-brand-soft); }
.contact-row__id:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.contact-row__copied {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  color: var(--st-brand-text);
  font-size: 0.72rem;
  font-weight: 550;
}

/* 二维码 / 链接：小胶囊按钮，图标 + 文字 */
.contact-row__actions { display: inline-flex; align-items: center; gap: 6px; flex: none; margin-left: auto; }
.contact-row__act {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: transparent;
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.74rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    background-color var(--st-t-fast) var(--st-ease);
}
.contact-row__act:hover {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.contact-row__act:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }

.contact-row__text {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--st-ink-2);
  font-size: 0.8rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.contact-row__preview { display: block; max-width: 100%; max-height: 70vh; margin-inline: auto; border-radius: var(--st-r-sm); }

@media (max-width: 479px) {
  .contact-row { padding-inline: 10px; }
  .contact-row__act { height: 32px; padding-inline: 10px; }
}
</style>
