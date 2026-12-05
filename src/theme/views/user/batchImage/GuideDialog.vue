<template>
  <BaseDialog :show="show" :title="t('batchImage.guide.title')" width="wide" @close="emit('close')">
    <div class="guide">
      <ol class="guide__steps">
        <li v-for="step in [1, 2, 3, 4]" :key="step" class="guide__step">
          <span class="guide__num st-num">{{ step }}</span>
          <div class="guide__step-copy">
            <p class="guide__step-title">{{ c(`guide.step${step}Title`) }}</p>
            <p class="guide__step-body">{{ t(`batchImage.guide.step${step}`).replace(/^\d+\.\s*/, '') }}</p>
          </div>
        </li>
      </ol>

      <section class="guide__skill">
        <div class="guide__skill-head">
          <div class="guide__skill-copy">
            <p class="guide__step-title">{{ t('batchImage.guide.skillTitle') }}</p>
            <p class="guide__step-body">{{ t('batchImage.guide.skillDesc') }}</p>
          </div>
          <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('copy')">
            <Icon name="copy" size="sm" />
            {{ t('batchImage.actions.copyInstruction') }}
          </button>
        </div>
        <pre class="st-code guide__code">{{ instruction }}</pre>
      </section>
    </div>
    <template #footer>
      <div class="guide__foot">
        <button type="button" class="st-btn st-btn--ghost" @click="emit('close')">{{ t('common.close') }}</button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { useMiscCopy } from '@/composables/copy/misc'

defineProps<{
  show: boolean
  instruction: string
}>()

const emit = defineEmits<{ close: []; copy: [] }>()
const { t } = useI18n()
const { c } = useMiscCopy()
</script>

<style scoped>
.guide { display: flex; flex-direction: column; gap: clamp(12px, 1.6vw, 18px); }
.guide__steps {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.guide__step {
  display: flex;
  gap: 10px;
  min-width: 0;
  padding: 12px 14px;
  border-radius: var(--st-r-md);
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.guide__num {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  font-size: 11.5px;
  font-weight: 600;
}
.guide__step-copy { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.guide__step-title { font-size: 0.85rem; font-weight: 600; color: var(--st-ink); }
.guide__step-body { font-size: 0.79rem; line-height: 1.65; color: var(--st-ink-2); overflow-wrap: anywhere; }
.guide__skill { display: flex; flex-direction: column; gap: 10px; padding-top: clamp(16px, 2.4vw, 22px); border-top: 1px solid var(--st-line); }
.guide__skill-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px; }
.guide__skill-copy { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.guide__code {
  display: block;
  margin: 0;
  max-height: min(46vh, 420px);
  overflow: auto;
  padding: 14px 16px;
  border-radius: var(--st-r-md);
  background: var(--st-bg-sink);
  border: 1px solid var(--st-line);
  font-family: var(--st-font-mono);
  font-size: 0.74rem;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--st-ink-2);
}
.guide__foot { display: flex; justify-content: flex-end; }
@media (max-width: 720px) {
  .guide__steps { grid-template-columns: 1fr; }
  .guide .st-btn { min-height: 44px; }
  .guide__step { padding: 14px; }
  .guide__num { font-size: 12px; }
  .guide__code { font-size: 0.78rem; }
}
</style>
