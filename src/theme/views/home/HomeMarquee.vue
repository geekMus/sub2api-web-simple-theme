<template>
  <div class="home-marquee" aria-hidden="true">
    <div class="home-marquee__row">
      <span v-for="(word, index) in doubled" :key="index" class="home-marquee__item">
        {{ word }}<span class="home-marquee__dot"></span>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const words = ['OpenAI', 'Anthropic', 'Gemini', 'GPT-4.1', 'Claude Sonnet', 'Gemini 2.5 Pro', 'DeepSeek', 'Qwen']
const doubled = computed(() => [...words, ...words])
</script>
