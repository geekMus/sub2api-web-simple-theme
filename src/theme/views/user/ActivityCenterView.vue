<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import EmptyState from '@/theme/components/common/EmptyState.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import UserShell from '@/theme/components/shell/UserShell.vue'

const { t } = useI18n()
</script>

<template>
  <UserShell>
    <section class="st-section--tight">
      <div class="st-shell">
        <div class="st-card st-card--pad">
          <EmptyState :title="t('dashboard.activityEmpty')">
            <template #icon><Icon name="calendar" size="xl" aria-hidden="true" /></template>
          </EmptyState>
        </div>
      </div>
    </section>
  </UserShell>
</template>
