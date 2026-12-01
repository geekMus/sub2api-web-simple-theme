<template>
  <UserShell>
    <section class="st-section keys">
      <div class="st-shell keys__inner">
        <div class="keys__toolbar st-card st-reveal">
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
          <div class="st-seg keys__sortseg" role="group" :aria-label="c('usercore.keys.sort')">
            <button type="button" class="st-seg__item" :class="{ 'st-seg__item--active': sortState.sort_by === 'created_at' && sortState.sort_order === 'desc' }" @click="handleSort('created_at', 'desc')">{{ c('usercore.keys.sortNewest') }}</button>
            <button type="button" class="st-seg__item" :class="{ 'st-seg__item--active': sortState.sort_by === 'created_at' && sortState.sort_order === 'asc' }" @click="handleSort('created_at', 'asc')">{{ c('usercore.keys.sortOldest') }}</button>
            <button type="button" class="st-seg__item" :class="{ 'st-seg__item--active': sortState.sort_by === 'current_concurrency' }" @click="handleSort('current_concurrency', 'asc')">{{ c('usercore.keys.sortConcurrency') }}</button>
          </div>
          <div class="keys__toolbar-end">
            <div ref="columnDropdownRef" class="keys__cols">
              <button type="button" class="st-icon-btn" :title="t('keys.columnSettings')" @click="showColumnDropdown = !showColumnDropdown">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <path d="M9 4.5v15M15 4.5v15M4.5 4.5h15v15h-15z" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <div v-if="showColumnDropdown" class="keys__cols-menu">
                <p class="keys__cols-title">{{ c('usercore.keys.columnSettings') }} · {{ visibleFieldCount }}/{{ toggleableColumns.length }}</p>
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
            <button type="button" class="st-icon-btn" :title="t('common.refresh')" :disabled="loading" @click="loadApiKeys">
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

        <div class="keys__info">
          <EndpointPopover
            :api-base-url="endpointBaseUrl"
            :custom-endpoints="publicSettings?.custom_endpoints || []"
          />
          <QqGroupCard class="keys__qq" />
        </div>

        <!-- 空状态 -->
        <div v-if="!loading && apiKeys.length === 0" class="keys__empty" data-test="keys-empty">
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

        <!-- 通行证卡片网格：加载时在同一个容器里换成骨架，数据到达原地替换，不切换外层容器 -->
        <div v-else class="keys__grid" :aria-busy="loading && apiKeys.length === 0" aria-live="polite">
          <!-- 骨架：与真实卡片共用外框与固定高度，头部 / 密钥行 / 指标区 / 按钮区一一对应 -->
          <template v-if="loading && apiKeys.length === 0">
            <article
              v-for="i in 3"
              :key="`keys-skeleton-${i}`"
              class="st-card st-card--pad keys__card keys__card--sk"
              aria-hidden="true"
            >
              <header class="keys__card-head">
                <span class="st-skeleton keys__skel keys__skel--check"></span>
                <span class="st-skeleton keys__skel keys__skel--name"></span>
                <span class="st-skeleton keys__skel keys__skel--status"></span>
              </header>
              <span class="st-skeleton keys__skel keys__skel--row"></span>
              <div class="keys__skbody">
                <div class="keys__skstats">
                  <span class="st-skeleton keys__skel keys__skel--stat"></span>
                  <span class="st-skeleton keys__skel keys__skel--stat"></span>
                </div>
                <div class="keys__skfacts">
                  <span v-for="j in 4" :key="j" class="st-skeleton keys__skel keys__skel--fact"></span>
                </div>
              </div>
              <footer class="keys__card-foot">
                <span class="st-skeleton keys__skel keys__skel--group"></span>
                <span class="keys__skactions">
                  <span v-for="j in 3" :key="j" class="st-skeleton keys__skel keys__skel--action"></span>
                </span>
              </footer>
            </article>
          </template>
          <article
            v-for="row in apiKeys"
            :key="row.id"
            class="st-card st-card--pad st-card--lift keys__card"
            :class="{ 'keys__card--off': row.status !== 'active' }"
            data-test="key-card"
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

            <!-- SK：折叠态也一直展示 -->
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

            <!-- 指标区：今日消耗 / 限额 / 并发 / 到期 / 时间等统一一套无框网格，
                 不再「上面是卡片、下面是文字」，也不再卡片里套卡片 -->
            <dl class="keys__metrics">
              <div v-if="isColumnVisible('usage')" class="keys__metric keys__metric--wide">
                <dt>{{ c('usercore.keys.todaySpend') }}</dt>
                <dd class="st-num" data-test="usage">
                  <template v-if="usageLoading && !usageStats[row.id]">
                    <span data-test="usage-pending" class="st-skeleton keys__pending"></span>
                  </template>
                  <template v-else>
                    ${{ (usageStats[row.id]?.today_actual_cost ?? 0).toFixed(4) }}<i>/ ${{ (usageStats[row.id]?.total_actual_cost ?? 0).toFixed(4) }}</i>
                  </template>
                </dd>
              </div>
              <div v-if="isColumnVisible('current_concurrency')" class="keys__metric">
                <dt>{{ c('usercore.keys.concurrency') }}</dt>
                <dd><span data-test="current-concurrency" class="st-num">{{ row.current_concurrency ?? 0 }}</span></dd>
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
            </dl>

            <div v-if="isColumnVisible('last_used_ip') || isColumnVisible('rate_limit')" class="keys__extras">
              <dl v-if="isColumnVisible('last_used_ip')" class="keys__metric">
                <dt>{{ t('keys.lastUsedIP') }}</dt>
                <dd class="keys__fact-muted" data-test="last-used-ip">{{ row.last_used_ip || '—' }}</dd>
              </dl>
              <div
                v-if="isColumnVisible('rate_limit')"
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
                  <!-- 三个窗口并排成小格：比逐条堆叠省一半高度 -->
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
              </div>
            </div>

            <footer class="keys__card-foot">
              <button
                v-if="isColumnVisible('group')"
                type="button"
                class="keys__group-btn"
                :ref="(el) => setGroupButtonRef(row.id, el)"
                :title="t('keys.clickToChangeGroup')"
                :disabled="isKeyPending(row.id, 'group')"
                :aria-busy="isKeyPending(row.id, 'group')"
                @click="openGroupSelector(row)"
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
              <div class="keys__actions">
                <button type="button" class="keys__action" :title="t('keys.useKey')" @click="usageKey = row">
                  <Icon name="terminal" size="sm" />
                  <span class="keys__action-text">{{ t('keys.useKey') }}</span>
                </button>
                <button v-if="!publicSettings?.hide_ccs_import_button" type="button" class="keys__action" :title="t('keys.importToCcSwitch')" @click="importToCcs(row)">
                  <Icon name="upload" size="sm" />
                  <span class="keys__action-text">{{ t('keys.importToCcSwitch') }}</span>
                </button>
                <button v-if="localAgentImportAvailable" type="button" class="keys__action" :title="t('keys.importToAgent')" @click="openAgentImport(row)">
                  <Icon name="sparkles" size="sm" />
                  <span class="keys__action-text">{{ t('keys.importToAgent') }}</span>
                </button>
                <div class="keys__manage-actions">
                  <button
                    type="button"
                    class="keys__action"
                    :class="row.status === 'active' ? 'keys__action--stop' : 'keys__action--start'"
                    :title="row.status === 'active' ? t('keys.disable') : t('keys.enable')"
                    :disabled="isKeyPending(row.id, 'status')"
                    :aria-busy="isKeyPending(row.id, 'status')"
                    @click="toggleKeyStatus(row)"
                  >
                    <span v-if="isKeyPending(row.id, 'status')" class="keys__btn-spin" aria-hidden="true"></span>
                    <template v-else>
                      <Icon v-if="row.status === 'active'" name="ban" size="sm" />
                      <Icon v-else name="checkCircle" size="sm" />
                    </template>
                    <span class="keys__action-text">
                      {{ isKeyPending(row.id, 'status')
                        ? (row.status === 'active' ? lc('禁用中…', 'Disabling…') : lc('启用中…', 'Enabling…'))
                        : (row.status === 'active' ? t('keys.disable') : t('keys.enable')) }}
                    </span>
                  </button>
                  <button type="button" class="keys__action" :title="t('common.edit')" @click="editKey(row)">
                    <Icon name="edit" size="sm" />
                    <span class="keys__action-text">{{ t('common.edit') }}</span>
                  </button>
                  <button
                    type="button"
                    class="keys__action keys__action--danger"
                    :title="t('common.delete')"
                    :disabled="isKeyPending(row.id, 'delete')"
                    :aria-busy="isKeyPending(row.id, 'delete')"
                    @click="confirmDelete(row)"
                  >
                    <span v-if="isKeyPending(row.id, 'delete')" class="keys__btn-spin" aria-hidden="true"></span>
                    <Icon v-else name="trash" size="sm" />
                    <span class="keys__action-text">
                      {{ isKeyPending(row.id, 'delete') ? lc('删除中…', 'Deleting…') : t('common.delete') }}
                    </span>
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

    <UseKeyModal
      v-if="usageKey"
      :show="true"
      :api-key="usageKey.key"
      :base-url="publicSettings?.api_base_url || ''"
      :platform="usageKey.group?.platform || null"
      :claude-code-only="usageKey.group?.claude_code_only"
      :allow-messages-dispatch="usageKey.group?.allow_messages_dispatch"
      @close="usageKey = null"
    />
    <BaseDialog :show="!!agentKey" :title="t('keys.agentImport.title')" width="normal" @close="closeAgentImport">
      <div class="agent-import">
        <p class="st-body">{{ t('keys.agentImport.description') }}</p>
        <div v-if="agentImportCodexUnavailable" class="agent-import__notice" role="status">
          <span class="agent-import__notice-icon"><Icon name="infoCircle" size="sm" /></span>
          <span class="agent-import__notice-copy">
            <strong>{{ t('keys.agentImport.codexUnavailableTitle') }}</strong>
            <span>{{ t('keys.agentImport.codexUnavailableDesc') }}</span>
          </span>
        </div>
        <div class="agent-import__field">
          <div class="agent-import__models-head">
            <span class="st-label">{{ t('keys.agentImport.modelsLabel') }}</span>
            <div v-if="!agentModelsLoading && agentModels.length" class="agent-import__models-tools">
              <span class="agent-import__count">
                {{ t('keys.agentImport.selectedCount', { selected: agentSelectedModels.length, total: agentModels.length }) }}
              </span>
              <button type="button" class="agent-import__select-all" @click="toggleAllAgentModels">
                {{ allAgentModelsSelected ? t('keys.agentImport.clearAll') : t('keys.agentImport.selectAll') }}
              </button>
            </div>
          </div>
          <div v-if="agentModelsLoading" class="agent-import__loading" role="status" aria-live="polite">
            <span class="keys__btn-spin agent-import__spinner" aria-hidden="true"></span>
            <span>{{ t('keys.agentImport.loadingModels') }}</span>
          </div>
          <div v-else class="agent-import__model-grid">
            <label
              v-for="model in agentModels"
              :key="model"
              class="agent-import__model-card"
              :class="{ 'is-selected': agentSelectedModels.includes(model) }"
            >
              <input
                v-model="agentSelectedModels"
                type="checkbox"
                class="agent-import__model-input"
                :value="model"
              />
              <span class="agent-import__model-check" aria-hidden="true">
                <Icon v-if="agentSelectedModels.includes(model)" name="check" size="xs" :stroke-width="2.4" />
              </span>
              <span class="agent-import__model-name">{{ model }}</span>
            </label>
          </div>
          <p v-if="!agentModelsLoading" class="agent-import__hint">
            {{ agentModelsError
              ? t('keys.agentImport.modelsFallback', { message: agentModelsError })
              : t('keys.agentImport.modelsHint', { count: agentModels.length }) }}
          </p>
        </div>
        <div class="agent-import__list">
          <button
            v-for="option in agentImportOptions"
            :key="option.id"
            type="button"
            class="agent-import__option"
            :disabled="agentImporting !== null || agentModelsLoading"
            @click="importToAgent(option.id)"
          >
            <span class="agent-import__option-icon">
              <img class="agent-import__option-logo" :src="option.logo" :alt="option.label" />
            </span>
            <span class="agent-import__option-copy">
              <span class="agent-import__option-title">
                {{ option.label }}
                <span v-if="option.recommended" class="agent-import__badge">{{ t('keys.agentImport.recommended') }}</span>
                <span
                  v-if="agentImportTargets && !agentImportTargets[option.id].available"
                  class="agent-import__badge agent-import__badge--muted"
                >{{ t('keys.agentImport.unavailable') }}</span>
              </span>
              <span class="agent-import__option-desc">{{ option.description }}</span>
            </span>
            <span v-if="agentImporting === option.id" class="keys__btn-spin" aria-hidden="true"></span>
            <Icon v-else name="chevronRight" size="sm" class="agent-import__chev" />
          </button>
        </div>
        <p class="agent-import__note">{{ t('keys.agentImport.restartHint') }}</p>
      </div>
    </BaseDialog>
    <BaseDialog :show="!!ccsKey" :title="t('keys.ccsClientSelect.title')" width="narrow" @close="ccsKey = null">
      <p class="st-body">{{ t('keys.ccsClientSelect.description') }}</p>
      <template #footer>
        <button type="button" class="st-btn st-btn--quiet" @click="ccsKey && importToCcs(ccsKey, 'claude')">{{ t('keys.ccsClientSelect.claudeCode') }}</button>
        <button type="button" class="st-btn st-btn--quiet" @click="ccsKey && importToCcs(ccsKey, 'gemini')">{{ t('keys.ccsClientSelect.geminiCli') }}</button>
      </template>
    </BaseDialog>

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

    <!-- Group Selector Dropdown (Teleported to body to avoid overflow clipping) -->
    <Teleport to="body">
      <div
        v-if="groupSelectorKeyId !== null && dropdownPosition"
        ref="dropdownRef"
        class="keys-groups"
        style="pointer-events: auto !important;"
        :style="{
          top: dropdownPosition.top !== undefined ? dropdownPosition.top + 'px' : undefined,
          bottom: dropdownPosition.bottom !== undefined ? dropdownPosition.bottom + 'px' : undefined,
          left: dropdownPosition.left + 'px',
          width: openDropdownWidth + 'px'
        }"
      >
        <!-- Search box -->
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
              @click.stop
            />
          </div>
        </div>
        <!-- Group list -->
        <div class="keys-groups__list">
          <button
            v-for="option in filteredGroupOptions"
            :key="option.value ?? 'null'"
            @click="changeGroup(selectedKeyForGroup!, option.value)"
            :class="[
              'keys-groups__item',
              
              selectedKeyForGroup?.group_id === option.value ||
              (!selectedKeyForGroup?.group_id && option.value === null)
                ? 'keys-groups__item--on'
                : ''
            ]"
            :title="option.description || undefined"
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
              :selected="
                selectedKeyForGroup?.group_id === option.value ||
                (!selectedKeyForGroup?.group_id && option.value === null)
              "
            />
          </button>
          <!-- Empty state when search has no results -->
          <div v-if="filteredGroupOptions.length === 0" class="keys-hint keys-groups__empty">
            {{ t('keys.noGroupFound') }}
          </div>
        </div>
      </div>
    </Teleport>
  </UserShell>
</template>


<script setup lang="ts">
	import { ref, reactive, computed, watch, onMounted, onUnmounted, type ComponentPublicInstance } from 'vue'
	import { useI18n } from 'vue-i18n'
	import { useAppStore } from '@/stores/app'
	import { useOnboardingStore } from '@/stores/onboarding'
	import { useClipboard } from '@/composables/useClipboard'
import { getPersistedPageSize } from '@/composables/usePersistedPageSize'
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
import type { UserAvailableChannel } from '@/api/channels'
import UserShell from '@/theme/components/shell/UserShell.vue'
import BulkEditKeysModal from '@/theme/components/keys/BulkEditKeysModal.vue'
import UseKeyModal from '@/theme/components/keys/UseKeyModal.vue'
import { buildCcSwitchImportDeeplink, CC_SWITCH_USAGE_SCRIPT, type CcSwitchClientType } from '@/utils/ccswitchImport'
import magpieIcon from '@/assets/icons/tools/magpie.png'
import workbuddyIcon from '@/assets/icons/tools/workbuddy.svg'
import deepseekHarnessIcon from '@/assets/icons/tools/deepseek-harness.svg'
import zcodeIcon from '@/assets/icons/tools/zcode.png'
import {
  canUseLocalAgentImport,
  fetchAvailableModels,
  fetchAgentImportTargets,
  importAgentConfig,
  resolveAgentImportModel,
  type AgentImportTarget,
  type AgentImportTargets,
} from '@/utils/agentImport'
	import BaseDialog from '@/theme/components/common/BaseDialog.vue'
	import ContextMenu from '@/theme/components/user/common/ContextMenu.vue'
	import ConfirmDialog from '@/theme/components/common/ConfirmDialog.vue'
	import Select from '@/theme/components/common/Select.vue'
	import SearchInput from '@/theme/components/common/SearchInput.vue'
	import Icon from '@/theme/components/icons/Icon.vue'
	import EndpointPopover from '@/theme/components/keys/EndpointPopover.vue'
	import QqGroupCard from '@/theme/components/user/common/QqGroupCard.vue'
	import GroupBadge from '@/theme/components/common/GroupBadge.vue'
	import GroupOptionItem from '@/theme/components/common/GroupOptionItem.vue'
	import type { ApiKey, Group, PublicSettings, SubscriptionType, GroupPlatform, UpdateApiKeyRequest } from '@/types'
import type { Column } from '@/theme/components/common/types'
import type { BatchApiKeyUsageStats } from '@/api/usage'
import { formatDateTime } from '@/utils/format'
import { maskApiKey } from '@/utils/maskApiKey'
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

const allColumns = computed<Column[]>(() => [
  { key: 'name', label: t('common.name'), sortable: true },
  { key: 'id', label: t('keys.id'), sortable: true },
  { key: 'key', label: t('keys.apiKey'), sortable: false },
  { key: 'group', label: t('keys.group'), sortable: true },
  { key: 'current_concurrency', label: t('keys.currentConcurrency'), sortable: true },
  { key: 'usage', label: t('keys.usage'), sortable: false },
  { key: 'rate_limit', label: t('keys.rateLimitColumn'), sortable: false },
  { key: 'expires_at', label: t('keys.expiresAt'), sortable: true },
  { key: 'status', label: t('common.status'), sortable: true },
  { key: 'last_used_at', label: t('keys.lastUsedAt'), sortable: true },
  { key: 'last_used_ip', label: t('keys.lastUsedIP'), sortable: false },
  { key: 'created_at', label: t('keys.created'), sortable: true },
  { key: 'actions', label: t('common.actions'), sortable: false }
])

const ALWAYS_VISIBLE_COLUMNS = new Set(['name', 'actions'])
/** 默认全部勾选：卡片上所有字段一开始都应可见 */
const DEFAULT_HIDDEN_COLUMNS: string[] = []
const HIDDEN_COLUMNS_KEY = 'api-key-hidden-columns'
const COLUMN_SETTINGS_VERSION_KEY = 'api-key-column-settings-version'
/** v4：把此前版本默认隐藏的 id / rate_limit / last_used_at / last_used_ip 恢复为可见 */
const COLUMN_SETTINGS_VERSION = 4
const VERSION_NEW_HIDDEN_COLUMNS: Record<number, string[]> = {
  2: ['last_used_ip'],
  3: ['id'],
  4: [],
}

const toggleableColumns = computed(() =>
  allColumns.value.filter((col) => !ALWAYS_VISIBLE_COLUMNS.has(col.key))
)

const hiddenColumns = reactive<Set<string>>(new Set())

const saveColumnsToStorage = () => {
  try {
    localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify([...hiddenColumns]))
    localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
  } catch (error) {
    console.error('Failed to save API key table columns:', error)
  }
}

const loadSavedColumns = () => {
  hiddenColumns.clear()
  try {
    const saved = localStorage.getItem(HIDDEN_COLUMNS_KEY)
    const storedVersionRaw = Number(localStorage.getItem(COLUMN_SETTINGS_VERSION_KEY) ?? '1')
    if (saved) {
      const parsed = JSON.parse(saved) as string[]
      const validColumnKeys = new Set(allColumns.value.map((col) => col.key))
      // v4：默认全选，老用户的隐藏偏好一次性清空，避免"默认隐藏"遗留
      if (storedVersionRaw < 4) {
        hiddenColumns.clear()
        saveColumnsToStorage()
        return
      }
      parsed
        .filter((key) =>
          typeof key === 'string' &&
          validColumnKeys.has(key) &&
          !ALWAYS_VISIBLE_COLUMNS.has(key)
        )
        .forEach((key) => hiddenColumns.add(key))
      const storedVersion = Number(localStorage.getItem(COLUMN_SETTINGS_VERSION_KEY) ?? '1')
      if (storedVersion < COLUMN_SETTINGS_VERSION) {
        for (let v = storedVersion + 1; v <= COLUMN_SETTINGS_VERSION; v++) {
          for (const key of VERSION_NEW_HIDDEN_COLUMNS[v] ?? []) {
            if (validColumnKeys.has(key) && !ALWAYS_VISIBLE_COLUMNS.has(key)) {
              hiddenColumns.add(key)
            }
          }
        }
        saveColumnsToStorage()
      } else {
        localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
      }
    } else {
      DEFAULT_HIDDEN_COLUMNS.forEach((key) => hiddenColumns.add(key))
      localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
    }
  } catch (error) {
    console.error('Failed to load API key table columns:', error)
    DEFAULT_HIDDEN_COLUMNS.forEach((key) => hiddenColumns.add(key))
  }
}

const toggleColumn = (key: string) => {
  if (ALWAYS_VISIBLE_COLUMNS.has(key)) return
  if (hiddenColumns.has(key)) {
    hiddenColumns.delete(key)
  } else {
    hiddenColumns.add(key)
  }
  saveColumnsToStorage()
}

const isColumnVisible = (key: string) => !hiddenColumns.has(key)

const visibleFieldCount = computed(() => toggleableColumns.value.filter(col => isColumnVisible(col.key)).length)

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
    await loadApiKeys()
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
    await loadApiKeys()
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
  loadApiKeys()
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
const openDropdownWidth = ref(0)
let dropdownEstWidth = 0
const publicSettings = ref<PublicSettings | null>(null)
const endpointBaseUrl = computed(() => publicSettings.value?.api_base_url?.trim() || window.location.origin)
const usageKey = ref<ApiKey | null>(null)
const ccsKey = ref<ApiKey | null>(null)
const localAgentImportAvailable = canUseLocalAgentImport()
const agentKey = ref<ApiKey | null>(null)
const agentModels = ref<string[]>([])
const agentSelectedModels = ref<string[]>([])
const agentModelsLoading = ref(false)
const agentModelsError = ref('')
const agentImporting = ref<AgentImportTarget | null>(null)
const agentImportTargets = ref<AgentImportTargets | null>(null)

const allAgentModelsSelected = computed(
  () => agentModels.value.length > 0 && agentSelectedModels.value.length === agentModels.value.length,
)

const agentImportCodexUnavailable = computed(() => {
  const group = agentKey.value?.group
  if (!group) return false
  if (group.claude_code_only) return true
  return /codex\s*(不可用|unavailable)/i.test(group.name || '')
})

const agentImportOptions = computed(() => {
  const options = [
    {
      id: 'magpie' as const,
      label: t('keys.agentImport.magpie'),
      description: t('keys.agentImport.magpieDesc'),
      logo: magpieIcon,
      recommended: true,
    },
    {
      id: 'workbuddy' as const,
      label: t('keys.agentImport.workbuddy'),
      description: t('keys.agentImport.workbuddyDesc'),
      logo: workbuddyIcon,
      recommended: false,
    },
    {
      id: 'dsh' as const,
      label: t('keys.agentImport.dsh'),
      description: t('keys.agentImport.dshDesc'),
      logo: deepseekHarnessIcon,
      recommended: false,
    },
    {
      id: 'zcode' as const,
      label: t('keys.agentImport.zcode'),
      description: t('keys.agentImport.zcodeDesc'),
      logo: zcodeIcon,
      recommended: false,
    },
  ]
  return agentImportCodexUnavailable.value
    ? options.filter((option) => option.id === 'magpie')
    : options
})

function openAgentImport(row: ApiKey) {
  agentKey.value = row
  const fallbackModel = resolveAgentImportModel(row.group?.platform, row.group?.default_mapped_model)
  agentModels.value = []
  agentSelectedModels.value = []
  agentModelsLoading.value = true
  agentModelsError.value = ''
  agentImportTargets.value = null
  void fetchAgentImportTargets().then((targets) => {
    if (agentKey.value === row) agentImportTargets.value = targets
  })
  void fetchAvailableModels(row.key)
    .then((models) => {
      if (agentKey.value !== row) return
      const nextModels = models.length > 0 ? models : [fallbackModel]
      agentModels.value = nextModels
      agentSelectedModels.value = [...nextModels]
    })
    .catch((error) => {
      if (agentKey.value !== row) return
      agentModels.value = [fallbackModel]
      agentSelectedModels.value = [fallbackModel]
      agentModelsError.value = error instanceof Error ? error.message : String(error)
    })
    .finally(() => {
      if (agentKey.value === row) agentModelsLoading.value = false
    })
}

function toggleAllAgentModels() {
  agentSelectedModels.value = allAgentModelsSelected.value ? [] : [...agentModels.value]
}

function closeAgentImport() {
  if (agentImporting.value) return
  agentKey.value = null
}

async function importToAgent(target: AgentImportTarget) {
  const row = agentKey.value
  if (!row || agentImporting.value) return
  const selected = new Set(agentSelectedModels.value)
  const models = agentModels.value.filter((model) => selected.has(model))
  if (models.length === 0) {
    appStore.showError(t('keys.agentImport.selectAtLeastOne'))
    return
  }
  const label = agentImportOptions.value.find((option) => option.id === target)?.label || target
  agentImporting.value = target
  try {
    const result = await importAgentConfig({
      target,
      apiKey: row.key,
      baseUrl: publicSettings.value?.api_base_url || endpointBaseUrl.value,
      models,
      platform: row.group?.platform || null,
      siteName: publicSettings.value?.site_name?.trim() || '北辰 API',
      keyId: row.id,
      keyName: row.name,
      codexUnavailable: agentImportCodexUnavailable.value,
    })
    const successMessage = locale.value === 'zh' && result.message
      ? result.message
      : t('keys.agentImport.successWithCount', { agent: label, count: models.length })
    appStore.showSuccess(successMessage)
    agentKey.value = null
  } catch (error) {
    appStore.showError(
      t('keys.agentImport.failed', {
        agent: label,
        message: error instanceof Error ? error.message : String(error),
      }),
    )
  } finally {
    agentImporting.value = null
  }
}

function importToCcs(row: ApiKey, clientType?: CcSwitchClientType) {
  const platform = row.group?.platform
  if (platform === 'antigravity' && !clientType) {
    ccsKey.value = row
    return
  }
  ccsKey.value = null
  try {
    const url = buildCcSwitchImportDeeplink({
      platform,
      clientType: clientType ?? (platform === 'gemini' ? 'gemini' : 'claude'),
      apiKey: row.key,
      baseUrl: publicSettings.value?.api_base_url || window.location.origin,
      providerName: publicSettings.value?.site_name?.trim() || 'sub2api',
      usageScript: CC_SWITCH_USAGE_SCRIPT,
    })
    window.open(url, '_self')
    setTimeout(() => {
      if (document.hasFocus()) appStore.showError(t('keys.ccSwitchNotInstalled'))
    }, 100)
  } catch {
    appStore.showError(t('keys.ccSwitchNotInstalled'))
  }
}
const dropdownRef = ref<HTMLElement | null>(null)
const columnDropdownRef = ref<HTMLElement | null>(null)
const dropdownPosition = ref<{ top?: number; bottom?: number; left: number } | null>(null)
const groupButtonRefs = ref<Map<number, HTMLElement>>(new Map())
let abortController: AbortController | null = null

// Get the currently selected key for group change
const selectedKeyForGroup = computed(() => {
  if (groupSelectorKeyId.value === null) return null
  return apiKeys.value.find((k) => k.id === groupSelectorKeyId.value) || null
})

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

const loadApiKeys = async () => {
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  const { signal } = controller
  loading.value = true
  usageLoading.value = false
  reachedEnd.value = false
  try {
    const response = await keysAPI.list(pagination.value.page, pagination.value.page_size, buildListFilters(), {
      signal
    })
    if (signal.aborted) return
    apiKeys.value = response.items
    handleSelectionChange(selectedIds.value)
    pagination.value.total = response.total
    pagination.value.pages = response.pages

    // 用量统计要聚合 30 天的 usage_logs，可能比列表慢很多：不阻塞表格渲染，单独加载
    usageLoading.value = response.items.length > 0
    if (response.items.length > 0) {
      void loadUsageStats(response.items.map((k) => k.id), signal)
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
    publicSettings.value = await authAPI.getPublicSettings()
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
  const nextPage = pagination.value.page + 1
  try {
    const response = await keysAPI.list(
      nextPage,
      pagination.value.page_size,
      buildListFilters(),
    )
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
    loadApiKeys()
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

const openGroupSelector = (key: ApiKey) => {
  if (groupSelectorKeyId.value === key.id) {
    groupSelectorKeyId.value = null
    dropdownPosition.value = null
  } else {
    const buttonEl = groupButtonRefs.value.get(key.id)
    if (buttonEl) {
      const rect = buttonEl.getBoundingClientRect()
      const dropdownEstHeight = 400 // estimated max dropdown height
      // 与 Select 组件同一约定：浮层宽度跟随触发按钮，窄屏再夹到视口内
      const dropdownWidth = Math.min(Math.max(Math.round(rect.width), 260), window.innerWidth - 16)
      dropdownEstWidth = dropdownWidth
      openDropdownWidth.value = dropdownWidth
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      // 夹取 left，避免窄屏下浮层超出视口右缘
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - dropdownEstWidth - 8))

      if (spaceBelow < dropdownEstHeight && spaceAbove > spaceBelow) {
        // Not enough space below, pop upward
        dropdownPosition.value = {
          bottom: window.innerHeight - rect.top + 4,
          left
        }
      } else {
        // Default: pop downward
        dropdownPosition.value = {
          top: rect.bottom + 4,
          left
        }
      }
    }
    groupSelectorKeyId.value = key.id
    groupSearchQuery.value = ''
  }
}

const changeGroup = async (key: ApiKey, newGroupId: number | null) => {
  groupSelectorKeyId.value = null
  dropdownPosition.value = null
  if (key.group_id === newGroupId) return

  setKeyPending(key.id, 'group')
  try {
    await keysAPI.update(key.id, { group_id: newGroupId })
    appStore.showSuccess(t('keys.groupChangedSuccess'))
    loadApiKeys()
  } catch (error) {
    appStore.showError(t('keys.failedToChangeGroup'))
  } finally {
    setKeyPending(key.id, null)
  }
}

const closeGroupSelector = (event: MouseEvent) => {
  const target = event.target as HTMLElement
  // 触发按钮也必须算「里面」：否则点击按钮冒泡到 document 时会被当成点在外面，
  // 浮层刚打开就被自己关掉（卡片上改分组点不动就是这个原因）。
  const clickedTrigger = Array.from(groupButtonRefs.value.values()).some((el) => el.contains(target))
  if (!clickedTrigger && !target.closest('.group\\/dropdown') && !dropdownRef.value?.contains(target)) {
    groupSelectorKeyId.value = null
    dropdownPosition.value = null
  }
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
    loadApiKeys()
  } catch (error: any) {
    const errorMsg = error.response?.data?.detail || t('keys.failedToSave')
    appStore.showError(errorMsg)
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
    loadApiKeys()
  } catch (error: any) {
    // 优先使用后端返回的错误消息，提供更具体的错误信息给用户
    const errorMsg = error?.message || t('keys.failedToDelete')
    appStore.showError(errorMsg)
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
  } catch (error: any) {
    const errorMsg = error.response?.data?.detail || t('keys.failedToResetQuota')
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
    await loadApiKeys()
    // Update the editing key with fresh data
    const refreshedKey = apiKeys.value.find(k => k.id === selectedKey.value!.id)
    if (refreshedKey) {
      selectedKey.value = refreshedKey
    }
  } catch (error: any) {
    const errorMsg = error.response?.data?.detail || t('keys.failedToResetRateLimit')
    appStore.showError(errorMsg)
  }
}


function formatResetTime(resetAt: string | null): string {
  if (!resetAt) return ''
  const diff = new Date(resetAt).getTime() - now.value.getTime()
  if (diff <= 0) return t('keys.resetNow')
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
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
  document.addEventListener('click', closeGroupSelector)
  resetTimer = setInterval(() => { now.value = new Date() }, 60000)
  window.addEventListener('scroll', onListScroll, { passive: true })
  window.addEventListener('resize', onListScroll, { passive: true })
  // 首屏内容不足一屏时直接补齐
  requestAnimationFrame(() => maybeLoadMore())
})

onUnmounted(() => {
  document.removeEventListener('click', closeGroupSelector)
  window.removeEventListener('scroll', onListScroll)
  window.removeEventListener('resize', onListScroll)
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (resetTimer) clearInterval(resetTimer)
})
</script>
<style scoped>
.keys { padding-top: clamp(16px, 2vw, 24px); }
/* 页内节奏：标题行 → 工具条 → 卡片网格，前两段收紧，网格前保留呼吸感 */
.keys__inner { display: flex; flex-direction: column; gap: clamp(10px, 1.2vw, 14px); min-width: 0; container: key-list / inline-size; }
.keys__info { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 8px; }
.keys__info > .keys__qq { justify-self: end; padding: 6px 8px 6px 12px; border-radius: var(--st-r-sm); }
.keys__qq :deep(.st-icon-btn) { width: 28px; height: 28px; }
.keys__grid { margin-top: 6px; }

.keys__head { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.keys__head-copy { display: flex; flex-direction: column; gap: 10px; max-width: 64ch; min-width: 0; }
.keys__title { margin-top: 2px; overflow-wrap: anywhere; }
.keys__lede { font-size: clamp(0.95rem, 1.2vw, 1.05rem); }

.keys__toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 16px; z-index: 2; }
.keys__search { flex: 1 1 10rem; max-width: 280px; min-width: 0; }
.keys__filter { width: 150px; max-width: 100%; }
.keys__sortseg { flex-wrap: wrap; }
.keys__toolbar-end { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-left: auto; }
.keys__cols { position: relative; }
.keys__cols-menu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 60;
  min-width: 210px; max-width: calc(100vw - 24px);
  /* 字段多时在手机上一屏放不下：给上限并在菜单内滚动 */
  max-height: min(60vh, 420px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px;
  border-radius: var(--st-r-md); border: 1px solid var(--st-line);
  background: var(--st-bg); box-shadow: var(--st-shadow-2);
}
.keys__cols-title { margin: 0 0 4px; padding: 4px 8px 8px; font-size: 0.72rem; letter-spacing: 0.06em; color: var(--st-ink-3); border-bottom: 1px solid var(--st-line); }
.keys__cols-item {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  width: 100%; padding: 8px; border: 0; border-radius: 9px; background: none;
  font-family: inherit; font-size: 0.84rem; color: var(--st-ink-2); text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.keys__cols-item:hover { background: var(--st-brand-soft); color: var(--st-ink); }
.keys__cols-check { color: var(--st-brand-text); }
.keys__spin { animation: keys-spin 900ms linear infinite; }
/* 按钮内的加载圈：与文字同色，尺寸跟图标一致 */
.keys__btn-spin {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.6px solid color-mix(in srgb, currentColor 25%, transparent);
  border-top-color: currentColor;
  animation: keys-spin 900ms linear infinite;
}
.keys__action:disabled,
.keys__group-btn:disabled {
  cursor: default;
  opacity: 0.7;
}
.keys__action:disabled:hover {
  background: transparent;
  color: inherit;
  transform: none;
}

@keyframes keys-spin { to { transform: rotate(360deg); } }

.keys__bulk {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 10px 14px; border-radius: var(--st-r-md);
  border: 1px solid var(--st-brand-line); background: var(--st-brand-soft);
}
.keys__bulk-count { font-size: 0.84rem; font-weight: 550; color: var(--st-ink); }

.keys__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  min-width: 0;
}
.keys__card { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.keys__card-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.keys__select { display: inline-flex; align-items: center; flex: none; }

.keys__name { font-size: 1rem; font-weight: 600; letter-spacing: -0.01em; color: var(--st-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.keys__shield { flex: none; color: var(--st-brand-text); }
.keys__id { font-size: 0.72rem; color: var(--st-ink-3); }
.keys__status { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; flex: none; font-size: 0.74rem; font-weight: 550; color: var(--st-ink-2); }
.keys__status-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--st-ink-3); }
.keys__status--active { color: var(--st-brand-text); }
.keys__status--active .keys__status-dot { background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.keys__status--quota_exhausted { color: var(--st-warn); }
.keys__status--quota_exhausted .keys__status-dot { background: var(--st-warn); }
.keys__status--expired, .keys__status--inactive { color: var(--st-danger); }
.keys__status--expired .keys__status-dot, .keys__status--inactive .keys__status-dot { background: var(--st-danger); }

.keys__key {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  width: 100%; min-width: 0; padding: 8px 10px; border-radius: var(--st-r-md);
  border: 1px solid var(--st-line); background: var(--st-bg-sink); cursor: pointer;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.keys__key:hover { border-color: var(--st-brand-line); background: color-mix(in srgb, var(--st-brand) 6%, var(--st-bg-sink)); }
.keys__key-code { min-width: 0; background: transparent; border: 0; padding: 0; font-size: 0.78rem; color: var(--st-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.keys__copy { display: inline-flex; align-items: center; gap: 5px; flex: none; font-size: 0.72rem; color: var(--st-ink-3); }
.keys__copy--done { color: var(--st-brand-text); }
.keys__copy-label { white-space: nowrap; }

/* 事实区：与上方统计框共用同一条左侧基线（统计框内边距 12px），避免两套坐标系错位 */
.keys__metrics {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(7rem, 30%)), 1fr));
  gap: 0 12px;
  margin: 0;
  border-top: 1px solid color-mix(in srgb, var(--st-line) 60%, transparent);
}
.keys__metric {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 11px 0;
}
/* 今日消耗和限额突出显示金额 */
.keys__metric--wide dd { font-size: 1rem; }
.keys__metric dt { font-size: 0.7rem; color: var(--st-ink-3); line-height: 1.4; }
.keys__metric dd {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--st-ink);
  display: block;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
.keys__metric dd i { font-style: normal; font-weight: 400; font-size: 0.72rem; color: var(--st-ink-3); margin-left: 2px; }
.keys__fact-sub { font-size: 0.72rem; color: var(--st-ink-3); }
.keys__fact-muted { color: var(--st-ink) !important; font-size: 0.92rem !important; font-weight: 600; }
.keys__fact-danger { color: var(--st-danger) !important; }
.keys__fact-warn { color: var(--st-warn) !important; }
.keys__pending { display: inline-block; width: 56px; height: 11px; }

.keys__quota, .keys__ratelimit { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid var(--st-line); }
.keys__quota-line { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 0.76rem; color: var(--st-ink-2); }
.keys__rl-reset { font-size: 0.66rem; color: var(--st-ink-3); }
/* 速率限制三格并排 */
.keys__rl-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 6px; }
.keys__rl-cell {
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
  padding: 7px 9px; border-radius: 9px;
  background: var(--st-bg-soft); border: 1px solid var(--st-line);
}
.keys__rl-w { font-size: 0.66rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-ink-3); }
.keys__rl-amt {
  font-size: 0.78rem; font-weight: 600; color: var(--st-ink);
  overflow-wrap: anywhere;
}
.keys__rl-amt i { display: inline-block; max-width: 100%; font-style: normal; font-weight: 400; color: var(--st-ink-3); }
.keys__rl-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.keys__rl-title { font-size: 0.72rem; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-ink-3); }
.keys__rl-state { padding: 1px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; border: 1px solid transparent; }
.keys__rl-state--on { color: var(--st-brand-text); background: var(--st-brand-soft); border-color: var(--st-brand-line); }
.keys__rl-state--off { color: var(--st-ink-3); background: var(--st-bg-sink); border-color: var(--st-line); }
.keys__rl-empty { font-size: 0.72rem; line-height: 1.6; color: var(--st-ink-3); }
.keys__ratelimit--off .keys__rl-head { flex-direction: column; align-items: flex-start; gap: 4px; }
.keys__rl-side { display: inline-flex; align-items: center; gap: 8px; }
.keys__rl-head .keys__textbtn { margin-top: 0; padding: 0 6px; }
.keys__bar { height: 4px; border-radius: 999px; background: var(--st-bg-sink); overflow: hidden; }
.keys__bar-fill { display: block; height: 100%; border-radius: 999px; background: var(--st-chart-1); transition: width var(--st-t) var(--st-ease); }
.keys__bar-fill--ok { background: var(--st-chart-1); }
.keys__bar-fill--warn { background: var(--st-warn); }
.keys__bar-fill--off { background: var(--st-danger); }
.keys__textbtn { align-self: flex-start; margin-top: 2px; padding: 2px 6px; border: 0; border-radius: 8px; background: none; font-family: inherit; font-size: 0.72rem; color: var(--st-ink-3); cursor: pointer; }
.keys__textbtn:hover { background: var(--st-brand-soft); color: var(--st-brand-text); }

.keys__card-foot { display: flex; flex-direction: column; gap: 10px; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--st-line); }
.keys__group-btn {
  display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0;
  padding: 7px 10px;
  border: 1px solid var(--st-line); border-radius: 10px;
  background: var(--st-bg-soft); cursor: pointer; color: var(--st-ink-2);
  font-family: inherit; text-align: left;
  transition: border-color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.keys__group-btn:hover { border-color: var(--st-line-2); background: var(--st-bg); }
.keys__group-btn:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.keys__group-empty { flex: 1 1 auto; min-width: 0; font-size: 0.78rem; color: var(--st-ink-3); }
.keys__group-caret { margin-left: auto; color: var(--st-ink-3); flex: none; }
.keys__actions { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; flex: none; }
.keys__action {
  display: inline-grid; place-items: center; width: 32px; height: 32px;
  border: 0; border-radius: 10px; background: transparent; color: var(--st-ink-3); cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.keys__action:hover { background: var(--st-brand-soft); color: var(--st-ink); transform: translateY(-1px); }
.keys__action--danger:hover { background: var(--st-danger-soft); color: var(--st-danger); }

/* 加载骨架：外框复用 .keys__card（固定 430px），内部块高度按实测真实元素铺 */
.keys__card--sk { pointer-events: none; }
.keys__card--sk .keys__card-head { min-height: 26px; }
.keys__skel { display: block; border-radius: 6px; }
.keys__skel--check { width: 15px; height: 15px; border-radius: 4px; flex: none; }
.keys__skel--name { width: 132px; height: 14px; }
.keys__skel--status { width: 62px; height: 24px; margin-left: auto; flex: none; border-radius: 999px; }
.keys__skel--row { height: 42px; border-radius: 10px; }
.keys__skbody { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 14px; overflow: hidden; }
.keys__skstats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.keys__skel--stat { height: 66px; border-radius: 10px; }
.keys__skfacts { display: grid; grid-template-columns: 1fr; gap: 14px 24px; }
@media (min-width: 1100px) { .keys__skfacts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.keys__skel--fact { height: 34px; }
.keys__skel--group { height: 36px; border-radius: 10px; }
.keys__skactions { display: flex; gap: 2px; }
.keys__skel--action { width: 72px; height: 34px; border-radius: 10px; }

.keys__empty {
  display: flex; flex-direction: column; align-items: center; gap: 12px;
  padding: clamp(32px, 6vw, 64px) 20px; text-align: center;
  border-radius: var(--st-r-xl); border: 1px dashed var(--st-line-2);
  background: radial-gradient(ellipse 60% 70% at 50% 0%, color-mix(in srgb, var(--st-brand) 7%, transparent), transparent 72%);
}
.keys__empty-art { margin-bottom: 4px; max-width: 100%; height: auto; }
.keys__empty-title { margin-top: 4px; }
.keys__empty-body { font-size: 0.9rem; max-width: 44ch; }

/* 无限滚动的哨兵与状态提示 */
.keys__loadmore { display: flex; align-items: center; justify-content: center; min-height: 44px; padding-top: 6px; }
.keys__loadmore-text {
  display: inline-flex; align-items: center; gap: 8px;
  font-size: 0.78rem; color: var(--st-ink-3);
}
.keys__loadmore-spin {
  width: 13px; height: 13px; border-radius: 50%;
  border: 1.5px solid var(--st-line-2); border-top-color: var(--st-brand-text);
  animation: keys-loadmore-spin 900ms linear infinite;
}


/* hover 只提亮 1px 描边：卡片是个大容器，整面变亮 + 上浮在这么大的面积上很吵；
   改描边既能给到「鼠标在这张卡上」的反馈，又不动内容底色。 */
/* hover 只动描边/阴影，不动底色：否则会把「已停用」卡片的专用色阶冲掉，
   鼠标一进来就变回普通卡片色（白/黑），看起来像闪烁换色。 */
.keys__card.st-card--lift:hover {
  /* 必须显式声明 background：否则 .st-card--lift:hover 的 bg-soft 会盖上来，
     启用卡片一悬停就整片变浅/变深，看起来像闪色 */
  background: var(--st-bg);
  border-color: color-mix(in srgb, var(--st-line-2) 42%, var(--st-ink-2));
  box-shadow: var(--st-shadow-2);
  transform: none;
}
/* 停用卡片的 hover 只加深中性虚线边，底色保持不动 */
.keys__card--off.st-card--lift:hover {
  background: color-mix(in srgb, var(--st-bg-sink) 96%, var(--st-ink-3) 4%);
  border-color: color-mix(in srgb, var(--st-ink-3) 62%, var(--st-line));
  box-shadow: var(--st-shadow-1);
}
.keys__extras { display: grid; align-items: start; gap: 8px 12px; }
.keys__extras:has(> .keys__metric + .keys__ratelimit--off) { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); }
.keys__extras .keys__metric, .keys__extras .keys__ratelimit { margin: 0; padding: 0; }
.keys__extras .keys__ratelimit { min-width: 0; }


.keys__head-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
/* 全选：方框 + 文案，不再是「药丸里塞复选框」 */
.keys__selectall {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 0; border: 0; background: none;
  font-size: 0.8rem; color: var(--st-ink-2); cursor: pointer;
  user-select: none;
}
.keys__selectall:hover { color: var(--st-ink); }
/* 复选框统一外观：表头全选与卡片内选择框同一套方框样式（尺寸按各自上下文） */
.keys__selectall input,
.keys__select input {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  flex: none;
  margin: 0;
  border: 1.5px solid var(--st-line-2);
  border-radius: 5px;
  background: var(--st-bg);
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.keys__selectall input { width: 16px; height: 16px; }
.keys__select input { width: 15px; height: 15px; }
.keys__selectall input:hover,
.keys__select input:hover { border-color: var(--st-ink-3); }
.keys__selectall input:checked,
.keys__selectall input:indeterminate,
.keys__select input:checked {
  background: var(--st-brand);
  border-color: var(--st-brand);
}
.keys__selectall input:checked::after,
.keys__select input:checked::after {
  content: "";
  position: absolute; inset: 0;
  background: var(--st-brand-ink);
  clip-path: polygon(21% 51%, 41% 70%, 79% 27%, 88% 37%, 43% 82%, 13% 59%);
}
.keys__selectall input:indeterminate::after {
  content: "";
  position: absolute; left: 3px; right: 3px; top: 50%;
  height: 2px; margin-top: -1px; border-radius: 1px;
  background: var(--st-brand-ink);
}
.keys__count { font-size: 0.78rem; color: var(--st-ink-3); }

.keys__grid { align-items: stretch; }
/* 选中：只加深描边与底色，不额外插入任何元素 */
.keys__card:has(.keys__select input:checked) {
  border-color: var(--st-brand-line);
  box-shadow: var(--st-shadow-2), inset 0 0 0 1px var(--st-brand-line);
}

/* SK 行 */
.keys__sk {
  display: flex; align-items: center; gap: 8px; min-width: 0;
  padding: 7px 8px 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--st-line);
  background: var(--st-bg-sink);
}
.keys__sk-tag {
  flex: none;
  padding: 1px 7px; border-radius: 5px;
  /* 中文「密钥」和英文 key 混排：字号取中间值，字距不拉太开 */
  font-size: 0.68rem; font-weight: 700; letter-spacing: 0.02em;
  color: var(--st-brand-text); background: var(--st-brand-soft);
  border: 1px solid var(--st-brand-line);
}
.keys__sk-code {
  flex: 1 1 auto; min-width: 0;
  font-family: var(--st-font-mono); font-size: 0.78rem; color: var(--st-ink);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.keys__sk-copy {
  flex: none; display: grid; place-items: center;
  width: 26px; height: 26px; border-radius: 7px;
  border: 0; background: transparent; color: var(--st-ink-3); cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.keys__sk-copy:hover { background: var(--st-brand-soft); color: var(--st-brand-text); }
.keys__sk-copy--done { color: var(--st-brand-text); }

/* 速率限制块：与上方指标网格留出呼吸，避免贴在一起 */
.keys__ratelimit { margin-top: 14px; }
.keys__expand-btn {
  flex: none; display: grid; place-items: center;
  width: 26px; height: 26px; margin-left: auto;
  border: 1px solid var(--st-line); border-radius: 8px;
  background: var(--st-bg-soft); color: var(--st-ink-3); cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.keys__expand-btn:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.keys__expand-btn svg { transition: transform var(--st-t) var(--st-ease); }
.keys__expand-btn--open svg { transform: rotate(180deg); }

/* ID：改成小号等宽徽章，不再和标题挤在一起 */
.keys__id {
  flex: none;
  padding: 1px 6px; border-radius: 5px;
  font-family: var(--st-font-mono); font-size: 0.68rem;
  color: var(--st-ink-3); background: var(--st-bg-sink);
  border: 1px solid var(--st-line);
}

@keyframes keys-loadmore-spin { to { transform: rotate(360deg); } }

/* 弹窗内表单 */
.keys-stack { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.keys-stack--tight { gap: 9px; }
.keys-stack--loose { gap: 20px; }
.keys-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.keys-switch {
  position: relative; display: inline-flex; align-items: center; flex: none;
  width: 40px; height: 23px; padding: 2px; border-radius: 999px;
  border: 1px solid var(--st-line-2); background: var(--st-bg-sink); cursor: pointer;
  transition: background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease);
}
.keys-switch--on { background: var(--st-brand); border-color: var(--st-brand-text); }
.keys-switch__knob { display: block; width: 17px; height: 17px; border-radius: 50%; background: var(--st-bg); border: 1px solid var(--st-line-2); transition: transform var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease); }
.keys-switch--on .keys-switch__knob { transform: translateX(17px); background: var(--st-brand-ink); border-color: transparent; }
.keys-switch:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.keys-providers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.keys-provider {
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 10px 6px; border-radius: var(--st-r-md); text-align: center; cursor: pointer;
  border: 1px solid var(--st-line); background: var(--st-bg); min-width: 0;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.keys-provider:hover { border-color: var(--st-line-2); }
.keys-provider--on { border-color: var(--st-brand-text); background: var(--st-brand-soft); }
.keys-provider--off { opacity: 0.72; cursor: not-allowed; border-style: dashed; }
.keys-provider--off .keys-provider__label { color: var(--st-ink-3); }
.keys-provider__empty { font-size: 0.68rem; font-weight: 450; color: var(--st-ink-3); }
.keys-provider__input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.keys-provider__icons { display: flex; align-items: center; justify-content: center; gap: 6px; }
.keys-provider__ico { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 9px; }
.keys-provider__label { font-size: 0.8rem; font-weight: 550; color: var(--st-ink); overflow-wrap: anywhere; }
.keys-usage__row { display: flex; align-items: baseline; gap: 6px; min-width: 0; flex-wrap: wrap; }
.keys__usage-box { display: flex; align-items: baseline; gap: 6px; min-width: 0; padding: 8px 12px; border-radius: var(--st-r-md); background: var(--st-bg-soft); border: 1px solid var(--st-line); font-size: 0.84rem; color: var(--st-ink); }
.keys-usage__now { color: var(--st-ink); }
.keys-usage__now--warn { color: var(--st-warn); }
.keys-usage__now--danger { color: var(--st-danger); }
.keys-usage__sep { color: var(--st-ink-3); }
.keys-usage__max { color: var(--st-ink-3); }
.keys-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.keys-chip {
  height: 32px; padding-inline: 13px; border-radius: 999px;
  border: 1px solid var(--st-line); background: var(--st-bg);
  font-family: inherit; font-size: 0.8rem; color: var(--st-ink-2); cursor: pointer;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease), color var(--st-t) var(--st-ease);
}
.keys-chip:hover { border-color: var(--st-line-2); color: var(--st-ink); }
.keys-chip--on { background: var(--st-brand-soft); border-color: var(--st-brand-line); color: var(--st-brand-text); }
.keys-prefixwrap { position: relative; min-width: 0; }
.keys-prefix { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--st-ink-3); pointer-events: none; }
.keys__pl { padding-left: 30px; }
.keys__mono { font-family: var(--st-font-mono); }
.keys__hint { margin-top: 6px; font-size: 0.74rem; line-height: 1.6; color: var(--st-ink-3); }
.keys-hint { margin-top: 6px; font-size: 0.74rem; line-height: 1.6; color: var(--st-ink-3); }
.keys-hint--danger { color: var(--st-danger); }
.keys__label-inline { margin-bottom: 0; }
.keys-note { display: flex; flex-wrap: wrap; gap: 4px; font-size: 0.8rem; }
.keys-note__label { color: var(--st-ink-3); }
.keys-note__value { color: var(--st-ink); font-weight: 500; }
.keys-form-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; }
.keys-pager-note { color: var(--st-ink-3); }

/* 分组浮层 */
.keys-groups {
  position: fixed; z-index: 100000020;
  /* 宽度由触发按钮决定（见 openGroupSelector），这里只兜底夹到视口内 */
  max-width: calc(100vw - 16px);
  overflow: hidden; border-radius: var(--st-r-md);
  border: 1px solid var(--st-line); background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}
.keys-groups__head { border-bottom: 1px solid var(--st-line); padding: 8px; }
.keys-groups__searchwrap { position: relative; }
.keys-groups__searchicon { position: absolute; left: 10px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); color: var(--st-ink-3); }
.keys-groups__search { padding-left: 32px; font-size: 0.84rem; }
.keys-groups__list { max-height: 300px; overflow-y: auto; padding: 6px; }
.keys-groups__item {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
  width: 100%; min-width: 0; padding: 9px 10px; border: 0; border-radius: 9px; background: none;
  font-family: inherit; font-size: 0.84rem; color: var(--st-ink-2); text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease);
}
/* 组名允许换行：超长分组名不再溢出压到右侧倍率徽章 */
.keys-groups__item :deep(.groupOptionItemBadge) { max-width: 100%; min-width: 0; }
.keys-groups__item :deep(.truncate) {
  white-space: normal;
  overflow-wrap: anywhere;
  text-overflow: clip;
}
.keys-groups__item + .keys-groups__item { border-top: 1px solid var(--st-line); }
.keys-groups__item:hover { background: var(--st-bg-soft); }
.keys-groups__item--on { background: var(--st-brand-soft); color: var(--st-ink); }
.keys-groups__empty { padding: 16px 8px; text-align: center; }

/* 创建/编辑弹窗里的分组下拉（Select 的 option 插槽）：
   下拉项是 flex + justify-between，插槽内容必须能收缩，否则长组名会撑破左列、
   压在右侧倍率胶囊上。这里给插槽包一层可收缩容器，并让徽章内部省略号生效。 */
.keys-group-opt {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
}
.keys-group-opt :deep(.groupOptionItemBadge) {
  max-width: 100%;
  min-width: 0;
}
/* 组名允许换行（下拉是选择场景，宁可多一行也要看全名字），
   换行后徽章仍在左列内，不会压到右侧倍率胶囊 */
.keys-group-opt :deep(.groupOptionItemBadge > span) {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
  text-overflow: clip;
  line-height: 1.45;
}

@media (min-width: 480px) {
  .keys-providers { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (min-width: 720px) {
  .keys__head { flex-direction: row; align-items: flex-end; justify-content: space-between; }
}
@container key-list (min-width: 640px) {
  .keys__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container key-list (min-width: 992px) {
  .keys__grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 1100px) {
  .keys__facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 32px; }
  .keys__card { min-height: 0; }
}

/* ---- 第二轮：卡片层级 / 触控目标 ---- */
.keys__grid { gap: 16px; }
.keys__card { gap: 12px; border-color: var(--st-line-2); box-shadow: var(--st-shadow-2); }
.keys__name { font-size: 1.06rem; letter-spacing: -0.02em; }
.keys__status {
  height: 24px; padding-inline: 9px; border-radius: 999px;
  border: 1px solid var(--st-line); background: var(--st-bg-soft);
  font-size: 0.72rem; font-weight: 550;
}
.keys__status--active { color: var(--st-brand-text); border-color: var(--st-brand-line); background: var(--st-brand-soft); }
.keys__status--active .keys__status-dot { box-shadow: none; }
.keys__status--quota_exhausted { color: var(--st-warn); border-color: transparent; background: var(--st-warn-soft); }
.keys__status--expired, .keys__status--inactive { color: var(--st-danger); border-color: transparent; background: var(--st-danger-soft); }
.keys__key { padding: 10px 12px; border-color: var(--st-line-2); }
.keys__key-code { font-size: 0.8rem; }
.keys__facts { gap: 6px 18px; }
.keys__fact { min-height: 0; }
.keys__card-foot { padding-top: 10px; gap: 8px; }
.keys__quota, .keys__ratelimit { gap: 7px; padding-top: 10px; }
.keys__action { width: 34px; height: 34px; border-radius: 11px; }
.keys__action:hover { background: var(--st-brand-soft); color: var(--st-ink); }

@media (max-width: 719px) {
  .keys__info { grid-template-columns: minmax(0, 1fr); }
  .keys__qq :deep(.st-icon-btn) { width: 44px; height: 44px; }
  .keys__action { width: 44px; height: 44px; }
  .keys__actions { gap: 4px; }
  .keys__group-btn,
  .keys__bulk .st-btn,

  .keys__card-head { flex-wrap: wrap; }
  .keys__toolbar .st-icon-btn { width: 44px; height: 44px; }
  .keys__cols-item { min-height: 44px; }
  .keys-form-actions .st-btn, .keys-chips .keys-chip { min-height: 44px; }
  .keys__key { min-height: 44px; }
}

/* ---- 巡检修复：搜索图标留位 / 分组中性点 / 带文字动作 ---- */
.keys__search :deep(input) { padding-left: 38px; }
.keys__group-chip { display: inline-flex; align-items: center; gap: 7px; flex: 1 1 auto; min-width: 0; }
.keys__group-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--st-brand); flex: none; }
/* 名称按容器宽度自适应：中文字宽约 2ch，写死 ch 会让长分组名过早截断 */
.keys__group-name {
  flex: 1 1 auto; min-width: 0; font-size: 0.8rem; color: var(--st-ink-2);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.keys__manage-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: inherit; margin-inline-start: auto; }
.keys__action {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  width: auto; min-width: 36px; min-height: 34px; padding-inline: 10px;
  border: 1px solid var(--st-line-2);
  border-radius: 10px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.keys__action:hover { border-color: var(--st-ink-3); background: var(--st-bg); color: var(--st-ink); transform: translateY(-1px); }
.keys__action:active { transform: translateY(0); }
.keys__action:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.keys__action--danger:hover { border-color: var(--st-danger); background: var(--st-danger-soft); color: var(--st-danger); }
/* 禁用 / 启用：用两种明显不同的色调区分「当前是开启状态」还是「当前是停用状态」 */
.keys__action--stop {
  color: var(--st-warn);
  border-color: color-mix(in srgb, var(--st-warn) 34%, var(--st-line-2));
  background: color-mix(in srgb, var(--st-warn) 9%, var(--st-bg-soft));
}
.keys__action--stop:hover { color: var(--st-danger); border-color: var(--st-danger); background: var(--st-danger-soft); }
.keys__action--start {
  color: var(--st-brand-text);
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
}
.keys__action--start:hover { color: var(--st-brand-text); border-color: var(--st-brand-text); background: color-mix(in srgb, var(--st-brand) 20%, var(--st-bg)); }
.keys__action-text { font-size: 0.74rem; color: inherit; white-space: nowrap; }
/* 已停用的卡片：沿用中性色阶下沉（不引入红色）—— 更沉的灰底 + 虚线边 + 彩色元素去饱和 */
.keys__card--off {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--st-ink-3) 45%, var(--st-line));
  background: color-mix(in srgb, var(--st-bg-sink) 96%, var(--st-ink-3) 4%);
  box-shadow: var(--st-shadow-1);
}
.keys__card--off .keys__name { color: var(--st-ink-2); }
.keys__card--off .keys__key { opacity: 0.62; }
.keys__card--off .keys__facts,
.keys__card--off .keys__quota,
.keys__card--off .keys__ratelimit { opacity: 0.85; }
/* 停用卡内的品牌色进度条/圆点统一改成中性灰，避免和启用卡混淆 */
.keys__card--off .keys__bar-fill { background: var(--st-ink-3); }
.keys__card--off .keys__group-dot { background: var(--st-ink-3); }
.keys__card--off .keys__group-btn { background: color-mix(in srgb, var(--st-bg) 60%, transparent); }
@media (max-width: 899px) {
  .keys__action { min-width: 44px; min-height: 44px; padding-inline: 0; }
  .keys__action-text { display: none; }
}

/* ---- 卡片信息区排版重整：标签在上、数值在下，窄卡不再硬挤两列 ---- */
.keys__grid { align-items: start; }
.keys__card { gap: 14px; padding: clamp(16px, 1.4vw, 20px); }
.keys__card-head { gap: 9px; }
.keys__name { font-size: 1.02rem; letter-spacing: -0.015em; }
.keys__key { padding: 10px 12px; }
.keys__facts {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px 24px;
  margin: 0;
  padding: 0;
}
@media (min-width: 1100px) {
  .keys__facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.keys__fact { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-height: 0; }
.keys__fact dt { margin: 0; font-size: 0.7rem; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-ink-3); }
.keys__fact dd { margin: 0; font-size: 0.86rem; font-weight: 550; line-height: 1.45; color: var(--st-ink); overflow-wrap: anywhere; }
.keys__fact-muted { color: var(--st-ink-2) !important; font-size: 0.84rem !important; font-weight: 450; }
.keys__fact-sub { margin-left: 3px; }
/* 不再用一条横线把「速率限制」和上面的指标区隔开：那条线正好压在最后一行指标
   （最近使用 IP）下面，看着像多画了一条。改用间距分组，块与块之间靠留白区分。 */
.keys__quota, .keys__ratelimit { gap: 9px; padding-top: 16px; border-top: 0; }
.keys__rl-head { padding-bottom: 2px; }
.keys__card-foot { gap: 12px; padding-top: 16px; }
/* ---- 批量选择：一个「操作」下拉 + 清空按钮，避免工具栏排满按钮 ---- */
.keys__bulk-actions { display: inline-flex; align-items: center; gap: 6px; }
/* 批量「操作」用描边次级样式：不和右侧主按钮抢视觉重心 */
.keys__bulk-btn {
  gap: 5px;
  border: 1px solid var(--st-line-2);
  background: var(--st-bg);
  color: var(--st-ink);
}
.keys__bulk-btn:hover { background: var(--st-bg-soft); border-color: var(--st-ink-3); }
.keys__bulk-caret { transition: transform var(--st-t-fast) var(--st-ease); }
.keys__bulk-caret--open { transform: rotate(180deg); }
/* 清空选择：文字按钮，替代原来那个没有提示的小叉 */
.keys__bulk-cancel {
  padding: 0 4px;
  border: 0; background: none;
  font-family: inherit; font-size: 0.78rem;
  color: var(--st-ink-3);
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease);
}
.keys__bulk-cancel:hover { color: var(--st-ink); }
.keys__bulk-cancel:disabled { opacity: 0.5; cursor: not-allowed; }

/* ---- 导入到 Agent ---- */
.agent-import { display: flex; flex-direction: column; gap: 18px; }
.agent-import__notice {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--st-warn) 36%, var(--st-line-2));
  border-radius: 12px;
  background: var(--st-warn-soft);
  color: var(--st-ink);
}
.agent-import__notice-icon { flex: none; color: var(--st-warn); padding-top: 1px; }
.agent-import__notice-copy { display: flex; min-width: 0; flex-direction: column; gap: 3px; font-size: 0.8rem; line-height: 1.55; }
.agent-import__notice-copy strong { font-size: 0.84rem; font-weight: 650; }
.agent-import__notice-copy span { color: var(--st-ink-2); }
.agent-import__field { display: flex; flex-direction: column; }
.agent-import__models-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; margin-bottom: 8px;
}
.agent-import__models-head .st-label { margin: 0; }
.agent-import__models-tools { display: flex; align-items: center; gap: 10px; }
.agent-import__count { font-size: 0.76rem; color: var(--st-ink-3); }
.agent-import__select-all {
  padding: 2px 4px;
  border: 0; background: none;
  color: var(--st-brand-text);
  font-family: inherit; font-size: 0.76rem; font-weight: 600;
  cursor: pointer;
}
.agent-import__select-all:hover { text-decoration: underline; }
.agent-import__loading {
  display: flex; align-items: center; gap: 10px;
  min-height: 112px; padding: 16px;
  border: 1px dashed var(--st-line-2); border-radius: 12px;
  background: var(--st-bg-soft);
  color: var(--st-ink-3); font-size: 0.84rem;
}
.agent-import__spinner { width: 16px; height: 16px; border-width: 2px; }
.agent-import__model-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  max-height: 210px;
  overflow-y: auto;
  padding: 2px;
}
.agent-import__model-card {
  display: flex; align-items: center; gap: 8px;
  min-width: 0; padding: 9px 10px;
  border: 1px solid var(--st-line-2); border-radius: 10px;
  background: var(--st-bg); color: var(--st-ink);
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.agent-import__model-card:hover {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
}
.agent-import__model-card.is-selected {
  border-color: var(--st-brand);
  background: var(--st-brand-soft);
}
.agent-import__model-card:focus-within { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.agent-import__model-input {
  position: absolute;
  width: 1px; height: 1px;
  opacity: 0; pointer-events: none;
}
.agent-import__model-check {
  display: inline-grid; place-items: center; flex: none;
  width: 18px; height: 18px; border-radius: 5px;
  border: 1.5px solid var(--st-line-2);
  background: var(--st-bg);
  color: #fff;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.agent-import__model-card.is-selected .agent-import__model-check {
  background: var(--st-brand);
  border-color: var(--st-brand);
}
.agent-import__model-name {
  min-width: 0;
  font-family: ui-monospace, Consolas, "Courier New", monospace;
  font-size: 0.78rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.agent-import__hint { margin: 6px 0 0; font-size: 0.76rem; color: var(--st-ink-3); }
.agent-import__list { display: flex; flex-direction: column; gap: 10px; }
.agent-import__option {
  display: flex; align-items: center; gap: 14px;
  width: 100%; padding: 14px 16px;
  border: 1px solid var(--st-line-2); border-radius: 14px;
  background: var(--st-bg); color: var(--st-ink);
  font-family: inherit; text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    transform var(--st-t-fast) var(--st-ease), box-shadow var(--st-t-fast) var(--st-ease);
}
.agent-import__option:hover:not(:disabled) {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  transform: translateY(-1px);
  box-shadow: var(--st-shadow-1);
}
.agent-import__option:active:not(:disabled) { transform: translateY(0); }
.agent-import__option:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.agent-import__option:disabled { opacity: 0.62; cursor: wait; }
.agent-import__option-icon {
  display: inline-grid; place-items: center; flex: none;
  width: 38px; height: 38px; border-radius: 12px;
  background: var(--st-bg-soft);
  overflow: hidden;
}
.agent-import__option-logo {
  width: 28px; height: 28px;
  object-fit: contain;
  border-radius: 7px;
}
.agent-import__option-copy { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 3px; }
.agent-import__option-title { display: flex; align-items: center; gap: 8px; font-size: 0.92rem; font-weight: 600; }
.agent-import__option-desc { font-size: 0.78rem; color: var(--st-ink-3); }
.agent-import__badge {
  padding: 2px 7px; border-radius: 999px;
  background: var(--st-brand-soft); color: var(--st-brand-text);
  font-size: 0.68rem; font-weight: 600;
}
.agent-import__badge--muted { background: var(--st-bg-soft); color: var(--st-ink-3); }
.agent-import__chev { flex: none; color: var(--st-ink-3); }
.agent-import__note { margin: 0; font-size: 0.74rem; color: var(--st-ink-3); }
</style>
