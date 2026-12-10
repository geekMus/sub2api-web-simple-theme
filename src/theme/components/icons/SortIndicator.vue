<script setup lang="ts">
defineProps<{ direction: 'asc' | 'desc' | 'none' }>()
</script>

<template>
  <svg
    class="sort-indicator"
    :data-sort-direction="direction"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :class="{ 'sort-indicator__arrow--active': direction === 'desc' }" d="m3 16 4 4 4-4M7 20V4" />
    <path :class="{ 'sort-indicator__arrow--active': direction === 'asc' }" d="m21 8-4-4-4 4M17 4v16" />
  </svg>
</template>

<style scoped>
/*!
 * Lucide Arrow Down Up (https://lucide.dev/icons/arrow-down-up), ISC License
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
.sort-indicator { flex: none; stroke: var(--st-ink-2); }
.sort-indicator__arrow--active { stroke: var(--st-brand-text); }
</style>
