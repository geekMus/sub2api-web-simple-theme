<template>
  <div class="cd" :data-phase="phase">
    <div class="cd__bar">
      <i></i><i></i><i></i>
      <span>{{ title }}</span>
    </div>
    <div class="cd__body">
      <!-- 命令行：逐字打出 -->
      <div class="cd__ln">
        <span class="cd__prompt">$</span>
        <span class="cd__cmd">{{ typedCmd }}</span>
        <span v-if="typing" class="cd__caret" aria-hidden="true"></span>
      </div>

      <!-- 三步检查：转圈 → 打勾 -->
      <div v-for="(label, i) in labels" :key="i" class="cd__ln cd__step" :class="'is-' + states[i]">
        <span class="cd__icon" aria-hidden="true">
          <svg v-if="states[i] === 'spin'" class="cd__spin" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.25" stroke-width="2" />
            <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <svg v-else-if="states[i] === 'ok'" class="cd__check" viewBox="0 0 16 16" fill="none">
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="cd__text">{{ label }}</span>
      </div>

      <!-- 就绪：扫光文字 -->
      <div v-if="ready" class="cd__ln cd__ready">
        <span class="cd__arrow" aria-hidden="true">→</span>
        <span class="cd__shiny">{{ readyText }}</span>
      </div>

      <!-- 第一条请求与响应：数字滚动 -->
      <div v-if="showReq" class="cd__ln">
        <span class="cd__prompt">$</span>
        <span class="cd__cmd">{{ reqText }}</span>
      </div>
      <div v-if="showResp" class="cd__ln cd__resp">
        <span class="cd__status">200 OK</span>
        <span class="cd__num">{{ tokens.toLocaleString() }}</span>
        <span class="cd__dim">tokens</span>
        <span class="cd__dim">· {{ latency.toFixed(1) }}s</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 接入演示：命令行逐字打出 → 三步检查（转圈转打勾）→ 扫光就绪 → 第一条响应（数字滚动）。
 * 手法参考 vue-bits 的 TextType（逐字 + 光标）、CountUp（数字滚动）、ShinyText（扫光）。
 * 无外部依赖，纯 CSS 动画 + rAF。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps<{ title?: string; labels: string[]; readyText: string; reqText: string }>()

const phase = ref('init')
const typedCmd = ref('')
const typing = ref(false)
const states = ref<Array<'idle' | 'spin' | 'ok'>>(['idle', 'idle', 'idle'])
const ready = ref(false)
const showReq = ref(false)
const showResp = ref(false)
const tokens = ref(0)
const latency = ref(0)

let alive = true
const timers = new Set<number>()

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => {
    const id = window.setTimeout(() => { timers.delete(id); resolve() }, ms)
    timers.add(id)
  })
}

/** 逐字打出：与 TextType 的做法一致，每个字符推进一次 */
async function typeInto(text: string, set: (v: string) => void, speed: number): Promise<void> {
  typing.value = true
  for (let i = 1; i <= text.length; i++) {
    if (!alive) return
    set(text.slice(0, i))
    await sleep(speed)
  }
  typing.value = false
}

/** 数字滚动：CountUp 的最小实现，easeOut 到目标值 */
async function countTo(target: number, set: (v: number) => void, duration = 900): Promise<void> {
  const start = performance.now()
  await new Promise<void>(resolve => {
    const step = (now: number): void => {
      if (!alive) return resolve()
      const t = Math.min(1, (now - start) / duration)
      set(Math.round(target * (1 - Math.pow(1 - t, 3))))
      if (t < 1) requestAnimationFrame(step)
      else { set(target); resolve() }
    }
    requestAnimationFrame(step)
  })
}

function reset(): void {
  typedCmd.value = ''
  states.value = ['idle', 'idle', 'idle']
  ready.value = false
  showReq.value = false
  showResp.value = false
  tokens.value = 0
  latency.value = 0
}

async function run(): Promise<void> {
  while (alive) {
    reset()
    phase.value = 'typing'
    await typeInto('gateway connect', v => { typedCmd.value = v }, 62)
    if (!alive) return
    await sleep(260)
    for (let i = 0; i < states.value.length; i++) {
      if (!alive) return
      states.value[i] = 'spin'
      await sleep(520 + i * 90)
      if (!alive) return
      states.value[i] = 'ok'
      await sleep(200)
    }
    phase.value = 'steps-done'
    ready.value = true
    await sleep(760)
    phase.value = 'req-typing'
    showReq.value = true
    await typeInto('curl POST /v1/chat/completions', () => {}, 18)
    phase.value = 'req-typed'
    await sleep(460)
    phase.value = 'resp'
    showResp.value = true
    await Promise.all([countTo(128, v => { tokens.value = v }), countTo(8, v => { latency.value = v / 10 })])
    await sleep(2600)
  }
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typedCmd.value = 'gateway connect'
    states.value = ['ok', 'ok', 'ok']
    ready.value = true
    showReq.value = true
    showResp.value = true
    tokens.value = 128
    latency.value = 0.8
    return
  }
  void run()
})

onBeforeUnmount(() => {
  alive = false
  timers.forEach(id => clearTimeout(id))
  timers.clear()
})
</script>

<style scoped>
.cd { width: min(660px, 100%); background: var(--st-bg); font-family: var(--st-font-mono); }
.cd__bar { display: flex; align-items: center; gap: 7px; padding: 12px 14px; border-bottom: 1px solid var(--st-line); }
.cd__bar i { width: 11px; height: 11px; border-radius: 50%; background: var(--st-line); }
.cd__bar span { margin-left: 8px; font-size: 0.68rem; color: var(--st-ink-3); }
.cd__body { display: grid; gap: 10px; padding: 18px 18px 22px; font-size: clamp(0.78rem, 1.1vw, 0.88rem); line-height: 1.7; }

.cd__ln { display: flex; align-items: center; gap: 9px; min-height: 1.7em; }
.cd__prompt { color: var(--st-ink-3); }
.cd__cmd { color: var(--st-ink); }
.cd__caret { width: 7px; height: 1.05em; background: var(--st-brand-text); animation: cd-blink 1s steps(1) infinite; }
@keyframes cd-blink { 0%, 55% { opacity: 1; } 56%, 100% { opacity: 0; } }

/* 步骤：未开始时不占视觉重量，转圈时淡入，完成后转为品牌色 */
.cd__step { opacity: 0; transform: translateY(4px); transition: opacity 0.32s var(--st-ease), transform 0.32s var(--st-ease); }
.cd__step.is-spin, .cd__step.is-ok { opacity: 1; transform: none; }
.cd__icon { display: inline-flex; width: 15px; height: 15px; flex: none; color: var(--st-ink-3); }
.cd__step.is-ok .cd__icon { color: var(--st-brand-text); }
.cd__step.is-ok .cd__text { color: var(--st-ink); }
.cd__text { color: var(--st-ink-3); transition: color 0.3s var(--st-ease); }
.cd__spin { width: 15px; height: 15px; animation: cd-spin 0.8s linear infinite; }
@keyframes cd-spin { to { transform: rotate(360deg); } }
.cd__check { width: 15px; height: 15px; }
.cd__check path { stroke-dasharray: 18; stroke-dashoffset: 18; animation: cd-draw 0.4s var(--st-ease) forwards; }
@keyframes cd-draw { to { stroke-dashoffset: 0; } }

/* 就绪：渐变扫光（ShinyText 手法） */
.cd__ready { opacity: 0; animation: cd-in 0.45s var(--st-ease) forwards; }
.cd__arrow { color: var(--st-brand-text); }
.cd__shiny {
  font-weight: 600;
  background: linear-gradient(100deg, var(--st-brand-text) 0%, color-mix(in srgb, var(--st-brand-text) 40%, #fff) 45%, var(--st-brand-text) 75%);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: cd-shine 2.6s linear infinite;
}
@keyframes cd-shine { from { background-position: 120% 0; } to { background-position: -40% 0; } }
@keyframes cd-in { to { opacity: 1; } }

.cd__resp { opacity: 0; animation: cd-in 0.4s var(--st-ease) 0.1s forwards; }
.cd__status { color: #22c55e; font-weight: 600; }
.cd__num { color: var(--st-ink); font-variant-numeric: tabular-nums; font-weight: 600; }
.cd__dim { color: var(--st-ink-3); }

@media (prefers-reduced-motion: reduce) {
  .cd__step, .cd__ready, .cd__resp { opacity: 1; transform: none; animation: none; }
  .cd__spin, .cd__caret, .cd__shiny { animation: none; }
  .cd__check path { stroke-dashoffset: 0; animation: none; }
}
</style>
