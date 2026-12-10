/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // 主色调 - Teal/Cyan 青色系
        primary: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#134e4a',
          950: '#042f2e'
        },
        // 辅助色 - 深蓝灰
        accent: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617'
        },
        // 深色模式背景
        dark: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617'
        },
        // simple-theme 调色板（用户端）
        ink: {
          50: '#f7f7f6', 100: '#ebebe9', 200: '#d6d6d2', 300: '#b4b4ae',
          400: '#8d8d86', 500: '#6f6f68', 600: '#57574f', 700: '#45453f',
          800: '#2a2a26', 900: '#14151a', 950: '#08090b'
        },
        jade: {
          50: '#eafff8', 100: '#cbffef', 200: '#93ffe0', 300: '#57f3cb',
          400: '#2fe0b4', 500: '#0fb894', 600: '#069778', 700: '#077a63',
          800: '#0a6150', 900: '#0b4f43', 950: '#04302a'
        },
        paper: {
          DEFAULT: '#f6f4ef', soft: '#efece4', deep: '#e6e1d6'
        },
        /**
         * simple-theme 设计令牌映射为 Tailwind 工具类。
         *
         * 值全部指向 CSS 变量（src/theme/styles/simple-theme.css 的 --st-*），
         * 所以 text-ink / bg-soft / border-line 会跟随亮色、暗色和三套强调色
         * 实时切换，而上面那些写死的十六进制色板不会。
         *
         * 用户端 src/theme 下的新代码请优先用这一组，不要用 gray 系列或 dark 系列：
         * 后者是硬编码值，切主题时不跟着变（DESIGN-SYSTEM.md 禁止写死色值）。
         */
        // 用 ui- 前缀避免与已有色板（ink 50-950、dark 50-950）冲突；
        // 这些全部指向 --st-* 变量，切主题自动跟随。
        ui: {
          DEFAULT: 'var(--st-ink)',
          bg: 'var(--st-bg)',
          soft: 'var(--st-bg-soft)',
          sink: 'var(--st-bg-sink)',
          elev: 'var(--st-bg-elev)',
          canvas: 'var(--st-canvas)',
          2: 'var(--st-ink-2)',
          3: 'var(--st-ink-3)',
          faint: 'var(--st-ink-faint)',
        },
        brand: {
          DEFAULT: 'var(--st-brand)',
          text: 'var(--st-brand-text)',
          soft: 'var(--st-brand-soft)',
          line: 'var(--st-brand-line)',
        },
        line: {
          DEFAULT: 'var(--st-line)',
          2: 'var(--st-line-2)',
        },
        ok: { DEFAULT: 'var(--st-ok)', soft: 'var(--st-ok-soft)' },
        warn: { DEFAULT: 'var(--st-warn)', soft: 'var(--st-warn-soft)' },
        danger: { DEFAULT: 'var(--st-danger)', soft: 'var(--st-danger-soft)' },
      },
      transitionTimingFunction: {
        'st-ease': 'var(--st-ease)',
      },
      transitionDuration: {
        'st-fast': 'var(--st-t-fast)',
        st: 'var(--st-t)',
      },
      fontFamily: {
        display: [
          'Segoe UI Variable Display', 'Inter', 'SF Pro Display', 'system-ui',
          'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei', 'sans-serif'
        ],
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei',
          'sans-serif'
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0, 0, 0, 0.08)',
        'glass-sm': '0 4px 16px rgba(0, 0, 0, 0.06)',
        glow: '0 0 20px rgba(20, 184, 166, 0.25)',
        'glow-lg': '0 0 40px rgba(20, 184, 166, 0.35)',
        card: '0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.06)',
        'card-hover': '0 10px 40px rgba(0, 0, 0, 0.08)',
        'inner-glow': 'inset 0 1px 0 rgba(255, 255, 255, 0.1)',
        // simple-theme 阴影令牌（亮暗两套自动切换）
        'st-1': 'var(--st-shadow-1)',
        'st-2': 'var(--st-shadow-2)',
        'st-3': 'var(--st-shadow-3)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-primary': 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)',
        'gradient-dark': 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        'gradient-glass':
          'linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%)',
        'mesh-gradient':
          'radial-gradient(at 40% 20%, rgba(20, 184, 166, 0.12) 0px, transparent 50%), radial-gradient(at 80% 0%, rgba(6, 182, 212, 0.08) 0px, transparent 50%), radial-gradient(at 0% 50%, rgba(20, 184, 166, 0.08) 0px, transparent 50%)'
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2s linear infinite',
        glow: 'glow 2s ease-in-out infinite alternate'
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' }
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' }
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        },
        glow: {
          '0%': { boxShadow: '0 0 20px rgba(20, 184, 166, 0.25)' },
          '100%': { boxShadow: '0 0 30px rgba(20, 184, 166, 0.4)' }
        }
      },
      backdropBlur: {
        xs: '2px'
      },
      borderRadius: {
        '4xl': '2rem',
        // simple-theme 圆角令牌（跟随 --st-r-*，亮暗与强调色无关但保持单一来源）
        'st-xs': 'var(--st-r-xs)',
        'st-sm': 'var(--st-r-sm)',
        'st-md': 'var(--st-r-md)',
        'st-lg': 'var(--st-r-lg)',
        'st-xl': 'var(--st-r-xl)',
      }
    }
  },
  plugins: []
}
