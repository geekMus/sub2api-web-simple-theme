<template>
  <!--
    演示站首页页脚的仓库入口 —— 只在演示构建里被 HomeView 动态加载。

    为什么单独成一个组件：Vite 按动态 import 拆 chunk，非演示构建（开发栈 / 生产发布）
    根本不引用这个文件，产物里既没有这段模板也没有它的样式，连 GitHubMark 图标
    也不会被打包进去。
  -->
  <a
    class="home-foot__repo"
    :href="repoUrl"
    target="_blank"
    rel="noopener noreferrer"
    :aria-label="ariaLabel"
    :title="repoUrl"
  >
    <GitHubMark class="home-foot__repo-icon" />
    <span class="home-foot__repo-name">{{ repoOwnerRepo }}</span>
    <span class="home-foot__repo-tag">{{ label }}</span>
  </a>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ATTRIBUTION } from '@/utils/attribution'
import GitHubMark from '@/theme/components/auth/GitHubMark.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()
const repoUrl = ATTRIBUTION.repository
/** owner/repo：去掉协议与域名，页脚只显示这一截 */
const repoOwnerRepo = computed(() => ATTRIBUTION.repository.replace(/^https?:\/\/github\.com\//, ''))
const label = computed(() => c('home.footerRepo'))
const ariaLabel = computed(() => c('home.footerRepoAria'))
</script>

<style scoped>
/* 描边胶囊：安静地待在版权下方，hover/focus 才提亮，不跟收尾区 CTA 抢注意力。 */
.home-foot__repo {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 4px 11px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: var(--st-bg);
  color: var(--st-ink-3);
  font-size: 0.74rem;
  line-height: 1.4;
  text-decoration: none;
  transition: color 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
}
.home-foot__repo:hover,
.home-foot__repo:focus-visible {
  color: var(--st-ink);
  border-color: var(--st-line-2);
  background: var(--st-bg-soft);
}
.home-foot__repo:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.home-foot__repo-icon { width: 14px; height: 14px; flex: none; }
.home-foot__repo-name {
  font-family: var(--st-font-mono);
  letter-spacing: 0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.home-foot__repo-tag { flex: none; color: var(--st-ink-3); }
.home-foot__repo-tag::before { content: '·'; margin-right: 6px; }
</style>
