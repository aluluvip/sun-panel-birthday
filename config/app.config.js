/**
 * 微应用配置文件
 * 生日倒计时插件基础配置
 */

export default {
  // =======================
  // 应用基础信息
  // =======================
  // 配置文件格式版本
  appJsonVersion: '1.1',
  // 作者标识
  author: 'luluvip',
  // 应用唯一标识（作者标识-应用标识）
  microAppId: 'luluvip-birthday',
  // 应用版本
  version: '1.0.4',
  // 入口文件
  entry: 'main.js',
  // 图标
  icon: 'icon.png',
  // 调试模式（测试打包时自动强制为 true；正式发布请设置为 false）
  debug: false,

  // 应用信息（使用 '$t:KEY' 引用国际化翻译）
  appInfo: {
    appName: '$t:APP_NAME',
    description: '$t:APP_DESCRIPTION',
    networkDescription: '$t:NETWORK_DESCRIPTION',
  },

  // 语言文件映射
  locales: {
    'zh-CN': 'zh-CN.json',
    'en-US': 'en-US.json',
  },

  // 默认语言
  defaultLocale: 'zh-CN',

  // 权限配置
  permissions: [
    'dataNode',
  ],

  // 网络域名白名单（纯本地数据节点存储，无需外部网络请求）
  networkDomains: [],

  // 数据节点配置
  dataNodes: {
    // 生日记录列表 - USER 级别，公开模式可读
    birthdays: {
      scope: 'user',
      isPublic: true,
    },
  },
};
