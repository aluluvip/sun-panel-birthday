/**
 * 生日数据持久化层
 * 优先使用 Sun-Panel 官方 dataNode.user 存储（支持多用户隔离与公开模式只读），
 * 其次使用官方 localCache.user 缓存接口，无平台 API 时使用内存状态作为预览兜底。
 */

import { SAMPLE_BIRTHDAYS } from './sampleData.js';

const DATA_NODE_NAME = 'birthdays';
const DATA_KEY_LIST = 'list';
const LOCAL_CACHE_KEY = 'birthdays_list_v1';

// 组件间内存事件订阅（不依赖 window 全局事件）
const changeListeners = new Set();
let memoryFallbackList = null;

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

function hasLocalCacheApi(spCtx) {
  return Boolean(spCtx?.api?.localCache?.user?.get && spCtx?.api?.localCache?.user?.set);
}

/**
 * 订阅生日列表变更，返回取消订阅函数（在组件 onDisconnected 中调用）
 */
export function subscribeBirthdaysChanged(listener) {
  if (typeof listener !== 'function') return () => {};
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

/**
 * 通知所有已挂载的组件实例（小部件 / 配置页 / 主页面）即时刷新
 */
export function broadcastBirthdaysChanged(list) {
  for (const listener of changeListeners) {
    try {
      listener(list);
    } catch {
      // 忽略单个监听回调异常
    }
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
 * 优先级：dataNode.user -> localCache.user -> 内存兜底 -> 内置示例数据
 */
export async function loadBirthdays(spCtx) {
  let raw = null;

  if (hasDataNodeApi(spCtx)) {
    try {
      raw = await spCtx.api.dataNode.user.getByKey(DATA_NODE_NAME, DATA_KEY_LIST);
    } catch (err) {
      console.warn('[luluvip-birthday] dataNode getByKey fallback:', err?.message || err);
      raw = null;
    }
  }

  if (raw == null && hasLocalCacheApi(spCtx)) {
    try {
      raw = await spCtx.api.localCache.user.get(LOCAL_CACHE_KEY);
    } catch {
      raw = null;
    }
  }

  if (raw == null && memoryFallbackList != null) {
    raw = memoryFallbackList;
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
 * 保存生日列表到数据节点（同步写入官方 localCache 缓存）并广播刷新
 */
export async function saveBirthdays(spCtx, list) {
  const normalized = normalizeBirthdayList(list);
  memoryFallbackList = normalized;

  if (hasDataNodeApi(spCtx)) {
    await spCtx.api.dataNode.user.setByKey(DATA_NODE_NAME, DATA_KEY_LIST, normalized);
  }

  if (hasLocalCacheApi(spCtx)) {
    try {
      await spCtx.api.localCache.user.set(LOCAL_CACHE_KEY, normalized, 0);
    } catch {
      // 忽略缓存写入异常，以 dataNode 为准
    }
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
 * 合并载入示例数据（按姓名去重）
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
