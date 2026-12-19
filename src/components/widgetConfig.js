import { SunPanelPageElement } from '@sun-panel/micro-app';
import { html, css } from 'lit';
import { ACCENT_THEMES } from '../utils/themes.js';
import { BIRTHDAYS_CHANGED_EVENT, loadBirthdays } from '../utils/birthdayStore.js';

export class BirthdayWidgetConfig extends SunPanelPageElement {
  static properties = {
    spCtx: { type: Object, attribute: false },
    widgetInfo: { type: Object, state: true },
    useSystemBgColor: { type: Boolean, state: true },
    accentTheme: { type: String, state: true },
    showAge: { type: Boolean, state: true },
    showSolarDate: { type: Boolean, state: true },
    showLunarToday: { type: Boolean, state: true },
    highlightDays: { type: Number, state: true },
    birthdayCount: { type: Number, state: true },
    saving: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.widgetInfo = null;
    this.useSystemBgColor = true;
    this.accentTheme = 'coral';
    this.showAge = true;
    this.showSolarDate = true;
    this.showLunarToday = true;
    this.highlightDays = 15;
    this.birthdayCount = 0;
    this.saving = false;
    this._onBirthdaysChanged = this._handleBirthdaysChanged.bind(this);
  }

  onInitialized({ widgetInfo } = {}) {
    window.addEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    this.widgetInfo = widgetInfo || this.spCtx?.widgetInfo || { id: 0, config: {} };
    const cfg = this.widgetInfo?.config || {};
    this.useSystemBgColor = cfg.useSystemBgColor ?? true;
    this.accentTheme = cfg.accentTheme || 'coral';
    this.showAge = cfg.showAge ?? true;
    this.showSolarDate = cfg.showSolarDate ?? true;
    this.showLunarToday = cfg.showLunarToday ?? true;
    this.highlightDays = Number(cfg.highlightDays ?? 15);
    this._loadCount();
    this.requestUpdate();
  }

  onDisconnected() {
    window.removeEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    super.onDisconnected?.();
  }

  onDarkModeChanged() {
    this.requestUpdate();
  }

  onLanguageChanged() {
    this.requestUpdate();
  }

  _handleBirthdaysChanged(event) {
    const list = event?.detail?.list;
    if (Array.isArray(list)) {
      this.birthdayCount = list.length;
    } else {
      this._loadCount();
    }
  }

  async _loadCount() {
    try {
      const list = await loadBirthdays(this.spCtx);
      this.birthdayCount = list.length;
    } catch {
      this.birthdayCount = 0;
    }
  }

  _openBirthdayManager() {
    const windowApi = this.spCtx?.api?.window;
    if (!windowApi?.open) return;
    windowApi.open({
      componentName: 'birthday-main',
      title: this.t('MAIN_TITLE'),
      windowConfig: {
        width: 860,
        height: 640,
        showFullscreenBtn: true,
        resize: true,
        move: true,
      },
    });
  }

  async _handleSave() {
    if (this.saving) return;
    this.saving = true;
    try {
      const currentConfig = this.widgetInfo?.config || {};
      await this.spCtx?.api?.widget?.save({
        ...this.widgetInfo,
        config: {
          ...currentConfig,
          useSystemBgColor: this.useSystemBgColor,
          accentTheme: this.accentTheme,
          showAge: this.showAge,
          showSolarDate: this.showSolarDate,
          showLunarToday: this.showLunarToday,
          highlightDays: Math.max(0, Math.min(365, Number(this.highlightDays) || 0)),
        },
      });
    } finally {
      this.saving = false;
    }
  }

  render() {
    const darkMode = this.spCtx?.darkMode ?? false;
    const isEdit = Boolean(this.widgetInfo && this.widgetInfo.id && this.widgetInfo.id !== 0);

    return html`
      <div class="config-root ${darkMode ? 'dark' : 'light'}">
        <div class="scroll-body">
          <h1>${isEdit ? this.t('CONFIG_TITLE_EDIT') : this.t('CONFIG_TITLE_ADD')}</h1>
          <p class="subtitle">${this.t('CONFIG_SUBTITLE')}</p>

          <section class="section">
            <div class="section-title">${this.t('CONFIG_SECTION_APPEARANCE')}</div>

            <label class="toggle-row">
              <input
                type="checkbox"
                .checked=${this.useSystemBgColor}
                @change=${(e) => { this.useSystemBgColor = e.target.checked; }}
              />
              <span>${this.t('CONFIG_USE_SYSTEM_BG')}</span>
            </label>

            <div class="field-block">
              <div class="field-label">${this.t('CONFIG_ACCENT_THEME')}</div>
              <div class="theme-grid">
                ${Object.values(ACCENT_THEMES).map((theme) => html`
                  <button
                    type="button"
                    class="theme-chip ${this.accentTheme === theme.id ? 'active' : ''}"
                    @click=${() => { this.accentTheme = theme.id; }}
                  >
                    <span class="swatch" style="background: ${theme.gradient}"></span>
                    <span>${this.t(theme.labelKey)}</span>
                  </button>
                `)}
              </div>
            </div>
          </section>

          <section class="section">
            <div class="section-title">${this.t('CONFIG_SECTION_DISPLAY')}</div>

            <label class="toggle-row">
              <input
                type="checkbox"
                .checked=${this.showAge}
                @change=${(e) => { this.showAge = e.target.checked; }}
              />
              <span>${this.t('CONFIG_SHOW_AGE')}</span>
            </label>

            <label class="toggle-row">
              <input
                type="checkbox"
                .checked=${this.showSolarDate}
                @change=${(e) => { this.showSolarDate = e.target.checked; }}
              />
              <span>${this.t('CONFIG_SHOW_SOLAR_DATE')}</span>
            </label>

            <label class="toggle-row">
              <input
                type="checkbox"
                .checked=${this.showLunarToday}
                @change=${(e) => { this.showLunarToday = e.target.checked; }}
              />
              <span>${this.t('CONFIG_SHOW_LUNAR_TODAY')}</span>
            </label>

            <div class="field-block">
              <label class="field-label" for="cfg-highlight">${this.t('CONFIG_HIGHLIGHT_DAYS')}</label>
              <input
                id="cfg-highlight"
                type="number"
                min="0"
                max="365"
                .value=${String(this.highlightDays)}
                @input=${(e) => { this.highlightDays = Number(e.target.value); }}
              />
            </div>
          </section>

          <section class="section data-section">
            <div class="section-title">${this.t('CONFIG_SECTION_DATA')}</div>
            <div class="data-row">
              <span class="data-summary">${this.t('CONFIG_DATA_SUMMARY', { count: this.birthdayCount })}</span>
              <button type="button" class="btn-outline" @click=${this._openBirthdayManager}>
                ${this.t('CONFIG_OPEN_MANAGER')}
              </button>
            </div>
          </section>
        </div>

        <footer class="footer-bar">
          <button type="button" class="btn-save" ?disabled=${this.saving} @click=${this._handleSave}>
            ${isEdit ? this.t('CONFIG_BTN_SAVE') : this.t('CONFIG_BTN_CREATE')}
          </button>
        </footer>
      </div>
    `;
  }

  static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    .config-root {
      width: 100%;
      height: 100%;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    }

    .config-root.light {
      --card: rgba(255, 255, 255, 0.78);
      --input-bg: #ffffff;
      --text: #1f2329;
      --muted: #646a73;
      --border: rgba(31, 35, 41, 0.1);
      --accent: #ff6b6b;
      --gradient: linear-gradient(135deg, #ff7a7a 0%, #ff5e8a 100%);
      color: var(--text);
    }

    .config-root.dark {
      --card: rgba(32, 36, 48, 0.8);
      --input-bg: rgba(20, 23, 33, 0.9);
      --text: #f0f3f8;
      --muted: #98a2b3;
      --border: rgba(255, 255, 255, 0.1);
      --accent: #ff7a7a;
      --gradient: linear-gradient(135deg, #ff7a7a 0%, #ff5e8a 100%);
      color: var(--text);
    }

    .scroll-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding-right: 4px;
    }

    h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
    }

    .subtitle {
      margin: 4px 0 14px;
      font-size: 12px;
      color: var(--muted);
    }

    .section {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-title {
      font-size: 13px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .section-title::before {
      content: '';
      width: 3px;
      height: 13px;
      border-radius: 2px;
      background: var(--gradient);
    }

    .toggle-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--input-bg);
      border: 1px solid var(--border);
      font-size: 13px;
      cursor: pointer;
    }

    .toggle-row input {
      width: 15px;
      height: 15px;
      accent-color: var(--accent);
      margin: 0;
    }

    .field-block {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label {
      font-size: 12px;
      color: var(--muted);
      font-weight: 500;
    }

    .theme-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .theme-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--input-bg);
      color: var(--text);
      font-size: 12px;
      cursor: pointer;
    }

    .theme-chip.active {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px rgba(255, 107, 107, 0.2);
      font-weight: 600;
    }

    .swatch {
      width: 14px;
      height: 14px;
      border-radius: 50%;
    }

    .number-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .field-block input[type="number"] {
      width: 100%;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--input-bg);
      color: var(--text);
      font-size: 13px;
      outline: none;
    }

    .field-block input[type="number"]:focus {
      border-color: var(--accent);
    }

    .data-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }

    .data-summary {
      font-size: 13px;
      color: var(--muted);
    }

    .btn-outline {
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid var(--accent);
      background: transparent;
      color: var(--accent);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-outline:hover {
      background: rgba(255, 107, 107, 0.1);
    }

    .footer-bar {
      display: flex;
      justify-content: flex-end;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      flex-shrink: 0;
    }

    .btn-save {
      padding: 9px 24px;
      border-radius: 9px;
      border: none;
      background: var(--gradient);
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(255, 107, 107, 0.28);
    }

    .btn-save:hover:not(:disabled) {
      opacity: 0.94;
      transform: translateY(-1px);
    }

    .btn-save:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  `;
}
