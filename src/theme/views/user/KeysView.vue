<template>
  <UserShell>
    <section class="st-section keys">
      <div class="st-shell keys__inner">
        <div class="keys__toolbar st-card" role="group" :aria-label="t('nav.apiKeys')">
          <div class="keys__head-left">
            <!-- 全选：一个方框 + 一句文案。未选中显示「全选」，选中后同一位置变成「已选 N」，不额外插入色块 -->
            <label v-if="apiKeys.length" class="keys__selectall">
              <input
                type="checkbox"
                :checked="allSelected"
                :indeterminate.prop="selectionIndeterminate"
                :aria-label="lc('全选当前列表', 'Select all')"
                @change="toggleSelectAll()"
              />
              <span class="keys__selectall-text">
                {{ selectedIds.length ? c('usercore.keys.selected', { count: selectedIds.length }) : lc('全选', 'Select all') }}
              </span>
            </label>

            <template v-if="selectedIds.length">
              <button
                ref="bulkMenuBtnRef"
                type="button"
                class="st-btn st-btn--quiet st-btn--sm keys__bulk-btn"
                :disabled="loading || !!bulkBusy"
                :aria-expanded="bulkMenuOpen"
                aria-haspopup="menu"
                data-test="bulk-actions"
                @click="toggleBulkMenu"
              >
                <span v-if="bulkBusy" class="keys__btn-spin" aria-hidden="true"></span>
                {{ bulkBusy ? lc('处理中…', 'Working…') : lc('操作', 'Actions') }}
                <svg
                  class="keys__bulk-caret"
                  :class="{ 'keys__bulk-caret--open': bulkMenuOpen }"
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
              <button type="button" class="keys__bulk-cancel" :disabled="!!bulkBusy" @click="selectedIds = []">
                {{ lc('取消选择', 'Clear') }}
              </button>
            </template>
            <span v-else class="keys__count">{{ c('usercore.keys.countLabel', { count: pagination.total }) }}</span>
          </div>
          <div class="keys__search">
            <SearchInput v-model="filterSearch" :placeholder="c('usercore.keys.search')" @search="onFilterChange" />
          </div>
          <div class="keys__filter">
            <Select :model-value="filterGroupId" :options="groupFilterOptions" @update:model-value="onGroupFilterChange" />
          </div>
          <div class="keys__filter">
            <Select :model-value="filterStatus" :options="statusFilterOptions" @update:model-value="onStatusFilterChange" />
          </div>
          <SegmentedControl class="keys__sortseg" :model-value="sortState.sort_by === 'current_concurrency' ? 'concurrency' : sortState.sort_order"
            :options="[{ value: 'desc', label: c('usercore.keys.sortNewest') }, { value: 'asc', label: c('usercore.keys.sortOldest') }, { value: 'concurrency', label: c('usercore.keys.sortConcurrency') }]"
            :label="c('usercore.keys.sort')" @update:model-value="value => value === 'concurrency' ? handleSort('current_concurrency', 'asc') : handleSort('created_at', value)" />
          <div class="keys__toolbar-end">
            <div ref="columnDropdownRef" class="keys__cols">
              <button type="button" class="st-icon-btn" :title="t('keys.columnSettings')" :aria-label="t('keys.columnSettings')" :aria-expanded="showColumnDropdown" @click="showColumnDropdown = !showColumnDropdown">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <path d="M9 4.5v15M15 4.5v15M4.5 4.5h15v15h-15z" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <div v-if="showColumnDropdown" class="keys__cols-menu">
                <p class="keys__cols-title">{{ c('usercore.keys.columnSettings') }} · {{ columns.length }}/{{ allColumns.length }}</p>
                <button
                  v-for="col in toggleableColumns"
                  :key="col.key"
                  type="button"
                  class="keys__cols-item"
                  :aria-pressed="isColumnVisible(col.key)"
                  @click="toggleColumn(col.key)"
                >
                  <span>{{ col.label }}</span>
                  <Icon v-if="isColumnVisible(col.key)" name="check" size="sm" :stroke-width="2" class="keys__cols-check" />
                </button>
              </div>
            </div>
            <button type="button" class="st-icon-btn" :title="t('common.refresh')" :disabled="loading" @click="loadApiKeys({ preserveLoaded: true })">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" :class="{ 'keys__spin': loading }" aria-hidden="true">
                <path d="M4 12a8 8 0 1 1 2.6 5.9M4 17v-4.4h4.4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
            <button type="button" class="st-btn st-btn--primary" data-tour="keys-create-btn" @click="showCreateModal = true">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                <path d="M10 4.5v11M4.5 10h11" stroke-linecap="round" />
              </svg>
              {{ c('usercore.keys.create') }}
            </button>
          </div>
        </div>

        <div class="keys__links">
          <EndpointPopover
            :api-base-url="endpointBaseUrl"
            :custom-endpoints="publicSettings?.custom_endpoints || []"
          />
          <ContactChannels class="keys__qq-group" />
        </div>

        <div v-if="loading && !apiKeys.length" class="keys__loading" data-test="keys-loading" role="status">
          <LoadingSpinner size="sm" class="keys__loading-spinner" aria-hidden="true" />
          <span>{{ t('common.loading') }}</span>
        </div>

        <div v-else-if="!apiKeys.length" class="keys__empty" data-test="keys-empty">
          <svg class="keys__empty-art" viewBox="0 0 220 140" width="220" height="140" fill="none" aria-hidden="true">
            <rect x="26" y="34" width="120" height="76" rx="16" stroke="var(--st-line-strong)" stroke-width="1.5" />
            <path d="M26 62h120" stroke="var(--st-line-strong)" stroke-width="1.5" />
            <circle cx="44" cy="48" r="3" fill="var(--st-line-strong)" />
            <circle cx="56" cy="48" r="3" fill="var(--st-line-strong)" />
            <rect x="44" y="76" width="52" height="7" rx="3.5" fill="var(--st-accent-soft)" />
            <rect x="44" y="90" width="34" height="7" rx="3.5" fill="var(--st-line)" />
            <circle cx="168" cy="52" r="18" stroke="var(--st-accent-line)" stroke-width="1.5" />
            <path d="M160 52h16M168 44v16" stroke="var(--st-accent)" stroke-width="1.8" stroke-linecap="round" />
            <path d="M78 120c10-8 22-8 32 0 10-8 22-8 32 0" stroke="var(--st-line-strong)" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          <h2 class="st-display-3 keys__empty-title">
            {{ filterSearch || filterStatus || filterGroupId !== '' ? c('usercore.keys.emptyFilteredTitle') : c('usercore.keys.emptyTitle') }}
          </h2>
          <p class="st-body keys__empty-body">
            {{ filterSearch || filterStatus || filterGroupId !== '' ? c('usercore.keys.emptyFilteredBody') : c('usercore.keys.emptyBody') }}
          </p>
          <button
            v-if="filterSearch || filterStatus || filterGroupId !== ''"
            type="button"
            class="st-btn st-btn--quiet"
            data-test="clear-filters"
            @click="filterSearch = ''; filterStatus = ''; filterGroupId = ''; onFilterChange()"
          >
            {{ c('usercore.keys.emptyFilteredCta') }}
          </button>
          <button v-else type="button" class="st-btn st-btn--primary" data-test="keys-empty-cta" @click="showCreateModal = true">
            {{ c('usercore.keys.emptyCta') }}
          </button>
        </div>

        <div v-else class="keys__grid" role="list" :aria-busy="loading">
          <article
            v-for="row in apiKeys"
            :key="row.id"
            class="st-card st-card--pad st-card--lift keys__card"
            :class="{ 'keys__card--off': row.status !== 'active', 'keys__card--group-open': groupSelectorKeyId === row.id }"
            data-test="key-card"
            role="listitem"
            :data-key-id="row.id"
            @contextmenu.prevent="openKeyContextMenu($event, row)"
          >
            <header class="keys__card-head">
              <label class="keys__select">
                <input
                  type="checkbox"
                  data-test="key-select"
                  :checked="selectedIds.includes(row.id)"
                  :aria-label="t('keys.bulkEdit.selectKey', { name: row.name })"
                  @change="handleSelectionChange(($event.target as HTMLInputElement).checked ? [...selectedIds, row.id] : selectedIds.filter((id) => id !== row.id))"
                />
              </label>
              <span class="keys__name" :title="row.name">{{ row.name }}</span>
              <Icon v-if="row.ip_whitelist?.length > 0 || row.ip_blacklist?.length > 0" name="shield" size="sm" class="keys__shield" :title="t('keys.ipRestrictionEnabled')" />
              <span v-if="isColumnVisible('id')" class="keys__id st-num" data-test="key-id">#{{ row.id }}</span>
              <span v-if="isColumnVisible('status')" class="keys__status" :class="'keys__status--' + row.status">
                <span class="keys__status-dot" aria-hidden="true"></span>
                {{ t('keys.status.' + row.status) }}
              </span>
            </header>

            <!-- SK：始终展示 -->
            <div v-if="isColumnVisible('key')" class="keys__sk">
              <span class="keys__sk-tag">{{ lc('密钥', 'key') }}</span>
              <code class="keys__sk-code">{{ maskApiKey(row.key) }}</code>
              <button
                type="button"
                class="keys__sk-copy"
                :class="{ 'keys__sk-copy--done': copiedKeyId === row.id }"
                :title="copiedKeyId === row.id ? t('keys.copied') : t('keys.copyToClipboard')"
                @click="copyToClipboard(row.key, row.id)"
              >
                <Icon :name="copiedKeyId === row.id ? 'check' : 'clipboard'" size="sm" :stroke-width="2" />
              </button>
            </div>

            <div class="keys__details">
              <dl class="keys__metrics">
                <div v-if="isColumnVisible('usage')" class="keys__metric keys__metric--wide">
                  <dt>{{ c('usercore.keys.todaySpend') }}</dt>
                  <dd class="st-num" data-test="usage">
                    <template v-if="usageLoading && !usageStats[row.id]">
                      <LoadingSpinner size="sm" class="keys__loading-spinner keys__loading-spinner--inline" data-test="usage-pending" />
                    </template>
                    <template v-else>
                      ${{ (usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}<i>/ ${{ (usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</i>
                    </template>
                  </dd>
                </div>
                <div class="keys__metric keys__metric--wide">
                  <dt>{{ lc('限额', 'Limit') }}</dt>
                  <dd class="st-num" :class="{ 'keys__fact-danger': row.quota > 0 && row.quota_used >= row.quota }">
                    <template v-if="row.quota > 0">
                      ${{ row.quota_used?.toFixed(2) || '0.00' }}<i>/ ${{ row.quota.toFixed(2) }}</i>
                    </template>
                    <template v-else>{{ lc('不限', 'Unlimited') }}</template>
                  </dd>
                </div>
                <div v-if="isColumnVisible('rate_limit')" class="keys__extras">
                  <dt class="sr-only">{{ t('keys.rateLimitSection') }}</dt>
                  <dd
                    class="keys__ratelimit"
                    :class="{ 'keys__ratelimit--off': !hasRateLimits(row) }"
                    :title="hasRateLimits(row) ? undefined : t('keys.rateLimitOffHint')"
                  >
                    <div class="keys__rl-head">
                      <span class="keys__rl-title">{{ t('keys.rateLimitSection') }}</span>
                      <span class="keys__rl-side">
                        <button
                          v-if="hasRateLimits(row) && (row.usage_5h > 0 || row.usage_1d > 0 || row.usage_7d > 0)"
                          type="button"
                          class="keys__textbtn"
                          :title="t('keys.resetRateLimitUsage')"
                          @click.stop="confirmResetRateLimitFromTable(row)"
                        >
                          {{ t('keys.resetUsage') }}
                        </button>
                        <span
                          class="keys__rl-state"
                          :class="hasRateLimits(row) ? 'keys__rl-state--on' : 'keys__rl-state--off'"
                        >
                          {{ hasRateLimits(row) ? t('keys.rateLimitOn') : t('keys.rateLimitOff') }}
                        </span>
                      </span>
                    </div>

                    <template v-if="hasRateLimits(row)">
                      <div class="keys__rl-grid">
                        <div v-for="w in rateWindows(row)" :key="w.key" class="keys__rl-cell">
                          <span class="keys__rl-w">{{ w.key }}</span>
                          <span class="keys__rl-amt st-num">
                            ${{ (w.used ?? 0).toFixed(2) }}<i>/${{ (w.limit ?? 0).toFixed(2) }}</i>
                          </span>
                          <span class="keys__bar">
                            <span
                              class="keys__bar-fill"
                              :style="{ width: Math.min((((w.used ?? 0) / (w.limit || 1)) * 100), 100) + '%' }"
                            ></span>
                          </span>
                          <span v-if="formatResetTime(w.resetAt)" class="keys__rl-reset">⟳ {{ formatResetTime(w.resetAt) }}</span>
                        </div>
                      </div>
                    </template>
                  </dd>
                </div>
                <div v-if="isColumnVisible('current_concurrency')" class="keys__metric">
                  <dt>{{ c('usercore.keys.concurrency') }}</dt>
                  <dd><span data-test="current-concurrency" class="st-num">{{ row.current_concurrency ?? 0 }}</span></dd>
                </div>
                <div v-if="isColumnVisible('expires_at')" class="keys__metric">
                  <dt>{{ c('usercore.keys.expires') }}</dt>
                  <dd class="keys__fact-muted" :class="{ 'keys__fact-danger': row.expires_at && new Date(row.expires_at) < new Date() }">
                    {{ row.expires_at ? formatDateTime(row.expires_at) : c('usercore.keys.noExpiry') }}
                  </dd>
                </div>
                <div v-if="isColumnVisible('last_used_at')" class="keys__metric">
                  <dt>{{ t('keys.lastUsedAt') }}</dt>
                  <dd class="keys__fact-muted">{{ row.last_used_at ? formatDateTime(row.last_used_at) : '-' }}</dd>
                </div>
                <div v-if="isColumnVisible('created_at')" class="keys__metric">
                  <dt>{{ t('keys.created') }}</dt>
                  <dd class="keys__fact-muted">{{ formatShortDate(row.created_at) }}</dd>
                </div>
                <div v-if="isColumnVisible('last_used_ip')" class="keys__metric">
                  <dt>{{ t('keys.lastUsedIP') }}</dt>
                  <dd class="keys__fact-muted st-num" data-test="last-used-ip">{{ row.last_used_ip || '—' }}</dd>
                </div>
              </dl>
            </div>

            <footer class="keys__card-foot">
              <PopoverRoot
                :open="groupSelectorKeyId === row.id"
                @update:open="(open: boolean) => setGroupSelectorOpen(row, open)"
              >
                <PopoverTrigger as-child>
                  <button
                    v-if="isColumnVisible('group')"
                    type="button"
                    class="keys__group-btn"
                    :class="{ 'keys__group-btn--open': groupSelectorKeyId === row.id }"
                    :ref="(el) => setGroupButtonRef(row.id, el)"
                    :title="t('keys.clickToChangeGroup')"
                    :disabled="isKeyPending(row.id, 'group')"
                    :aria-busy="isKeyPending(row.id, 'group')"
                  >
                    <span v-if="isKeyPending(row.id, 'group')" class="keys__btn-spin" aria-hidden="true"></span>
                    <span v-if="row.group" class="keys__group-chip">
                      <span class="keys__group-dot" aria-hidden="true"></span>
                      <span class="keys__group-name" :title="row.group.name">{{ row.group.name }}</span>
                    </span>
                    <span v-else class="keys__group-empty">{{ t('keys.noGroup') }}</span>
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" class="keys__group-caret" aria-hidden="true">
                      <path d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                </PopoverTrigger>

                <PopoverPortal>
                  <PopoverContent as-child align="start" :side-offset="4" :collision-padding="8">
                    <div class="keys-groups" :style="{ width: openDropdownWidth + 'px' }">
                      <!-- 搜索分组 -->
                      <div class="keys-groups__head">
                        <div class="keys-prefixwrap">
                          <svg class="keys-groups__searchicon" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                          <input
                            v-model="groupSearchQuery"
                            type="text"
                            class="st-input keys-groups__search"
                            :placeholder="t('keys.searchGroup')"
                          />
                        </div>
                      </div>
                      <!-- 分组列表 -->
                      <div class="keys-groups__list">
                        <button
                          v-for="option in filteredGroupOptions"
                          :key="option.value ?? 'null'"
                          type="button"
                          :class="[
                            'keys-groups__item',
                            row.group_id === option.value || (!row.group_id && option.value === null)
                              ? 'keys-groups__item--on'
                              : ''
                          ]"
                          :title="option.description || undefined"
                          @click="changeGroup(row, option.value)"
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
                        <div v-if="filteredGroupOptions.length === 0" class="keys-hint keys-groups__empty">
                          {{ t('keys.noGroupFound') }}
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
                  :title="t('keys.quickImport')"
                  @click="openQuickImport(row)"
                >
                  <Icon name="sparkles" size="sm" aria-hidden="true" />
                  <span>{{ t('keys.quickImport') }}</span>
                </button>

                <div class="keys__action-group">
                  <button
                    type="button"
                    class="keys__action"
                    :class="row.status === 'active' ? 'keys__action--stop' : 'keys__action--start'"
                    :title="row.status === 'active' ? t('keys.disable') : t('keys.enable')"
                    :aria-label="row.status === 'active' ? t('keys.disable') : t('keys.enable')"
                    :disabled="isKeyPending(row.id, 'status')"
                    :aria-busy="isKeyPending(row.id, 'status')"
                    @click="toggleKeyStatus(row)"
                  >
                    <span v-if="isKeyPending(row.id, 'status')" class="keys__btn-spin" aria-hidden="true"></span>
                    <template v-else>
                      <Icon v-if="row.status === 'active'" name="ban" size="sm" />
                      <Icon v-else name="checkCircle" size="sm" />
                    </template>
                  </button>
                  <button
                    type="button"
                    class="keys__action"
                    :title="t('common.edit')"
                    :aria-label="t('common.edit')"
                    @click="editKey(row)"
                  >
                    <Icon name="edit" size="sm" />
                  </button>
                  <button
                    type="button"
                    class="keys__action keys__action--danger"
                    :title="t('common.delete')"
                    :aria-label="t('common.delete')"
                    :disabled="isKeyPending(row.id, 'delete')"
                    :aria-busy="isKeyPending(row.id, 'delete')"
                    @click="confirmDelete(row)"
                  >
                    <span v-if="isKeyPending(row.id, 'delete')" class="keys__btn-spin" aria-hidden="true"></span>
                    <Icon v-else name="trash" size="sm" />
                  </button>
                </div>
              </div>
            </footer>
          </article>
        </div>

        <!-- 无限滚动：哨兵滚进视口就自动取下一页 -->
        <div v-if="apiKeys.length > 0" ref="loadMoreSentinel" class="keys__loadmore" aria-live="polite">
          <span v-if="loadingMore" class="keys__loadmore-text">
            <span class="keys__loadmore-spin" aria-hidden="true"></span>
            {{ lc('加载更多…', 'Loading more…') }}
          </span>
          <span v-else-if="showEndOfList" class="keys__loadmore-text">{{ lc('没有更多了', 'No more items') }}</span>
        </div>
      </div>
    </section>


    <QuickImportDialog
      :show="quickImportKey !== null"
      :api-key="quickImportKey"
      :fallback-group="quickImportKey?.group ?? groups.find((group) => group.id === quickImportKey?.group_id) ?? null"
      :api-base-url="endpointBaseUrl"
      :site-name="publicSettings?.site_name"
      :hide-ccs="publicSettings?.hide_ccs_import_button"
      @close="quickImportKey = null"
      @ccs="handleQuickImportCcs"
      @success="appStore.showSuccess"
      @error="appStore.showError"
    />

    <BaseDialog
      :show="ccsClientKey !== null"
      :title="t('keys.ccsClientSelect.title')"
      width="narrow"
      @close="ccsClientKey = null"
    >
      <p class="st-body">{{ t('keys.ccsClientSelect.description') }}</p>
      <template #footer>
        <button type="button" class="st-btn st-btn--quiet" @click="ccsClientKey && importToCcSwitch(ccsClientKey, 'claude')">
          {{ t('keys.ccsClientSelect.claudeCode') }}
        </button>
        <button type="button" class="st-btn st-btn--quiet" @click="ccsClientKey && importToCcSwitch(ccsClientKey, 'gemini')">
          {{ t('keys.ccsClientSelect.geminiCli') }}
        </button>
      </template>
    </BaseDialog>

    <!-- Create/Edit Modal -->
    <BaseDialog
      :show="showCreateModal || showEditModal"
      :title="showEditModal ? t('keys.editKey') : t('keys.createKey')"
      width="normal"
      @close="closeModals"
    >
      <form id="key-form" @submit.prevent="handleSubmit" class="keys-stack keys-stack--loose">
        <div>
          <label class="st-label">{{ t('keys.nameLabel') }}</label>
          <input
            v-model="formData.name"
            type="text"
            required
            class="st-input"
            :placeholder="t('keys.namePlaceholder')"
            data-tour="key-form-name"
          />
        </div>

        <fieldset v-if="!showEditModal" data-tour="key-form-provider">
          <legend class="st-label">{{ t('keys.providerLabel') }}</legend>
          <div class="keys-providers">
            <label
              v-for="provider in createProviderOptions"
              :key="provider.value"
              class="keys-provider"
              :class="{
                'keys-provider--on': createProvider === provider.value,
                'keys-provider--off': provider.count === 0
              }"
              :title="provider.count === 0 ? t('keys.providerNoGroupsHint') : undefined"
            >
              <input
                type="radio"
                name="key-provider"
                :value="provider.value"
                :checked="createProvider === provider.value"
                :disabled="provider.count === 0"
                class="keys-provider__input"
                @change="selectCreateProvider(provider.value)"
              />
              <span class="keys-provider__icons" aria-hidden="true">
                <span
                  v-for="platform in KEY_GROUP_PROVIDER_ICONS[provider.value]"
                  :key="platform"
                  class="keys-provider__ico"
                  :class="platformBadgeLightClass(platform)"
                >
                  <PlatformIcon :platform="platform" size="lg" />
                </span>
              </span>
              <span class="keys-provider__label">{{ provider.label }}</span>
              <span v-if="provider.count === 0" class="keys-provider__empty">{{ t('keys.providerNoGroups') }}</span>
            </label>
          </div>
          <p class="keys-hint" aria-live="polite">
            {{ groups.length === 0 ? t('common.noGroupsAvailable') : t(`keys.providerHints.${createProvider}`) }}
          </p>
        </fieldset>

        <div>
          <label class="st-label" for="key-form-group">{{ t('keys.groupLabel') }}</label>
          <Select
            :key="showEditModal ? 'edit' : createProvider"
            id="key-form-group"
            :aria-label="t('keys.groupLabel')"
            v-model="formData.group_id"
            :options="formGroupOptions"
            :placeholder="t('keys.selectGroup')"
            :empty-text="t('common.noGroupsAvailable')"
            :searchable="true"
            :search-placeholder="t('keys.searchGroup')"
            match-trigger-width
            data-tour="key-form-group"
          >
            <template #selected="{ option }">
              <GroupBadge
                v-if="option"
                :name="(option as unknown as GroupOption).label"
                :platform="(option as unknown as GroupOption).platform"
                :subscription-type="(option as unknown as GroupOption).subscriptionType"
                :rate-multiplier="(option as unknown as GroupOption).rate"
                :user-rate-multiplier="(option as unknown as GroupOption).userRate"
                :peak-rate-enabled="(option as unknown as GroupOption).peakRateEnabled"
                :peak-start="(option as unknown as GroupOption).peakStart"
                :peak-end="(option as unknown as GroupOption).peakEnd"
                :peak-rate-multiplier="(option as unknown as GroupOption).peakRateMultiplier"
              />
              <span v-else class="keys-hint">{{ t('keys.selectGroup') }}</span>
            </template>
            <template #option="{ option, selected }">
              <!-- 包一层：下拉项里组名可能很长（[CC3]富哥专属满血CC…），
                   需要给徽章一个可收缩的宽度，否则会撑破左列、压到右侧倍率胶囊上 -->
              <div class="keys-group-opt">
              <GroupOptionItem
                :name="(option as unknown as GroupOption).label"
                :platform="(option as unknown as GroupOption).platform"
                :subscription-type="(option as unknown as GroupOption).subscriptionType"
                :rate-multiplier="(option as unknown as GroupOption).rate"
                :user-rate-multiplier="(option as unknown as GroupOption).userRate"
                :peak-rate-enabled="(option as unknown as GroupOption).peakRateEnabled"
                :peak-start="(option as unknown as GroupOption).peakStart"
                :peak-end="(option as unknown as GroupOption).peakEnd"
                :peak-rate-multiplier="(option as unknown as GroupOption).peakRateMultiplier"
                :description="(option as unknown as GroupOption).description"
                :selected="selected"
              />
              </div>
            </template>
          </Select>
        </div>

        <!-- Custom Key Section (only for create) -->
        <div v-if="!showEditModal" class="keys-stack keys-stack--tight">
          <div class="keys-switch-row">
            <label class="st-label keys__label-inline">{{ t('keys.customKeyLabel') }}</label>
            <button type="button" role="switch" :aria-checked="formData.use_custom_key" class="keys-switch" :class="{ 'keys-switch--on': formData.use_custom_key }" @click="formData.use_custom_key = !formData.use_custom_key"><span class="keys-switch__knob" aria-hidden="true"></span></button>
          </div>
          <div v-if="formData.use_custom_key">
            <input
              v-model="formData.custom_key"
              type="text"
              class="st-input keys__mono"
              :placeholder="t('keys.customKeyPlaceholder')"
              :class="{ 'border-red-500 dark:border-red-500': customKeyError }"
            />
            <p v-if="customKeyError" class="keys-hint keys-hint--danger">{{ customKeyError }}</p>
            <p v-else class="keys__hint">{{ t('keys.customKeyHint') }}</p>
          </div>
        </div>

        <div v-if="showEditModal">
          <label class="st-label">{{ t('keys.statusLabel') }}</label>
          <Select
            v-model="formData.status"
            :options="statusOptions"
            :placeholder="t('keys.selectStatus')"
          />
        </div>

        <!-- IP Restriction Section -->
        <div class="keys-stack keys-stack--tight">
          <div class="keys-switch-row">
            <label class="st-label keys__label-inline">{{ t('keys.ipRestriction') }}</label>
            <button type="button" role="switch" :aria-checked="formData.enable_ip_restriction" class="keys-switch" :class="{ 'keys-switch--on': formData.enable_ip_restriction }" @click="formData.enable_ip_restriction = !formData.enable_ip_restriction"><span class="keys-switch__knob" aria-hidden="true"></span></button>
          </div>

          <div v-if="formData.enable_ip_restriction" class="keys-stack">
            <div>
              <label class="st-label">{{ t('keys.ipWhitelist') }}</label>
              <textarea
                v-model="formData.ip_whitelist"
                rows="3"
                class="st-input keys__mono"
                :placeholder="t('keys.ipWhitelistPlaceholder')"
              />
              <p class="keys__hint">{{ t('keys.ipWhitelistHint') }}</p>
            </div>

            <div>
              <label class="st-label">{{ t('keys.ipBlacklist') }}</label>
              <textarea
                v-model="formData.ip_blacklist"
                rows="3"
                class="st-input keys__mono"
                :placeholder="t('keys.ipBlacklistPlaceholder')"
              />
              <p class="keys__hint">{{ t('keys.ipBlacklistHint') }}</p>
            </div>
          </div>
        </div>

        <!-- Quota Limit Section -->
        <div class="keys-stack keys-stack--tight">
          <label class="st-label">{{ t('keys.quotaLimit') }}</label>
          <!-- Switch commented out - always show input, 0 = unlimited
          <div class="keys-switch-row">
            <label class="st-label keys__label-inline">{{ t('keys.quotaLimit') }}</label>
            <button type="button" role="switch" :aria-checked="formData.enable_quota" class="keys-switch" :class="{ 'keys-switch--on': formData.enable_quota }" @click="formData.enable_quota = !formData.enable_quota"><span class="keys-switch__knob" aria-hidden="true"></span></button>
          </div>
          -->

          <div class="keys-stack">
            <div>
              <div class="keys-prefixwrap">
                <span class="keys-prefix">$</span>
                <input
                  v-model.number="formData.quota"
                  type="number"
                  step="0.01"
                  min="0"
                  class="st-input keys__pl"
                  :placeholder="t('keys.quotaAmountPlaceholder')"
                />
              </div>
              <p class="keys__hint">{{ t('keys.quotaAmountHint') }}</p>
            </div>

            <!-- Quota used display (only in edit mode) -->
            <div v-if="showEditModal && selectedKey && selectedKey.quota > 0">
              <label class="st-label">{{ t('keys.quotaUsed') }}</label>
              <div class="keys-usage__row">
                <div class="keys__usage-box">
                  <span class="keys-usage__now st-num">
                    ${{ selectedKey.quota_used?.toFixed(4) || '0.0000' }}
                  </span>
                  <span class="keys-usage__sep">/</span>
                  <span class="keys-usage__max st-num">
                    ${{ selectedKey.quota?.toFixed(2) || '0.00' }}
                  </span>
                </div>
                <button
                  type="button"
                  @click="confirmResetQuota"
                  class="st-btn st-btn--quiet st-btn--sm"
                  :title="t('keys.resetQuotaUsed')"
                >
                  {{ t('keys.reset') }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Rate Limit Section -->
        <div class="keys-stack keys-stack--tight">
          <div class="keys-switch-row">
            <label class="st-label keys__label-inline">{{ t('keys.rateLimitSection') }}</label>
            <button type="button" role="switch" :aria-checked="formData.enable_rate_limit" class="keys-switch" :class="{ 'keys-switch--on': formData.enable_rate_limit }" @click="formData.enable_rate_limit = !formData.enable_rate_limit"><span class="keys-switch__knob" aria-hidden="true"></span></button>
          </div>

          <div v-if="formData.enable_rate_limit" class="keys-stack">
            <p class="keys__hint">{{ t('keys.rateLimitHint') }}</p>
            <!-- 5-Hour Limit -->
            <div>
              <label class="st-label">{{ t('keys.rateLimit5h') }}</label>
              <div class="keys-prefixwrap">
                <span class="keys-prefix">$</span>
                <input
                  v-model.number="formData.rate_limit_5h"
                  type="number"
                  step="0.01"
                  min="0"
                  class="st-input keys__pl"
                  :placeholder="'0'"
                />
              </div>
              <!-- Usage info (edit mode only) -->
              <div v-if="showEditModal && selectedKey && selectedKey.rate_limit_5h > 0" class="mt-2">
                <div class="keys-usage__row">
                  <div class="keys__usage-box">
                    <span :class="[
                      'keys-usage__now st-num',
                      selectedKey.usage_5h >= selectedKey.rate_limit_5h ? 'keys-usage__now--danger' :
                      selectedKey.usage_5h >= selectedKey.rate_limit_5h * 0.8 ? 'keys-usage__now--warn' :
                      'keys-usage__now'
                    ]">
                      ${{ selectedKey.usage_5h?.toFixed(4) || '0.0000' }}
                    </span>
                    <span class="keys-usage__sep">/</span>
                    <span class="keys-usage__max st-num">
                      ${{ selectedKey.rate_limit_5h?.toFixed(2) || '0.00' }}
                    </span>
                  </div>
                </div>
                <div class="keys__bar">
                  <div
                    :class="[
                      'keys__bar-fill',
                      selectedKey.usage_5h >= selectedKey.rate_limit_5h ? 'keys__bar-fill--off' :
                      selectedKey.usage_5h >= selectedKey.rate_limit_5h * 0.8 ? 'keys__bar-fill--warn' :
                      'keys__bar-fill--ok'
                    ]"
                    :style="{ width: Math.min((selectedKey.usage_5h / selectedKey.rate_limit_5h) * 100, 100) + '%' }"
                  />
                </div>
              </div>
            </div>

            <!-- Daily Limit -->
            <div>
              <label class="st-label">{{ t('keys.rateLimit1d') }}</label>
              <div class="keys-prefixwrap">
                <span class="keys-prefix">$</span>
                <input
                  v-model.number="formData.rate_limit_1d"
                  type="number"
                  step="0.01"
                  min="0"
                  class="st-input keys__pl"
                  :placeholder="'0'"
                />
              </div>
              <!-- Usage info (edit mode only) -->
              <div v-if="showEditModal && selectedKey && selectedKey.rate_limit_1d > 0" class="mt-2">
                <div class="keys-usage__row">
                  <div class="keys__usage-box">
                    <span :class="[
                      'keys-usage__now st-num',
                      selectedKey.usage_1d >= selectedKey.rate_limit_1d ? 'keys-usage__now--danger' :
                      selectedKey.usage_1d >= selectedKey.rate_limit_1d * 0.8 ? 'keys-usage__now--warn' :
                      'keys-usage__now'
                    ]">
                      ${{ selectedKey.usage_1d?.toFixed(4) || '0.0000' }}
                    </span>
                    <span class="keys-usage__sep">/</span>
                    <span class="keys-usage__max st-num">
                      ${{ selectedKey.rate_limit_1d?.toFixed(2) || '0.00' }}
                    </span>
                  </div>
                </div>
                <div class="keys__bar">
                  <div
                    :class="[
                      'keys__bar-fill',
                      selectedKey.usage_1d >= selectedKey.rate_limit_1d ? 'keys__bar-fill--off' :
                      selectedKey.usage_1d >= selectedKey.rate_limit_1d * 0.8 ? 'keys__bar-fill--warn' :
                      'keys__bar-fill--ok'
                    ]"
                    :style="{ width: Math.min((selectedKey.usage_1d / selectedKey.rate_limit_1d) * 100, 100) + '%' }"
                  />
                </div>
              </div>
            </div>

            <!-- 7-Day Limit -->
            <div>
              <label class="st-label">{{ t('keys.rateLimit7d') }}</label>
              <div class="keys-prefixwrap">
                <span class="keys-prefix">$</span>
                <input
                  v-model.number="formData.rate_limit_7d"
                  type="number"
                  step="0.01"
                  min="0"
                  class="st-input keys__pl"
                  :placeholder="'0'"
                />
              </div>
              <!-- Usage info (edit mode only) -->
              <div v-if="showEditModal && selectedKey && selectedKey.rate_limit_7d > 0" class="mt-2">
                <div class="keys-usage__row">
                  <div class="keys__usage-box">
                    <span :class="[
                      'keys-usage__now st-num',
                      selectedKey.usage_7d >= selectedKey.rate_limit_7d ? 'keys-usage__now--danger' :
                      selectedKey.usage_7d >= selectedKey.rate_limit_7d * 0.8 ? 'keys-usage__now--warn' :
                      'keys-usage__now'
                    ]">
                      ${{ selectedKey.usage_7d?.toFixed(4) || '0.0000' }}
                    </span>
                    <span class="keys-usage__sep">/</span>
                    <span class="keys-usage__max st-num">
                      ${{ selectedKey.rate_limit_7d?.toFixed(2) || '0.00' }}
                    </span>
                  </div>
                </div>
                <div class="keys__bar">
                  <div
                    :class="[
                      'keys__bar-fill',
                      selectedKey.usage_7d >= selectedKey.rate_limit_7d ? 'keys__bar-fill--off' :
                      selectedKey.usage_7d >= selectedKey.rate_limit_7d * 0.8 ? 'keys__bar-fill--warn' :
                      'keys__bar-fill--ok'
                    ]"
                    :style="{ width: Math.min((selectedKey.usage_7d / selectedKey.rate_limit_7d) * 100, 100) + '%' }"
                  />
                </div>
              </div>
            </div>

            <!-- Reset Rate Limit button (edit mode only) -->
            <div v-if="showEditModal && selectedKey && (selectedKey.rate_limit_5h > 0 || selectedKey.rate_limit_1d > 0 || selectedKey.rate_limit_7d > 0)">
              <button
                type="button"
                @click="confirmResetRateLimit"
                class="st-btn st-btn--quiet st-btn--sm"
              >
                {{ t('keys.resetRateLimitUsage') }}
              </button>
            </div>
          </div>
        </div>

        <!-- Expiration Section -->
        <div class="keys-stack keys-stack--tight">
          <div class="keys-switch-row">
            <label class="st-label keys__label-inline">{{ t('keys.expiration') }}</label>
            <button type="button" role="switch" :aria-checked="formData.enable_expiration" class="keys-switch" :class="{ 'keys-switch--on': formData.enable_expiration }" @click="formData.enable_expiration = !formData.enable_expiration"><span class="keys-switch__knob" aria-hidden="true"></span></button>
          </div>

          <div v-if="formData.enable_expiration" class="keys-stack">
            <!-- Quick select buttons (for both create and edit mode) -->
            <div class="keys-chips">
              <button
                v-for="days in ['7', '30', '90']"
                :key="days"
                type="button"
                @click="setExpirationDays(parseInt(days))"
                :class="[
                  'keys-chip',
                  formData.expiration_preset === days
                    ? 'keys-chip--on'
                    : ''
                ]"
              >
                {{ showEditModal ? t('keys.extendDays', { days }) : t('keys.expiresInDays', { days }) }}
              </button>
              <button
                type="button"
                @click="formData.expiration_preset = 'custom'"
                :class="[
                  'keys-chip',
                  formData.expiration_preset === 'custom'
                    ? 'keys-chip--on'
                    : ''
                ]"
              >
                {{ t('keys.customDate') }}
              </button>
            </div>

            <!-- Date picker (always show for precise adjustment) -->
            <div>
              <label class="st-label">{{ t('keys.expirationDate') }}</label>
              <input
                v-model="formData.expiration_date"
                type="datetime-local"
                class="st-input"
              />
              <p class="keys__hint">{{ t('keys.expirationDateHint') }}</p>
            </div>

            <!-- Current expiration display (only in edit mode) -->
            <div v-if="showEditModal && selectedKey?.expires_at" class="keys-note">
              <span class="keys-note__label">{{ t('keys.currentExpiration') }}: </span>
              <span class="keys-usage__now st-num">
                {{ formatDateTime(selectedKey.expires_at) }}
              </span>
            </div>
          </div>
        </div>
      </form>
      <template #footer>
        <div class="keys-form-actions">
          <button @click="closeModals" type="button" class="st-btn st-btn--quiet">
            {{ t('common.cancel') }}
          </button>
          <button
            form="key-form"
            type="submit"
            :disabled="submitting"
            class="st-btn st-btn--primary"
            data-tour="key-form-submit"
          >
            <svg
              v-if="submitting"
              class="keys__spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
              ></circle>
              <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
            {{
              submitting
                ? t('keys.saving')
                : showEditModal
                  ? t('common.update')
                  : t('common.create')
            }}
          </button>
        </div>
      </template>
    </BaseDialog>

    <BulkEditKeysModal
      :show="showBulkEditModal"
      :selected-keys="selectedApiKeys"
      :groups="groups"
      @close="showBulkEditModal = false"
      @updated="handleBulkUpdated"
    />

    <!-- Delete Confirmation Dialog -->
    <ConfirmDialog
      :show="showDeleteDialog"
      :title="t('keys.deleteKey')"
      :message="t('keys.deleteConfirmMessage', { name: selectedKey?.name })"
      :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')"
      :danger="true"
      @confirm="handleDelete"
      @cancel="showDeleteDialog = false"
    />

    <!-- Bulk Delete Confirmation Dialog -->
    <ConfirmDialog
      :show="showBulkDeleteDialog"
      :title="lc('批量删除 API Key', 'Delete API keys')"
      :message="lc(`将删除已选中的 ${selectedIds.length} 个密钥，此操作不可撤销。`, `This will permanently delete the ${selectedIds.length} selected keys.`)"
      :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')"
      :danger="true"
      @confirm="bulkDelete"
      @cancel="showBulkDeleteDialog = false"
    />

    <!-- Reset Quota Confirmation Dialog -->
    <ConfirmDialog
      :show="showResetQuotaDialog"
      :title="t('keys.resetQuotaTitle')"
      :message="t('keys.resetQuotaConfirmMessage', { name: selectedKey?.name, used: selectedKey?.quota_used?.toFixed(4) })"
      :confirm-text="t('keys.reset')"
      :cancel-text="t('common.cancel')"
      :danger="true"
      @confirm="resetQuotaUsed"
      @cancel="showResetQuotaDialog = false"
    />

    <!-- Reset Rate Limit Confirmation Dialog -->
    <ConfirmDialog
      :show="showResetRateLimitDialog"
      :title="t('keys.resetRateLimitTitle')"
      :message="t('keys.resetRateLimitConfirmMessage', { name: selectedKey?.name })"
      :confirm-text="t('keys.reset')"
      :cancel-text="t('common.cancel')"
      :danger="true"
      @confirm="resetRateLimitUsage"
      @cancel="showResetRateLimitDialog = false"
    />



    <!-- 卡片右键快捷菜单（原生右键已禁用） -->
    <ContextMenu
      :open="bulkMenuOpen"
      :x="bulkMenuX"
      :y="bulkMenuY"
      :items="bulkMenuItems"
      @select="onBulkMenuSelect"
      @close="bulkMenuOpen = false"
    />
    <ContextMenu
      :open="ctxOpen"
      :x="ctxX"
      :y="ctxY"
      :items="ctxItems"
      @select="onCtxSelect"
      @close="ctxOpen = false"
    />

  </UserShell>
</template>


<script setup lang="ts">
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
	import { ref, computed, watch, onMounted, onUnmounted, type ComponentPublicInstance } from 'vue'
	import { useI18n } from 'vue-i18n'
	import { useAppStore } from '@/stores/app'
	import { useOnboardingStore } from '@/stores/onboarding'
	import { useClipboard } from '@/composables/useClipboard'
import { getPersistedPageSize } from '@/composables/usePersistedPageSize'
import { useKeyColumns } from '@/theme/composables/useKeyColumns'
import { formatRemainingTime } from '@/theme/utils/relativeTime'
import { useUserCoreCopy } from '@/composables/copy/userCore'

const { t, locale } = useI18n()

/** 页内小文案：中英各写一句，与全站 lc 习惯一致。 */
const isZh = computed(() => {
  const raw = (locale as unknown as { value?: unknown })?.value ?? locale
  return String(raw ?? '').toLowerCase().startsWith('zh')
})
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}
import { keysAPI, authAPI, usageAPI, userGroupsAPI, userChannelsAPI } from '@/api'
import { buildGatewayUrl } from '@/api/url'
import type { UserAvailableChannel } from '@/api/channels'
import UserShell from '@/theme/components/shell/UserShell.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import BulkEditKeysModal from '@/theme/components/keys/BulkEditKeysModal.vue'
import QuickImportDialog from '@/theme/components/keys/QuickImportDialog.vue'
	import BaseDialog from '@/theme/components/common/BaseDialog.vue'
	import ContextMenu from '@/theme/components/user/common/ContextMenu.vue'
	import ConfirmDialog from '@/theme/components/common/ConfirmDialog.vue'
	import Select from '@/theme/components/common/Select.vue'
	import SearchInput from '@/theme/components/common/SearchInput.vue'
	import Icon from '@/theme/components/icons/Icon.vue'
	import EndpointPopover from '@/theme/components/keys/EndpointPopover.vue'
	import ContactChannels from '@/theme/components/common/ContactChannels.vue'
	import GroupBadge from '@/theme/components/common/GroupBadge.vue'
	import GroupOptionItem from '@/theme/components/common/GroupOptionItem.vue'
	import type { ApiKey, Group, PublicSettings, SubscriptionType, GroupPlatform, UpdateApiKeyRequest } from '@/types'
import type { BatchApiKeyUsageStats } from '@/api/usage'
import { formatDateTime } from '@/utils/format'
import { extractI18nErrorMessage } from '@/utils/apiError'
import { maskApiKey } from '@/utils/maskApiKey'
import {
  buildCcSwitchImportDeeplink,
  CC_SWITCH_USAGE_SCRIPT,
  type CcSwitchClientType,
} from '@/utils/ccswitchImport'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import { platformBadgeLightClass } from '@/utils/platformColors'
import { KEY_GROUP_PROVIDERS, KEY_GROUP_PROVIDER_ICONS, getKeyGroupProvider, groupMatchesKeyProvider, type KeyGroupProvider } from '@/utils/keyGroupProviders'

// Helper to format date for datetime-local input
const formatDateTimeLocal = (isoDate: string): string => {
  const date = new Date(isoDate)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

interface GroupOption {
  [key: string]: unknown
  value: number
  label: string
  description: string | null
  rate: number
  userRate: number | null
  peakRateEnabled: boolean
  peakStart: string
  peakEnd: string
  peakRateMultiplier: number
  subscriptionType: SubscriptionType
  platform: GroupPlatform
}

const appStore = useAppStore()
const onboardingStore = useOnboardingStore()
const { copyToClipboard: clipboardCopy } = useClipboard()

const { allColumns, toggleableColumns, columns, isColumnVisible, toggleColumn, loadSavedColumns } = useKeyColumns()

const apiKeys = ref<ApiKey[]>([])
const selectedIds = ref<number[]>([])
const showBulkEditModal = ref(false)
const selectedApiKeys = computed(() => apiKeys.value.filter((key) => selectedIds.value.includes(key.id)))

/* ---- 全选 ---- */
const allSelected = computed(
  () => apiKeys.value.length > 0 && apiKeys.value.every((key) => selectedIds.value.includes(key.id)),
)
const selectionIndeterminate = computed(() => selectedIds.value.length > 0 && !allSelected.value)

/* ---- 单卡片动作的进行中状态：按钮转圈并禁用，避免"点了没反应" ---- */
type KeyPendingOp = 'status' | 'delete' | 'group'
const pendingKeyOps = ref<Record<number, KeyPendingOp>>({})

function isKeyPending(id: number, op: KeyPendingOp): boolean {
  return pendingKeyOps.value[id] === op
}

function setKeyPending(id: number, op: KeyPendingOp | null): void {
  const next = { ...pendingKeyOps.value }
  if (op) next[id] = op
  else delete next[id]
  pendingKeyOps.value = next
}

/* ---- 批量动作 ---- */
const bulkBusy = ref<'' | 'status' | 'delete'>('')
/* 批量操作收进一个「操作」下拉，避免一行摆满按钮 */
const bulkMenuOpen = ref(false)
const bulkMenuX = ref(0)
const bulkMenuY = ref(0)
const bulkMenuBtnRef = ref<HTMLElement | null>(null)
const bulkMenuItems = computed<CtxItem[]>(() => [
  { key: 'edit', label: lc('编辑', 'Edit'), disabled: !!bulkBusy.value },
  { key: 'status', label: bulkToggleLabel.value, disabled: !!bulkBusy.value },
  { key: 'delete', label: lc('删除', 'Delete'), danger: true, disabled: !!bulkBusy.value }
])
function toggleBulkMenu(): void {
  if (bulkMenuOpen.value) {
    bulkMenuOpen.value = false
    return
  }
  const rect = bulkMenuBtnRef.value?.getBoundingClientRect()
  if (!rect) return
  bulkMenuX.value = Math.round(rect.left)
  bulkMenuY.value = Math.round(rect.bottom + 6)
  bulkMenuOpen.value = true
}
function onBulkMenuSelect(action: string): void {
  bulkMenuOpen.value = false
  if (action === 'edit') {
    showBulkEditModal.value = true
  } else if (action === 'status') {
    void bulkSetStatus()
  } else if (action === 'delete') {
    showBulkDeleteDialog.value = true
  }
}
watch(
  () => selectedIds.value.length,
  (count) => {
    if (count === 0) bulkMenuOpen.value = false
  }
)
const showBulkDeleteDialog = ref(false)

/** 选中项全都是启用态时给"批量禁用"，否则给"批量启用" */
const bulkToggleLabel = computed(() => {
  const selected = apiKeys.value.filter((key) => selectedIds.value.includes(key.id))
  const allActive = selected.length > 0 && selected.every((key) => key.status === 'active')
  return allActive ? lc('批量禁用', 'Disable selected') : lc('批量启用', 'Enable selected')
})

async function bulkSetStatus(): Promise<void> {
  if (!selectedIds.value.length || bulkBusy.value) return
  const selected = apiKeys.value.filter((key) => selectedIds.value.includes(key.id))
  const allActive = selected.length > 0 && selected.every((key) => key.status === 'active')
  const target: 'active' | 'inactive' = allActive ? 'inactive' : 'active'
  bulkBusy.value = 'status'
  try {
    const result = await keysAPI.bulkUpdate(selectedIds.value, { status: target })
    if (result.failures.length) {
      appStore.showError(
        lc(
          `批量${target === 'active' ? '启用' : '禁用'}：成功 ${result.succeededIds.length} 个，失败 ${result.failures.length} 个`,
          `Bulk update: ${result.succeededIds.length} succeeded, ${result.failures.length} failed`,
        ),
      )
    } else {
      appStore.showSuccess(
        target === 'active'
          ? lc(`已启用 ${result.succeededIds.length} 个密钥`, `Enabled ${result.succeededIds.length} keys`)
          : lc(`已禁用 ${result.succeededIds.length} 个密钥`, `Disabled ${result.succeededIds.length} keys`),
      )
    }
    selectedIds.value = []
    await loadApiKeys({ preserveLoaded: true })
  } finally {
    bulkBusy.value = ''
  }
}

async function bulkDelete(): Promise<void> {
  if (!selectedIds.value.length || bulkBusy.value) return
  bulkBusy.value = 'delete'
  const ids = [...selectedIds.value]
  try {
    // 与批量更新同一节奏：每批 5 个并发，避免一次性打爆后端
    let ok = 0
    const failed: number[] = []
    for (let offset = 0; offset < ids.length; offset += 5) {
      const batch = ids.slice(offset, offset + 5)
      const settled = await Promise.allSettled(batch.map((id) => keysAPI.delete(id)))
      settled.forEach((res, idx) => {
        if (res.status === 'fulfilled') ok += 1
        else failed.push(batch[idx])
      })
    }
    if (failed.length) {
      appStore.showError(
        lc(`批量删除：成功 ${ok} 个，失败 ${failed.length} 个`, `Bulk delete: ${ok} succeeded, ${failed.length} failed`),
      )
      selectedIds.value = failed
    } else {
      appStore.showSuccess(lc(`已删除 ${ok} 个密钥`, `Deleted ${ok} keys`))
      selectedIds.value = []
    }
    await loadApiKeys({ preserveLoaded: true })
  } finally {
    bulkBusy.value = ''
    showBulkDeleteDialog.value = false
  }
}

function toggleSelectAll(): void {
  selectedIds.value = allSelected.value ? [] : apiKeys.value.map((key) => key.id)
}



const handleSelectionChange = (ids: Array<string | number>) => {
  const visibleIds = new Set(apiKeys.value.map((key) => key.id))
  selectedIds.value = [...new Set(ids.map(Number))].filter((id) => visibleIds.has(id))
}

const handleBulkUpdated = (succeededIds: number[]) => {
  const succeeded = new Set(succeededIds)
  selectedIds.value = selectedIds.value.filter((id) => !succeeded.has(id))
  loadApiKeys({ preserveLoaded: true })
}

const groups = ref<Group[]>([])
/** 可用渠道：用于反推「哪些分组实际提供某厂商的模型」，分组接口的 platform 不总是准确 */
const availableChannels = ref<UserAvailableChannel[]>([])
const loading = ref(false)
const submitting = ref(false)
const now = ref(new Date())
let resetTimer: ReturnType<typeof setInterval> | null = null
const usageStats = ref<Record<string, BatchApiKeyUsageStats>>({})
const usageLoading = ref(false)
const userGroupRates = ref<Record<number, number>>({})

const pagination = ref({
  page: 1,
  page_size: getPersistedPageSize(),
  total: 0,
  pages: 0
})
/* ---- 无限滚动 ---- */
const loadingMore = ref(false)
/** 后端已返回空页（page 超过 pages）时置位，避免 total 不准导致无限请求 */
const reachedEnd = ref(false)
/** 哨兵：滚动到它就取下一页 */
const loadMoreSentinel = ref<HTMLElement | null>(null)
/** 是否还有下一页（按已加载条数判断，比 page/pages 更稳） */
const hasMore = computed(() => !reachedEnd.value && apiKeys.value.length < pagination.value.total)
/** 只有确实超过一屏时才提示「没有更多了」，单页用户不必看到 */
const showEndOfList = computed(
  () => !hasMore.value && pagination.value.total > pagination.value.page_size,
)
const sortState = ref({
  sort_by: 'created_at',
  sort_order: 'desc' as 'asc' | 'desc'
})

// Filter state
const filterSearch = ref('')
const filterStatus = ref('')
const filterGroupId = ref<string | number>('')

const showCreateModal = ref(false)
const showEditModal = ref(false)
const showDeleteDialog = ref(false)
const showResetQuotaDialog = ref(false)
const showResetRateLimitDialog = ref(false)
const showColumnDropdown = ref(false)
const selectedKey = ref<ApiKey | null>(null)
const copiedKeyId = ref<number | null>(null)
const groupSelectorKeyId = ref<number | null>(null)
/** 浮层宽度：打开时按触发按钮的实际宽度计算，与 Select 下拉保持一致 */
const openDropdownWidth = ref(260)
const fetchedPublicSettings = ref<PublicSettings | null>(null)
const publicSettings = computed(() => fetchedPublicSettings.value ?? appStore.cachedPublicSettings)
const endpointBaseUrl = computed(() =>
  publicSettings.value?.api_base_url?.trim() || buildGatewayUrl('/').replace(/\/$/, '') || window.location.origin
)
const quickImportKey = ref<ApiKey | null>(null)
function openQuickImport(row: ApiKey): void {
  quickImportKey.value = row
}
function handleQuickImportCcs(): void {
  const row = quickImportKey.value
  quickImportKey.value = null
  if (row) importToCcSwitch(row)
}
/** CC Switch 客户端选择：antigravity 分组需要先选 Claude Code / Gemini CLI */
const ccsClientKey = ref<ApiKey | null>(null)
function importToCcSwitch(row: ApiKey, clientType?: CcSwitchClientType): void {
  const platform = row.group?.platform
  if (platform === 'antigravity' && !clientType) {
    ccsClientKey.value = row
    return
  }
  ccsClientKey.value = null
  try {
    const deeplink = buildCcSwitchImportDeeplink({
      baseUrl: endpointBaseUrl.value,
      platform,
      clientType: clientType ?? (platform === 'gemini' ? 'gemini' : 'claude'),
      providerName: publicSettings.value?.site_name?.trim() || 'sub2api',
      apiKey: row.key,
      usageScript: CC_SWITCH_USAGE_SCRIPT,
    })
    window.open(deeplink, '_self')
    setTimeout(() => {
      if (document.hasFocus()) appStore.showError(t('keys.ccSwitchNotInstalled'))
    }, 100)
  } catch {
    appStore.showError(t('keys.ccSwitchNotInstalled'))
  }
}
const columnDropdownRef = ref<HTMLElement | null>(null)
const groupButtonRefs = ref<Map<number, HTMLElement>>(new Map())
let abortController: AbortController | null = null

const setGroupButtonRef = (keyId: number, el: Element | ComponentPublicInstance | null) => {
  if (el instanceof HTMLElement) {
    groupButtonRefs.value.set(keyId, el)
  } else {
    groupButtonRefs.value.delete(keyId)
  }
}

const formData = ref({
  name: '',
  group_id: null as number | null,
  status: 'active' as 'active' | 'inactive',
  use_custom_key: false,
  custom_key: '',
  enable_ip_restriction: false,
  ip_whitelist: '',
  ip_blacklist: '',
  // Quota settings (empty = unlimited)
  enable_quota: false,
  quota: null as number | null,
  // Rate limit settings
  enable_rate_limit: false,
  rate_limit_5h: null as number | null,
  rate_limit_1d: null as number | null,
  rate_limit_7d: null as number | null,
  enable_expiration: false,
  expiration_preset: '30' as '7' | '30' | '90' | 'custom',
  expiration_date: ''
})

// 自定义Key验证
const customKeyError = computed(() => {
  if (!formData.value.use_custom_key || !formData.value.custom_key) {
    return ''
  }
  const key = formData.value.custom_key
  if (key.length < 16) {
    return t('keys.customKeyTooShort')
  }
  // 检查字符：只允许字母、数字、下划线、连字符
  if (!/^[a-zA-Z0-9_-]+$/.test(key)) {
    return t('keys.customKeyInvalidChars')
  }
  return ''
})

const statusOptions = computed(() => [
  { value: 'active', label: t('common.active') },
  { value: 'inactive', label: t('common.inactive') }
])

const shouldSubmitEditStatus = (key: ApiKey, status: 'active' | 'inactive') => {
  if (key.status === 'quota_exhausted' || key.status === 'expired') {
    return status === 'active'
  }
  return true
}

// Filter dropdown options
const groupFilterOptions = computed(() => [
  { value: '', label: t('keys.allGroups') },
  { value: 0, label: t('keys.noGroup') },
  ...groups.value.map((g) => ({ value: g.id, label: g.name }))
])

const statusFilterOptions = computed(() => [
  { value: '', label: t('keys.allStatus') },
  { value: 'active', label: t('keys.status.active') },
  { value: 'inactive', label: t('keys.status.inactive') },
  { value: 'quota_exhausted', label: t('keys.status.quota_exhausted') },
  { value: 'expired', label: t('keys.status.expired') }
])

const onFilterChange = () => {
  selectedIds.value = []
  pagination.value.page = 1
  loadApiKeys()
}

const onGroupFilterChange = (value: string | number | boolean | null) => {
  filterGroupId.value = value as string | number
  onFilterChange()
}

const onStatusFilterChange = (value: string | number | boolean | null) => {
  filterStatus.value = value as string
  onFilterChange()
}

// Convert groups to Select options format with rate multiplier and subscription type
const groupOptions = computed(() =>
  groups.value.map((group) => ({
    value: group.id,
    label: group.name,
    description: group.description,
    rate: group.rate_multiplier,
    userRate: userGroupRates.value[group.id] ?? null,
    peakRateEnabled: group.peak_rate_enabled,
    peakStart: group.peak_start,
    peakEnd: group.peak_end,
    peakRateMultiplier: group.peak_rate_multiplier,
    subscriptionType: group.subscription_type,
    platform: group.platform
  }))
)

/**
 * 国内模型名特征。后端有些分组把 platform 配成了 openai（如 GM1/GM2/GM3 国模分组），
 * 只能从渠道实际支持的模型名判断它属于「国产模型」。
 */
const DOMESTIC_MODEL_PATTERN = /^(deepseek|kimi|moonshot|glm|zhipu|minimax|qwen|hunyuan|doubao|ernie|baichuan|step[-_]|spark|yi[-_])/i

function sectionHasDomesticModels(section: { supported_models?: Array<{ name?: string }> }): boolean {
  return (section.supported_models ?? []).some((model) => !!model.name && DOMESTIC_MODEL_PATTERN.test(model.name))
}

/** 可用渠道里各平台 section 实际挂载的分组 id（按厂商归桶） */
const channelProviderGroupIds = computed<Record<KeyGroupProvider, Set<number>>>(() => {
  const map: Record<KeyGroupProvider, Set<number>> = {
    anthropic: new Set(),
    openai: new Set(),
    domestic: new Set(),
    other: new Set()
  }
  for (const channel of availableChannels.value) {
    for (const section of channel.platforms ?? []) {
      const providers = new Set<KeyGroupProvider>([getKeyGroupProvider(section.platform as GroupPlatform)])
      if (sectionHasDomesticModels(section)) providers.add('domestic')
      for (const provider of providers) {
        for (const group of section.groups ?? []) map[provider].add(group.id)
      }
    }
  }
  return map
})

/**
 * 分组下拉的全集：优先用 /groups/available；可用渠道里出现但分组接口没返回的分组，
 * 用渠道数据补一条，保证「渠道里能看到的模型，创建密钥时也能选到对应分组」。
 */
const allGroupOptions = computed<GroupOption[]>(() => {
  const options = groupOptions.value
  const seen = new Set(options.map((opt) => opt.value))
  const extra: GroupOption[] = []
  for (const channel of availableChannels.value) {
    for (const section of channel.platforms ?? []) {
      for (const group of section.groups ?? []) {
        if (seen.has(group.id)) continue
        seen.add(group.id)
        extra.push({
          value: group.id,
          label: group.name,
          description: null,
          rate: group.rate_multiplier,
          userRate: userGroupRates.value[group.id] ?? null,
          peakRateEnabled: group.peak_rate_enabled,
          peakStart: group.peak_start,
          peakEnd: group.peak_end,
          peakRateMultiplier: group.peak_rate_multiplier,
          subscriptionType: group.subscription_type as SubscriptionType,
          platform: group.platform as GroupPlatform
        })
      }
    }
  }
  return [...options, ...extra]
})

/** 分组是否可用于该厂商：分组 platform 映射命中，或可用渠道里该厂商的平台挂载了这个分组 */
function groupOptionMatchesProvider(option: GroupOption, provider: KeyGroupProvider): boolean {
  return groupMatchesKeyProvider(option.platform, provider) || channelProviderGroupIds.value[provider].has(option.value)
}

const createProvider = ref<KeyGroupProvider>('anthropic')
const createProviderOptions = computed(() => KEY_GROUP_PROVIDERS.map((value) => ({
  value,
  label: t(`keys.providers.${value}`),
  count: allGroupOptions.value.filter((option) => groupOptionMatchesProvider(option, value)).length
})))

const formGroupOptions = computed(() => showEditModal.value
  ? groupOptions.value
  : allGroupOptions.value.filter((option) => groupOptionMatchesProvider(option, createProvider.value))
)

const selectCreateProvider = (provider: KeyGroupProvider) => {
  if (createProvider.value === provider) return
  createProvider.value = provider
  formData.value.group_id = null
}

// Also handles groups arriving after the create dialog has already opened.
watch([showCreateModal, createProviderOptions], ([isOpen, providers], [wasOpen]) => {
  if (!isOpen) return
  if (!wasOpen || !providers.some((provider) => provider.value === createProvider.value && provider.count > 0)) {
    selectCreateProvider(providers.find((provider) => provider.count > 0)?.value ?? 'anthropic')
  }
  if (!formGroupOptions.value.some((group) => group.value === formData.value.group_id)) {
    formData.value.group_id = null
  }
})

// Group dropdown search
const groupSearchQuery = ref('')
const filteredGroupOptions = computed(() => {
  const query = groupSearchQuery.value.trim().toLowerCase()
  if (!query) return groupOptions.value
  return groupOptions.value.filter((opt) => {
    return opt.label.toLowerCase().includes(query) ||
      (opt.description && opt.description.toLowerCase().includes(query))
  })
})

const copyToClipboard = async (text: string, keyId: number) => {
  const success = await clipboardCopy(text, t('keys.copied'))
  if (success) {
    copiedKeyId.value = keyId
    setTimeout(() => {
      copiedKeyId.value = null
    }, 800)
  }
}

const isAbortError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false
  const { name, code } = error as { name?: string; code?: string }
  return name === 'AbortError' || code === 'ERR_CANCELED'
}

/** 列表筛选条件：首屏与「加载更多」共用，避免两处逻辑漂移 */
function buildListFilters() {
  const filters: {
    search?: string
    status?: string
    group_id?: number | string
    sort_by?: string
    sort_order?: 'asc' | 'desc'
  } = {}
  if (filterSearch.value) filters.search = filterSearch.value
  if (filterStatus.value) filters.status = filterStatus.value
  if (filterGroupId.value !== '') filters.group_id = filterGroupId.value
  filters.sort_by = sortState.value.sort_by
  filters.sort_order = sortState.value.sort_order
  return filters
}

let listEpoch = 0

/**
 * 刷新列表。
 *
 * preserveLoaded=true：把「已滚动加载到的第 1..page 页」整段重取后合并，用于禁用/编辑/删除等
 *   修改之后——只刷新当前页会把前面几页的数据冲掉，列表只剩最后一页、后续翻页也随之错位。
 * 其它情况（首屏、筛选、排序）从第 1 页重新开始。
 */
const loadApiKeys = async (options: { preserveLoaded?: boolean } = {}) => {
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  const { signal } = controller
  loading.value = true
  usageLoading.value = false
  reachedEnd.value = false
  listEpoch += 1
  const epoch = listEpoch
  const lastPage = options.preserveLoaded ? Math.max(1, pagination.value.page) : 1
  if (!options.preserveLoaded) pagination.value.page = 1
  try {
    const fetched: ApiKey[] = []
    let total = 0
    let pages = 0
    let fetchedPages = 0
    for (let page = 1; page <= lastPage; page += 1) {
      const response = await keysAPI.list(page, pagination.value.page_size, buildListFilters(), { signal })
      if (signal.aborted || epoch !== listEpoch) return
      total = response.total
      pages = response.pages
      fetchedPages = page
      fetched.push(...response.items)
      if (response.items.length === 0) break
      if (page * pagination.value.page_size >= response.total) break
    }
    const seen = new Set<number>()
    apiKeys.value = fetched.filter((key) => (seen.has(key.id) ? false : (seen.add(key.id), true)))
    pagination.value.page = Math.max(1, fetchedPages)
    handleSelectionChange(selectedIds.value)
    pagination.value.total = total
    pagination.value.pages = pages

    // 用量统计要聚合 30 天的 usage_logs，可能比列表慢很多：不阻塞表格渲染，单独加载
    usageLoading.value = apiKeys.value.length > 0
    if (apiKeys.value.length > 0) {
      void loadUsageStats(apiKeys.value.map((k) => k.id), signal)
    }
  } catch (error) {
    if (isAbortError(error)) {
      return
    }
    appStore.showError(t('keys.failedToLoad'))
  } finally {
    if (abortController === controller) {
      loading.value = false
      requestAnimationFrame(() => maybeLoadMore())
    }
  }
}

const loadUsageStats = async (keyIds: number[], signal: AbortSignal, append = false) => {
  try {
    const usageResponse = await usageAPI.getDashboardApiKeysUsage(keyIds, { signal })
    if (signal.aborted) return
    // 首屏替换、加载更多时合并，否则后一批会把前一批的用量清空
    usageStats.value = append
      ? { ...usageStats.value, ...usageResponse.stats }
      : usageResponse.stats
  } catch (e) {
    if (!isAbortError(e)) {
      console.error('Failed to load usage stats:', e)
    }
  } finally {
    if (!signal.aborted) {
      usageLoading.value = false
    }
  }
}

const loadGroups = async () => {
  const [groupResult, channelResult] = await Promise.allSettled([
    userGroupsAPI.getAvailable(),
    userChannelsAPI.getAvailable()
  ])
  if (groupResult.status === 'fulfilled') {
    groups.value = groupResult.value
  } else {
    console.error('Failed to load groups:', groupResult.reason)
  }
  // 渠道接口失败不影响创建密钥主流程，只是少了一条「厂商可用性」的佐证
  availableChannels.value = channelResult.status === 'fulfilled' ? (channelResult.value ?? []) : []
}

const loadUserGroupRates = async () => {
  try {
    userGroupRates.value = await userGroupsAPI.getUserGroupRates()
  } catch (error) {
    console.error('Failed to load user group rates:', error)
  }
}

const loadPublicSettings = async () => {
  try {
    fetchedPublicSettings.value = await authAPI.getPublicSettings()
  } catch (error) {
    console.error('Failed to load public settings:', error)
  }
}

/**
 * 加载下一页并追加。
 * 不再提供页码/每页条数控件——密钥列表通常只有个位数，翻页器纯属噪音。
 */
const loadMoreKeys = async () => {
  if (loading.value || loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  const epoch = listEpoch
  const nextPage = pagination.value.page + 1
  try {
    const response = await keysAPI.list(
      nextPage,
      pagination.value.page_size,
      buildListFilters(),
    )
    // 期间列表被刷新过（改状态/编辑/删除等）：丢弃这页，避免和刷新后的窗口重复或错位
    if (epoch !== listEpoch) return
    pagination.value.page = nextPage
    pagination.value.total = response.total
    pagination.value.pages = response.pages
    if (response.items.length === 0) reachedEnd.value = true
    const seen = new Set(apiKeys.value.map((k) => k.id))
    apiKeys.value = [...apiKeys.value, ...response.items.filter((k) => !seen.has(k.id))]
    if (response.items.length > 0) {
      void loadUsageStats(response.items.map((k) => k.id), new AbortController().signal, true)
    }
  } catch (error) {
    if (!isAbortError(error)) appStore.showError(t('keys.failedToLoad'))
  } finally {
    loadingMore.value = false
    // 追加完成后哨兵可能仍在视口内（首屏很高/内容不足一屏），再补一次
    requestAnimationFrame(() => maybeLoadMore())
  }
}

/** 哨兵是否已进入视口下方 240px 的安全区 */
function maybeLoadMore() {
  const el = loadMoreSentinel.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.top <= window.innerHeight + 240) void loadMoreKeys()
}

let scrollRaf = 0
function onListScroll() {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    maybeLoadMore()
  })
}

const handleSort = (key: string, order: 'asc' | 'desc') => {
  selectedIds.value = []
  sortState.value.sort_by = key
  sortState.value.sort_order = order
  pagination.value.page = 1
  loadApiKeys()
}

const editKey = (key: ApiKey) => {
  selectedKey.value = key
  const hasIPRestriction = (key.ip_whitelist?.length > 0) || (key.ip_blacklist?.length > 0)
  const hasExpiration = !!key.expires_at
  formData.value = {
    name: key.name,
    group_id: key.group_id,
    status: key.status === 'quota_exhausted' || key.status === 'expired' ? 'inactive' : key.status,
    use_custom_key: false,
    custom_key: '',
    enable_ip_restriction: hasIPRestriction,
    ip_whitelist: (key.ip_whitelist || []).join('\n'),
    ip_blacklist: (key.ip_blacklist || []).join('\n'),
    enable_quota: key.quota > 0,
    quota: key.quota > 0 ? key.quota : null,
    enable_rate_limit: (key.rate_limit_5h > 0) || (key.rate_limit_1d > 0) || (key.rate_limit_7d > 0),
    rate_limit_5h: key.rate_limit_5h || null,
    rate_limit_1d: key.rate_limit_1d || null,
    rate_limit_7d: key.rate_limit_7d || null,
    enable_expiration: hasExpiration,
    expiration_preset: 'custom',
    expiration_date: key.expires_at ? formatDateTimeLocal(key.expires_at) : ''
  }
  showEditModal.value = true
}

const toggleKeyStatus = async (key: ApiKey) => {
  if (isKeyPending(key.id, 'status')) return
  const newStatus = key.status === 'active' ? 'inactive' : 'active'
  setKeyPending(key.id, 'status')
  try {
    await keysAPI.toggleStatus(key.id, newStatus)
    appStore.showSuccess(
      newStatus === 'active' ? t('keys.keyEnabledSuccess') : t('keys.keyDisabledSuccess')
    )
    loadApiKeys({ preserveLoaded: true })
  } catch (error) {
    appStore.showError(t('keys.failedToUpdateStatus'))
  } finally {
    setKeyPending(key.id, null)
  }
}

/* ---- 卡片右键快捷菜单：原生右键在卡片上被拦截，换成我们自己的操作面板 ---- */
interface CtxItem {
  key: string
  label: string
  danger?: boolean
  disabled?: boolean
}
const ctxOpen = ref(false)
const ctxX = ref(0)
const ctxY = ref(0)
const ctxTarget = ref<ApiKey | null>(null)

const ctxItems = computed<CtxItem[]>(() => {
  const key = ctxTarget.value
  if (!key) return []
  return [
    { key: 'copy', label: t('keys.copyToClipboard') },
    { key: 'edit', label: t('common.edit') },
    {
      key: 'toggle',
      label: key.status === 'active' ? t('keys.disable') : t('keys.enable'),
    },
    { key: 'delete', label: t('common.delete'), danger: true },
  ]
})

function openKeyContextMenu(event: MouseEvent, key: ApiKey) {
  ctxTarget.value = key
  ctxX.value = event.clientX
  ctxY.value = event.clientY
  ctxOpen.value = true
}

function onCtxSelect(action: string) {
  const key = ctxTarget.value
  ctxOpen.value = false
  if (!key) return
  switch (action) {
    case 'copy':
      void copyToClipboard(key.key, key.id)
      break
    case 'edit':
      editKey(key)
      break
    case 'toggle':
      void toggleKeyStatus(key)
      break
    case 'delete':
      confirmDelete(key)
      break
  }
}

const setGroupSelectorOpen = (row: ApiKey, open: boolean) => {
  if (open) {
    groupSelectorKeyId.value = row.id
    groupSearchQuery.value = ''
    const rect = groupButtonRefs.value.get(row.id)?.getBoundingClientRect()
    openDropdownWidth.value = rect
      ? Math.min(Math.max(Math.round(rect.width), 260), window.innerWidth - 16)
      : 260
  } else if (groupSelectorKeyId.value === row.id) {
    groupSelectorKeyId.value = null
  }
}

const changeGroup = async (key: ApiKey, newGroupId: number | null) => {
  groupSelectorKeyId.value = null
  if (key.group_id === newGroupId) return

  setKeyPending(key.id, 'group')
  try {
    await keysAPI.update(key.id, { group_id: newGroupId })
    appStore.showSuccess(t('keys.groupChangedSuccess'))
    loadApiKeys({ preserveLoaded: true })
  } catch (error) {
    appStore.showError(t('keys.failedToChangeGroup'))
  } finally {
    setKeyPending(key.id, null)
  }
}

const closeColumnDropdownOnOutside = (event: MouseEvent) => {
  const target = event.target as HTMLElement
  if (columnDropdownRef.value && !columnDropdownRef.value.contains(target)) {
    showColumnDropdown.value = false
  }
}

const confirmDelete = (key: ApiKey) => {
  selectedKey.value = key
  showDeleteDialog.value = true
}

const handleSubmit = async () => {
  // Validate group_id is required
  if (formData.value.group_id === null) {
    appStore.showError(t('keys.groupRequired'))
    return
  }

  // Validate custom key if enabled
  if (!showEditModal.value && formData.value.use_custom_key) {
    if (!formData.value.custom_key) {
      appStore.showError(t('keys.customKeyRequired'))
      return
    }
    if (customKeyError.value) {
      appStore.showError(customKeyError.value)
      return
    }
  }

  // Parse IP lists only if IP restriction is enabled
  const parseIPList = (text: string): string[] =>
    text.split('\n').map(ip => ip.trim()).filter(ip => ip.length > 0)
  const ipWhitelist = formData.value.enable_ip_restriction ? parseIPList(formData.value.ip_whitelist) : []
  const ipBlacklist = formData.value.enable_ip_restriction ? parseIPList(formData.value.ip_blacklist) : []

  // Calculate quota value (null/empty/0 = unlimited, stored as 0)
  const quota = formData.value.quota && formData.value.quota > 0 ? formData.value.quota : 0

  // Calculate expiration
  let expiresInDays: number | undefined
  let expiresAt: string | null | undefined
  if (formData.value.enable_expiration && formData.value.expiration_date) {
    if (!showEditModal.value) {
      // Create mode: calculate days from date
      const expDate = new Date(formData.value.expiration_date)
      const now = new Date()
      const diffDays = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      expiresInDays = diffDays > 0 ? diffDays : 1
    } else {
      // Edit mode: use custom date directly
      expiresAt = new Date(formData.value.expiration_date).toISOString()
    }
  } else if (showEditModal.value) {
    // Edit mode: if expiration disabled or date cleared, send empty string to clear
    expiresAt = ''
  }

  // Calculate rate limit values (send 0 when toggle is off)
  const rateLimitData = formData.value.enable_rate_limit ? {
    rate_limit_5h: formData.value.rate_limit_5h && formData.value.rate_limit_5h > 0 ? formData.value.rate_limit_5h : 0,
    rate_limit_1d: formData.value.rate_limit_1d && formData.value.rate_limit_1d > 0 ? formData.value.rate_limit_1d : 0,
    rate_limit_7d: formData.value.rate_limit_7d && formData.value.rate_limit_7d > 0 ? formData.value.rate_limit_7d : 0,
  } : { rate_limit_5h: 0, rate_limit_1d: 0, rate_limit_7d: 0 }

  submitting.value = true
  try {
    if (showEditModal.value && selectedKey.value) {
      const updates: UpdateApiKeyRequest = {
        name: formData.value.name,
        group_id: formData.value.group_id,
        ip_whitelist: ipWhitelist,
        ip_blacklist: ipBlacklist,
        quota: quota,
        expires_at: expiresAt,
        rate_limit_5h: rateLimitData.rate_limit_5h,
        rate_limit_1d: rateLimitData.rate_limit_1d,
        rate_limit_7d: rateLimitData.rate_limit_7d,
      }
      if (shouldSubmitEditStatus(selectedKey.value, formData.value.status)) {
        updates.status = formData.value.status
      }
      await keysAPI.update(selectedKey.value.id, updates)
      appStore.showSuccess(t('keys.keyUpdatedSuccess'))
    } else {
      const customKey = formData.value.use_custom_key ? formData.value.custom_key : undefined
      await keysAPI.create(
        formData.value.name,
        formData.value.group_id,
        customKey,
        ipWhitelist,
        ipBlacklist,
        quota,
        expiresInDays,
        rateLimitData
      )
      appStore.showSuccess(t('keys.keyCreatedSuccess'))
      // Only advance tour if active, on submit step, and creation succeeded
      if (onboardingStore.isCurrentStep('[data-tour="key-form-submit"]')) {
        onboardingStore.nextStep(500)
      }
    }
    closeModals()
    loadApiKeys({ preserveLoaded: true })
  } catch (error: unknown) {
    appStore.showError(extractI18nErrorMessage(error, t, 'keys.errors', t('keys.failedToSave')))
    // Don't advance tour on error
  } finally {
    submitting.value = false
  }
}

/**
 * 处理删除 API Key 的操作
 * 优化：错误处理改进，优先显示后端返回的具体错误消息（如权限不足等），
 * 若后端未返回消息则显示默认的国际化文本
 */
const handleDelete = async () => {
  if (!selectedKey.value) return
  const target = selectedKey.value
  if (isKeyPending(target.id, 'delete')) return
  setKeyPending(target.id, 'delete')

  try {
    await keysAPI.delete(target.id)
    appStore.showSuccess(t('keys.keyDeletedSuccess'))
    showDeleteDialog.value = false
    loadApiKeys({ preserveLoaded: true })
  } catch (error: unknown) {
    appStore.showError(extractI18nErrorMessage(error, t, 'keys.errors', t('keys.failedToDelete')))
  } finally {
    setKeyPending(target.id, null)
  }
}

const closeModals = () => {
  showCreateModal.value = false
  showEditModal.value = false
  selectedKey.value = null
  formData.value = {
    name: '',
    group_id: null,
    status: 'active',
    use_custom_key: false,
    custom_key: '',
    enable_ip_restriction: false,
    ip_whitelist: '',
    ip_blacklist: '',
    enable_quota: false,
    quota: null,
    enable_rate_limit: false,
    rate_limit_5h: null,
    rate_limit_1d: null,
    rate_limit_7d: null,
    enable_expiration: false,
    expiration_preset: '30',
    expiration_date: ''
  }
}

// Show reset quota confirmation dialog
const confirmResetQuota = () => {
  showResetQuotaDialog.value = true
}

// Set expiration date based on quick select days
const setExpirationDays = (days: number) => {
  formData.value.expiration_preset = days.toString() as '7' | '30' | '90'
  const expDate = new Date()
  expDate.setDate(expDate.getDate() + days)
  formData.value.expiration_date = formatDateTimeLocal(expDate.toISOString())
}

// Reset quota used for an API key
const resetQuotaUsed = async () => {
  const key = selectedKey.value
  if (!key) return
  showResetQuotaDialog.value = false
  try {
    const updatedKey = await keysAPI.update(key.id, { reset_quota: true })
    appStore.showSuccess(t('keys.quotaResetSuccess'))
    key.quota_used = updatedKey.quota_used
    if (key.status !== updatedKey.status) {
      key.status = updatedKey.status
      if (selectedKey.value?.id === key.id) {
        formData.value.status = updatedKey.status === 'active' ? 'active' : 'inactive'
      }
    }
  } catch (error: unknown) {
    const errorMsg = extractI18nErrorMessage(error, t, 'keys.errors', t('keys.failedToResetQuota'))
    appStore.showError(errorMsg)
  }
}

// Show reset rate limit confirmation dialog (from edit modal)
const confirmResetRateLimit = () => {
  showResetRateLimitDialog.value = true
}

// Show reset rate limit confirmation dialog (from table row)
const confirmResetRateLimitFromTable = (row: ApiKey) => {
  selectedKey.value = row
  showResetRateLimitDialog.value = true
}

// Reset rate limit usage for an API key
const resetRateLimitUsage = async () => {
  if (!selectedKey.value) return
  showResetRateLimitDialog.value = false
  try {
    await keysAPI.update(selectedKey.value.id, { reset_rate_limit_usage: true })
    appStore.showSuccess(t('keys.rateLimitResetSuccess'))
    // Refresh key data
    await loadApiKeys({ preserveLoaded: true })
    // Update the editing key with fresh data
    const refreshedKey = apiKeys.value.find(k => k.id === selectedKey.value!.id)
    if (refreshedKey) {
      selectedKey.value = refreshedKey
    }
  } catch (error: unknown) {
    const errorMsg = extractI18nErrorMessage(error, t, 'keys.errors', t('keys.failedToResetRateLimit'))
    appStore.showError(errorMsg)
  }
}


function formatResetTime(resetAt: string | null): string {
  return formatRemainingTime(resetAt, now.value, t('keys.resetNow'))
}

/** 该密钥是否设置了任意时间窗口的速率限制（卡片展示状态用） */
function hasRateLimits(row: ApiKey): boolean {
  return (row.rate_limit_5h ?? 0) > 0 || (row.rate_limit_1d ?? 0) > 0 || (row.rate_limit_7d ?? 0) > 0
}

/** 只返回真正配置了上限的时间窗，供卡片里的并排小格渲染 */
function rateWindows(row: ApiKey) {
  return [
    { key: '5h', limit: row.rate_limit_5h, used: row.usage_5h, resetAt: row.reset_5h_at },
    { key: '1d', limit: row.rate_limit_1d, used: row.usage_1d, resetAt: row.reset_1d_at },
    { key: '7d', limit: row.rate_limit_7d, used: row.usage_7d, resetAt: row.reset_7d_at },
  ].filter((w) => (w.limit ?? 0) > 0)
}

const { c } = useUserCoreCopy()

// 卡片上的创建时间只保留“月+日”（跨年才带年份），避免长串时间戳挤爆卡片
function formatShortDate(iso: string | null): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const sameYear = date.getFullYear() === new Date().getFullYear()
  const dateLocale = typeof locale.value === 'string' && locale.value ? locale.value : undefined
  return new Intl.DateTimeFormat(dateLocale, sameYear
    ? { month: 'short', day: 'numeric' }
    : { year: 'numeric', month: 'short', day: 'numeric' }
  ).format(date)
}

onMounted(() => {
  loadSavedColumns()
  loadApiKeys()
  loadGroups()
  loadUserGroupRates()
  loadPublicSettings()
  document.addEventListener('click', closeColumnDropdownOnOutside)
  resetTimer = setInterval(() => { now.value = new Date() }, 60000)
  window.addEventListener('scroll', onListScroll, { passive: true })
  window.addEventListener('resize', onListScroll, { passive: true })
  // 首屏内容不足一屏时直接补齐
  requestAnimationFrame(() => maybeLoadMore())
})

onUnmounted(() => {
  document.removeEventListener('click', closeColumnDropdownOnOutside)
  window.removeEventListener('scroll', onListScroll)
  window.removeEventListener('resize', onListScroll)
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (resetTimer) clearInterval(resetTimer)
})
</script>
<style scoped src="./KeysView.css"></style>