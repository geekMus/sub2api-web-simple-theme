<template>
  <article
    class="st-card st-card--pad st-card--lift keys__card"
    :class="{ 'keys__card--off': row.status !== 'active', 'keys__card--group-open': vm.groupSelectorKeyId === row.id }"
    data-test="key-card"
    role="listitem"
    :data-key-id="row.id"
    @contextmenu.prevent="vm.openKeyContextMenu($event, row)"
  >
    <header class="keys__card-head">
      <label class="keys__select">
        <input
          type="checkbox"
          data-test="key-select"
          :checked="vm.isSelected(row.id)"
          :aria-label="vm.t('keys.bulkEdit.selectKey', { name: row.name })"
          @change="vm.onKeySelectChange(row, ($event.target as HTMLInputElement).checked)"
        />
      </label>
      <span class="keys__name" :title="row.name">{{ row.name }}</span>
      <Icon v-if="row.ip_whitelist?.length > 0 || row.ip_blacklist?.length > 0" name="shield" size="sm" class="keys__shield" :title="vm.t('keys.ipRestrictionEnabled')" />
      <span v-if="vm.isColumnVisible('id')" class="keys__id st-num" data-test="key-id">#{{ row.id }}</span>
      <span v-if="vm.isColumnVisible('status')" class="keys__status" :class="'keys__status--' + row.status">
        <span class="keys__status-dot" aria-hidden="true"></span>
        {{ vm.t('keys.status.' + row.status) }}
      </span>
    </header>

    <div v-if="vm.isColumnVisible('key')" class="keys__sk">
      <span class="keys__sk-tag">{{ vm.lc('密钥', 'key') }}</span>
      <code class="keys__sk-code">{{ vm.maskApiKey(row.key) }}</code>
      <button
        type="button"
        class="keys__sk-copy"
        :class="{ 'keys__sk-copy--done': vm.copiedKeyId === row.id }"
        :title="vm.copiedKeyId === row.id ? vm.t('keys.copied') : vm.t('keys.copyToClipboard')"
        @click="vm.copyToClipboard(row.key, row.id)"
      >
        <Icon :name="vm.copiedKeyId === row.id ? 'check' : 'clipboard'" size="sm" :stroke-width="2" />
      </button>
    </div>

    <div class="keys__details" tabindex="0" :aria-label="row.name">
      <dl class="keys__metrics">
        <div v-if="vm.isColumnVisible('usage')" class="keys__metric keys__metric--wide">
          <dt>{{ vm.c('usercore.keys.todaySpend') }}</dt>
          <dd class="st-num" data-test="usage">
            <template v-if="vm.usageLoading && !vm.usageStats[row.id]">
              <LoadingSpinner size="sm" class="keys__loading-spinner keys__loading-spinner--inline" data-test="usage-pending" />
            </template>
            <template v-else>
              $ {{ (vm.usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}<i>/ ${{ (vm.usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</i>
            </template>
          </dd>
        </div>
        <div class="keys__metric keys__metric--wide">
          <dt>{{ vm.lc('限额', 'Limit') }}</dt>
          <dd class="st-num" :class="{ 'keys__fact-danger': row.quota > 0 && row.quota_used >= row.quota }">
            <template v-if="row.quota > 0">
              $ {{ row.quota_used?.toFixed(2) || '0.00' }}<i>/ ${{ row.quota.toFixed(2) }}</i>
            </template>
            <template v-else>{{ vm.lc('不限', 'Unlimited') }}</template>
          </dd>
        </div>
        <div v-if="vm.isColumnVisible('rate_limit')" class="keys__extras">
          <dt class="sr-only">{{ vm.t('keys.rateLimitSection') }}</dt>
          <dd
            class="keys__ratelimit"
            :class="{ 'keys__ratelimit--off': !vm.hasRateLimits(row) }"
            :title="vm.hasRateLimits(row) ? undefined : vm.t('keys.rateLimitOffHint')"
          >
            <div class="keys__rl-head">
              <span class="keys__rl-title">{{ vm.t('keys.rateLimitSection') }}</span>
              <span class="keys__rl-side">
                <button
                  v-if="vm.hasRateLimits(row) && (row.usage_5h > 0 || row.usage_1d > 0 || row.usage_7d > 0)"
                  type="button"
                  class="keys__textbtn"
                  :title="vm.t('keys.resetRateLimitUsage')"
                  @click.stop="vm.confirmResetRateLimitFromTable(row)"
                >
                  {{ vm.t('keys.resetUsage') }}
                </button>
                <span
                  class="keys__rl-state"
                  :class="vm.hasRateLimits(row) ? 'keys__rl-state--on' : 'keys__rl-state--off'"
                >
                  {{ vm.hasRateLimits(row) ? vm.t('keys.rateLimitOn') : vm.t('keys.rateLimitOff') }}
                </span>
              </span>
            </div>

            <template v-if="vm.hasRateLimits(row)">
              <div class="keys__rl-grid">
                <div v-for="w in vm.rateWindows(row)" :key="w.key" class="keys__rl-cell">
                  <span class="keys__rl-w">{{ w.key }}</span>
                  <span class="keys__rl-amt st-num">
                    $ {{ (w.used ?? 0).toFixed(2) }}<i>/${{ (w.limit ?? 0).toFixed(2) }}</i>
                  </span>
                  <span class="keys__bar">
                    <span
                      class="keys__bar-fill"
                      :style="{ width: Math.min((((w.used ?? 0) / (w.limit || 1)) * 100), 100) + '%' }"
                    ></span>
                  </span>
                  <span v-if="vm.formatResetTime(w.resetAt)" class="keys__rl-reset">⟳ {{ vm.formatResetTime(w.resetAt) }}</span>
                </div>
              </div>
            </template>
          </dd>
        </div>
        <div v-if="vm.isColumnVisible('current_concurrency')" class="keys__metric">
          <dt>{{ vm.c('usercore.keys.concurrency') }}</dt>
          <dd>
            <span v-if="row.current_concurrency" data-test="current-concurrency" class="st-num">{{ row.current_concurrency }}</span>
            <span v-else data-test="current-concurrency" class="st-num keys__fact-muted">{{ vm.lc('不限制', 'Unlimited') }}</span>
          </dd>
        </div>
        <div v-if="vm.isColumnVisible('expires_at')" class="keys__metric">
          <dt>{{ vm.c('usercore.keys.expires') }}</dt>
          <dd class="keys__fact-muted" :class="{ 'keys__fact-danger': row.expires_at && new Date(row.expires_at) < new Date() }">
            {{ row.expires_at ? vm.formatDateTime(row.expires_at) : vm.c('usercore.keys.noExpiry') }}
          </dd>
        </div>
        <div v-if="vm.isColumnVisible('last_used_at')" class="keys__metric">
          <dt>{{ vm.t('keys.lastUsedAt') }}</dt>
          <dd class="keys__fact-muted">{{ row.last_used_at ? vm.formatDateTime(row.last_used_at) : '-' }}</dd>
        </div>
        <div v-if="vm.isColumnVisible('created_at')" class="keys__metric">
          <dt>{{ vm.t('keys.created') }}</dt>
          <dd class="keys__fact-muted">{{ vm.formatShortDate(row.created_at) }}</dd>
        </div>
        <div v-if="vm.isColumnVisible('last_used_ip')" class="keys__metric">
          <dt>{{ vm.t('keys.lastUsedIP') }}</dt>
          <dd class="keys__fact-muted st-num" data-test="last-used-ip">{{ row.last_used_ip || '—' }}</dd>
        </div>
      </dl>
    </div>

    <footer class="keys__card-foot">
      <PopoverRoot
        :open="vm.groupSelectorKeyId === row.id"
        @update:open="(open: boolean) => vm.setGroupSelectorOpen(row, open)"
      >
        <PopoverTrigger as-child>
          <button
            v-if="vm.isColumnVisible('group')"
            type="button"
            class="keys__group-btn"
            :class="{ 'keys__group-btn--open': vm.groupSelectorKeyId === row.id }"
            :ref="(el: any) => vm.setGroupButtonRef(row.id, el)"
            :title="vm.t('keys.clickToChangeGroup')"
            :disabled="vm.isKeyPending(row.id, 'group')"
            :aria-busy="vm.isKeyPending(row.id, 'group')"
            @pointerdown.capture="onGroupPointerDown"
            @keydown.capture="onGroupKeydown"
          >
            <span v-if="vm.isKeyPending(row.id, 'group')" class="keys__btn-spin" aria-hidden="true"></span>
            <span v-if="row.group" class="keys__group-chip">
              <span class="keys__group-dot" aria-hidden="true"></span>
              <span class="keys__group-name" :title="row.group.name">{{ row.group.name }}</span>
            </span>
            <span v-else class="keys__group-empty">{{ vm.t('keys.noGroup') }}</span>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" class="keys__group-caret" aria-hidden="true">
              <path d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </PopoverTrigger>

        <PopoverPortal>
          <PopoverContent as-child align="start" :side-offset="4" :collision-padding="8" @open-auto-focus="onGroupOpenAutoFocus">
            <div class="keys-groups" :style="{ width: vm.openDropdownWidth + 'px' }">
              <div class="keys-groups__head">
                <div class="keys-prefixwrap">
                  <svg class="keys-groups__searchicon" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    :value="vm.groupSearchQuery"
                    type="text"
                    class="st-input keys-groups__search"
                    :placeholder="vm.t('keys.searchGroup')"
                    @input="vm.setGroupSearchQuery(($event.target as HTMLInputElement).value)"
                  />
                </div>
              </div>
              <div class="keys-groups__list">
                <button
                  v-for="option in vm.filteredGroupOptions"
                  :key="option.value ?? 'null'"
                  type="button"
                  :class="[
                    'keys-groups__item',
                    row.group_id === option.value || (!row.group_id && option.value === null)
                      ? 'keys-groups__item--on'
                      : ''
                  ]"
                  :title="option.description || undefined"
                  @click="vm.changeGroup(row, option.value)"
                >
                  <GroupOptionItem
                    :name="option.label"
                    :platform="option.platform"
                    :subscription-type="option.subscriptionType"
                    :rate-multiplier="option.rate"
                    :user-rate-multiplier="option.userRate"
                    :peak-rate-enabled="option.peakRateEnabled"
                    :peak-start="option.peakStart"
                    :peak-end="option.peakEnd"
                    :peak-rate-multiplier="option.peakRateMultiplier"
                    :description="option.description"
                    :selected="row.group_id === option.value || (!row.group_id && option.value === null)"
                  />
                </button>
                <div v-if="vm.filteredGroupOptions.length === 0" class="keys-hint keys-groups__empty">
                  {{ vm.t('keys.noGroupFound') }}
                </div>
              </div>
            </div>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
      <div class="keys__actions">
        <button
          type="button"
          class="keys__quick-import"
          :title="vm.t('keys.quickImport')"
          @click="vm.openQuickImport(row)"
        >
          <Icon name="sparkles" size="sm" aria-hidden="true" />
          <span>{{ vm.t('keys.quickImport') }}</span>
        </button>

        <div class="keys__action-group">
          <button
            type="button"
            class="keys__action"
            :class="row.status === 'active' ? 'keys__action--stop' : 'keys__action--start'"
            :title="row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable')"
            :aria-label="row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable')"
            :disabled="vm.isKeyPending(row.id, 'status')"
            :aria-busy="vm.isKeyPending(row.id, 'status')"
            @click="vm.toggleKeyStatus(row)"
          >
            <span v-if="vm.isKeyPending(row.id, 'status')" class="keys__btn-spin" aria-hidden="true"></span>
            <template v-else>
              <Icon v-if="row.status === 'active'" name="ban" size="sm" />
              <Icon v-else name="checkCircle" size="sm" />
            </template>
          </button>
          <button
            type="button"
            class="keys__action"
            :title="vm.t('common.edit')"
            :aria-label="vm.t('common.edit')"
            @click="vm.editKey(row)"
          >
            <Icon name="edit" size="sm" />
          </button>
          <button
            type="button"
            class="keys__action keys__action--danger"
            :title="vm.t('common.delete')"
            :aria-label="vm.t('common.delete')"
            :disabled="vm.isKeyPending(row.id, 'delete')"
            :aria-busy="vm.isKeyPending(row.id, 'delete')"
            @click="vm.confirmDelete(row)"
          >
            <span v-if="vm.isKeyPending(row.id, 'delete')" class="keys__btn-spin" aria-hidden="true"></span>
            <Icon v-else name="trash" size="sm" />
          </button>
        </div>
      </div>
    </footer>
  </article>
</template>

<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import GroupOptionItem from '@/theme/components/common/GroupOptionItem.vue'

defineProps<{ row: Record<string, any>; vm: Record<string, any> }>()

/** 指针打开分组弹层时不聚焦搜索框（移动端会弹软键盘），键盘打开时保留。 */
let groupOpenedByKeyboard = false
function onGroupPointerDown(): void {
  groupOpenedByKeyboard = false
}
function onGroupKeydown(event: KeyboardEvent): void {
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) groupOpenedByKeyboard = true
}
function onGroupOpenAutoFocus(event: Event): void {
  if (!groupOpenedByKeyboard) event.preventDefault()
  groupOpenedByKeyboard = false
}
</script>

<style scoped src="./KeyCard.css"></style>
