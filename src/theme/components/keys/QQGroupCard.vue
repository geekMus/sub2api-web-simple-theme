<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@/composables/useClipboard'
import Icon from '@/theme/components/icons/Icon.vue'

const groupId = '1130040804'
// 官方加群链接：QQ 客户端「群资料 → 分享 → 复制链接」生成，k/authKey 为群专属凭据，有时效（约 7 天）。
// 失效后在 QQ 里重新生成并替换此链接；不要退回 mqqapi:// 之类的 scheme——最新版 NTQQ 桌面端不响应，
// 由 qm.qq.com 官方中间页负责唤起客户端是唯一随版本更新持续维护的路径。
const joinUrl =
  'https://qm.qq.com/cgi-bin/qm/qr?_wv=1027&k=-cMD2EengT9hedFlP3DwGa9OUy35olor&authKey=DGDaSvfocxXWwg1Ulube8BAgBTCUKa0MttyrM7DbzaJUnC03diWtkHxQAejy0%2Bev&noverify=0&group_code=1130040804'

const { locale } = useI18n()
const { copied, copyToClipboard } = useClipboard()
const lc = (zh: string, en: string) => locale.value.startsWith('zh') ? zh : en
</script>

<template>
  <section class="qq-group" :aria-label="lc('北辰官方 QQ 群', 'Beichen official QQ group')">
    <div class="qq-group__info">
      <Icon class="qq-group__glyph" name="users" size="md" aria-hidden="true" />
      <div class="qq-group__copy">
        <h2>{{ lc('北辰官方 QQ 群', 'Beichen official QQ group') }}</h2>
        <p>{{ lc('群号', 'Group ID') }} <span class="st-num">{{ groupId }}</span></p>
      </div>
    </div>
    <div class="qq-group__actions">
      <a class="st-btn st-btn--primary st-btn--sm" :href="joinUrl" target="_blank" rel="noopener">
        <Icon name="externalLink" size="xs" aria-hidden="true" />
        {{ lc('加入 QQ 群', 'Join QQ group') }}
      </a>
      <button
        type="button"
        class="st-btn st-btn--quiet st-btn--sm"
        @click="copyToClipboard(groupId, lc('已复制 QQ 群号', 'QQ group ID copied'))"
      >
        <Icon :name="copied ? 'check' : 'clipboard'" size="xs" aria-hidden="true" />
        {{ copied ? lc('已复制', 'Copied') : lc('复制群号', 'Copy group ID') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.qq-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  min-width: 0;
  padding: 5px 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
}
.qq-group__info, .qq-group__actions { display: flex; align-items: center; gap: 8px; }
.qq-group__glyph { flex: none; color: var(--st-brand-text); }
.qq-group__copy h2 { margin: 0; color: var(--st-ink); font-size: 0.8rem; font-weight: 650; line-height: 1.35; }
.qq-group__copy p { margin: 0; color: var(--st-ink-2); font-size: 0.73rem; line-height: 1.4; }
.qq-group__actions { flex-wrap: wrap; margin-inline-start: auto; }
.qq-group__actions .st-btn { border-radius: var(--st-r-sm); }
.qq-group__actions button { min-width: 8.5em; }

@media (max-width: 639px) {
  .qq-group { padding: 8px 12px; }
  .qq-group__actions .st-btn { min-height: 44px; }
}
</style>
