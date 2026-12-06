<template>
  <div class="keys__toolbar st-card" role="group" :aria-label="vm.t('nav.apiKeys')">
    <div class="keys__head-left">
      <!-- 全选：一个方框 + 一句文案。未选中显示「全选」，选中后同一位置变成「已选 N」，不额外插入色块 -->
      <label v-if="vm.hasKeys" class="keys__selectall">
        <input
          type="checkbox"
          :checked="vm.allSelected"
          :indeterminate.prop="vm.selectionIndeterminate"
          :aria-label="vm.lc('全选当前列表', 'Select all')"
          @change="vm.toggleSelectAll()"
        />
        <span class="keys__selectall-text">
          {{ vm.selectedCount ? vm.c('usercore.keys.selected', { count: vm.selectedCount }) : vm.lc('全选', 'Select all') }}
        </span>
      </label>

      <template v-if="vm.selectedCount">
        <button
          type="button"
          class="st-btn st-btn--quiet st-btn--sm keys__bulk-btn"
          :disabled="vm.loading || !!vm.bulkBusy"
          :aria-expanded="vm.bulkMenuOpen"
          aria-haspopup="menu"
          data-test="bulk-actions"
          @click="vm.toggleBulkMenu($event)"
        >
          <span v-if="vm.bulkBusy" class="keys__btn-spin" aria-hidden="true"></span>
          {{ vm.bulkBusy ? vm.lc('处理中…', 'Working…') : vm.lc('操作', 'Actions') }}
          <svg
            class="keys__bulk-caret"
            :class="{ 'keys__bulk-caret--open': vm.bulkMenuOpen }"
            viewBox="0 0 16 16"
            width="11"
            height="11"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button type="button" class="keys__bulk-cancel" :disabled="!!vm.bulkBusy" @click="vm.clearSelection()">
          {{ vm.lc('取消选择', 'Clear') }}
        </button>
      </template>
      <span v-else class="keys__count">{{ vm.c('usercore.keys.countLabel', { count: vm.total }) }}</span>
    </div>
    <div class="keys__search">
      <SearchInput
        :model-value="vm.filterSearch"
        :placeholder="vm.c('usercore.keys.search')"
        @update:model-value="vm.setFilterSearch"
        @search="vm.onFilterChange"
      />
    </div>
    <div class="keys__filter">
      <Select :model-value="vm.filterGroupId" :options="vm.groupFilterOptions" @update:model-value="vm.onGroupFilterChange" />
    </div>
    <div class="keys__filter">
      <Select :model-value="vm.filterStatus" :options="vm.statusFilterOptions" @update:model-value="vm.onStatusFilterChange" />
    </div>
    <SegmentedControl
      class="keys__sortseg"
      :model-value="vm.sortValue"
      :options="[{ value: 'desc', label: vm.c('usercore.keys.sortNewest') }, { value: 'asc', label: vm.c('usercore.keys.sortOldest') }, { value: 'concurrency', label: vm.c('usercore.keys.sortConcurrency') }, { value: 'id', label: vm.lc('按 ID', 'By ID') }]"
      :label="vm.c('usercore.keys.sort')"
      @update:model-value="vm.onSortSelect"
    />
    <div class="keys__toolbar-end">
      <SegmentedControl
        class="keys__viewseg"
        size="compact"
        :model-value="vm.viewMode"
        :options="[{ value: 'cards', label: vm.lc('卡片', 'Cards') }, { value: 'table', label: vm.lc('表格', 'Table') }]"
        :label="vm.lc('视图模式', 'View mode')"
        @update:model-value="vm.setViewMode"
      >
        <template #option="{ option }">
          <span class="keys__viewseg-item">
            <Icon :name="option.value === 'table' ? 'table' : 'cards'" size="xs" aria-hidden="true" />
            <span>{{ option.label }}</span>
          </span>
        </template>
      </SegmentedControl>
      <div class="keys__cols">
        <PopoverRoot v-model:open="showColumnDropdown">
          <PopoverTrigger as-child>
            <button type="button" class="st-icon-btn" :title="vm.t('keys.columnSettings')" :aria-label="vm.t('keys.columnSettings')">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <path d="M9 4.5v15M15 4.5v15M4.5 4.5h15v15h-15z" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent class="keys__cols-menu" align="start" :side-offset="6" :collision-padding="12">
              <div class="keys__cols-head">
                <p class="keys__cols-title">{{ vm.c('usercore.keys.columnSettings') }} · {{ vm.columnsCount }}/{{ vm.allColumnsCount }}</p>
                <button
                  type="button"
                  class="keys__cols-reset"
                  :disabled="vm.columnsIsDefault"
                  @click="vm.resetColumns()"
                >
                  {{ vm.lc('重置', 'Reset') }}
                </button>
              </div>
              <div class="keys__cols-list">
                <button
                  v-for="col in vm.toggleableColumns"
                  :key="col.key"
                  type="button"
                  class="keys__cols-item"
                  :aria-pressed="vm.isColumnVisible(col.key)"
                  @click="vm.toggleColumn(col.key)"
                >
                  <span>{{ col.label }}</span>
                  <Icon v-if="vm.isColumnVisible(col.key)" name="check" size="sm" :stroke-width="2" class="keys__cols-check" />
                </button>
              </div>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
      </div>
      <button type="button" class="st-icon-btn" :title="vm.t('common.refresh')" :disabled="vm.loading" @click="vm.refresh">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" :class="{ 'keys__spin': vm.loading }" aria-hidden="true">
          <path d="M4 12a8 8 0 1 1 2.6 5.9M4 17v-4.4h4.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button type="button" class="st-btn st-btn--primary" data-tour="keys-create-btn" @click="vm.openCreate">
        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <path d="M10 4.5v11M4.5 10h11" stroke-linecap="round" />
        </svg>
        {{ vm.c('usercore.keys.create') }}
      </button>
    </div>
  </div>

  <div class="keys__links">
    <EndpointPopover
      :api-base-url="vm.endpointBaseUrl"
      :custom-endpoints="vm.customEndpoints || []"
    />
    <ContactChannels class="keys__qq-group" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import SearchInput from '@/theme/components/common/SearchInput.vue'
import Select from '@/theme/components/common/Select.vue'
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import EndpointPopover from '@/theme/components/keys/EndpointPopover.vue'
import ContactChannels from '@/theme/components/common/ContactChannels.vue'

const props = defineProps<{ vm: Record<string, any> }>()
const vm = props.vm

const showColumnDropdown = ref(false)
</script>

<style scoped src="./KeysToolbar.css"></style>
