import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { ta } from './ta';

const saved = (() => { try { return localStorage.getItem('lang'); } catch { return null; } })();

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ta: { translation: ta } },
  lng: saved === 'en' ? 'en' : 'ta',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', lng => {
  document.documentElement.lang = lng;
  try { localStorage.setItem('lang', lng); } catch { /* private mode */ }
});
document.documentElement.lang = i18n.language;

export default i18n;
