/**
 * 小部件主题配色预设
 */

export const ACCENT_THEMES = {
  coral: {
    id: 'coral',
    labelKey: 'THEME_CORAL',
    accent: '#ff6b6b',
    accentSoft: 'rgba(255, 107, 107, 0.16)',
    gradient: 'linear-gradient(135deg, #ff7a7a 0%, #ff5e8a 100%)',
    lightBg: 'linear-gradient(135deg, #fff5f5 0%, #fff0f6 100%)',
    darkBg: 'linear-gradient(135deg, rgba(44, 30, 38, 0.92) 0%, rgba(28, 24, 34, 0.94) 100%)',
  },
  ocean: {
    id: 'ocean',
    labelKey: 'THEME_OCEAN',
    accent: '#3b9eff',
    accentSoft: 'rgba(59, 158, 255, 0.16)',
    gradient: 'linear-gradient(135deg, #4facfe 0%, #00c6fb 100%)',
    lightBg: 'linear-gradient(135deg, #f0f7ff 0%, #edfaff 100%)',
    darkBg: 'linear-gradient(135deg, rgba(24, 36, 52, 0.92) 0%, rgba(20, 28, 42, 0.94) 100%)',
  },
  violet: {
    id: 'violet',
    labelKey: 'THEME_VIOLET',
    accent: '#8b6eff',
    accentSoft: 'rgba(139, 110, 255, 0.16)',
    gradient: 'linear-gradient(135deg, #8e72ff 0%, #c06cff 100%)',
    lightBg: 'linear-gradient(135deg, #f5f2ff 0%, #fbf2ff 100%)',
    darkBg: 'linear-gradient(135deg, rgba(35, 28, 54, 0.92) 0%, rgba(24, 22, 38, 0.94) 100%)',
  },
  amber: {
    id: 'amber',
    labelKey: 'THEME_AMBER',
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.18)',
    gradient: 'linear-gradient(135deg, #ffb347 0%, #ff8c42 100%)',
    lightBg: 'linear-gradient(135deg, #fffaf0 0%, #fff4e5 100%)',
    darkBg: 'linear-gradient(135deg, rgba(46, 36, 22, 0.92) 0%, rgba(30, 25, 20, 0.94) 100%)',
  },
  emerald: {
    id: 'emerald',
    labelKey: 'THEME_EMERALD',
    accent: '#10b981',
    accentSoft: 'rgba(16, 185, 129, 0.16)',
    gradient: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
    lightBg: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf9 100%)',
    darkBg: 'linear-gradient(135deg, rgba(20, 42, 36, 0.92) 0%, rgba(18, 30, 28, 0.94) 100%)',
  },
};

export function getAccentTheme(themeId) {
  return ACCENT_THEMES[themeId] || ACCENT_THEMES.coral;
}
