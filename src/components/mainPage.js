import { SunPanelPageElement } from '@sun-panel/micro-app';
import { html, css } from 'lit';
import {
  calculateBirthdayCountdown,
  formatBirthdayDate,
  getSolarMonthDays,
  getTodayInfo,
  sortBirthdays,
} from '../utils/birthdayCalc.js';
import {
  BIRTHDAYS_CHANGED_EVENT,
  canWriteBirthdays,
  deleteBirthday,
  loadBirthdays,
  mergeSampleBirthdays,
  normalizeBirthdayList,
  saveBirthdays,
  upsertBirthday,
} from '../utils/birthdayStore.js';

export class BirthdayMainPage extends SunPanelPageElement {
  static properties = {
    spCtx: { type: Object, attribute: false },
    birthdays: { type: Array, state: true },
    loading: { type: Boolean, state: true },
    saving: { type: Boolean, state: true },
    searchText: { type: String, state: true },
    calendarFilter: { type: String, state: true },
    viewMode: { type: String, state: true }, // 'list' | 'form' | 'import'
    editingId: { type: String, state: true },
    formName: { type: String, state: true },
    formYear: { type: String, state: true },
    formMonth: { type: Number, state: true },
    formDay: { type: Number, state: true },
    formIsLunar: { type: Boolean, state: true },
    formIsLeapMonth: { type: Boolean, state: true },
    formNote: { type: String, state: true },
    importText: { type: String, state: true },
    importMode: { type: String, state: true }, // 'merge' | 'replace'
    toastMsg: { type: String, state: true },
    toastType: { type: String, state: true },
    confirmTarget: { type: Object, state: true },
  };

  constructor() {
    super();
    this.birthdays = [];
    this.loading = true;
    this.saving = false;
    this.searchText = '';
    this.calendarFilter = 'all';
    this.viewMode = 'list';
    this.editingId = '';
    this.formName = '';
    this.formYear = '';
    this.formMonth = 1;
    this.formDay = 1;
    this.formIsLunar = true;
    this.formIsLeapMonth = false;
    this.formNote = '';
    this.importText = '';
    this.importMode = 'merge';
    this.toastMsg = '';
    this.toastType = 'info';
    this.confirmTarget = null;
    this._toastTimerId = null;
    this._onBirthdaysChanged = this._handleExternalChange.bind(this);
  }

  async onInitialized({ customParam } = {}) {
    window.addEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    await this._loadList();

    const writable = canWriteBirthdays(this.spCtx);
    if (writable && customParam?.action === 'add') {
      this._openAddForm();
    } else if (writable && customParam?.action === 'edit' && customParam?.id) {
      const target = this.birthdays.find((b) => b.id === customParam.id);
      if (target) {
        this._openEditForm(target);
      }
    }
  }

  onDisconnected() {
    window.removeEventListener(BIRTHDAYS_CHANGED_EVENT, this._onBirthdaysChanged);
    this._clearToastTimer();
    super.onDisconnected?.();
  }

  onDarkModeChanged() {
    this.requestUpdate();
  }

  onLanguageChanged() {
    this.requestUpdate();
  }

  _handleExternalChange(event) {
    const list = event?.detail?.list;
    if (Array.isArray(list)) {
      this.birthdays = sortBirthdays(list);
      this.loading = false;
    }
  }

  async _loadList() {
    this.loading = true;
    try {
      const list = await loadBirthdays(this.spCtx);
      this.birthdays = sortBirthdays(list);
    } catch (err) {
      this._showToast(this.t('ERR_SAVE_FAILED', { msg: err?.message || 'unknown' }), 'error');
    } finally {
      this.loading = false;
    }
  }

  _clearToastTimer() {
    if (this._toastTimerId != null) {
      if (this.spCtx?.api?.timer?.clearTimeout) {
        this.spCtx.api.timer.clearTimeout(this._toastTimerId);
      }
      this._toastTimerId = null;
    }
  }

  _showToast(msg, type = 'success') {
    this._clearToastTimer();
    this.toastMsg = msg;
    this.toastType = type;
    const timerApi = this.spCtx?.api?.timer;
    if (timerApi?.setTimeout) {
      this._toastTimerId = timerApi.setTimeout(() => {
        this.toastMsg = '';
        this._toastTimerId = null;
      }, 2800);
    }
  }

  _openAddForm() {
    const today = new Date();
    this.editingId = '';
    this.formName = '';
    this.formYear = '';
    this.formMonth = today.getMonth() + 1;
    this.formDay = today.getDate();
    this.formIsLunar = true;
    this.formIsLeapMonth = false;
    this.formNote = '';
    this.viewMode = 'form';
  }

  _openEditForm(item) {
    this.editingId = item.id;
    this.formName = item.name;
    this.formYear = item.year ? String(item.year) : '';
    this.formMonth = Number(item.month);
    this.formDay = Number(item.day);
    this.formIsLunar = Boolean(item.isLunar);
    this.formIsLeapMonth = Boolean(item.isLeapMonth);
    this.formNote = item.note || '';
    this.viewMode = 'form';
  }

  _openImportView() {
    const clean = this.birthdays.map(({ name, year, month, day, isLunar, isLeapMonth, note }) => ({
      name,
      year: year || null,
      month,
      day,
      isLunar,
      isLeapMonth: Boolean(isLeapMonth),
      note: note || '',
    }));
    this.importText = JSON.stringify(clean, null, 2);
    this.importMode = 'merge';
    this.viewMode = 'import';
  }

  _getMaxDaysForForm() {
    if (this.formIsLunar) return 30;
    const yearNum = Number(this.formYear) || 2024;
    return getSolarMonthDays(yearNum, this.formMonth);
  }

  _handleMonthChange(e) {
    this.formMonth = Number(e.target.value);
    const maxDay = this._getMaxDaysForForm();
    if (this.formDay > maxDay) {
      this.formDay = maxDay;
    }
  }

  _handleCalendarToggle(isLunar) {
    this.formIsLunar = isLunar;
    if (!isLunar) {
      this.formIsLeapMonth = false;
    }
    const maxDay = this._getMaxDaysForForm();
    if (this.formDay > maxDay) {
      this.formDay = maxDay;
    }
  }

  async _handleFormSubmit(e) {
    e.preventDefault();
    if (this.saving) return;

    const name = this.formName.trim();
    if (!name) {
      this._showToast(this.t('ERR_NAME_REQUIRED'), 'error');
      return;
    }
    if (!this.formMonth || !this.formDay) {
      this._showToast(this.t('ERR_DATE_INVALID'), 'error');
      return;
    }

    this.saving = true;
    try {
      const payload = {
        id: this.editingId || undefined,
        name,
        year: this.formYear.trim() ? Number(this.formYear.trim()) : null,
        month: Number(this.formMonth),
        day: Number(this.formDay),
        isLunar: this.formIsLunar,
        isLeapMonth: this.formIsLunar ? this.formIsLeapMonth : false,
        note: this.formNote.trim(),
      };
      const updated = await upsertBirthday(this.spCtx, this.birthdays, payload);
      this.birthdays = sortBirthdays(updated);
      this.viewMode = 'list';
      this._showToast(this.t('MSG_SAVED'), 'success');
    } catch (err) {
      this._showToast(this.t('ERR_SAVE_FAILED', { msg: err?.message || 'unknown' }), 'error');
    } finally {
      this.saving = false;
    }
  }

  _requestDelete(item) {
    this.confirmTarget = { type: 'delete', item };
  }

  _requestLoadSample() {
    this.confirmTarget = { type: 'sample' };
  }

  async _confirmAction() {
    const target = this.confirmTarget;
    this.confirmTarget = null;
    if (!target) return;

    this.saving = true;
    try {
      if (target.type === 'delete' && target.item) {
        const updated = await deleteBirthday(this.spCtx, this.birthdays, target.item.id);
        this.birthdays = sortBirthdays(updated);
        if (this.viewMode === 'form' && this.editingId === target.item.id) {
          this.viewMode = 'list';
        }
        this._showToast(this.t('MSG_DELETED', { name: target.item.name }), 'success');
      } else if (target.type === 'sample') {
        const { list, addedCount } = await mergeSampleBirthdays(this.spCtx, this.birthdays);
        this.birthdays = sortBirthdays(list);
        this._showToast(this.t('MSG_SAMPLE_LOADED', { count: addedCount }), 'success');
      }
    } catch (err) {
      this._showToast(this.t('ERR_SAVE_FAILED', { msg: err?.message || 'unknown' }), 'error');
    } finally {
      this.saving = false;
    }
  }

  async _handleCopyJson() {
    try {
      await navigator.clipboard.writeText(this.importText);
      this._showToast(this.t('MSG_EXPORTED'), 'success');
    } catch {
      this._showToast(this.t('MSG_EXPORTED'), 'info');
    }
  }

  async _handleDoImport() {
    if (this.saving) return;
    let parsed;
    try {
      parsed = JSON.parse(this.importText);
    } catch {
      this._showToast(this.t('ERR_IMPORT_INVALID'), 'error');
      return;
    }
    const items = normalizeBirthdayList(parsed);
    if (!Array.isArray(parsed) || (parsed.length > 0 && items.length === 0)) {
      this._showToast(this.t('ERR_IMPORT_INVALID'), 'error');
      return;
    }

    this.saving = true;
    try {
      let nextList;
      if (this.importMode === 'replace') {
        nextList = items;
      } else {
        const existingNames = new Set(this.birthdays.map((b) => b.name.trim()));
        const additions = items.filter((b) => !existingNames.has(b.name.trim()));
        nextList = [...this.birthdays, ...additions];
      }
      const saved = await saveBirthdays(this.spCtx, nextList);
      this.birthdays = sortBirthdays(saved);
      this.viewMode = 'list';
      this._showToast(this.t('MSG_IMPORTED', { count: items.length }), 'success');
    } catch (err) {
      this._showToast(this.t('ERR_SAVE_FAILED', { msg: err?.message || 'unknown' }), 'error');
    } finally {
      this.saving = false;
    }
  }

  _getFilteredBirthdays() {
    const q = this.searchText.trim().toLowerCase();
    return this.birthdays.filter((item) => {
      if (this.calendarFilter === 'lunar' && !item.isLunar) return false;
      if (this.calendarFilter === 'solar' && item.isLunar) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q)
        || (item.note && item.note.toLowerCase().includes(q))
        || (item.lunarDateText && item.lunarDateText.toLowerCase().includes(q))
      );
    });
  }

  _renderFormPreview() {
    if (!this.formMonth || !this.formDay) return '';
    const preview = calculateBirthdayCountdown({
      name: this.formName || 'Preview',
      year: this.formYear ? Number(this.formYear) : null,
      month: this.formMonth,
      day: this.formDay,
      isLunar: this.formIsLunar,
      isLeapMonth: this.formIsLeapMonth,
    });
    const text = preview.isToday
      ? this.t('NEXT_CELEBRATION_TODAY')
      : this.t('NEXT_CELEBRATION_PREVIEW', {
        date: preview.nextSolarDate,
        days: preview.daysLeft,
      });
    return html`<div class="preview-banner">${text}</div>`;
  }

  _renderFormView() {
    const maxDay = this._getMaxDaysForForm();
    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const days = Array.from({ length: maxDay }, (_, i) => i + 1);
    const currentYear = new Date().getFullYear();

    return html`
      <div class="panel-card form-card">
        <div class="panel-header">
          <h2>${this.editingId ? this.t('FORM_EDIT_TITLE') : this.t('FORM_ADD_TITLE')}</h2>
          <button class="btn ghost" @click=${() => { this.viewMode = 'list'; }}>
            ${this.t('BTN_BACK')}
          </button>
        </div>

        <form class="birthday-form" @submit=${this._handleFormSubmit}>
          <div class="form-grid">
            <div class="field">
              <label for="f-name">${this.t('FIELD_NAME')} *</label>
              <input
                id="f-name"
                type="text"
                .value=${this.formName}
                @input=${(e) => { this.formName = e.target.value; }}
                placeholder=${this.t('FIELD_NAME_PLACEHOLDER')}
                required
              />
            </div>

            <div class="field">
              <label>${this.t('FIELD_CALENDAR_TYPE')}</label>
              <div class="segment-group">
                <button
                  type="button"
                  class="segment-btn ${this.formIsLunar ? 'active' : ''}"
                  @click=${() => this._handleCalendarToggle(true)}
                >${this.t('LUNAR_TAG')}</button>
                <button
                  type="button"
                  class="segment-btn ${!this.formIsLunar ? 'active' : ''}"
                  @click=${() => this._handleCalendarToggle(false)}
                >${this.t('SOLAR_TAG')}</button>
              </div>
            </div>
          </div>

          <div class="form-grid three-cols">
            <div class="field">
              <label for="f-year">${this.t('FIELD_YEAR')}</label>
              <input
                id="f-year"
                type="number"
                min="1900"
                max=${currentYear + 1}
                .value=${this.formYear}
                @input=${(e) => { this.formYear = e.target.value; }}
                placeholder=${this.t('FIELD_YEAR_PLACEHOLDER')}
              />
            </div>

            <div class="field">
              <label for="f-month">${this.t('FIELD_MONTH')} *</label>
              <select id="f-month" .value=${String(this.formMonth)} @change=${this._handleMonthChange}>
                ${months.map((m) => html`
                  <option value=${String(m)} ?selected=${this.formMonth === m}>
                    ${this.t('MONTH_UNIT', { m })}
                  </option>
                `)}
              </select>
            </div>

            <div class="field">
              <label for="f-day">${this.t('FIELD_DAY')} *</label>
              <select
                id="f-day"
                .value=${String(this.formDay)}
                @change=${(e) => { this.formDay = Number(e.target.value); }}
              >
                ${days.map((d) => html`
                  <option value=${String(d)} ?selected=${this.formDay === d}>
                    ${this.t('DAY_UNIT', { d })}
                  </option>
                `)}
              </select>
            </div>
          </div>

          ${this.formIsLunar ? html`
            <label class="checkbox-inline">
              <input
                type="checkbox"
                .checked=${this.formIsLeapMonth}
                @change=${(e) => { this.formIsLeapMonth = e.target.checked; }}
              />
              <span>${this.t('FIELD_LEAP_MONTH')}</span>
            </label>
          ` : ''}

          <div class="field">
            <label for="f-note">${this.t('FIELD_NOTE')}</label>
            <input
              id="f-note"
              type="text"
              .value=${this.formNote}
              @input=${(e) => { this.formNote = e.target.value; }}
              placeholder=${this.t('FIELD_NOTE_PLACEHOLDER')}
            />
          </div>

          ${this._renderFormPreview()}

          <div class="form-actions">
            ${this.editingId ? html`
              <button
                type="button"
                class="btn danger"
                @click=${() => {
    const target = this.birthdays.find((b) => b.id === this.editingId);
    if (target) this._requestDelete(target);
  }}
              >${this.t('BTN_DELETE')}</button>
            ` : html`<span></span>`}

            <div class="right-actions">
              <button type="button" class="btn ghost" @click=${() => { this.viewMode = 'list'; }}>
                ${this.t('BTN_CANCEL')}
              </button>
              <button type="submit" class="btn primary" ?disabled=${this.saving}>
                ${this.t('BTN_SAVE')}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  _renderImportView() {
    return html`
      <div class="panel-card form-card">
        <div class="panel-header">
          <h2>${this.t('IMPORT_MODAL_TITLE')}</h2>
          <button class="btn ghost" @click=${() => { this.viewMode = 'list'; }}>
            ${this.t('BTN_BACK')}
          </button>
        </div>

        <p class="helper-text">${this.t('IMPORT_MODAL_HINT')}</p>

        <textarea
          class="json-area"
          rows="12"
          .value=${this.importText}
          @input=${(e) => { this.importText = e.target.value; }}
        ></textarea>

        <div class="import-mode-row">
          <label class="radio-inline">
            <input
              type="radio"
              name="importMode"
              value="merge"
              .checked=${this.importMode === 'merge'}
              @change=${() => { this.importMode = 'merge'; }}
            />
            <span>${this.t('IMPORT_MODE_MERGE')}</span>
          </label>
          <label class="radio-inline">
            <input
              type="radio"
              name="importMode"
              value="replace"
              .checked=${this.importMode === 'replace'}
              @change=${() => { this.importMode = 'replace'; }}
            />
            <span>${this.t('IMPORT_MODE_REPLACE')}</span>
          </label>
        </div>

        <div class="form-actions">
          <button type="button" class="btn ghost" @click=${this._handleCopyJson}>
            ${this.t('BTN_COPY_JSON')}
          </button>
          <div class="right-actions">
            <button type="button" class="btn ghost" @click=${() => { this.viewMode = 'list'; }}>
              ${this.t('BTN_CANCEL')}
            </button>
            <button type="button" class="btn primary" ?disabled=${this.saving} @click=${this._handleDoImport}>
              ${this.t('BTN_DO_IMPORT')}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  _renderListView(locale, writable) {
    const filtered = this._getFilteredBirthdays();
    const upcoming30 = this.birthdays.filter((b) => b.daysLeft <= 30).length;
    const next = this.birthdays[0] || null;

    return html`
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">${this.t('STAT_TOTAL')}</div>
          <div class="stat-value">${this.birthdays.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${this.t('STAT_UPCOMING_30')}</div>
          <div class="stat-value accent">${upcoming30}</div>
        </div>
        <div class="stat-card wide">
          <div class="stat-label">${this.t('STAT_NEXT')}</div>
          <div class="stat-value small">
            ${next
    ? html`${next.name} <span class="stat-sub">(${next.isToday ? this.t('TODAY_BIRTHDAY') : this.t('DAYS_LEFT', { days: next.daysLeft })})</span>`
    : '—'}
          </div>
        </div>
      </div>

      ${!writable ? html`
        <div class="readonly-banner">${this.t('PUBLIC_READONLY_HINT')}</div>
      ` : ''}

      <div class="toolbar">
        <input
          class="search-input"
          type="search"
          .value=${this.searchText}
          @input=${(e) => { this.searchText = e.target.value; }}
          placeholder=${this.t('SEARCH_PLACEHOLDER')}
        />
        <div class="filter-tabs">
          <button
            class="tab-btn ${this.calendarFilter === 'all' ? 'active' : ''}"
            @click=${() => { this.calendarFilter = 'all'; }}
          >${this.t('FILTER_ALL')}</button>
          <button
            class="tab-btn ${this.calendarFilter === 'lunar' ? 'active' : ''}"
            @click=${() => { this.calendarFilter = 'lunar'; }}
          >${this.t('FILTER_LUNAR')}</button>
          <button
            class="tab-btn ${this.calendarFilter === 'solar' ? 'active' : ''}"
            @click=${() => { this.calendarFilter = 'solar'; }}
          >${this.t('FILTER_SOLAR')}</button>
        </div>

        ${writable ? html`
          <div class="toolbar-actions">
            <button class="btn ghost" @click=${this._openImportView}>${this.t('BTN_IMPORT_JSON')} / ${this.t('BTN_EXPORT_JSON')}</button>
            <button class="btn ghost" @click=${this._requestLoadSample}>${this.t('BTN_IMPORT_SAMPLE')}</button>
            <button class="btn primary" @click=${this._openAddForm}>+ ${this.t('BTN_ADD')}</button>
          </div>
        ` : ''}
      </div>

      <div class="list-card">
        ${this.loading ? html`
          <div class="empty-box">${this.t('LOADING')}</div>
        ` : filtered.length === 0 ? html`
          <div class="empty-box">
            <div class="empty-title">${this.t('EMPTY_TITLE')}</div>
            <div class="empty-hint">${this.t('EMPTY_HINT')}</div>
          </div>
        ` : filtered.map((item) => html`
          <div class="item-row ${item.isToday ? 'is-today' : ''}">
            <div class="item-main">
              <div class="item-name-line">
                <span class="item-name">${item.name}</span>
                <span class="badge ${item.isLunar ? 'lunar' : 'solar'}">
                  ${item.isLunar ? this.t('LUNAR_TAG') : this.t('SOLAR_TAG')}
                </span>
                ${item.turningAge != null ? html`
                  <span class="badge age">${this.t('TURNING_AGE', { age: item.turningAge })}</span>
                ` : ''}
              </div>
              <div class="item-meta">
                <span>${formatBirthdayDate(item, locale)}</span>
                ${item.year ? html`<span>· ${item.year}</span>` : ''}
                ${item.nextSolarDate ? html`<span>· ${this.t('SOLAR_DATE_PREFIX')} ${item.nextSolarDate}</span>` : ''}
                ${item.note ? html`<span class="item-note">· ${item.note}</span>` : ''}
              </div>
            </div>

            <div class="item-right">
              <div class="countdown-box ${item.daysLeft <= 15 ? 'soon' : ''}">
                ${item.isToday
    ? html`<span class="today-chip">${this.t('TODAY_BIRTHDAY')}</span>`
    : html`<span class="countdown-num">${item.daysLeft}</span><span class="countdown-unit">${this.t('DAYS_UNIT')}</span>`}
              </div>

              ${writable ? html`
                <div class="item-actions">
                  <button class="btn-mini" @click=${() => this._openEditForm(item)}>${this.t('BTN_EDIT')}</button>
                  <button class="btn-mini danger" @click=${() => this._requestDelete(item)}>${this.t('BTN_DELETE')}</button>
                </div>
              ` : ''}
            </div>
          </div>
        `)}
      </div>
    `;
  }

  _renderConfirmModal() {
    if (!this.confirmTarget) return '';
    const message = this.confirmTarget.type === 'delete'
      ? this.t('CONFIRM_DELETE', { name: this.confirmTarget.item?.name || '' })
      : this.t('CONFIRM_LOAD_SAMPLE');

    return html`
      <div class="modal-backdrop" @click=${() => { this.confirmTarget = null; }}>
        <div class="modal-box" @click=${(e) => e.stopPropagation()}>
          <div class="modal-message">${message}</div>
          <div class="modal-actions">
            <button class="btn ghost" @click=${() => { this.confirmTarget = null; }}>${this.t('BTN_CANCEL')}</button>
            <button
              class="btn ${this.confirmTarget.type === 'delete' ? 'danger' : 'primary'}"
              @click=${this._confirmAction}
            >${this.t('BTN_CONFIRM')}</button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    const darkMode = this.spCtx?.darkMode ?? false;
    const locale = this.spCtx?.language || 'zh-CN';
    const writable = canWriteBirthdays(this.spCtx);
    const today = getTodayInfo();

    return html`
      <div class="page-root ${darkMode ? 'dark' : 'light'}">
        <header class="page-header">
          <div>
            <h1>${this.t('MAIN_TITLE')}</h1>
            <p class="subtitle">${this.t('MAIN_SUBTITLE')}</p>
          </div>
          <div class="today-pill">
            <span>${today.solarText}</span>
            <span class="sep">·</span>
            <span>${today.lunarText}</span>
          </div>
        </header>

        <main class="page-body">
          ${this.viewMode === 'form'
    ? this._renderFormView()
    : this.viewMode === 'import'
      ? this._renderImportView()
      : this._renderListView(locale, writable)}
        </main>

        ${this.toastMsg ? html`
          <div class="toast ${this.toastType}">${this.toastMsg}</div>
        ` : ''}

        ${this._renderConfirmModal()}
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

    .page-root {
      width: 100%;
      height: 100%;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
      position: relative;
      overflow: hidden;
    }

    .page-root.light {
      --bg-card: rgba(255, 255, 255, 0.82);
      --bg-input: #ffffff;
      --text-main: #1f2329;
      --text-muted: #646a73;
      --border: rgba(31, 35, 41, 0.1);
      --accent: #ff6b6b;
      --accent-soft: rgba(255, 107, 107, 0.12);
      --gradient: linear-gradient(135deg, #ff7a7a 0%, #ff5e8a 100%);
      color: var(--text-main);
    }

    .page-root.dark {
      --bg-card: rgba(32, 36, 48, 0.82);
      --bg-input: rgba(20, 23, 33, 0.9);
      --text-main: #f0f3f8;
      --text-muted: #98a2b3;
      --border: rgba(255, 255, 255, 0.1);
      --accent: #ff7a7a;
      --accent-soft: rgba(255, 122, 122, 0.16);
      --gradient: linear-gradient(135deg, #ff7a7a 0%, #ff5e8a 100%);
      color: var(--text-main);
    }

    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      flex-shrink: 0;
    }

    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
    }

    .subtitle {
      margin: 3px 0 0;
      font-size: 12px;
      color: var(--text-muted);
    }

    .today-pill {
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--text-muted);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .page-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .stats-row {
      display: grid;
      grid-template-columns: 1fr 1fr 2fr;
      gap: 10px;
      flex-shrink: 0;
    }

    .stat-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 14px;
    }

    .stat-label {
      font-size: 11px;
      color: var(--text-muted);
    }

    .stat-value {
      font-size: 22px;
      font-weight: 700;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }

    .stat-value.accent {
      color: var(--accent);
    }

    .stat-value.small {
      font-size: 16px;
      line-height: 26px;
    }

    .stat-sub {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-muted);
    }

    .readonly-banner {
      padding: 8px 12px;
      border-radius: 8px;
      background: var(--accent-soft);
      color: var(--accent);
      font-size: 12px;
      flex-shrink: 0;
    }

    .toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      flex-shrink: 0;
    }

    .search-input {
      flex: 1;
      min-width: 160px;
      padding: 8px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--bg-input);
      color: var(--text-main);
      font-size: 13px;
      outline: none;
    }

    .search-input:focus {
      border-color: var(--accent);
    }

    .filter-tabs {
      display: inline-flex;
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 2px;
    }

    .tab-btn {
      padding: 5px 10px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--text-muted);
      font-size: 12px;
      cursor: pointer;
    }

    .tab-btn.active {
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }

    .toolbar-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .btn {
      padding: 7px 14px;
      border-radius: 9px;
      border: 1px solid var(--border);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.12s ease, opacity 0.12s ease;
    }

    .btn:hover:not(:disabled) {
      transform: translateY(-1px);
    }

    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .btn.primary {
      background: var(--gradient);
      color: #ffffff;
      border-color: transparent;
    }

    .btn.ghost {
      background: var(--bg-card);
      color: var(--text-main);
    }

    .btn.danger {
      background: rgba(239, 68, 68, 0.14);
      color: #ef4444;
      border-color: rgba(239, 68, 68, 0.25);
    }

    .list-card {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .item-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid transparent;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .item-row:hover {
      background: var(--accent-soft);
      border-color: var(--border);
    }

    .item-row.is-today {
      background: var(--accent-soft);
      border-color: var(--accent);
    }

    .item-main {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .item-name-line {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .item-name {
      font-size: 14px;
      font-weight: 700;
    }

    .badge {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 5px;
      font-weight: 600;
    }

    .badge.lunar {
      background: rgba(245, 158, 11, 0.16);
      color: #d97706;
    }

    .badge.solar {
      background: rgba(59, 158, 255, 0.16);
      color: #2563eb;
    }

    .badge.age {
      background: var(--border);
      color: var(--text-muted);
    }

    .item-meta {
      font-size: 12px;
      color: var(--text-muted);
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .item-note {
      opacity: 0.85;
    }

    .item-right {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
    }

    .countdown-box {
      display: flex;
      align-items: baseline;
      min-width: 58px;
      justify-content: flex-end;
    }

    .countdown-box.soon .countdown-num {
      color: var(--accent);
    }

    .countdown-num {
      font-size: 20px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .countdown-unit {
      font-size: 11px;
      color: var(--text-muted);
      margin-left: 2px;
    }

    .today-chip {
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--gradient);
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
    }

    .item-actions {
      display: flex;
      gap: 5px;
    }

    .btn-mini {
      padding: 4px 9px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--bg-input);
      color: var(--text-main);
      font-size: 11px;
      cursor: pointer;
    }

    .btn-mini:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .btn-mini.danger:hover {
      border-color: #ef4444;
      color: #ef4444;
    }

    .empty-box {
      margin: auto;
      text-align: center;
      padding: 32px;
      color: var(--text-muted);
    }

    .empty-title {
      font-size: 15px;
      font-weight: 600;
      color: var(--text-main);
      margin-bottom: 6px;
    }

    .empty-hint {
      font-size: 12px;
    }

    /* Form & Import Panel */
    .panel-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px;
      overflow-y: auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .panel-header h2 {
      margin: 0;
      font-size: 16px;
    }

    .birthday-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 12px;
    }

    .form-grid.three-cols {
      grid-template-columns: 1.2fr 1fr 1fr;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
    }

    .field input,
    .field select,
    .json-area {
      width: 100%;
      padding: 9px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--bg-input);
      color: var(--text-main);
      font-size: 13px;
      outline: none;
    }

    .field input:focus,
    .field select:focus,
    .json-area:focus {
      border-color: var(--accent);
    }

    .json-area {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      resize: vertical;
      flex: 1;
      min-height: 220px;
    }

    .segment-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 3px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--bg-input);
    }

    .segment-btn {
      padding: 7px 10px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--text-muted);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .segment-btn.active {
      background: var(--gradient);
      color: #ffffff;
    }

    .checkbox-inline,
    .radio-inline {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 13px;
      cursor: pointer;
    }

    .import-mode-row {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
    }

    .helper-text {
      margin: 0;
      font-size: 12px;
      color: var(--text-muted);
    }

    .preview-banner {
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--accent-soft);
      color: var(--accent);
      font-size: 13px;
      font-weight: 600;
    }

    .form-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
    }

    .right-actions {
      display: flex;
      gap: 8px;
    }

    .toast {
      position: absolute;
      bottom: 18px;
      left: 50%;
      transform: translateX(-50%);
      padding: 8px 16px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      color: #ffffff;
      background: #10b981;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2);
      z-index: 20;
    }

    .toast.error {
      background: #ef4444;
    }

    .toast.info {
      background: #3b82f6;
    }

    .modal-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 30;
      padding: 16px;
    }

    .modal-box {
      width: 100%;
      max-width: 360px;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
    }

    .modal-message {
      font-size: 14px;
      line-height: 1.5;
      margin-bottom: 16px;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    @media (max-width: 640px) {
      .stats-row,
      .form-grid,
      .form-grid.three-cols {
        grid-template-columns: 1fr;
      }
    }
  `;
}
