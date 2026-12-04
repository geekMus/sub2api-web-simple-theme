<template>
  <BaseDialog
    :show="show"
    :title="item?.title || t('announcements.title')"
    width="wide"
    @close="emit('close')"
  >
    <div v-if="item" class="ann-detail">
      <div class="ann-detail__meta">
        <span class="st-pill st-pill--dot">{{ t('announcements.title') }}</span>
        <span class="ann-detail__date st-num">{{ formatFullDate(item.created_at) }}</span>
      </div>
      <!-- 正文按 Markdown 渲染（与公告弹窗同一套解析/清洗，外链新窗口打开） -->
      <div class="ann-detail__body markdown-body" v-html="renderedContent"></div>
    </div>
    <template #footer>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import type { UserAnnouncement } from '@/types'
import { renderAnnouncementHtml } from '@/theme/utils/announcementMarkdown'
import '@/theme/styles/user/announcement-markdown.css'

const props = defineProps<{ show: boolean; item: UserAnnouncement | null }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const { t } = useI18n()

const renderedContent = computed(() => renderAnnouncementHtml(props.item?.content))

function formatFullDate(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}
</script>

<style scoped>
.ann-detail { display: flex; flex-direction: column; gap: 12px; }
.ann-detail__meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ann-detail__date { font-size: 0.74rem; color: var(--st-ink-3); }
.ann-detail__body {
  max-height: min(58vh, 520px);
  overflow: auto;
  padding-inline-end: 6px;
  overflow-wrap: anywhere;
}
</style>
