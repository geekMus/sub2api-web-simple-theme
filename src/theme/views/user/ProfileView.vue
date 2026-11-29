<template>
  <UserShell>
    <section class="st-section profile-page">
      <div class="st-shell">
        <div class="profile-sections" data-testid="profile-shell">
          <!-- 身份与绑定 -->
          <section class="profile-section st-reveal" style="--i: 3">
            <ProfileInfoCard
              :user="user"
              :linuxdo-enabled="linuxdoOAuthEnabled"
              :dingtalk-enabled="dingtalkOAuthEnabled"
              :oidc-enabled="oidcOAuthEnabled"
              :oidc-provider-name="oidcOAuthProviderName"
              :wechat-enabled="wechatOAuthEnabled"
              :wechat-open-enabled="wechatOAuthOpenEnabled"
              :wechat-mp-enabled="wechatOAuthMPEnabled"
            />
          </section>

          <!-- 安全 -->
          <section class="profile-section st-reveal" style="--i: 4">
            <div class="profile-security">
              <ProfilePasswordForm class="profile-security__password" />
              <ProfileTotpCard />
              <ProfilePasskeyCard :enabled="passkeyEnabled" />
            </div>
          </section>

          <!-- 余额提醒 -->
          <section v-if="user && balanceLowNotifyEnabled" class="profile-section st-reveal" style="--i: 5">
            <ProfileBalanceNotifyCard
              :enabled="user.balance_notify_enabled ?? true"
              :threshold="user.balance_notify_threshold"
              :extra-emails="user.balance_notify_extra_emails ?? []"
              :system-default-threshold="systemDefaultThreshold"
              :user-email="user.email"
            />
          </section>

          <!-- 联系客服：后端公开配置 contact_info，有值才出现；以卡片呈现并支持一键复制 -->
          <section v-if="contactInfo" class="profile-section st-reveal" style="--i: 6">
            <div class="st-card profile-contact">
              <span class="profile-contact__icon" aria-hidden="true"><Icon name="chat" size="md" /></span>
              <div class="profile-contact__copy">
                <p class="profile-contact__label">{{ t('common.contactSupport') }}</p>
                <p class="profile-contact__hint">{{ lc('遇到问题？直接联系，我们尽快回复。', 'Stuck somewhere? Reach out and we will get back to you.') }}</p>
              </div>
              <button
                type="button"
                class="profile-contact__value"
                :title="lc('点击复制', 'Click to copy')"
                @click="copyContact"
              >
                <span class="profile-contact__text">{{ contactInfo }}</span>
                <Icon v-if="!contactCopied" name="copy" size="sm" class="profile-contact__act" />
                <Icon v-else name="check" size="sm" class="profile-contact__act profile-contact__act--ok" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Icon } from '@/theme/components/icons'
import UserShell from '@/theme/components/shell/UserShell.vue'
import ProfileBalanceNotifyCard from '@/theme/components/user/profile/ProfileBalanceNotifyCard.vue'
import ProfileInfoCard from '@/theme/components/user/profile/ProfileInfoCard.vue'
import ProfilePasswordForm from '@/theme/components/user/profile/ProfilePasswordForm.vue'
import ProfileTotpCard from '@/theme/components/user/profile/ProfileTotpCard.vue'
import ProfilePasskeyCard from '@/theme/components/user/profile/ProfilePasskeyCard.vue'
import { isWeChatWebOAuthEnabled } from '@/api/auth'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useClipboard } from '@/composables/useClipboard'


const { t, locale } = useI18n()
const appStore = useAppStore()
const authStore = useAuthStore()
const { copyToClipboard } = useClipboard()
const user = computed(() => authStore.user)

/** 页内小文案：中英各写一句，与全站 lc 习惯一致。 */
const isZh = computed(() => {
  const raw = (locale as unknown as { value?: unknown })?.value ?? locale
  return String(raw ?? '').toLowerCase().startsWith('zh')
})
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

const contactInfo = ref('')
const contactCopied = ref(false)
let contactCopiedTimer: ReturnType<typeof setTimeout> | null = null

/** 客服联系方式一键复制：成功后图标切勾，1.6s 复位。 */
async function copyContact() {
  if (!contactInfo.value) return
  const ok = await copyToClipboard(contactInfo.value)
  if (!ok) return
  contactCopied.value = true
  if (contactCopiedTimer) clearTimeout(contactCopiedTimer)
  contactCopiedTimer = setTimeout(() => {
    contactCopied.value = false
    contactCopiedTimer = null
  }, 1600)
}
const balanceLowNotifyEnabled = ref(false)
const systemDefaultThreshold = ref(0)
const linuxdoOAuthEnabled = ref(false)
const dingtalkOAuthEnabled = ref(false)
const wechatOAuthEnabled = ref(false)
const wechatOAuthOpenEnabled = ref<boolean | undefined>(undefined)
const wechatOAuthMPEnabled = ref<boolean | undefined>(undefined)
const oidcOAuthEnabled = ref(false)
const oidcOAuthProviderName = ref('OIDC')
const passkeyEnabled = ref(false)

onMounted(async () => {
  const profileRefresh = authStore.refreshUser().catch((error) => {
    console.error('Failed to refresh profile:', error)
  })

  const settingsLoad = appStore.fetchPublicSettings()
    .then((settings) => {
      if (!settings) {
        return
      }
      contactInfo.value = settings.contact_info || ''
      balanceLowNotifyEnabled.value = settings.balance_low_notify_enabled ?? false
      systemDefaultThreshold.value = settings.balance_low_notify_threshold ?? 0
      linuxdoOAuthEnabled.value = settings.linuxdo_oauth_enabled ?? false
      dingtalkOAuthEnabled.value = settings.dingtalk_oauth_enabled ?? false
      wechatOAuthEnabled.value = isWeChatWebOAuthEnabled(settings)
      wechatOAuthOpenEnabled.value = typeof settings.wechat_oauth_open_enabled === 'boolean'
        ? settings.wechat_oauth_open_enabled
        : undefined
      wechatOAuthMPEnabled.value = typeof settings.wechat_oauth_mp_enabled === 'boolean'
        ? settings.wechat_oauth_mp_enabled
        : undefined
      oidcOAuthEnabled.value = settings.oidc_oauth_enabled ?? false
      oidcOAuthProviderName.value = settings.oidc_oauth_provider_name || 'OIDC'
      passkeyEnabled.value = settings.passkey_enabled === true
    })
    .catch((error) => {
      console.error('Failed to load settings:', error)
    })

  await Promise.all([profileRefresh, settingsLoad])
})
</script>

<style scoped>
.profile-page { padding-top: clamp(16px, 2vw, 24px); }
.profile-head { margin-bottom: clamp(14px, 1.6vw, 20px); }
.profile-head .st-display-2 { margin-top: 14px; }
.profile-head .st-lede { margin-top: 14px; }

/* ---- 段落节奏：细线 + 序号，靠排版分层，不再堆卡片 ---- */
.profile-sections { display: flex; flex-direction: column; gap: clamp(12px, 1.4vw, 16px); min-width: 0; }
.profile-section { display: flex; flex-direction: column; gap: clamp(14px, 1.8vw, 20px); min-width: 0; padding-top: clamp(12px, 1.4vw, 16px); border-top: 1px solid var(--st-line); }
.profile-section:first-child { padding-top: 0; border-top: 0; }
/* ---- 安全：左右两列，密码表单纵向占两格，避免右下留空 ---- */
.profile-security { display: grid; grid-template-columns: 1fr; gap: clamp(14px, 1.8vw, 20px); align-items: start; }
@media (min-width: 960px) {
  .profile-security { grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); }
  .profile-security__password { grid-row: span 2; }
}

/* ---- 联系客服：一张独立信息卡，左侧图标、中间说明、右侧可复制的联系方式 ---- */
.profile-contact {
  display: flex;
  align-items: center;
  gap: clamp(12px, 1.6vw, 18px);
  padding: clamp(16px, 1.8vw, 22px);
  min-width: 0;
}
.profile-contact__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  border: 1px solid var(--st-brand-line);
}
.profile-contact__copy { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.profile-contact__label {
  font-size: 0.92rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--st-ink);
}
.profile-contact__hint { font-size: 0.78rem; line-height: 1.6; color: var(--st-ink-3); }

/* 右侧联系方式：整块可点复制，悬停给品牌色反馈 */
.profile-contact__value {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
  max-width: min(46%, 340px);
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-family: var(--st-font-mono);
  font-size: 0.84rem;
  cursor: pointer;
  transition: color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease),
    background-color var(--st-t) var(--st-ease);
}
.profile-contact__text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.profile-contact__act { flex: none; opacity: 0.55; transition: opacity var(--st-t) var(--st-ease); }
.profile-contact__act--ok { opacity: 1; color: var(--st-brand-text); }
.profile-contact__value:hover,
.profile-contact__value:focus-visible {
  color: var(--st-brand-text);
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  outline: none;
}
.profile-contact__value:hover .profile-contact__act { opacity: 0.9; }

@media (max-width: 719px) {
  .profile-contact { flex-wrap: wrap; align-items: flex-start; }
  .profile-contact__value { width: 100%; max-width: 100%; }
}

:deep(.st-card) { box-shadow: var(--st-shadow-2); }
:deep(.profile-hero) { box-shadow: var(--st-shadow-2); }
@media (max-width: 719px) {
  :deep(.st-btn) { min-height: 44px; }
  :deep(.profile-switch) { min-height: 44px; }
}

/* 禁用态主按钮：保持品牌色 + 半透明，与其他主按钮一致 */
:deep(.st-btn--primary[disabled]),
:deep(.st-btn--primary[aria-disabled="true"]) {
  background: var(--st-brand);
  border-color: var(--st-brand-text);
  color: var(--st-brand-ink);
  opacity: 0.4;
}
</style>
