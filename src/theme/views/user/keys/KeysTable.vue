<template>
  <div ref="wrapRef" class="keys-table st-card" role="region" :aria-label="vm.t('nav.apiKeys')">
    <div ref="scrollRef" class="keys-table__scroll">
      <table class="keys-table__table st-num">
        <thead>
          <tr>
            <th class="keys-table__th--select" scope="col"><span class="sr-only">{{ vm.lc('选择', 'Select') }}</span></th>
            <th scope="col">{{ vm.t('keys.nameLabel') }}</th>
            <th v-if="vm.isColumnVisible('key')" scope="col">{{ vm.lc('密钥', 'Key') }}</th>
            <th v-if="vm.isColumnVisible('group')" scope="col">{{ vm.t('keys.group') }}</th>
            <th v-if="vm.isColumnVisible('status')" scope="col">{{ vm.lc('状态', 'Status') }}</th>
            <th v-if="vm.isColumnVisible('usage')" scope="col" class="keys-table__th--num">{{ vm.c('usercore.keys.todaySpend') }}</th>
            <th scope="col" class="keys-table__th--num">{{ vm.lc('限额', 'Limit') }}</th>
            <th v-if="vm.isColumnVisible('rate_limit')" scope="col">{{ vm.t('keys.rateLimitSection') }}</th>
            <th v-if="vm.isColumnVisible('current_concurrency')" scope="col" class="keys-table__th--num">{{ vm.t('keys.currentConcurrency') }}</th>
            <th v-if="vm.isColumnVisible('expires_at')" scope="col">{{ vm.c('usercore.keys.expires') }}</th>
            <th v-if="vm.isColumnVisible('last_used_at')" scope="col">{{ vm.t('keys.lastUsedAt') }}</th>
            <th v-if="vm.isColumnVisible('created_at')" scope="col">{{ vm.t('keys.created') }}</th>
            <th v-if="vm.isColumnVisible('last_used_ip')" scope="col">{{ vm.t('keys.lastUsedIP') }}</th>
            <th class="keys-table__th--actions" scope="col">{{ vm.lc('操作', 'Actions') }}</th>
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
            <td class="keys-table__td--name">
              <span class="keys-table__cell-inline">
                <span class="keys-table__name" :title="row.name">{{ row.name }}</span>
                <Icon v-if="row.ip_whitelist?.length > 0 || row.ip_blacklist?.length > 0" name="shield" size="xs" class="keys__shield" :title="vm.t('keys.ipRestrictionEnabled')" />
                <span v-if="vm.isColumnVisible('id')" class="keys__id st-num">#{{ row.id }}</span>
              </span>
            </td>
            <td v-if="vm.isColumnVisible('key')" class="keys-table__td--key">
              <span class="keys-table__cell-inline">
              <code class="keys__sk-code">{{ vm.maskApiKey(row.key) }}</code>
              <button
                type="button"
                class="keys__sk-copy"
                :class="{ 'keys__sk-copy--done': vm.copiedKeyId === row.id }"
                :title="vm.copiedKeyId === row.id ? vm.t('keys.copied') : vm.t('keys.copyToClipboard')"
                @click="vm.copyToClipboard(row.key, row.id)"
              >
                <Icon :name="vm.copiedKeyId === row.id ? 'check' : 'clipboard'" size="xs" :stroke-width="2" />
              </button>
              </span>
            </td>
            <td v-if="vm.isColumnVisible('group')">
              <span v-if="row.group" class="keys__group-chip">
                <span class="keys__group-dot" aria-hidden="true"></span>
                <span class="keys__group-name" :title="row.group.name">{{ row.group.name }}</span>
              </span>
              <span v-else class="keys__group-empty">{{ vm.t('keys.noGroup') }}</span>
            </td>
            <td v-if="vm.isColumnVisible('status')">
              <span class="keys__status" :class="'keys__status--' + row.status">
                <span class="keys__status-dot" aria-hidden="true"></span>
                {{ vm.t('keys.status.' + row.status) }}
              </span>
            </td>
            <td v-if="vm.isColumnVisible('usage')" class="keys-table__td--num">
              <LoadingSpinner v-if="vm.usageLoading && !vm.usageStats[row.id]" size="sm" class="keys__loading-spinner keys__loading-spinner--inline" />
              <template v-else>
                $ {{ (vm.usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}
                <i>/ ${{ (vm.usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</i>
              </template>
            </td>
            <td class="keys-table__td--num" :class="{ 'keys__fact-danger': row.quota > 0 && row.quota_used >= row.quota }">
              <template v-if="row.quota > 0">$ {{ row.quota_used?.toFixed(2) || '0.00' }}<i>/ ${{ row.quota.toFixed(2) }}</i></template>
              <template v-else>{{ vm.lc('不限', 'Unlimited') }}</template>
            </td>
            <td v-if="vm.isColumnVisible('rate_limit')">
              <span class="keys__rl-state" :class="vm.hasRateLimits(row) ? 'keys__rl-state--on' : 'keys__rl-state--off'">
                {{ vm.hasRateLimits(row) ? vm.t('keys.rateLimitOn') : vm.t('keys.rateLimitOff') }}
              </span>
              <span v-if="vm.hasRateLimits(row)" class="keys-table__rl">
                <span v-for="w in vm.rateWindows(row)" :key="w.key" class="keys-table__rl-item st-num">
                  {{ w.key }} ${{ (w.used ?? 0).toFixed(2) }}/${{ (w.limit ?? 0).toFixed(2) }}
                </span>
              </span>
            </td>
            <td v-if="vm.isColumnVisible('current_concurrency')" class="keys-table__td--num">{{ row.current_concurrency ?? 0 }}</td>
            <td v-if="vm.isColumnVisible('expires_at')" class="keys__fact-muted" :class="{ 'keys__fact-danger': row.expires_at && new Date(row.expires_at) < new Date() }">
              {{ row.expires_at ? vm.formatDateTime(row.expires_at) : vm.c('usercore.keys.noExpiry') }}
            </td>
            <td v-if="vm.isColumnVisible('last_used_at')" class="keys__fact-muted">{{ row.last_used_at ? vm.formatDateTime(row.last_used_at) : '-' }}</td>
            <td v-if="vm.isColumnVisible('created_at')" class="keys__fact-muted">{{ vm.formatShortDate(row.created_at) }}</td>
            <td v-if="vm.isColumnVisible('last_used_ip')" class="keys__fact-muted">{{ row.last_used_ip || '—' }}</td>
            <td class="keys-table__td--actions">
              <div class="keys__action-group">
                <button type="button" class="keys__action" :title="vm.t('keys.quickImport')" :aria-label="vm.t('keys.quickImport')" @click="vm.openQuickImport(row)">
                  <Icon name="sparkles" size="sm" />
                </button>
                <button
                  type="button"
                  class="keys__action"
                  :class="row.status === 'active' ? 'keys__action--stop' : 'keys__action--start'"
                  :title="row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable')"
                  :aria-label="row.status === 'active' ? vm.t('keys.disable') : vm.t('keys.enable')"
                  :disabled="vm.isKeyPending(row.id, 'status')"
                  @click="vm.toggleKeyStatus(row)"
                >
                  <span v-if="vm.isKeyPending(row.id, 'status')" class="keys__btn-spin" aria-hidden="true"></span>
                  <template v-else>
                    <Icon v-if="row.status === 'active'" name="ban" size="sm" />
                    <Icon v-else name="checkCircle" size="sm" />
                  </template>
                </button>
                <button type="button" class="keys__action" :title="vm.t('common.edit')" :aria-label="vm.t('common.edit')" @click="vm.editKey(row)">
                  <Icon name="edit" size="sm" />
                </button>
                <button
                  type="button"
                  class="keys__action keys__action--danger"
                  :title="vm.t('common.delete')"
                  :aria-label="vm.t('common.delete')"
                  :disabled="vm.isKeyPending(row.id, 'delete')"
                  @click="vm.confirmDelete(row)"
                >
                  <span v-if="vm.isKeyPending(row.id, 'delete')" class="keys__btn-spin" aria-hidden="true"></span>
                  <Icon v-else name="trash" size="sm" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'

defineProps<{ rows: Record<string, any>[]; vm: Record<string, any> }>()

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

onMounted(() => {
  syncScrollMask()
  observer = new ResizeObserver(syncScrollMask)
  if (wrapRef.value) observer.observe(wrapRef.value)
  if (scrollRef.value) observer.observe(scrollRef.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<style scoped src="./KeysTable.css"></style>
