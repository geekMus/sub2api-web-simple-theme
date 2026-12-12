<template>
  <TableShell
    ref="shell"
    :label="vm.t('nav.apiKeys')"
    root-class="keys-table st-card"
    scroll-class="keys-table__scroll"
    table-class="keys-table__table st-num"
    :row-class="(row) => row.status !== 'active' ? 'keys-table__row keys-table__row--off' : 'keys-table__row'"
    :row-attrs="(row) => ({ 'data-key-id': row.id })"
    :columns="columns"
    :rows="rows"
    :row-key="(row) => row.id"
    @row-contextmenu="(event, row) => vm.openKeyContextMenu(event, row)"
  >
    <template #head-select>
      <span class="sr-only">{{ vm.lc('选择', 'Select') }}</span>
    </template>

    <template #cell-select="{ row }">
              <label class="keys__select">
                <input
                  type="checkbox"
                  :checked="vm.isSelected(row.id)"
                  :aria-label="vm.t('keys.bulkEdit.selectKey', { name: row.name })"
                  @change="vm.onKeySelectChange(row, ($event.target as HTMLInputElement).checked)"
                />
              </label>
            
    </template>

    <template #cell="{ row, column }">
              <!-- 名称 -->
              <template v-if="column.key === 'name'">
                <span class="keys-table__cell-inline">
                  <span class="keys-table__name" :title="row.name">{{ row.name }}</span>
                  <Icon v-if="row.ip_whitelist?.length > 0 || row.ip_blacklist?.length > 0" name="shield" size="xs" class="keys-table__shield" :title="vm.t('keys.ipRestrictionEnabled')" />
                </span>
              </template>

              <!-- ID -->
              <template v-else-if="column.key === 'id'">
                <span class="keys-table__id">#{{ row.id }}</span>
              </template>

              <!-- 密钥 -->
              <template v-else-if="column.key === 'key'">
                <span class="keys-table__cell-inline">
                  <code class="keys-table__code">{{ vm.maskApiKey(row.key) }}</code>
                  <button
                    type="button"
                    class="keys-table__icon-btn"
                    :class="{ 'keys-table__icon-btn--done': vm.copiedKeyId === row.id }"
                    :title="vm.copiedKeyId === row.id ? vm.t('keys.copied') : vm.t('keys.copyToClipboard')"
                    @click="vm.copyToClipboard(row.key, row.id)"
                  >
                    <Icon :name="vm.copiedKeyId === row.id ? 'check' : 'clipboard'" size="xs" :stroke-width="2" />
                  </button>
                </span>
              </template>

              <!-- 分组：点击可切换 -->
              <template v-else-if="column.key === 'group'">
                <PopoverRoot :open="vm.groupSelectorKeyId === row.id" @update:open="(open: boolean) => vm.setGroupSelectorOpen(row, open)">
                  <PopoverTrigger as-child>
                    <button
                      type="button"
                      class="keys-table__group-btn"
                      :class="{ 'keys-table__group-btn--open': vm.groupSelectorKeyId === row.id }"
                      :ref="(el: any) => vm.setGroupButtonRef(row.id, el)"
                      :title="vm.t('keys.clickToChangeGroup')"
                      :disabled="vm.isKeyPending(row.id, 'group')"
                      @pointerdown.capture="onGroupPointerDown"
                      @keydown.capture="onGroupKeydown"
                    >
                      <span v-if="vm.isKeyPending(row.id, 'group')" class="keys__btn-spin" aria-hidden="true"></span>
                      <GroupBadge
                        v-else-if="row.group"
                        :name="row.group.name"
                        :platform="row.group.platform"
                        :subscription-type="row.group.subscription_type"
                        :rate-multiplier="row.group.rate_multiplier"
                        :user-rate-multiplier="vm.userGroupRates[row.group.id] ?? null"
                        :peak-rate-enabled="row.group.peak_rate_enabled"
                        :peak-start="row.group.peak_start"
                        :peak-end="row.group.peak_end"
                        :peak-rate-multiplier="row.group.peak_rate_multiplier"
                        truncate
                      />
                      <span v-else class="keys-table__muted">{{ vm.t('keys.noGroup') }}</span>
                      <Icon name="chevronDown" size="xs" class="keys-table__group-caret" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverPortal>
                    <PopoverContent as-child align="start" :side-offset="4" :collision-padding="8" @open-auto-focus="onGroupOpenAutoFocus">
                      <div class="keys-groups">
                        <div class="keys-groups__head">
                          <div class="keys-prefixwrap">
                            <Icon name="search" size="xs" class="keys-groups__searchicon" aria-hidden="true" />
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
                            :class="['keys-groups__item', row.group_id === option.value || (!row.group_id && option.value === null) ? 'keys-groups__item--on' : '']"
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
              </template>

              <!-- 当前并发 -->
              <template v-else-if="column.key === 'current_concurrency'">
                <span class="keys-table__pill" :class="{ 'keys-table__pill--on': (row.current_concurrency ?? 0) > 0 }">
                  {{ row.current_concurrency ?? 0 }}
                </span>
              </template>

              <!-- 用量：今日 / 累计 / 限额进度 -->
              <template v-else-if="column.key === 'usage'">
                <div class="keys-table__meters">
                  <div class="keys-table__meter">
                    <span class="keys-table__meter-head">
                      <span class="keys-table__muted">{{ vm.t('keys.today') }}</span>
                      <LoadingSpinner v-if="vm.usageLoading && !vm.usageStats[row.id]" size="sm" class="keys__loading-spinner keys__loading-spinner--inline" />
                      <span v-else class="keys-table__strong">${{ (vm.usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}</span>
                    </span>
                  </div>
                  <div class="keys-table__meter">
                    <span class="keys-table__meter-head">
                      <span class="keys-table__muted">{{ vm.t('keys.total') }}</span>
                      <LoadingSpinner v-if="vm.usageLoading && !vm.usageStats[row.id]" size="sm" class="keys__loading-spinner keys__loading-spinner--inline" />
                      <span v-else class="keys-table__strong">${{ (vm.usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</span>
                    </span>
                  </div>
                  <!-- 额度：与速率限制同一套「标签 + 数值 + 进度条」 -->
                  <div v-if="row.quota > 0" class="keys-table__meter">
                    <span class="keys-table__meter-head">
                      <span class="keys-table__muted">{{ vm.t('keys.quota') }}</span>
                      <span :class="['keys-table__strong', quotaClass(row)]">${{ row.quota_used?.toFixed(2) || '0.00' }} / ${{ row.quota?.toFixed(2) }}</span>
                    </span>
                    <span class="keys-table__bar">
                      <span class="keys-table__bar-fill" :class="quotaClass(row)" :style="{ width: Math.min(((row.quota_used ?? 0) / row.quota) * 100, 100) + '%' }"></span>
                    </span>
                  </div>
                </div>
              </template>

              <!-- 速率限制：各窗口用量 + 重置 -->
              <template v-else-if="column.key === 'rate_limit'">
                <div v-if="vm.hasRateLimits(row)" class="keys-table__meters">
                  <div v-for="w in vm.rateWindows(row)" :key="w.key" class="keys-table__meter">
                    <span class="keys-table__meter-head">
                      <span class="keys-table__muted">{{ w.key }}</span>
                      <span :class="['keys-table__strong', limitClass(w)]">${{ (w.used ?? 0).toFixed(2) }}/${{ (w.limit ?? 0).toFixed(2) }}</span>
                    </span>
                    <span class="keys-table__bar">
                      <span class="keys-table__bar-fill" :class="limitClass(w)" :style="{ width: Math.min((((w.used ?? 0) / (w.limit || 1)) * 100), 100) + '%' }"></span>
                    </span>
                    <span v-if="vm.formatResetTime(w.resetAt)" class="keys-table__rl-reset">⟳ {{ vm.formatResetTime(w.resetAt) }}</span>
                  </div>
                  <button
                    v-if="row.usage_5h > 0 || row.usage_1d > 0 || row.usage_7d > 0"
                    type="button"
                    class="keys-table__textbtn"
                    :title="vm.t('keys.resetRateLimitUsage')"
                    @click="vm.confirmResetRateLimitFromTable(row)"
                  >
                    <Icon name="refresh" size="xs" aria-hidden="true" />
                    {{ vm.t('keys.resetUsage') }}
                  </button>
                </div>
                <span v-else class="keys-table__muted">-</span>
              </template>

              <!-- 到期 -->
              <template v-else-if="column.key === 'expires_at'">
                <span v-if="row.expires_at" :class="['keys-table__muted', { 'keys-table__danger': new Date(row.expires_at) < new Date() }]">
                  {{ vm.formatDateTime(row.expires_at) }}
                </span>
                <span v-else class="keys-table__muted">{{ vm.t('keys.noExpiration') }}</span>
              </template>

              <!-- 状态 -->
              <template v-else-if="column.key === 'status'">
                <span class="keys-table__badge" :class="'keys-table__badge--' + row.status">
                  <span class="keys-table__badge-dot" aria-hidden="true"></span>
                  {{ vm.t('keys.status.' + row.status) }}
                </span>
              </template>

              <!-- 最近使用 / IP / 创建 -->
              <template v-else-if="column.key === 'last_used_at'">
                <span class="keys-table__muted">{{ row.last_used_at ? vm.formatDateTime(row.last_used_at) : '-' }}</span>
              </template>
              <template v-else-if="column.key === 'last_used_ip'">
                <span class="keys-table__muted">{{ row.last_used_ip || '-' }}</span>
              </template>
              <template v-else-if="column.key === 'created_at'">
                <span class="keys-table__muted">{{ vm.formatDateTime(row.created_at) }}</span>
              </template>

              <!-- 操作 -->
              <template v-else-if="column.key === 'actions'">
                <div class="keys-table__actions">
                  <button type="button" class="keys-table__action" :title="vm.t('keys.quickImport')" @click="vm.openQuickImport(row)">
                    <Icon name="sparkles" size="sm" aria-hidden="true" />
                    <span>{{ vm.t('keys.quickImport') }}</span>
                  </button>
                  <button
                    type="button"
                    class="keys-table__action"
                    :title="row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable')"
                    :disabled="vm.isKeyPending(row.id, 'status')"
                    @click="vm.toggleKeyStatus(row)"
                  >
                    <span v-if="vm.isKeyPending(row.id, 'status')" class="keys__btn-spin" aria-hidden="true"></span>
                    <template v-else>
                      <Icon :name="row.status === 'active' ? 'ban' : 'checkCircle'" size="sm" aria-hidden="true" />
                      <span>{{ row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable') }}</span>
                    </template>
                  </button>
                  <button type="button" class="keys-table__action" :title="vm.t('common.edit')" @click="vm.editKey(row)">
                    <Icon name="edit" size="sm" aria-hidden="true" />
                    <span>{{ vm.t('common.edit') }}</span>
                  </button>
                  <button
                    type="button"
                    class="keys-table__action keys-table__action--danger"
                    :title="vm.t('common.delete')"
                    :disabled="vm.isKeyPending(row.id, 'delete')"
                    @click="vm.confirmDelete(row)"
                  >
                    <span v-if="vm.isKeyPending(row.id, 'delete')" class="keys__btn-spin" aria-hidden="true"></span>
                    <template v-else>
                      <Icon name="trash" size="sm" aria-hidden="true" />
                      <span>{{ vm.t('common.delete') }}</span>
                    </template>
                  </button>
                </div>
              </template>
            
    </template>
  </TableShell>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import TableShell from '@/theme/components/common/TableShell.vue'
import GroupBadge from '@/theme/components/common/GroupBadge.vue'
import GroupOptionItem from '@/theme/components/common/GroupOptionItem.vue'
import { usePopoverFocusGuard } from '@/theme/composables/usePopoverFocusGuard'

const props = defineProps<{ rows: Record<string, any>[]; vm: Record<string, any> }>()

/** 指针打开分组弹层时不聚焦搜索框（移动端会弹软键盘），键盘打开时保留。 */
const { onTriggerPointerDown: onGroupPointerDown, onTriggerKeydown: onGroupKeydown, onOpenAutoFocus: onGroupOpenAutoFocus } = usePopoverFocusGuard()

/* 列对齐统一交给 CSS（全部左对齐），这里不再按列类型区分 */


const headerClass = (_key: string): string =>
  ''
const cellClass = (_key: string): string =>
  ''

/** 列配置：首列是选择列，其余来自用户列设置（vm.columns） */
const columns = computed(() => [
  { key: 'select', label: '', thClass: 'keys-table__th--select', tdClass: 'keys-table__td--select' },
  ...props.vm.columns.map((col: Record<string, any>) => ({
    key: col.key,
    label: col.label,
    thClass: headerClass(col.key),
    tdClass: cellClass(col.key),
  })),
])

function quotaClass(row: Record<string, any>): string {
  if ((row.quota_used ?? 0) >= row.quota) return 'keys-table__level--danger'
  if ((row.quota_used ?? 0) >= row.quota * 0.8) return 'keys-table__level--warn'
  return 'keys-table__level--ok'
}

function limitClass(w: Record<string, any>): string {
  if ((w.used ?? 0) >= (w.limit ?? 0)) return 'keys-table__level--danger'
  if ((w.used ?? 0) >= (w.limit ?? 0) * 0.8) return 'keys-table__level--warn'
  return 'keys-table__level--ok'
}

const shell = useTemplateRef<{ rootEl?: HTMLElement | null; scrollEl?: HTMLElement | null }>('shell')
let observer: ResizeObserver | null = null

/** 把表头高度与滚动条宽度写给外层，用来把滚动条遮在表头之外（只露在内容区）。 */
function syncScrollMask(): void {
  const wrap = shell.value?.rootEl
  const scroller = shell.value?.scrollEl
  if (!wrap || !scroller) return
  const head = scroller.querySelector('thead')
  wrap.style.setProperty('--keys-head-h', Math.ceil(head?.getBoundingClientRect().height ?? 0) + 'px')
  wrap.style.setProperty('--keys-scrollbar', Math.max(0, scroller.offsetWidth - scroller.clientWidth) + 'px')
}

function syncLayout(): void {
  syncScrollMask()
}

function watchLayout(): void {
  observer?.disconnect()
  const wrap = shell.value?.rootEl
  const scroller = shell.value?.scrollEl
  if (typeof ResizeObserver === 'undefined' || !wrap || !scroller) return
  observer = new ResizeObserver(syncLayout)
  observer.observe(wrap)
  observer.observe(scroller)
}

/* 壳是子组件：挂载后再取节点，节点变化时重挂观察 */
onMounted(() => {
  syncLayout()
  watchLayout()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<style scoped src="./KeysTable.css"></style>
