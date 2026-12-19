/**
 * 生日数据持久化层
 * 优先使用 Sun-Panel dataNode.user 存储（支持多用户隔离与公开模式只读），
 * 在独立本地预览环境（无 dataNode API）时自动降级到 localStorage。
 */

import { SAMPLE_BIRTHDAYS } from './sampleData.js';

const DATA_NODE_NAME = 'birthdays';
const DATA_KEY_LIST = 'list';
const LOCAL_STORAGE_KEY = 'sun_panel_luluvip_birthdays_v1';
export const BIRTHDAYS_CHANGED_EVENT = 'luluvip-birthday:changed';

function generateId() {
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 规范化单条生日记录
 */
export function normalizeBirthdayItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  const month = Number(raw.month);
  const day = Number(raw.day);
  if (!name || !Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;

  const yearNum = raw.year === '' || raw.year == null ? null : Number(raw.year);
  const year = (yearNum && Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2100)
    ? yearNum
    : null;

  return {
    id: String(raw.id || generateId()),
    name,
    year,
    month,
    day,
    isLunar: raw.isLunar !== undefined ? Boolean(raw.isLunar) : Boolean(raw.lunar),
    isLeapMonth: Boolean(raw.isLeapMonth),
    note: raw.note ? String(raw.note).trim() : '',
  };
}

export function normalizeBirthdayList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map(normalizeBirthdayItem).filter(Boolean);
}

function hasDataNodeApi(spCtx) {
  return Boolean(spCtx?.api?.dataNode?.user?.getByKey && spCtx?.api?.dataNode?.user?.setByKey);
}

function readLocalFallback() {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw == null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalFallback(list) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 忽略浏览器存储配额或隐私模式错误
  }
}

/**
 * 通知同页所有组件实例（小部件 / 配置页 / 主页面）即时刷新
 */
export function broadcastBirthdaysChanged(list) {
  try {
    window.dispatchEvent(new CustomEvent(BIRTHDAYS_CHANGED_EVENT, {
      detail: { list },
    }));
  } catch {
    // 忽略
  }
}

/**
 * 判断当前是否允许写操作（公开模式 role === 0 仅可读）
 */
export function canWriteBirthdays(spCtx) {
  if (!hasDataNodeApi(spCtx)) return true; // 本地开发预览允许编辑
  return spCtx?.role !== 0;
}

/**
 * 加载生日列表
 * 当数据节点尚未初始化（返回 null/undefined）时，自动提供内置示例数据方便首次预览
 */
export async function loadBirthdays(spCtx) {
  let raw = null;

  if (hasDataNodeApi(spCtx)) {
    try {
      raw = await spCtx.api.dataNode.user.getByKey(DATA_NODE_NAME, DATA_KEY_LIST);
    } catch (err) {
      // 节点首次为空或读取异常时，回退到本地或测试数据
      console.warn('[luluvip-birthday] dataNode getByKey fallback:', err?.message || err);
      raw = null;
    }
  } else {
    raw = readLocalFallback();
  }

  // 区分“从未保存过(null/undefined)”和“用户主动清空([])”
  if (raw == null) {
    return SAMPLE_BIRTHDAYS.map((item) => ({ ...item }));
  }

  if (Array.isArray(raw)) {
    return normalizeBirthdayList(raw);
  }

  // 兼容包装结构 { list: [...] }
  if (raw && Array.isArray(raw.list)) {
    return normalizeBirthdayList(raw.list);
  }

  return SAMPLE_BIRTHDAYS.map((item) => ({ ...item }));
}

/**
 * 保存生日列表到数据节点并广播刷新
 */
export async function saveBirthdays(spCtx, list) {
  const normalized = normalizeBirthdayList(list);

  if (hasDataNodeApi(spCtx)) {
    await spCtx.api.dataNode.user.setByKey(DATA_NODE_NAME, DATA_KEY_LIST, normalized);
  } else {
    writeLocalFallback(normalized);
  }

  broadcastBirthdaysChanged(normalized);
  return normalized;
}

/**
 * 新增或更新单条生日记录
 */
export async function upsertBirthday(spCtx, currentList, itemData) {
  const normalized = normalizeBirthdayItem(itemData);
  if (!normalized) {
    throw new Error('INVALID_BIRTHDAY_ITEM');
  }

  const nextList = [...currentList];
  const idx = nextList.findIndex((x) => x.id === normalized.id);
  if (idx >= 0) {
    nextList[idx] = normalized;
  } else {
    nextList.push(normalized);
  }
  return saveBirthdays(spCtx, nextList);
}

/**
 * 删除单条生日记录
 */
export async function deleteBirthday(spCtx, currentList, id) {
  const nextList = currentList.filter((x) => x.id !== id);
  return saveBirthdays(spCtx, nextList);
}

/**
 * 合并载入测试数据（按姓名去重）
 */
export async function mergeSampleBirthdays(spCtx, currentList) {
  const existingNames = new Set(currentList.map((item) => item.name.trim()));
  const toAdd = SAMPLE_BIRTHDAYS
    .filter((item) => !existingNames.has(item.name.trim()))
    .map((item) => ({ ...item, id: generateId() }));
  const merged = [...currentList, ...toAdd];
  await saveBirthdays(spCtx, merged);
  return { list: merged, addedCount: toAdd.length };
}
