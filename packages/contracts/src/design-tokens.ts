/**
 * @jingyun/contracts · 设计令牌(从原型 v0.4 的 CSS 变量抽取,前端唯一视觉事实)
 * Tailwind 配置与 packages/ui 均从此导入;禁止在组件内写裸十六进制色值
 */
export const colors = {
  bg: '#F4F6FB', card: '#FFFFFF',
  text: '#1E2A44', text2: '#5B6B86', text3: '#94A3B8',
  primary: '#4F6BF5', primaryDeep: '#3B53D6', primarySoft: '#EEF1FE',
  orange: '#FF8A3D', orangeSoft: '#FFF1E6',
  green: '#10B981', greenSoft: '#E7F8F1',
  red: '#F25555', redSoft: '#FEECEC',
  violet: '#8B5CF6', violetSoft: '#F1EBFE',
  line: '#E6EAF2',
} as const;

export const radius = { lg: '16px', md: '12px', pill: '999px' } as const;
export const shadow = { card: '0 1px 3px rgba(30,42,68,.06), 0 10px 30px rgba(30,42,68,.06)' } as const;
export const font = {
  sans: '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,-apple-system,sans-serif',
  mono: '"SF Mono","JetBrains Mono",Consolas,"Courier New",monospace',
} as const;
/** 平板触控规范:可点击目标最小高度 */
export const touch = { minTarget: 44 } as const;
/** AI 功能统一标识色(紫),激励/告警用橙,正确/掌握用绿 —— 与原型一致,克制使用 */
export const semantic = { ai: colors.violet, incentive: colors.orange, success: colors.green, danger: colors.red } as const;

/** Stage 3 C-3:动态 HTML PPT 三套自选皮肤与演算白板画布令牌(供 DualModeLessonPlayer 注入 CSS 变量,组件内零裸色值) */
export const slideSkins = {
  academic: {
    label: '清爽学院蓝',
    bg: '#FFFFFF',
    bgSub: '#F0F6FF',
    card: '#FFFFFF',
    border: '#DBEAFE',
    line: '#E2E8F0',
    ink: '#0F172A',
    muted: '#475569',
    accent: '#1D4ED8',
    accentSoft: '#EFF6FF',
    warn: '#DC2626',
    warnSoft: '#FEF2F2',
    ok: '#059669',
    okSoft: '#ECFDF5',
    gold: '#D97706',
    goldSoft: '#FFFBEB',
    gridDot: 'rgba(203,213,225,0.65)',
  },
  chalk: {
    label: '沉浸黑板风',
    bg: '#13221C',
    bgSub: '#1A2E26',
    card: '#1B3128',
    border: '#2D4F41',
    line: '#28463A',
    ink: '#F8FAFC',
    muted: '#A7F3D0',
    accent: '#FBBF24',
    accentSoft: 'rgba(251,191,36,0.16)',
    warn: '#FB7185',
    warnSoft: 'rgba(251,113,133,0.16)',
    ok: '#34D399',
    okSoft: 'rgba(52,211,153,0.16)',
    gold: '#38BDF8',
    goldSoft: 'rgba(56,189,248,0.16)',
    gridDot: 'rgba(255,255,255,0.09)',
  },
  paper: {
    label: '暖纸讲义风',
    bg: '#FBF8F1',
    bgSub: '#F4EFE2',
    card: '#FFFDF9',
    border: '#E6DCC8',
    line: '#E5DEC9',
    ink: '#26221E',
    muted: '#6B6257',
    accent: '#B45309',
    accentSoft: '#FEF3C7',
    warn: '#BE123C',
    warnSoft: '#FFE4E6',
    ok: '#15803D',
    okSoft: '#DCFCE7',
    gold: '#1D4ED8',
    goldSoft: '#DBEAFE',
    gridDot: 'rgba(180,160,120,0.22)',
  },
  board: {
    bg: '#FCFBF7',
    card: '#FFFFFF',
    activeBg: '#FFFBEB',
    ink: '#1E293B',
    muted: '#64748B',
    border: '#334155',
    circle: '#DC2626',
    circleSoft: 'rgba(254,226,226,0.48)',
    gridDot: '#D6D3CD',
  },
} as const;
