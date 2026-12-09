<template>
  <div
    v-if="mode === 'checkbox' && documents.length > 0"
    class="px-0.5"
  >
    <div class="flex items-start gap-2">
      <input
        id="login-agreement-consent"
        type="checkbox"
        :checked="accepted"
        class="mt-[2px] h-4 w-4 flex-shrink-0 rounded border-line-2 text-brand-text focus:ring-brand"
        @change="handleCheckboxChange"
      />
      <div class="min-w-0 flex-1">
        <p class="text-[13px] leading-5 text-ui-2">
          <label
            for="login-agreement-consent"
            class="cursor-pointer text-ui-2"
          >
            {{ t('legal.loginAgreementPrompt.checkboxPrefix') }}
          </label>
          <template v-for="(doc, index) in documents" :key="doc.id || doc.title">
            <RouterLink
              :to="documentRoute(doc)"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-brand-text underline-offset-4 transition hover:text-brand-text hover:underline"
            >
              {{ doc.title }}
            </RouterLink>
            <span v-if="index < documents.length - 1">{{ t('legal.loginAgreementPrompt.documentSeparator') }}</span>
          </template>
        </p>
      </div>
    </div>
  </div>

  <div
    v-else-if="!accepted && documents.length > 0"
    class="rounded-lg border border-brand bg-brand-soft p-3 text-sm text-brand-text"
  >
    <div class="flex items-start gap-3">
      <Icon name="shield" size="sm" class="mt-0.5 flex-shrink-0 text-brand-text" />
      <div class="min-w-0 flex-1">
        <p class="font-medium">{{ t('legal.loginAgreementPrompt.noticeTitle') }}</p>
        <p class="mt-1 text-brand-text">
          {{ t('legal.loginAgreementPrompt.noticeDescription') }}
        </p>
      </div>
      <button
        type="button"
        class="flex-shrink-0 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand"
        @click="emit('open')"
      >
        {{ t('legal.loginAgreementPrompt.viewTerms') }}
      </button>
    </div>
  </div>

  <DialogRoot :open="dialogVisible">
    <DialogPortal>
      <DialogContent
        as-child
        aria-modal="true"
        :aria-label="t('legal.loginAgreementPrompt.dialogTitle')"
        @escape-key-down="keepAgreementOpen"
        @pointer-down-outside="keepAgreementOpen"
        @focus-outside="keepAgreementOpen"
      >
        <div class="agreement-modal fixed inset-0 z-[140] flex items-center justify-center overflow-y-auto bg-gray-950/60 p-4">
        <div class="agreement-panel w-full max-w-[600px] overflow-hidden rounded-2xl bg-ui-bg shadow-2xl ring-1 ring-black/10 dark:ring-white/10">
          <div class="border-b border-line bg-ui-bg px-6 py-6">
            <div class="flex items-start gap-4">
              <span class="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text ring-1 ring-brand">
                <Icon name="shield" size="md" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-bold tracking-normal text-ui dark:text-white">
                    {{ t('legal.loginAgreementPrompt.dialogTitle') }}
                  </h2>
                  <span
                    v-if="updatedAt"
                    class="rounded-full bg-ui-soft px-2.5 py-1 text-xs font-medium text-ui-2"
                  >
                    {{ updatedAt }}
                  </span>
                </div>
                <p class="mt-2 text-sm leading-6 text-ui-2">
                  {{
                    t('legal.loginAgreementPrompt.dialogDescription', {
                      date: updatedAt || t('legal.loginAgreementPrompt.recently'),
                    })
                  }}
                </p>
              </div>
            </div>
          </div>

          <div class="max-h-[58vh] overflow-y-auto px-6 py-5">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-sm font-semibold text-ui dark:text-white">{{ t('legal.loginAgreementPrompt.relatedDocuments') }}</p>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <RouterLink
                v-for="(doc, index) in documents"
                :key="doc.id || doc.title"
                :to="documentRoute(doc)"
                target="_blank"
                rel="noopener noreferrer"
                class="group flex min-h-[72px] w-full items-center gap-3 rounded-xl border border-line bg-ui-soft px-4 py-3 text-left transition hover:-translate-y-0.5 hover:border-brand hover:bg-white hover:shadow-sm"
              >
                <span class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-ui-bg text-ui-2 ring-1 ring-line transition group-hover:bg-brand-soft group-hover:text-brand-text group-hover:ring-brand">
                  <Icon :name="documentIcon(index, doc.title)" size="sm" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold text-ui dark:text-white">{{ doc.title }}</span>
                </span>
                <span class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-ui-3 transition group-hover:bg-brand-soft group-hover:text-brand-text">
                  <Icon name="externalLink" size="sm" />
                </span>
              </RouterLink>
            </div>
          </div>

          <div class="border-t border-line bg-ui-soft px-6 py-4">
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                class="rounded-xl border border-line bg-ui-bg px-4 py-3 text-sm font-semibold text-ui-2 transition hover:bg-ui-soft"
                @click="emit('reject')"
              >
                {{ t('legal.loginAgreementPrompt.reject') }}
              </button>
              <button
                type="button"
                class="rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition hover:bg-brand"
                @click="emit('accept')"
              >
                {{ t('legal.loginAgreementPrompt.accept') }}
              </button>
            </div>
          </div>
        </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DialogContent, DialogPortal, DialogRoot } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import type { LoginAgreementDocument } from '@/types'

const { t } = useI18n()

const props = withDefaults(defineProps<{
  accepted: boolean
  documents: LoginAgreementDocument[]
  mode: 'modal' | 'checkbox' | string
  updatedAt?: string
  visible: boolean
}>(), {
  updatedAt: ''
})

const emit = defineEmits<{
  accept: []
  reject: []
  open: []
}>()

const dialogVisible = computed(() => props.visible && documents.value.length > 0)
const documents = computed(() => props.documents.filter((doc) => doc.title.trim()))
const updatedAt = computed(() => props.updatedAt || '')
const accepted = computed(() => props.accepted)
const mode = computed(() => props.mode === 'checkbox' ? 'checkbox' : 'modal')

function documentRoute(doc: LoginAgreementDocument) {
  return {
    name: 'LegalDocument',
    params: {
      documentId: doc.id || doc.title,
    },
  }
}

/** 登录协议必须显式点「同意 / 拒绝」，不让 Esc / 外部点击关闭（交互由 reka 接管，关闭保持禁用） */
function keepAgreementOpen(event: Event): void {
  event.preventDefault()
}

function handleCheckboxChange(event: Event): void {
  const checked = (event.target as HTMLInputElement).checked
  if (checked) {
    emit('accept')
  } else {
    emit('reject')
  }
}

function documentIcon(index: number, title: string): 'document' | 'shield' | 'globe' | 'cog' {
  const normalizedTitle = title.toLowerCase()
  if (
    normalizedTitle.includes('policy') ||
    normalizedTitle.includes('privacy') ||
    title.includes('政策') ||
    title.includes('隐私')
  ) {
    return 'shield'
  }
  if (
    normalizedTitle.includes('country') ||
    normalizedTitle.includes('region') ||
    title.includes('国家') ||
    title.includes('地区')
  ) {
    return 'globe'
  }
  if (index === 3) {
    return 'cog'
  }
  return 'document'
}
</script>

<style scoped>
/* 弹层进场/退场：reka 负责挂载，动画仍用视觉规范里的 180ms 淡入 + 面板轻位移 */
.agreement-modal[data-state='open'] { animation: agreement-fade-in 180ms ease; }
.agreement-modal[data-state='closed'] { animation: agreement-fade-out 180ms ease both; }
.agreement-modal[data-state='open'] .agreement-panel { animation: agreement-panel-in 180ms var(--st-ease, ease); }
.agreement-modal[data-state='closed'] .agreement-panel { animation: agreement-panel-out 180ms ease both; }
@keyframes agreement-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes agreement-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes agreement-panel-in {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
@keyframes agreement-panel-out {
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(8px) scale(0.98); }
}
@media (prefers-reduced-motion: reduce) {
  .agreement-modal[data-state],
  .agreement-modal[data-state] .agreement-panel { animation: none; }
}
</style>
