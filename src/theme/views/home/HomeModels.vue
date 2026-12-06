<template>
  <section id="models" class="home-section">
    <div class="home-shell home-models__grid">
      <div class="home-models__copy">
        <p class="home-eyebrow home-reveal">{{ c('home.modelsEyebrow') }}</p>
        <h2 class="home-h2 home-reveal">{{ c('home.modelsHeadline') }}</h2>
        <p class="home-lead home-reveal">{{ c('home.modelsLine') }}</p>
      </div>

      <div class="home-models__list">
        <div v-for="model in models" :key="model.name" class="home-model">
          <PlatformIcon :platform="model.platform" size="sm" />
          <span class="home-model__name">{{ model.name }}</span>
          <span class="home-model__meta">{{ model.vendor }}</span>
        </div>
        <p class="home-models__note">{{ c('home.modelsNote') }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import type { GroupPlatform } from '@/types'

const { c } = useSimpleCopy()

/** 示意列表：只列三类官方协议的代表模型，实际以控制台「可用渠道」为准 */
const models: { name: string; platform: GroupPlatform; vendor: string }[] = [
  { name: 'claude-opus-4', platform: 'anthropic', vendor: 'Anthropic' },
  { name: 'claude-sonnet-4', platform: 'anthropic', vendor: 'Anthropic' },
  { name: 'gpt-4.1', platform: 'openai', vendor: 'OpenAI' },
  { name: 'gpt-4o', platform: 'openai', vendor: 'OpenAI' },
  { name: 'gemini-2.5-pro', platform: 'gemini', vendor: 'Google' },
  { name: 'gemini-2.5-flash', platform: 'gemini', vendor: 'Google' },
]
</script>
