/**
 * 农历 / 公历生日倒计时计算工具
 * 基于 lunar-javascript，兼容闰月、小月三十、2月29日以及跨年边界
 */

import { Solar, Lunar, LunarYear } from 'lunar-javascript';

const LUNAR_MONTH_NAMES = [
  '', '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '腊月',
];

const LUNAR_DAY_NAMES = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

/**
 * 格式化农历日期展示文案，例如：冬月廿五、闰六月初八
 */
export function formatLunarDate(month, day, isLeapMonth = false) {
  const m = Number(month);
  const d = Number(day);
  const mName = LUNAR_MONTH_NAMES[m] || `${m}月`;
  const dName = LUNAR_DAY_NAMES[d] || `${d}日`;
  return `${isLeapMonth ? '闰' : ''}${mName}${dName}`;
}

/**
 * 格式化公历月日展示文案
 */
export function formatSolarMonthDay(month, day, locale = 'zh-CN') {
  const m = Number(month);
  const d = Number(day);
  if (String(locale).startsWith('en')) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(m)}-${pad(d)}`;
  }
  return `${m}月${d}日`;
}

/**
 * 格式化生日显示日期
 */
export function formatBirthdayDate(item, locale = 'zh-CN') {
  if (item.isLunar) {
    return formatLunarDate(item.month, item.day, item.isLeapMonth);
  }
  return formatSolarMonthDay(item.month, item.day, locale);
}

/**
 * 获取今日公历与农历信息
 */
export function getTodayInfo(baseDate = new Date()) {
  const solar = Solar.fromYmd(
    baseDate.getFullYear(),
    baseDate.getMonth() + 1,
    baseDate.getDate(),
  );
  const lunar = solar.getLunar();
  const lunarMonth = Math.abs(lunar.getMonth());
  const isLeap = lunar.getMonth() < 0;
  return {
    solar,
    lunar,
    solarText: solar.toYmd(),
    lunarText: `${lunar.getYearInGanZhi()}${lunar.getYearShengXiao()}年 ${formatLunarDate(lunarMonth, lunar.getDay(), isLeap)}`,
    lunarShortText: formatLunarDate(lunarMonth, lunar.getDay(), isLeap),
  };
}

/**
 * 判断公历某年某月最大天数
 */
export function getSolarMonthDays(year, month) {
  const y = Number(year) || 2024;
  return new Date(y, Number(month), 0).getDate();
}

/**
 * 将指定农历年的某月某日安全转换为 Solar 对象
 * 处理：闰月不存在时回退平月、小月没有三十时回退廿九
 */
function safeLunarToSolar(lunarYearNum, month, day, isLeapMonth = false) {
  const ly = LunarYear.fromYear(lunarYearNum);
  const leapMonth = ly.getLeapMonth();
  const targetMonth = (isLeapMonth && leapMonth === month) ? -month : month;
  const lunarMonthObj = ly.getMonth(targetMonth);
  const maxDay = lunarMonthObj ? lunarMonthObj.getDayCount() : 29;
  const safeDay = Math.min(day, maxDay);
  const lunar = Lunar.fromYmd(lunarYearNum, targetMonth, safeDay);
  return lunar.getSolar();
}

/**
 * 计算单条生日记录的倒计时详情
 * @param {object} item - { id, name, year, month, day, isLunar, isLeapMonth, note }
 * @param {Date} baseDate - 基准日期（默认今天）
 */
export function calculateBirthdayCountdown(item, baseDate = new Date()) {
  const todaySolar = Solar.fromYmd(
    baseDate.getFullYear(),
    baseDate.getMonth() + 1,
    baseDate.getDate(),
  );
  const month = Number(item.month);
  const day = Number(item.day);
  const birthYear = item.year ? Number(item.year) : null;
  const isLunar = Boolean(item.isLunar);
  const isLeapMonth = Boolean(item.isLeapMonth);

  let nextSolar = null;
  let nextDays = Infinity;
  let nextCycleYear = null;

  if (isLunar) {
    const todayLunarYear = todaySolar.getLunar().getYear();
    // 检查去年、今年、明年三个农历年，取 diff >= 0 的最小值（完全避免跨农历新年边界误差）
    const candidateYears = [todayLunarYear - 1, todayLunarYear, todayLunarYear + 1];
    for (const candidateYear of candidateYears) {
      try {
        const solar = safeLunarToSolar(candidateYear, month, day, isLeapMonth);
        const diff = solar.subtract(todaySolar);
        if (diff >= 0 && diff < nextDays) {
          nextDays = diff;
          nextSolar = solar;
          nextCycleYear = candidateYear;
        }
      } catch {
        // 忽略无效候选年
      }
    }
  } else {
    const todayYear = todaySolar.getYear();
    const candidateYears = [todayYear, todayYear + 1];
    for (const candidateYear of candidateYears) {
      const maxDay = getSolarMonthDays(candidateYear, month);
      const safeDay = Math.min(day, maxDay);
      const solar = Solar.fromYmd(candidateYear, month, safeDay);
      const diff = solar.subtract(todaySolar);
      if (diff >= 0 && diff < nextDays) {
        nextDays = diff;
        nextSolar = solar;
        nextCycleYear = candidateYear;
      }
    }
  }

  let turningAge = null;
  if (birthYear && nextCycleYear !== null) {
    const age = nextCycleYear - birthYear;
    if (age >= 0) {
      turningAge = age;
    }
  }

  return {
    ...item,
    daysLeft: Number.isFinite(nextDays) ? nextDays : 0,
    isToday: nextDays === 0,
    nextSolarDate: nextSolar ? nextSolar.toYmd() : '',
    turningAge,
    lunarDateText: isLunar ? formatLunarDate(month, day, isLeapMonth) : '',
  };
}

/**
 * 批量计算并按剩余天数升序排序
 */
export function sortBirthdays(list = [], baseDate = new Date()) {
  return list
    .filter((item) => item && item.name && item.month && item.day)
    .map((item) => calculateBirthdayCountdown(item, baseDate))
    .sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return String(a.name).localeCompare(String(b.name), 'zh-CN');
    });
}

/**
 * 计算距离明天凌晨 00:00:05 的毫秒数（用于午夜自动刷新倒计时）
 */
export function msUntilNextMidnight(now = new Date()) {
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0, 0, 5, 0,
  );
  return Math.max(1000, next.getTime() - now.getTime());
}
