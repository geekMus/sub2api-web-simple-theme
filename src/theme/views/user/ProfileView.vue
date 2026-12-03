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

          <!-- 联系客服：后端公开配置 contact_info，按结构化渠道渲染（QQ 号 / 二维码 / 加群链接） -->
          <section v-if="hasContact" class="profile-section st-reveal" style="--i: 6">
            <ContactChannels variant="card" />
          </section>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import ContactChannels from '@/theme/components/common/ContactChannels.vue'
import ProfileBalanceNotifyCard from '@/theme/components/user/profile/ProfileBalanceNotifyCard.vue'
import ProfileInfoCard from '@/theme/components/user/profile/ProfileInfoCard.vue'
import ProfilePasswordForm from '@/theme/components/user/profile/ProfilePasswordForm.vue'
import ProfileTotpCard from '@/theme/components/user/profile/ProfileTotpCard.vue'
import ProfilePasskeyCard from '@/theme/components/user/profile/ProfilePasskeyCard.vue'
import { isWeChatWebOAuthEnabled } from '@/api/auth'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { parseContactInfo } from '@/theme/utils/contactChannels'


const appStore = useAppStore()
const authStore = useAuthStore()
const user = computed(() => authStore.user)

const contactInfo = computed(() => appStore.cachedPublicSettings?.contact_info || '')
const hasContact = computed(() => {
  const parsed = parseContactInfo(contactInfo.value)
  return parsed.channels.length > 0 || !!parsed.text
})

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
.profile-sections { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); min-width: 0; }
.profile-section { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); min-width: 0; }
/* ---- 安全：左右两列，密码表单纵向占两格，避免右下留空 ---- */
.profile-security { display: grid; grid-template-columns: 1fr; gap: var(--st-console-gap, 16px); align-items: start; }
@media (min-width: 960px) {
  .profile-security { grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); }
  .profile-security__password { grid-row: span 2; }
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
