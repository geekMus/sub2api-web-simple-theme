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
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'

const props = withDefaults(defineProps<{
  /** 窄栏（兑换码侧栏、充值中心侧栏）用两行：信息在上、按钮在下一行左对齐 */
  stacked?: boolean
}>(), { stacked: false })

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

/** 保存二维码：同源图片直接下载；跨域 CDN 拿不到 blob 时退回新标签打开，仍可长按/右键保存 */
const savingQrKind = ref('')
async function saveQr(channel: ContactChannel) {
  if (!channel.qr || savingQrKind.value) return
  savingQrKind.value = channel.kind
  try {
    const response = await fetch(channel.qr, { credentials: 'omit' })
    if (!response.ok) throw new Error('fetch failed')
    const blob = await response.blob()
    if (!blob.type.startsWith('image/')) throw new Error('not an image')
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    const ext = blob.type.includes('jpeg')
      ? 'jpg'
      : blob.type.includes('svg')
        ? 'svg'
        : blob.type.includes('webp')
          ? 'webp'
          : 'png'
    link.download = `${channel.kind}-qr.${ext}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000)
  } catch {
    window.open(channel.qr, '_blank', 'noopener,noreferrer')
  } finally {
    savingQrKind.value = ''
  }
}
async function copyId(channel: ContactChannel) {
  if (!channel.id) return
  const ok = await copyToClipboard(channel.id, lc('已复制', 'Copied'), { silent: true })
  if (!ok) return
  copiedKey.value = channel.kind
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copiedKey.value = ''
    copyTimer = null
  }, 1800)
}

// 二维码用浮层展示（和用户卡片/公告一致），不打断页面
const openQrKind = ref('')
function onQrOpenChange(channel: ContactChannel, open: boolean) {
  if (open) {
    openQrKind.value = channel.kind
    return
  }
  if (openQrKind.value === channel.kind) openQrKind.value = ''
}
</script>

<template>
  <section
    v-if="visible"
    class="contact-row"
    :class="{ 'contact-row--stacked': props.stacked }"
    :aria-label="lc('客服联系方式', 'Support contact')"
  >
    <div class="flex flex-col gap-1.5 flex-1 min-w-0">
      <div v-for="channel in parsed.channels" :key="channel.kind" class="contact-row__channel">
        <span class="contact-row__identity">
          <span class="contact-row__glyph" aria-hidden="true">
            <Icon :name="channel.kind === 'qq' ? 'users' : 'chatBubble'" size="sm" />
          </span>
          <span class="contact-row__name">{{ nameOf(channel) }}</span>

          <!-- 号码即复制入口：点号码复制，号码后显示已复制状态 -->
          <template v-if="channel.id">
            <button
              type="button"
              class="contact-row__id"
              :class="{ 'contact-row__id--copied': copiedKey === channel.kind }"
              :title="copiedKey === channel.kind ? lc('已复制', 'Copied') : lc('点击复制', 'Click to copy')"
              :aria-label="copiedKey === channel.kind ? lc('已复制', 'Copied') : `${lc('复制', 'Copy')} ${idLabel(channel)} ${channel.id}`"
              :aria-live="copiedKey === channel.kind ? 'polite' : undefined"
              @click="copyId(channel)"
            >
              <span class="contact-row__id-text" :class="{ 'contact-row__id-text--hidden': copiedKey === channel.kind }">{{ channel.id }}</span>
              <Icon
                name="copy"
                size="xs"
                class="contact-row__id-icon"
                :class="{ 'contact-row__id-icon--hidden': copiedKey === channel.kind }"
                aria-hidden="true"
              />
              <span v-if="copiedKey === channel.kind" class="contact-row__id-copied" role="status">
                <Icon name="check" size="xs" aria-hidden="true" />
                {{ lc('已复制', 'Copied') }}
              </span>
            </button>
          </template>
        </span>

        <!-- 只有二维码和链接需要按钮，带图标 + 文字，避免看不出是做什么的 -->
        <span v-if="channel.qr || channel.url" class="contact-row__actions">
          <PopoverRoot
            v-if="channel.qr"
            :open="openQrKind === channel.kind"
            @update:open="(value) => onQrOpenChange(channel, value)"
          >
            <PopoverTrigger as-child>
              <button
                type="button"
                class="contact-row__act"
                :title="`${nameOf(channel)} ${qrLabel()}`"
              >
                <Icon name="qrCode" size="xs" aria-hidden="true" />
                {{ qrLabel() }}
              </button>
            </PopoverTrigger>
            <PopoverPortal>
              <PopoverContent
                align="end"
                :side-offset="8"
                :collision-padding="8"
                class="contact-row__qr-shell"
                :style="{ zIndex: 90 }"
                :aria-label="`${nameOf(channel)} ${qrLabel()}`"
              >
                <div class="contact-row__qr-pop">
                  <img
                    :src="channel.qr"
                    :alt="`${nameOf(channel)} ${qrLabel()}`"
                    class="contact-row__qr-img"
                    draggable="true"
                    data-native-context-menu
                  />
                  <p class="contact-row__qr-title">{{ nameOf(channel) }}</p>
                  <p class="contact-row__qr-hint">{{ lc('长按图片保存，电脑可右键另存', 'Long-press to save; right-click on desktop') }}</p>
                  <button
                    type="button"
                    class="contact-row__qr-save"
                    :disabled="savingQrKind === channel.kind"
                    @click="saveQr(channel)"
                  >
                    <Icon name="download" size="xs" aria-hidden="true" />
                    {{ lc('保存二维码', 'Save QR code') }}
                  </button>
                </div>
              </PopoverContent>
            </PopoverPortal>
          </PopoverRoot>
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
  padding: 8px 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
}

/* 信息组与操作组分成两列：宽卡片时按钮靠右同一行；窄卡片（如兑换页 300px 侧栏）
   由容器查询自动把操作组换到下一行并靠左，避免两个按钮孤零零飘在右下角。 */
.contact-row__channel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 20px;
  min-width: 0;
}
/* 窄侧栏：按钮换到第二行并左对齐，不右飘 */
.contact-row--stacked .contact-row__channel { grid-template-columns: minmax(0, 1fr); }
.contact-row--stacked .contact-row__actions { justify-self: start; }
.contact-row__identity { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; }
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
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 3px;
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
.contact-row__id-text { display: inline-block; }
.contact-row__id-icon { flex: none; color: var(--st-ink-3); }
.contact-row__id:hover .contact-row__id-icon { color: var(--st-brand-text); }
.contact-row__id-icon--hidden { visibility: hidden; }
.contact-row__id-text--hidden { visibility: hidden; }
.contact-row__id-copied {
  position: absolute;
  inset-inline-start: 4px;
  top: 50%;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  transform: translateY(-50%);
  color: var(--st-brand-text);
  font-size: 0.72rem;
  font-weight: 550;
  white-space: nowrap;
  pointer-events: none;
}
.contact-row__id--copied { color: var(--st-brand-text); background: var(--st-brand-soft); overflow: visible; }

/* 二维码 / 链接：小胶囊按钮，图标 + 文字 */
.contact-row__actions { display: inline-flex; align-items: center; gap: 6px; flex: none; justify-self: end; }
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

/* 二维码浮层：贴按钮下方弹出，和用户卡片/公告一样是页面内浮层 */
.contact-row__qr-shell { outline: none; }
.contact-row__qr-pop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 232px;
  max-width: calc(100vw - 24px);
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}
.contact-row__qr-shell[data-state='open'] .contact-row__qr-pop { animation: contact-qr-in 120ms var(--st-ease); }
@keyframes contact-qr-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
.contact-row__qr-img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  border-radius: var(--st-r-sm);
  background: #fff;
  /* 允许系统长按图片菜单（移动端保存图片）与桌面右键另存 */
  -webkit-touch-callout: default;
  user-select: auto;
}
.contact-row__qr-title { margin: 0; color: var(--st-ink-2); font-size: 0.76rem; font-weight: 550; text-align: center; }
.contact-row__qr-hint { margin: 0; color: var(--st-ink-3); font-size: 0.7rem; line-height: 1.4; text-align: center; }
.contact-row__qr-save {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  height: 32px;
  margin-top: 2px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.76rem;
  font-weight: 500;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    background-color var(--st-t-fast) var(--st-ease);
}
.contact-row__qr-save:hover {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.contact-row__qr-save:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.contact-row__qr-save[disabled] { opacity: 0.5; pointer-events: none; }

/* 手机宽度统一换行，避免任何页面出现按钮挤在右侧一行 */
@media (max-width: 479px) {
  .contact-row { padding-inline: 10px; }
  .contact-row__channel { grid-template-columns: minmax(0, 1fr); }
  .contact-row__actions { justify-self: start; }
  .contact-row__act { height: 32px; padding-inline: 10px; }
}
</style>
