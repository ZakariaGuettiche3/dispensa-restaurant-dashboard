import { escapeHtml } from '../utils/escapeHtml.js';
import { translateHtml } from '../i18n/translate.js';
import ICONS from '../assets/lucide-icons.json';

const actionColors = {
  danger: 'stroke-red-600',
  primary: 'stroke-emerald-600',
  secondary: 'stroke-slate-600',
  warning: 'stroke-amber-600',
  info: 'stroke-blue-600',
  success: 'stroke-emerald-600',
  default: 'stroke-slate-600',
};

function iconMarkup(name, size = 16, color = 'default') {
  const paths = ICONS[name] || '';
  const colorClass = actionColors[color] || actionColors.default;
  return `<svg class="ico ${colorClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function actionButton(s, action, cls = '', icon = '', color = 'default') {
  const colorClass = cls.includes('danger') ? 'danger' : cls.includes('primary') ? 'primary' : cls.includes('secondary') ? 'secondary' : cls.includes('warning') ? 'warning' : cls.includes('info') ? 'info' : cls.includes('success') ? 'success' : color;
  return `<button type="button" class="button ${cls}" data-ui="${escapeHtml(action)}">${icon ? iconMarkup(icon, 15, colorClass) : ''}<span>${translateHtml(s)}</span></button>`;
}

function navigationButton(s, route, cls = '', i = '', color = 'default') {
  return actionButton(s, 'go:' + route, cls, i, color);
}

export { actionButton, navigationButton, iconMarkup, ICONS, actionColors };