<template>
  <section class="home-logos">
    <div class="home-wrap">
      <p class="home-logos__cap">{{ c('home.logosCap') }}</p>
      <div class="home-logos__row">
        <span v-for="name in names" :key="name" class="home-logos__name">{{ name }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()
const names = ['OpenAI', 'Anthropic', 'Google', 'DeepSeek', 'Qwen', 'xAI']
</script>
