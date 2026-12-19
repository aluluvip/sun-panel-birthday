import { SunPanelWidgetElement } from '@sun-panel/micro-app';
import { html, css } from 'lit';
import {
  formatBirthdayDate,
  getTodayInfo,
  msUntilNextMidnight,
  sortBirthdays,
} from '../utils/birthdayCalc.js';
import {
  BIRTHDAYS_CHANGED_EVENT,
  canWriteBirthdays,
  loadBirthdays,
} from '../utils/birthdayStore.js';
import { getAccentTheme } from '../utils/themes.js';

export class BirthdayWidget extends SunPanelWidgetElement {
  static properties = {
    spCtx: { type: Object, attribute: false },
    birthdays: { type: Array, state: true },
    loading: { type: Boolean, state: true },
    todayTick: { type: Number, state: true },
  };

  constructor() {
    super();
    this.birthdays = [];
    this.loading = true;
    this.todayTick = Date.now();
    this._midnightTimerId = null;
    this._onBirthdaysChanged = this._handleBirthdaysChanged.bind(this);
  }

  onInitialized() {
    window.addEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    this._fetchData();
    this._scheduleMidnightRefresh();
  }

  onDisconnected() {
    window.removeEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    this._clearMidnightTimer();
    super.onDisconnected?.();
  }

  onWidgetInfoChanged() {
    this.requestUpdate();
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
      this.birthdays = sortBirthdays(list);
      this.loading = false;
      this.requestUpdate();
    } else {
      this._fetchData();
    }
  }

  async _fetchData() {
    this.loading = true;
    try {
      const list = await loadBirthdays(this.spCtx);
      this.birthdays = sortBirthdays(list);
    } catch (err) {
      console.error('[luluvip-birthday] load failed:', err);
      this.birthdays = [];
    } finally {
      this.loading = false;
    }
  }

  _scheduleMidnightRefresh() {
    this._clearMidnightTimer();
    const delay = msUntilNextMidnight();
    const timerApi = this.spCtx?.api?.timer;
    if (timerApi?.setTimeout) {
      this._midnightTimerId = timerApi.setTimeout(() => {
        this.todayTick = Date.now();
        this.birthdays = sortBirthdays(this.birthdays);
        this._scheduleMidnightRefresh();
      }, delay);
    }
  }

  _clearMidnightTimer() {
    if (this._midnightTimerId != null) {
      const timerApi = this.spCtx?.api?.timer;
      if (timerApi?.clearTimeout) {
        timerApi.clearTimeout(this._midnightTimerId);
      }
      this._midnightTimerId = null;
    }
  }

  _getConfig() {
    const cfg = this.spCtx?.widgetInfo?.config || {};
    return {
      useSystemBgColor: cfg.useSystemBgColor ?? true,
      accentTheme: cfg.accentTheme || 'coral',
      showAge: cfg.showAge ?? true,
      showSolarDate: cfg.showSolarDate ?? true,
      showLunarToday: cfg.showLunarToday ?? true,
      highlightDays: Number(cfg.highlightDays ?? 15),
    };
  }

  _openManager(customParam = {}) {
    const windowApi = this.spCtx?.api?.window;
    if (!windowApi?.open) return;
    windowApi.open({
      componentName: 'birthday-main',
      title: this.t('MAIN_TITLE'),
      customParam,
      windowConfig: {
        width: 860,
        height: 640,
        showFullscreenBtn: true,
        resize: true,
        move: true,
      },
    });
  }

  _handleAddClick(e) {
    e.stopPropagation();
    this._openManager({ action: 'add' });
  }

  _handleManageClick(e) {
    e.stopPropagation();
    this._openManager({ action: 'list' });
  }

  _handleItemClick(e, item) {
    e.stopPropagation();
    if (canWriteBirthdays(this.spCtx)) {
      this._openManager({ action: 'edit', id: item.id });
    } else {
      this._openManager({ action: 'list' });
    }
  }

  _renderCakeIcon(size = 16) {
    return html`
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"></path>
        <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"></path>
        <path d="M2 21h20"></path>
        <path d="M7 8v3"></path>
        <path d="M12 8v3"></path>
        <path d="M17 8v3"></path>
        <path d="M7 4h.01"></path>
        <path d="M12 4h.01"></path>
        <path d="M17 4h.01"></path>
      </svg>
    `;
  }

  _renderPlusIcon(size = 13) {
    return html`
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg>
    `;
  }

  _renderEmpty(compact = false) {
    const writable = canWriteBirthdays(this.spCtx);
    return html`
      <div class="empty-state ${compact ? 'compact' : ''}" @click=${this._handleManageClick}>
        <div class="empty-icon">${this._renderCakeIcon(compact ? 22 : 28)}</div>
        <div class="empty-title">${this.t('EMPTY_TITLE')}</div>
        ${!compact && writable ? html`
          <button class="pill-btn primary" @click=${this._handleAddClick}>
            ${this._renderPlusIcon(12)} ${this.t('ADD_BIRTHDAY')}
          </button>
        ` : ''}
      </div>
    `;
  }

  _renderDaysDisplay(item, sizeClass = '') {
    if (item.isToday) {
      return html`<span class="today-badge ${sizeClass}">${this.t('TODAY_BIRTHDAY')}</span>`;
    }
    return html`
      <span class="days-num ${sizeClass}">${item.daysLeft}</span>
      <span class="days-unit">${this.t('DAYS_UNIT')}</span>
    `;
  }

  _render1x1(next, cfg, locale) {
    if (!next) return this._renderEmpty(true);
    const isUrgent = next.daysLeft <= cfg.highlightDays;
    return html`
      <div class="layout-1x1 ${isUrgent ? 'urgent' : ''}" @click=${this._handleManageClick}>
        <div class="mini-top">
          <span class="mini-icon">${this._renderCakeIcon(13)}</span>
          <span class="mini-name" title="${next.name}">${next.name}</span>
        </div>
        <div class="mini-days">${this._renderDaysDisplay(next, 'sz-sm')}</div>
        <div class="mini-date">${formatBirthdayDate(next, locale)}</div>
      </div>
    `;
  }

  /**
   * 1x2 = 1行×2列（横向宽卡片）
   */
  _render1x2(next, cfg, locale) {
    if (!next) return this._renderEmpty(true);
    const dateText = formatBirthdayDate(next, locale);
    return html`
      <div class="layout-1x2" @click=${this._handleManageClick}>
        <div class="h-left">
          <div class="h-eyebrow">
            <span class="accent-dot"></span>
            <span>${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</span>
          </div>
          <div class="h-name" title="${next.name}">${next.name}</div>
          <div class="h-meta">
            <span>${dateText}</span>
            ${cfg.showAge && next.turningAge != null ? html`<span class="meta-sep">·</span><span>${this.t('AGE_SUFFIX', { age: next.turningAge })}</span>` : ''}
          </div>
        </div>
        <div class="h-right ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
          ${this._renderDaysDisplay(next, 'sz-md')}
        </div>
      </div>
    `;
  }

  /**
   * 2x1 = 2行×1列（纵向窄卡片）：仅展示下一个生日
   */
  _render2x1(next, cfg, locale) {
    if (!next) return this._renderEmpty(true);
    return html`
      <div class="layout-2x1" @click=${this._handleManageClick}>
        <div class="v-hero">
          <div class="hero-label">${this._renderCakeIcon(18)}</div>
          <div class="v-eyebrow">${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</div>
          <div class="v-name" title="${next.name}">${next.name}</div>
          <div class="v-days ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
            ${this._renderDaysDisplay(next, 'sz-md')}
          </div>
          <div class="v-date">${formatBirthdayDate(next, locale)}</div>
          ${cfg.showAge && next.turningAge != null ? html`
            <div class="v-sub">${this.t('AGE_SUFFIX', { age: next.turningAge })}</div>
          ` : ''}
          ${cfg.showSolarDate && next.nextSolarDate ? html`
            <div class="v-sub">${next.nextSolarDate}</div>
          ` : ''}
        </div>
      </div>
    `;
  }

  _render2x2(next, rest, cfg, locale) {
    if (!next) return this._renderEmpty(false);
    const writable = canWriteBirthdays(this.spCtx);
    return html`
      <div class="layout-2x2" @click=${this._handleManageClick}>
        <div class="sq-hero">
          <div class="sq-head">
            <span class="eyebrow-tag">
              ${this._renderCakeIcon(12)}
              <span>${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</span>
            </span>
            ${writable ? html`
              <button class="icon-btn" title="${this.t('ADD_BIRTHDAY')}" @click=${this._handleAddClick}>
                ${this._renderPlusIcon(12)}
              </button>
            ` : ''}
          </div>
          <div class="sq-main">
            <div class="sq-name-col">
              <div class="sq-name" title="${next.name}">${next.name}</div>
              <div class="sq-date">
                ${formatBirthdayDate(next, locale)}
                ${cfg.showAge && next.turningAge != null ? html` · ${this.t('AGE_SUFFIX', { age: next.turningAge })}` : ''}
              </div>
            </div>
            <div class="sq-days ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
              ${this._renderDaysDisplay(next, 'sz-lg')}
            </div>
          </div>
        </div>

        ${rest.length > 0 ? html`
          <div class="sq-list">
            ${rest.slice(0, 2).map((item) => html`
              <div class="compact-row" @click=${(e) => this._handleItemClick(e, item)}>
                <div class="row-left">
                  <span class="row-name">${item.name}</span>
                  <span class="row-date">${formatBirthdayDate(item, locale)}</span>
                </div>
                <span class="row-days ${item.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
                  ${item.isToday ? this.t('TODAY_LABEL') : html`${item.daysLeft}<small>${this.t('DAYS_UNIT')}</small>`}
                </span>
              </div>
            `)}
          </div>
        ` : ''}
      </div>
    `;
  }

  _render2x4(next, rest, cfg, locale) {
    if (!next) return this._renderEmpty(false);
    const writable = canWriteBirthdays(this.spCtx);
    const visibleList = rest.slice(0, 4);

    return html`
      <div class="layout-2x4">
        <div class="split-hero" @click=${(e) => this._handleItemClick(e, next)}>
          <div class="hero-eyebrow">${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</div>
          <div class="hero-name" title="${next.name}">${next.name}</div>
          <div class="hero-days ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
            ${this._renderDaysDisplay(next, 'sz-xl')}
          </div>
          <div class="hero-date">
            <span>${formatBirthdayDate(next, locale)}</span>
            ${cfg.showAge && next.turningAge != null ? html`<span class="meta-sep">·</span><span>${this.t('AGE_SUFFIX', { age: next.turningAge })}</span>` : ''}
          </div>
          ${cfg.showSolarDate && next.nextSolarDate ? html`
            <div class="hero-solar">${next.nextSolarDate}</div>
          ` : ''}
          ${writable ? html`
            <div class="hero-actions">
              <button class="pill-btn primary" @click=${this._handleAddClick}>
                ${this._renderPlusIcon(11)} ${this.t('ADD_BIRTHDAY')}
              </button>
            </div>
          ` : ''}
        </div>

        <div class="split-list">
          ${visibleList.length === 0 ? html`
            <div class="list-empty">${this.t('EMPTY_HINT')}</div>
          ` : visibleList.map((item) => html`
            <div class="list-row" @click=${(e) => this._handleItemClick(e, item)}>
              <div class="row-info">
                <span class="row-name">${item.name}</span>
                <span class="row-date">${formatBirthdayDate(item, locale)}</span>
                ${cfg.showAge && item.turningAge != null ? html`<span class="row-age">${this.t('AGE_SUFFIX', { age: item.turningAge })}</span>` : ''}
              </div>
              <div class="row-days ${item.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
                ${item.isToday ? html`<span class="today-pill">${this.t('TODAY_LABEL')}</span>` : html`${item.daysLeft}<small>${this.t('DAYS_UNIT')}</small>`}
              </div>
            </div>
          `)}
        </div>
      </div>
    `;
  }

  _render4x4(next, rest, cfg, locale) {
    if (!next) return this._renderEmpty(false);
    const today = getTodayInfo(new Date(this.todayTick));
    const writable = canWriteBirthdays(this.spCtx);
    const visibleList = rest.slice(0, 5);

    return html`
      <div class="layout-4x4">
        <div class="lg-header">
          <div class="lg-title-group">
            <span class="lg-icon">${this._renderCakeIcon(18)}</span>
            <div>
              <div class="lg-title">${this.t('APP_NAME')}</div>
              ${cfg.showLunarToday ? html`
                <div class="lg-today">${today.solarText} · ${today.lunarShortText}</div>
              ` : ''}
            </div>
          </div>
          <div class="lg-actions">
            ${writable ? html`
              <button class="pill-btn primary" @click=${this._handleAddClick}>
                ${this._renderPlusIcon(12)} ${this.t('ADD_BIRTHDAY')}
              </button>
            ` : ''}
            <button class="pill-btn" @click=${this._handleManageClick}>
              ${this.t('MANAGE_BIRTHDAYS')}
            </button>
          </div>
        </div>

        <div class="lg-hero" @click=${(e) => this._handleItemClick(e, next)}>
          <div class="lg-hero-left">
            <div class="hero-eyebrow">${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</div>
            <div class="lg-hero-name">${next.name}</div>
            <div class="lg-hero-meta">
              <span class="cal-tag">${next.isLunar ? this.t('LUNAR_TAG') : this.t('SOLAR_TAG')}</span>
              <span>${formatBirthdayDate(next, locale)}</span>
              ${cfg.showSolarDate && next.nextSolarDate ? html`<span class="meta-sep">·</span><span>${next.nextSolarDate}</span>` : ''}
              ${cfg.showAge && next.turningAge != null ? html`<span class="meta-sep">·</span><span>${this.t('TURNING_AGE', { age: next.turningAge })}</span>` : ''}
            </div>
          </div>
          <div class="lg-hero-days ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
            ${this._renderDaysDisplay(next, 'sz-xl')}
          </div>
        </div>

        <div class="lg-list">
          ${visibleList.map((item) => html`
            <div class="list-row" @click=${(e) => this._handleItemClick(e, item)}>
              <div class="row-info">
                <span class="row-name">${item.name}</span>
                <span class="row-date">${formatBirthdayDate(item, locale)}</span>
                ${cfg.showSolarDate && item.nextSolarDate ? html`<span class="row-solar">${item.nextSolarDate}</span>` : ''}
                ${cfg.showAge && item.turningAge != null ? html`<span class="row-age">${this.t('AGE_SUFFIX', { age: item.turningAge })}</span>` : ''}
              </div>
              <div class="row-days ${item.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
                ${item.isToday ? html`<span class="today-pill">${this.t('TODAY_LABEL')}</span>` : html`${item.daysLeft}<small>${this.t('DAYS_UNIT')}</small>`}
              </div>
            </div>
          `)}
        </div>
      </div>
    `;
  }

  _render1xfull(next, rest, cfg, locale) {
    if (!next) return this._renderEmpty(false);
    const writable = canWriteBirthdays(this.spCtx);
    const visibleList = rest.slice(0, 5);
    return html`
      <div class="layout-1xfull">
        <div class="full-hero" @click=${(e) => this._handleItemClick(e, next)}>
          <div class="full-hero-info">
            <div class="hero-eyebrow">${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('NEXT_BIRTHDAY')}</div>
            <div class="full-hero-name" title="${next.name}">${next.name}</div>
            <div class="full-hero-date">
              ${formatBirthdayDate(next, locale)}
              ${cfg.showSolarDate && next.nextSolarDate ? html` · ${next.nextSolarDate}` : ''}
            </div>
          </div>
          <div class="full-hero-days ${next.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
            ${this._renderDaysDisplay(next, 'sz-md')}
          </div>
        </div>

        <div class="full-strip">
          ${visibleList.map((item) => html`
            <div class="strip-card" @click=${(e) => this._handleItemClick(e, item)}>
              <div class="strip-name" title="${item.name}">${item.name}</div>
              <div class="strip-days ${item.daysLeft <= cfg.highlightDays ? 'urgent' : ''}">
                ${item.isToday ? this.t('TODAY_LABEL') : html`${item.daysLeft}<small>${this.t('DAYS_UNIT')}</small>`}
              </div>
              <div class="strip-date">${formatBirthdayDate(item, locale)}</div>
            </div>
          `)}
        </div>

        <div class="full-actions">
          ${writable ? html`
            <button class="pill-btn primary" @click=${this._handleAddClick}>
              ${this._renderPlusIcon(11)} ${this.t('ADD_BIRTHDAY')}
            </button>
          ` : ''}
          <button class="pill-btn" @click=${this._handleManageClick}>
            ${this.t('VIEW_ALL')}
          </button>
        </div>
      </div>
    `;
  }

  render() {
    const darkMode = this.spCtx?.darkMode ?? false;
    const gridSize = this.spCtx?.widgetInfo?.gridSize || '2x4';
    const locale = this.spCtx?.language || 'zh-CN';
    const cfg = this._getConfig();
    const theme = getAccentTheme(cfg.accentTheme);

    const next = this.birthdays[0] || null;
    const rest = this.birthdays.slice(1);

    const bgStyle = cfg.useSystemBgColor
      ? 'transparent'
      : (darkMode ? theme.darkBg : theme.lightBg);

    const textColor = cfg.useSystemBgColor
      ? (darkMode ? '#f5f7fa' : '#ffffff')
      : (darkMode ? '#f5f7fa' : '#1f2329');

    const mutedColor = cfg.useSystemBgColor
      ? 'rgba(255, 255, 255, 0.72)'
      : (darkMode ? 'rgba(245, 247, 250, 0.65)' : 'rgba(31, 35, 41, 0.62)');

    const surfaceBg = cfg.useSystemBgColor
      ? 'rgba(255, 255, 255, 0.1)'
      : (darkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.72)');

    const borderColor = cfg.useSystemBgColor
      ? 'rgba(255, 255, 255, 0.14)'
      : (darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(31, 35, 41, 0.08)');

    let content = '';
    if (this.loading) {
      content = html`<div class="loading-box">${this.t('LOADING')}</div>`;
    } else if (gridSize === '1x1') {
      content = this._render1x1(next, cfg, locale);
    } else if (gridSize === '1x2') {
      content = this._render1x2(next, cfg, locale);
    } else if (gridSize === '2x1') {
      content = this._render2x1(next, cfg, locale);
    } else if (gridSize === '2x2') {
      content = this._render2x2(next, rest, cfg, locale);
    } else if (gridSize === '4x4') {
      content = this._render4x4(next, rest, cfg, locale);
    } else if (gridSize === '1xfull') {
      content = this._render1xfull(next, rest, cfg, locale);
    } else {
      content = this._render2x4(next, rest, cfg, locale);
    }

    return html`
      <div
        class="widget-root"
        style="
          background: ${bgStyle};
          --sp-text: ${textColor};
          --sp-muted: ${mutedColor};
          --sp-surface: ${surfaceBg};
          --sp-border: ${borderColor};
          --sp-accent: ${theme.accent};
          --sp-accent-soft: ${theme.accentSoft};
          --sp-gradient: ${theme.gradient};
        "
      >
        ${content}
      </div>
    `;
  }

  static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      user-select: none;
    }

    * {
      box-sizing: border-box;
    }

    .widget-root {
      width: 100%;
      height: 100%;
      color: var(--sp-text);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
      overflow: hidden;
      position: relative;
    }

    .loading-box {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      color: var(--sp-muted);
    }

    .empty-state {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px;
      text-align: center;
      cursor: pointer;
    }

    .empty-icon {
      color: var(--sp-accent);
      opacity: 0.9;
    }

    .empty-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--sp-text);
    }

    .empty-state.compact .empty-title {
      font-size: 11px;
    }

    .days-num {
      font-weight: 800;
      line-height: 1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }

    .days-num.sz-sm { font-size: 26px; }
    .days-num.sz-md { font-size: 30px; }
    .days-num.sz-lg { font-size: 36px; }
    .days-num.sz-xl { font-size: 42px; }

    .days-unit {
      font-size: 12px;
      font-weight: 500;
      color: var(--sp-muted);
      margin-left: 2px;
    }

    .urgent .days-num,
    .urgent.row-days {
      color: var(--sp-accent);
    }

    .today-badge {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--sp-gradient);
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
    }

    .today-badge.sz-sm {
      padding: 2px 7px;
      font-size: 11px;
    }

    .today-pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--sp-gradient);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
    }

    .meta-sep {
      opacity: 0.55;
      margin: 0 3px;
    }

    .pill-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface);
      color: var(--sp-text);
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      transition: transform 0.15s ease, opacity 0.15s ease, background 0.15s ease;
      white-space: nowrap;
    }

    .pill-btn:hover {
      transform: translateY(-1px);
      opacity: 0.92;
    }

    .pill-btn.primary {
      background: var(--sp-gradient);
      border-color: transparent;
      color: #ffffff;
    }

    .icon-btn {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface);
      color: var(--sp-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: transform 0.15s ease;
    }

    .icon-btn:hover {
      transform: scale(1.06);
      border-color: var(--sp-accent);
      color: var(--sp-accent);
    }

    /* 1x1 */
    .layout-1x1 {
      width: 100%;
      height: 100%;
      padding: 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      cursor: pointer;
    }

    .mini-top {
      display: flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
    }

    .mini-icon {
      color: var(--sp-accent);
      display: inline-flex;
      flex-shrink: 0;
    }

    .mini-name {
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .mini-days {
      display: flex;
      align-items: baseline;
      justify-content: center;
    }

    .mini-date {
      font-size: 10px;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    /* 1x2 = 1行×2列（横向宽卡片） */
    .layout-1x2 {
      width: 100%;
      height: 100%;
      padding: 8px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      cursor: pointer;
    }

    .h-left {
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
    }

    .h-eyebrow {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      line-height: 1.2;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    .accent-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--sp-accent);
      flex-shrink: 0;
    }

    .h-name {
      font-size: 15px;
      font-weight: 700;
      line-height: 1.25;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .h-meta {
      font-size: 11px;
      line-height: 1.2;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    .h-right {
      display: flex;
      align-items: baseline;
      flex-shrink: 0;
    }

    /* 2x1 = 2行×1列（纵向窄卡片，仅下一个生日） */
    .layout-2x1 {
      width: 100%;
      height: 100%;
      padding: 12px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .v-hero {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .hero-label {
      color: var(--sp-accent);
      display: inline-flex;
      margin-bottom: 2px;
    }

    .v-eyebrow {
      font-size: 10px;
      font-weight: 600;
      color: var(--sp-accent);
      line-height: 1.2;
      white-space: nowrap;
    }

    .v-name {
      font-size: 15px;
      font-weight: 700;
      line-height: 1.25;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .v-days {
      display: flex;
      align-items: baseline;
      justify-content: center;
      margin: 4px 0;
    }

    .v-date {
      font-size: 11px;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    .v-sub {
      font-size: 10px;
      color: var(--sp-muted);
      opacity: 0.78;
      white-space: nowrap;
    }

    /* 2x2 */
    .layout-2x2 {
      width: 100%;
      height: 100%;
      padding: 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
    }

    .sq-hero {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .sq-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .eyebrow-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      color: var(--sp-accent);
    }

    .sq-main {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
    }

    .sq-name-col {
      min-width: 0;
    }

    .sq-name {
      font-size: 17px;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sq-date {
      font-size: 11px;
      color: var(--sp-muted);
      margin-top: 2px;
    }

    .sq-days {
      display: flex;
      align-items: baseline;
      flex-shrink: 0;
    }

    .sq-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      border-top: 1px solid var(--sp-border);
      padding-top: 6px;
    }

    .compact-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 7px;
      border-radius: 7px;
      background: var(--sp-surface);
      font-size: 12px;
      transition: background 0.15s ease;
    }

    .compact-row:hover {
      background: var(--sp-accent-soft);
    }

    .row-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    /* 2x4 (signature luluvip split layout) */
    .layout-2x4 {
      width: 100%;
      height: 100%;
      padding: 8px;
      display: grid;
      grid-template-columns: minmax(138px, 0.88fr) 1.72fr;
      gap: 8px;
    }

    .split-hero {
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      border-radius: 12px;
      padding: 8px 6px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-evenly;
      text-align: center;
      gap: 1px;
      cursor: pointer;
      overflow: hidden;
    }

    .split-hero .days-num.sz-xl {
      font-size: 30px;
    }

    .hero-eyebrow {
      font-size: 11px;
      line-height: 1.2;
      font-weight: 600;
      color: var(--sp-accent);
      letter-spacing: 0.02em;
      flex-shrink: 0;
    }

    .hero-name {
      font-size: 15px;
      line-height: 1.25;
      font-weight: 700;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .hero-days {
      display: flex;
      align-items: baseline;
      justify-content: center;
      flex-shrink: 0;
    }

    .hero-date {
      font-size: 11px;
      line-height: 1.2;
      color: var(--sp-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .hero-solar {
      font-size: 10px;
      line-height: 1.2;
      color: var(--sp-muted);
      opacity: 0.8;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .hero-actions {
      display: flex;
      flex-wrap: nowrap;
      justify-content: center;
      gap: 4px;
      margin-top: 3px;
      max-width: 100%;
      flex-shrink: 0;
    }

    .hero-actions .pill-btn {
      padding: 3px 6px;
      font-size: 10px;
      gap: 2px;
    }

    .split-list {
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      border-radius: 12px;
      padding: 4px 8px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      min-width: 0;
      container: bday-list / inline-size;
    }

    @container bday-list (max-width: 215px) {
      .row-age {
        display: none;
      }
    }

    .split-list .list-row,
    .lg-list .list-row {
      flex: 1;
      min-height: 0;
      padding: 0 6px;
    }

    .list-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 6px;
      border-bottom: 1px solid var(--sp-border);
      border-radius: 6px;
      cursor: pointer;
      transition: background 0.15s ease;
      gap: 4px;
    }

    .list-row:last-child {
      border-bottom: none;
    }

    .list-row:hover {
      background: var(--sp-accent-soft);
    }

    .row-info {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
      overflow: hidden;
    }

    .row-name {
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      flex-shrink: 0;
      max-width: 84px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .row-date {
      font-size: 11px;
      color: var(--sp-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .row-solar {
      font-size: 11px;
      color: var(--sp-muted);
      opacity: 0.72;
      white-space: nowrap;
      flex-shrink: 1;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .row-age {
      font-size: 10px;
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      color: var(--sp-muted);
      white-space: nowrap;
      flex-shrink: 1;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .row-days {
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
      margin-left: 4px;
    }

    .row-days small {
      font-size: 10px;
      font-weight: 500;
      color: var(--sp-muted);
      margin-left: 2px;
    }

    .list-empty {
      margin: auto;
      font-size: 12px;
      color: var(--sp-muted);
      text-align: center;
    }

    /* 4x4 */
    .layout-4x4 {
      width: 100%;
      height: 100%;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .lg-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .lg-title-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .lg-icon {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: var(--sp-accent-soft);
      color: var(--sp-accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .lg-title {
      font-size: 15px;
      font-weight: 700;
    }

    .lg-today {
      font-size: 11px;
      color: var(--sp-muted);
    }

    .lg-actions {
      display: flex;
      gap: 6px;
    }

    .lg-hero {
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      cursor: pointer;
    }

    .lg-hero-name {
      font-size: 20px;
      font-weight: 700;
      margin: 2px 0;
    }

    .lg-hero-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      font-size: 12px;
      color: var(--sp-muted);
    }

    .cal-tag {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 4px;
      background: var(--sp-accent-soft);
      color: var(--sp-accent);
      font-weight: 600;
    }

    .lg-hero-days {
      display: flex;
      align-items: baseline;
      flex-shrink: 0;
    }

    .lg-list {
      flex: 1;
      min-height: 0;
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      border-radius: 12px;
      padding: 4px 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    /* 1xfull = 1行×全屏宽（固定5条预告，垂直不裁切） */
    .layout-1xfull {
      width: 100%;
      height: 100%;
      padding: 6px 10px;
      display: flex;
      align-items: stretch;
      gap: 10px;
      overflow: hidden;
    }

    .full-hero {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 4px 12px;
      border-radius: 10px;
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      flex-shrink: 0;
      cursor: pointer;
      height: 100%;
    }

    .full-hero-info {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 1px;
      min-width: 0;
    }

    .full-hero-name {
      font-size: 14px;
      font-weight: 700;
      line-height: 1.2;
      white-space: nowrap;
    }

    .full-hero-date {
      font-size: 10px;
      line-height: 1.2;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    .full-hero-days {
      display: flex;
      align-items: baseline;
      flex-shrink: 0;
    }

    .full-hero-days .days-num.sz-md {
      font-size: 26px;
    }

    .full-strip {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
      overflow: hidden;
    }

    .strip-card {
      height: 100%;
      min-width: 0;
      padding: 4px 8px;
      border-radius: 10px;
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      cursor: pointer;
      overflow: hidden;
      transition: border-color 0.15s ease, background 0.15s ease;
    }

    .strip-card:hover {
      border-color: var(--sp-accent);
      background: var(--sp-accent-soft);
    }

    .strip-name {
      font-size: 11px;
      line-height: 1.2;
      font-weight: 600;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .strip-days {
      font-size: 15px;
      line-height: 1.15;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .strip-days small {
      font-size: 10px;
      font-weight: 500;
      color: var(--sp-muted);
      margin-left: 1px;
    }

    .strip-date {
      font-size: 10px;
      line-height: 1.2;
      color: var(--sp-muted);
      white-space: nowrap;
    }

    .full-actions {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      flex-shrink: 0;
      height: 100%;
    }

    .full-actions .pill-btn {
      padding: 4px 10px;
      font-size: 11px;
    }
  `;
}
