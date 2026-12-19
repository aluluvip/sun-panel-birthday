/**
 * 组件配置文件
 */

import { BirthdayWidget } from '../src/components/widget.js';
import { BirthdayWidgetConfig } from '../src/components/widgetConfig.js';
import { BirthdayMainPage } from '../src/components/mainPage.js';

export default {
  // =======================
  // 页面注册
  // =======================
  pages: {
    'birthday-config': {
      component: BirthdayWidgetConfig,
      type: 'config',
      background: 'linear-gradient(135deg, #fff5f5 0%, #fff0f6 50%, #f0f5ff 100%)',
      backgroundDark: 'linear-gradient(135deg, #1b1d28 0%, #171923 100%)',
      headerTextColor: '#1f2329',
      headerTextColorDark: '#f5f7fa',
      width: 540,
      height: 600,
      resize: true,
      move: true,
    },

    'birthday-main': {
      component: BirthdayMainPage,
      type: 'main',
      background: 'linear-gradient(135deg, #fff7f5 0%, #f8f9ff 100%)',
      backgroundDark: 'linear-gradient(135deg, #161822 0%, #1d2030 100%)',
      headerTextColor: '#1f2329',
      headerTextColorDark: '#f5f7fa',
      width: 860,
      height: 640,
      showFullscreenBtn: true,
      resize: true,
      move: true,
    },
  },

  // =======================
  // 小部件（卡片）注册
  // =======================
  widgets: {
    'birthday-widget': {
      component: BirthdayWidget,
      configComponentName: 'birthday-config',
      size: ['1x1', '1x2', '2x1', '2x2', '2x4', '4x4', '1xfull'],
      background: '',
      isModifyBackground: true,
      widgetName: '$t:WIDGET_BIRTHDAY_NAME',
      widgetDescription: '$t:WIDGET_BIRTHDAY_DESCRIPTION',
      sort: 10,
    },
  },
};
