<template>
  <div ref="wrapRef" class="keys-table st-card" :class="{ 'keys-table--fill': fill }" role="region" :aria-label="vm.t('nav.apiKeys')">
    <div ref="scrollRef" class="keys-table__scroll">
      <table class="keys-table__table st-num">
        <thead>
          <tr>
            <th class="keys-table__th--select" scope="col"><span class="sr-only">{{ vm.lc('选择', 'Select') }}</span></th>
            <th v-for="col in vm.columns" :key="col.key" scope="col" :class="headerClass(col.key)">{{ col.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="keys-table__row"
            :class="{ 'keys-table__row--off': row.status !== 'active' }"
            :data-key-id="row.id"
            @contextmenu.prevent="vm.openKeyContextMenu($event, row)"
          >
            <td class="keys-table__td--select">
              <label class="keys__select">
                <input
                  type="checkbox"
                  :checked="vm.isSelected(row.id)"
                  :aria-label="vm.t('keys.bulkEdit.selectKey', { name: row.name })"
                  @change="vm.onKeySelectChange(row, ($event.target as HTMLInputElement).checked)"
                />
              </label>
            </td>
            <td v-for="col in vm.columns" :key="col.key" :class="cellClass(col.key)">
              <!-- 名称 -->
              <template v-if="col.key === 'name'">
                <span class="keys-table__cell-inline">
                  <span class="keys-table__name" :title="row.name">{{ row.name }}</span>
                  <Icon v-if="row.ip_whitelist?.length > 0 || row.ip_blacklist?.length > 0" name="shield" size="xs" class="keys-table__shield" :title="vm.t('keys.ipRestrictionEnabled')" />
                </span>
              </template>

              <!-- ID -->
              <template v-else-if="col.key === 'id'">
                <span class="keys-table__id">#{{ row.id }}</span>
              </template>

              <!-- 密钥 -->
              <template v-else-if="col.key === 'key'">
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
              <template v-else-if="col.key === 'group'">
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
                      />
                      <span v-else class="keys-table__muted">{{ vm.t('keys.noGroup') }}</span>
                      <Icon name="chevronDown" size="xs" class="keys-table__group-caret" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverPortal>
                    <PopoverContent as-child align="start" :side-offset="4" :collision-padding="8" @open-auto-focus="onGroupOpenAutoFocus">
                      <div class="keys-groups" :style="{ width: vm.openDropdownWidth + 'px' }">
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
              <template v-else-if="col.key === 'current_concurrency'">
                <span class="keys-table__pill" :class="{ 'keys-table__pill--on': (row.current_concurrency ?? 0) > 0 }">
                  {{ row.current_concurrency ?? 0 }}
                </span>
              </template>

              <!-- 用量：今日 / 累计 / 限额进度 -->
              <template v-else-if="col.key === 'usage'">
                <div class="keys-table__usage">
                  <div class="keys-table__usage-line">
                    <span class="keys-table__muted">{{ vm.t('keys.today') }}:</span>
                    <LoadingSpinner v-if="vm.usageLoading && !vm.usageStats[row.id]" size="sm" class="keys__loading-spinner keys__loading-spinner--inline" />
                    <span v-else class="keys-table__strong">${{ (vm.usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}</span>
                  </div>
                  <div class="keys-table__usage-line">
                    <span class="keys-table__muted">{{ vm.t('keys.total') }}:</span>
                    <LoadingSpinner v-if="vm.usageLoading && !vm.usageStats[row.id]" size="sm" class="keys__loading-spinner keys__loading-spinner--inline" />
                    <span v-else class="keys-table__strong">${{ (vm.usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</span>
                  </div>
                  <div v-if="row.quota > 0" class="keys-table__quota">
                    <div class="keys-table__usage-line">
                      <span class="keys-table__muted">{{ vm.t('keys.quota') }}:</span>
                      <span :class="['keys-table__strong', quotaClass(row)]">${{ row.quota_used?.toFixed(2) || '0.00' }} / ${{ row.quota?.toFixed(2) }}</span>
                    </div>
                  </div>
                </div>
              </template>

              <!-- 速率限制：各窗口用量 + 重置 -->
              <template v-else-if="col.key === 'rate_limit'">
                <div v-if="vm.hasRateLimits(row)" class="keys-table__rl">
                  <div v-for="w in vm.rateWindows(row)" :key="w.key" class="keys-table__rl-row">
                    <span class="keys-table__rl-head">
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
              <template v-else-if="col.key === 'expires_at'">
                <span v-if="row.expires_at" :class="['keys-table__muted', { 'keys-table__danger': new Date(row.expires_at) < new Date() }]">
                  {{ vm.formatDateTime(row.expires_at) }}
                </span>
                <span v-else class="keys-table__muted">{{ vm.t('keys.noExpiration') }}</span>
              </template>

              <!-- 状态 -->
              <template v-else-if="col.key === 'status'">
                <span class="keys-table__badge" :class="'keys-table__badge--' + row.status">
                  <span class="keys-table__badge-dot" aria-hidden="true"></span>
                  {{ vm.t('keys.status.' + row.status) }}
                </span>
              </template>

              <!-- 最近使用 / IP / 创建 -->
              <template v-else-if="col.key === 'last_used_at'">
                <span class="keys-table__muted">{{ row.last_used_at ? vm.formatDateTime(row.last_used_at) : '-' }}</span>
              </template>
              <template v-else-if="col.key === 'last_used_ip'">
                <span class="keys-table__muted">{{ row.last_used_ip || '-' }}</span>
              </template>
              <template v-else-if="col.key === 'created_at'">
                <span class="keys-table__muted">{{ vm.formatDateTime(row.created_at) }}</span>
              </template>

              <!-- 操作 -->
              <template v-else-if="col.key === 'actions'">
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
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import GroupBadge from '@/theme/components/common/GroupBadge.vue'
import GroupOptionItem from '@/theme/components/common/GroupOptionItem.vue'
import { usePopoverFocusGuard } from '@/theme/composables/usePopoverFocusGuard'

const props = defineProps<{ rows: Record<string, any>[]; vm: Record<string, any> }>()

/** 指针打开分组弹层时不聚焦搜索框（移动端会弹软键盘），键盘打开时保留。 */
const { onTriggerPointerDown: onGroupPointerDown, onTriggerKeydown: onGroupKeydown, onOpenAutoFocus: onGroupOpenAutoFocus } = usePopoverFocusGuard()

const NUMERIC_KEYS = new Set(['current_concurrency', 'usage'])

const headerClass = (key: string): string => (NUMERIC_KEYS.has(key) ? 'keys-table__th--num' : '')
const cellClass = (key: string): string => (NUMERIC_KEYS.has(key) ? 'keys-table__td--num' : '')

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

/** 桌面端让表格卡片占满剩余视口高度（内容超出时在表格内部滚动） */
const fill = ref(false)

const wrapRef = ref<HTMLElement | null>(null)
const scrollRef = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null

/** 把表头高度与滚动条宽度写给外层，用来把滚动条遮在表头之外（只露在内容区）。 */
function syncScrollMask(): void {
  const wrap = wrapRef.value
  const scroller = scrollRef.value
  if (!wrap || !scroller) return
  const head = scroller.querySelector('thead')
  wrap.style.setProperty('--keys-head-h', Math.ceil(head?.getBoundingClientRect().height ?? 0) + 'px')
  wrap.style.setProperty('--keys-scrollbar', Math.max(0, scroller.offsetWidth - scroller.clientWidth) + 'px')
}

/** 桌面端：把卡片高度设成「视口底部 − 分页器 − 底部留白」，让表格占满剩余空间 */
function syncTableHeight(): void {
  const wrap = wrapRef.value
  if (!wrap) return
  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches
  if (!desktop) {
    fill.value = false
    wrap.style.removeProperty('--keys-table-h')
    return
  }
  const pager = document.querySelector<HTMLElement>('.keys__pagination')
  const pagerHeight = pager ? pager.getBoundingClientRect().height + 16 : 0
  const available = window.innerHeight - wrap.getBoundingClientRect().top - pagerHeight - 24
  const height = Math.max(260, Math.round(available))
  fill.value = true
  wrap.style.setProperty('--keys-table-h', `${height}px`)
}

function syncLayout(): void {
  syncScrollMask()
  syncTableHeight()
}

onMounted(() => {
  syncLayout()
  observer = new ResizeObserver(syncLayout)
  if (wrapRef.value) observer.observe(wrapRef.value)
  if (scrollRef.value) observer.observe(scrollRef.value)
  window.addEventListener('resize', syncLayout, { passive: true })
})
watch(() => props.rows.length, () => { requestAnimationFrame(syncLayout) })
onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  window.removeEventListener('resize', syncLayout)
})
</script>

<style scoped src="./KeysTable.css"></style>
