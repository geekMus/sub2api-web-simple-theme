<template>
  <div
    class="empty-state"
    :class="[`empty-state--${size}`, { 'empty-state--dashed': variant === 'dashed' }]"
    :aria-busy="loading || undefined"
  >
    <div v-if="loading" class="empty-state__loading" role="status">
      <LoadingSpinner size="sm" class="empty-state__spinner" aria-hidden="true" />
      <span>{{ loadingText || t('common.loading') }}</span>
    </div>

    <template v-else>
      <!-- 整张插画优先；没有插画时用图标方块 -->
      <slot name="illustration">
        <div
          class="empty-state__mark mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-ui-soft"
        >
          <slot name="icon">
            <component v-if="icon" :is="icon" class="empty-state-icon h-10 w-10" aria-hidden="true" />
            <svg
              v-else
              class="empty-state-icon h-10 w-10"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              stroke-width="1.5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
              />
            </svg>
          </slot>
        </div>
      </slot>

      <h3 v-if="displayTitle" class="empty-state-title">
        {{ displayTitle }}
      </h3>

      <p v-if="description" class="empty-state-description">
        {{ description }}
      </p>

      <div v-if="actionText || secondaryActionText || $slots.action" class="empty-state__actions">
        <slot name="action">
          <component
            :is="actionTo ? 'RouterLink' : 'button'"
            v-if="actionText"
            :to="actionTo"
            :class="actionTone === 'quiet' ? 'st-btn st-btn--quiet' : 'btn btn-primary'"
            @click="!actionTo && $emit('action')"
          >
            <Icon v-if="actionIcon" name="plus" size="md" class="mr-2" />
            {{ actionText }}
          </component>
        </slot>
        <button
          v-if="secondaryActionText"
          type="button"
          class="st-btn st-btn--quiet"
          @click="emit('secondary-action')"
        >
          {{ secondaryActionText }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Component } from 'vue'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'

const { t } = useI18n()

interface Props {
  icon?: Component | string
  title?: string
  description?: string
  /** 兼容旧调用：只作为描述的回退，不改变标题 */
  message?: string
  actionText?: string
  actionTo?: string | object
  actionIcon?: boolean
  /** 加载态：转圈 + 文案，替代各页自写的 loading 块 */
  loading?: boolean
  loadingText?: string
  /** dashed：虚线卡片 + 顶部径向光（密钥空态那套） */
  variant?: 'plain' | 'dashed'
  /** inline：表格单元格 / 图表卡内部使用，尺寸更小 */
  size?: 'page' | 'inline'
  /** 主按钮语气 */
  actionTone?: 'primary' | 'quiet'
  /** 第二个动作（如「清空筛选」） */
  secondaryActionText?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  actionIcon: true,
  loading: false,
  variant: 'plain',
  size: 'page',
  actionTone: 'primary',
})

const displayTitle = computed(() => props.title || t('common.noData'))

const emit = defineEmits<{ action: []; 'secondary-action': [] }>()
</script>

<style scoped>
.empty-state__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 24px;
}

.empty-state__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 160px;
  color: var(--st-ink-2);
}
.empty-state__spinner { flex: none; color: var(--st-brand-text); }

/* 虚线卡片：密钥空态原来的外观，抽成变体后其它页也能用 */
.empty-state--dashed {
  gap: 12px;
  padding: clamp(32px, 6vw, 64px) 20px;
  border: 1px dashed var(--st-line-2);
  border-radius: var(--st-r-xl);
  background: radial-gradient(
    ellipse 60% 70% at 50% 0%,
    color-mix(in srgb, var(--st-brand) 7%, transparent),
    transparent 72%
  );
}

/* 表格单元格、图表卡内部：更紧凑，尺寸降一档 */
.empty-state--inline {
  padding: 20px 8px;
}
.empty-state--inline .empty-state__mark {
  width: 56px;
  height: 56px;
  margin-bottom: 12px;
  border-radius: 14px;
}
.empty-state--inline .empty-state-icon {
  width: 26px;
  height: 26px;
  margin-bottom: 0;
}
.empty-state--inline .empty-state-title {
  margin-bottom: 2px;
  font-size: 0.92rem;
}
.empty-state--inline .empty-state-description {
  font-size: 0.82rem;
}
.empty-state--inline.empty-state--dashed {
  padding: 24px 16px;
}

.dark .empty-state__mark { background: var(--st-bg-soft); }
</style>
