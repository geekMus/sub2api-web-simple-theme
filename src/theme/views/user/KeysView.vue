<template>
  <UserShell>
    <section class="st-section keys">
      <div class="st-shell keys__inner">
        <KeysToolbar :vm="keysToolbarVm" />

        <KeysEmptyState
          v-if="!apiKeys.length"
          :loading="loading"
          :filtered="!!(filterSearch || filterStatus || filterGroupId !== '')"
          @clear="resetEmptyFilters"
          @create="showCreateModal = true"
        />

        <div v-else-if="viewMode === 'table'" class="keys__table-wrap">
          <LoadingOverlay :show="pagingKeys" :label="t('common.loading')" />
          <KeysTable :rows="apiKeys" :vm="keysTableVm" />
        </div>

        <div v-else class="keys__grid" role="list" :aria-busy="loading">
          <KeyCard
            v-for="row in apiKeys"
            :key="row.id"
            :row="row"
            :vm="keyCardVm"
          />
        </div>

        <!-- 表格模式：分页器（表格不做无限滚动） -->
        <div v-if="viewMode === 'table' && apiKeys.length > 0" class="keys__pagination">
          <Pagination
            :page="pagination.page"
            :total="pagination.total"
            :page-size="pagination.page_size"
            @update:page="onTablePageChange"
            @update:page-size="onTablePageSizeChange"
          />
        </div>

        <!-- 无限滚动：哨兵滚进视口就自动取下一页 -->
        <div v-if="apiKeys.length > 0 && viewMode === 'cards'" ref="loadMoreSentinel" class="keys__loadmore" aria-live="polite">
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
              :class="{ 'border-danger': customKeyError }"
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
	import { ref, computed, watch, onMounted, onUnmounted, type ComponentPublicInstance } from 'vue'
	import { useI18n } from 'vue-i18n'
	import { useAppStore } from '@/stores/app'
	import { useOnboardingStore } from '@/stores/onboarding'
	import { useClipboard } from '@/composables/useClipboard'
import { setPersistedPageSize } from '@/composables/usePersistedPageSize'
import { getUserTablePageSize } from '@/theme/utils/tablePageSize'
import Pagination from '@/theme/components/common/Pagination.vue'
import LoadingOverlay from '@/theme/components/common/LoadingOverlay.vue'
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
import KeysToolbar from './keys/KeysToolbar.vue'
import KeyCard from './keys/KeyCard.vue'
import KeysTable from './keys/KeysTable.vue'
import KeysEmptyState from './keys/KeysEmptyState.vue'
import BulkEditKeysModal from '@/theme/components/keys/BulkEditKeysModal.vue'
import QuickImportDialog from '@/theme/components/keys/QuickImportDialog.vue'
	import BaseDialog from '@/theme/components/common/BaseDialog.vue'
	import ContextMenu from '@/theme/components/user/common/ContextMenu.vue'
	import ConfirmDialog from '@/theme/components/common/ConfirmDialog.vue'
	import Select from '@/theme/components/common/Select.vue'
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

const { allColumns, toggleableColumns, columns, isColumnVisible, toggleColumn, loadSavedColumns, resetColumns, isDefaultColumns } = useKeyColumns()

/**
 * 表格视图的字段显隐与卡片分开：
 * - 卡片默认全部显示；表格参考原版默认（隐藏速率限制 / 最近使用 / 最近 IP）；
 * - 表格里 ID 固定第一列且始终显示。
 */
const TABLE_HIDDEN_KEY = 'st-keys-table-hidden-columns'
const TABLE_DEFAULT_HIDDEN = ['rate_limit', 'last_used_at', 'last_used_ip']
const TABLE_LOCKED_COLUMNS = new Set(['id', 'name', 'actions'])
const tableHiddenColumns = ref<Set<string>>(new Set(TABLE_DEFAULT_HIDDEN))

function loadTableColumns(): void {
  try {
    const saved = localStorage.getItem(TABLE_HIDDEN_KEY)
    if (!saved) return
    const parsed = JSON.parse(saved) as unknown
    if (!Array.isArray(parsed)) return
    const valid = new Set(allColumns.value.map((col) => col.key))
    tableHiddenColumns.value = new Set(
      parsed.filter((key): key is string => typeof key === 'string' && valid.has(key) && !TABLE_LOCKED_COLUMNS.has(key)),
    )
  } catch {
    // 读不到就用默认隐藏项
  }
}

function saveTableColumns(): void {
  try {
    localStorage.setItem(TABLE_HIDDEN_KEY, JSON.stringify([...tableHiddenColumns.value]))
  } catch {
    // 存不了就只在本次会话生效
  }
}

const tableColumns = computed(() => {
  const visible = allColumns.value.filter((col) => !tableHiddenColumns.value.has(col.key))
  const idColumn = visible.find((col) => col.key === 'id')
  return idColumn ? [idColumn, ...visible.filter((col) => col.key !== 'id')] : visible
})

const tableToggleableColumns = computed(() =>
  allColumns.value.filter((col) => !TABLE_LOCKED_COLUMNS.has(col.key)),
)

const isTableColumnVisible = (key: string) => !tableHiddenColumns.value.has(key)

/** 表格恢复默认显示字段 */
function resetTableColumns(): void {
  tableHiddenColumns.value = new Set(TABLE_DEFAULT_HIDDEN)
  saveTableColumns()
}

const isTableColumnsDefault = computed(
  () =>
    tableHiddenColumns.value.size === TABLE_DEFAULT_HIDDEN.length &&
    TABLE_DEFAULT_HIDDEN.every((key) => tableHiddenColumns.value.has(key)),
)

function toggleTableColumn(key: string): void {
  if (TABLE_LOCKED_COLUMNS.has(key)) return
  const next = new Set(tableHiddenColumns.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  tableHiddenColumns.value = next
  saveTableColumns()
}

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
const bulkMenuItems = computed<CtxItem[]>(() => [
  { key: 'edit', label: lc('编辑', 'Edit'), disabled: !!bulkBusy.value },
  { key: 'status', label: bulkToggleLabel.value, disabled: !!bulkBusy.value },
  { key: 'delete', label: lc('删除', 'Delete'), danger: true, disabled: !!bulkBusy.value }
])
function toggleBulkMenu(event?: MouseEvent): void {
  if (bulkMenuOpen.value) {
    bulkMenuOpen.value = false
    return
  }
  const rect = (event?.currentTarget as HTMLElement | null)?.getBoundingClientRect()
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
    await reloadKeys({ preserveLoaded: true })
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
    await reloadKeys({ preserveLoaded: true })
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
  reloadKeys({ preserveLoaded: true })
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
  page_size: getUserTablePageSize(),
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
const selectedKey = ref<ApiKey | null>(null)
const copiedKeyId = ref<number | null>(null)
const groupSelectorKeyId = ref<number | null>(null)
/** 浮层宽度：打开时按触发按钮的实际宽度计算，与 Select 下拉保持一致 */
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
  reloadKeys()
}

/** 空状态「清除筛选」：清空三个筛选条件后重新加载 */
const resetEmptyFilters = () => {
  filterSearch.value = ''
  filterStatus.value = ''
  filterGroupId.value = ''
  onFilterChange()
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

/** 表格模式翻页/刷新时保留旧行并盖加载遮罩（首次加载走 KeysEmptyState 的 loading） */
const pagingKeys = computed(() => loading.value && viewMode.value === 'table' && apiKeys.value.length > 0)

/** 表格模式：按页加载并替换列表（表格不做无限滚动） */
const loadTablePage = async (page: number) => {
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  const { signal } = controller
  loading.value = true
  usageLoading.value = false
  listEpoch += 1
  const epoch = listEpoch
  try {
    const response = await keysAPI.list(page, pagination.value.page_size, buildListFilters(), { signal })
    if (signal.aborted || epoch !== listEpoch) return
    apiKeys.value = response.items
    pagination.value.page = page
    pagination.value.total = response.total
    pagination.value.pages = response.pages
    reachedEnd.value = true
    handleSelectionChange([])
    usageLoading.value = apiKeys.value.length > 0
    if (apiKeys.value.length > 0) {
      void loadUsageStats(apiKeys.value.map((k) => k.id), signal)
    }
  } catch (error) {
    if (!isAbortError(error)) appStore.showError(t('keys.failedToLoad'))
  } finally {
    if (abortController === controller) loading.value = false
  }
}

/** 统一刷新入口：卡片走无限滚动窗口，表格走单页 */
const reloadKeys = (options: { preserveLoaded?: boolean } = {}) => {
  if (viewMode.value === 'table') {
    return loadTablePage(options.preserveLoaded ? pagination.value.page : 1)
  }
  return loadApiKeys(options)
}

const onTablePageChange = (page: number) => {
  void loadTablePage(page)
}

const onTablePageSizeChange = (size: number) => {
  pagination.value.page_size = size
  setPersistedPageSize(size)
  void loadTablePage(1)
}

/**
 * 加载下一页并追加。
 * 不再提供页码/每页条数控件——密钥列表通常只有个位数，翻页器纯属噪音。
 */
const loadMoreKeys = async () => {
  if (viewMode.value === 'table') return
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
  if (viewMode.value === 'table') return
  const el = loadMoreSentinel.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.top <= window.innerHeight + 240) void loadMoreKeys()
}

let scrollRaf = 0
function onListScroll() {
  if (viewMode.value === 'table') return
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
  reloadKeys()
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
    reloadKeys({ preserveLoaded: true })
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
    reloadKeys({ preserveLoaded: true })
  } catch (error) {
    appStore.showError(t('keys.failedToChangeGroup'))
  } finally {
    setKeyPending(key.id, null)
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
    reloadKeys({ preserveLoaded: true })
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
    reloadKeys({ preserveLoaded: true })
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
    await reloadKeys({ preserveLoaded: true })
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
  loadTableColumns()
  // 表格视图默认按 ID 顺序（从小到大）
  if (viewMode.value === 'table') {
    sortState.value.sort_by = 'id'
    sortState.value.sort_order = 'asc'
  }
  reloadKeys()
  loadGroups()
  loadUserGroupRates()
  loadPublicSettings()
  resetTimer = setInterval(() => { now.value = new Date() }, 60000)
  window.addEventListener('scroll', onListScroll, { passive: true })
  window.addEventListener('resize', onListScroll, { passive: true })
  // 首屏内容不足一屏时直接补齐
  requestAnimationFrame(() => maybeLoadMore())
})

onUnmounted(() => {
  window.removeEventListener('scroll', onListScroll)
  window.removeEventListener('resize', onListScroll)
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (resetTimer) clearInterval(resetTimer)
})
const setFilterSearch = (value: string) => { filterSearch.value = value }
const clearSelection = () => { selectedIds.value = [] }
const refreshKeys = () => { reloadKeys({ preserveLoaded: true }) }
const openCreate = () => { showCreateModal.value = true }
const onSortSelect = (value: string | number | boolean | null) => {
  if (value === 'concurrency') handleSort('current_concurrency', 'asc')
  else if (value === 'id') handleSort('id', 'asc')
  else handleSort('created_at', value === 'asc' ? 'asc' : 'desc')
}

/** 视图模式：默认卡片，可切换表格；记住上次选择 */
const VIEW_MODE_KEY = 'st-keys-view'
const viewMode = ref<'cards' | 'table'>(readStoredViewMode())
function readStoredViewMode(): 'cards' | 'table' {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) === 'table' ? 'table' : 'cards'
  } catch {
    return 'cards'
  }
}
function setViewMode(mode: 'cards' | 'table') {
  viewMode.value = mode
  try { localStorage.setItem(VIEW_MODE_KEY, mode) } catch { /* 存不了就用本次会话的值 */ }
  // 表格默认按 ID 顺序展示；两种模式的数据加载方式不同，切过去要重新取数
  if (mode === 'table' && sortState.value.sort_by !== 'id') {
    handleSort('id', 'asc')
    return
  }
  void reloadKeys()
}

const keysToolbarVm = {
  t,
  c,
  lc,
  get viewMode() { return viewMode.value },
  setViewMode,
  get total() { return pagination.value.total },
  get hasKeys() { return apiKeys.value.length > 0 },
  get allSelected() { return allSelected.value },
  get selectionIndeterminate() { return selectionIndeterminate.value },
  get selectedCount() { return selectedIds.value.length },
  get bulkBusy() { return bulkBusy.value },
  get bulkMenuOpen() { return bulkMenuOpen.value },
  get loading() { return loading.value },
  get filterSearch() { return filterSearch.value },
  setFilterSearch,
  onFilterChange,
  get groupFilterOptions() { return groupFilterOptions.value },
  get filterGroupId() { return filterGroupId.value },
  onGroupFilterChange,
  get statusFilterOptions() { return statusFilterOptions.value },
  get filterStatus() { return filterStatus.value },
  onStatusFilterChange,
  get sortValue() {
    if (sortState.value.sort_by === 'current_concurrency') return 'concurrency'
    if (sortState.value.sort_by === 'id') return 'id'
    return sortState.value.sort_order
  },
  onSortSelect,
  get columnsCount() { return viewMode.value === 'table' ? tableColumns.value.length : columns.value.length },
  get allColumnsCount() { return allColumns.value.length },
  get toggleableColumns() { return viewMode.value === 'table' ? tableToggleableColumns.value : toggleableColumns.value },
  isColumnVisible: (key: string) => (viewMode.value === 'table' ? isTableColumnVisible(key) : isColumnVisible(key)),
  toggleColumn: (key: string) => (viewMode.value === 'table' ? toggleTableColumn(key) : toggleColumn(key)),
  resetColumns: () => (viewMode.value === 'table' ? resetTableColumns() : resetColumns()),
  get columnsIsDefault() { return viewMode.value === 'table' ? isTableColumnsDefault.value : isDefaultColumns.value },
  toggleSelectAll,
  toggleBulkMenu,
  clearSelection,
  refresh: refreshKeys,
  openCreate,
  get endpointBaseUrl() { return endpointBaseUrl.value },
  get customEndpoints() { return publicSettings.value?.custom_endpoints || [] },
}

const isSelected = (id: number) => selectedIds.value.includes(id)
const onKeySelectChange = (row: ApiKey, checked: boolean) => {
  handleSelectionChange(checked ? [...selectedIds.value, row.id] : selectedIds.value.filter((id) => id !== row.id))
}
const setGroupSearchQuery = (value: string) => { groupSearchQuery.value = value }

const keyCardVm = {
  t,
  lc,
  c,
  isColumnVisible,
  maskApiKey,
  copyToClipboard,
  hasRateLimits,
  rateWindows,
  formatResetTime,
  formatDateTime,
  formatShortDate,
  setGroupSelectorOpen,
  setGroupButtonRef,
  isKeyPending,
  setGroupSearchQuery,
  changeGroup,
  openQuickImport,
  toggleKeyStatus,
  editKey,
  confirmDelete,
  openKeyContextMenu,
  confirmResetRateLimitFromTable,
  onKeySelectChange,
  isSelected,
  get copiedKeyId() { return copiedKeyId.value },
  get usageLoading() { return usageLoading.value },
  get usageStats() { return usageStats.value },
  get groupSelectorKeyId() { return groupSelectorKeyId.value },
  get groupSearchQuery() { return groupSearchQuery.value },
  get filteredGroupOptions() { return filteredGroupOptions.value },
}

/** 表格视图：在卡片 vm 基础上补上列定义、排序与表格专用动作 */
/**
 * 表格视图 vm：必须用 Proxy 转发到 keyCardVm，
 * 直接展开会把 getter 求值成静态快照（分组弹层、用量、复制状态都不再更新）。
 */
const keysTableVm = new Proxy(
  {
    get columns() { return tableColumns.value },
    get userGroupRates() { return userGroupRates.value },
  } as Record<string, any>,
  {
    get(target, key) {
      if (typeof key === 'string' && key in target) return target[key]
      return (keyCardVm as Record<string, any>)[key as string]
    },
  },
)
</script>
<style scoped src="./KeysView.css"></style>