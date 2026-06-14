import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-types';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ru', name: 'Russian' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'hi', name: 'Hindi' },
];

export function setupTranslationService() {
  ipcMain.handle(IPC.TranslateGetLanguages, async () => {
    return SUPPORTED_LANGUAGES;
  });

  ipcMain.handle(IPC.TranslateText, async (event, { text, sourceLang, targetLang }) => {
    try {
      // Use Google Translate free endpoint as a public API fallback
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url);
      const json = await res.json();
      
      // json[0] contains array of translated chunks: [ ["translated", "original", null, null, 1], ... ]
      let translatedText = '';
      if (json && json[0]) {
        for (const chunk of json[0]) {
          if (chunk[0]) translatedText += chunk[0];
        }
      }
      return translatedText;
    } catch (err) {
      console.error('Translation failed:', err);
      throw new Error('Translation failed');
    }
  });
}
