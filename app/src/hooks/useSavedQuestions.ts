import { useCallback, useEffect, useState } from 'react';
import type { GeneratedDrillQuestion } from '../components/practice/drillTypes';
import { isValidSharedQuestion } from '../utils/questionShare';

const STORAGE_KEY = 'kyoute_chiri_saved_questions_v1';
const MAX_SAVED_ITEMS = 100;

export interface SavedQuestionItem {
  id: string;
  key: string;
  savedAt: string;
  title: string;
  genreLabel: string;
  kind: 'drill' | 'minimock';
  question?: GeneratedDrillQuestion;
  questions?: GeneratedDrillQuestion[];
}

function getQuestionKey(q: GeneratedDrillQuestion): string {
  return `drill:${q.signature ?? q.id}`;
}

function getMiniMockKey(qs: GeneratedDrillQuestion[]): string {
  const sigPart = qs
    .slice(0, 4)
    .map((q) => q.signature ?? q.id)
    .join('|');
  return `mock:${sigPart}:${qs.length}`;
}

function isValidSavedItem(x: unknown): x is SavedQuestionItem {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (
    typeof o.id !== 'string' ||
    typeof o.key !== 'string' ||
    typeof o.savedAt !== 'string' ||
    typeof o.title !== 'string' ||
    typeof o.genreLabel !== 'string'
  ) {
    return false;
  }
  if (o.kind === 'drill') return isValidSharedQuestion(o.question);
  if (o.kind === 'minimock') {
    return (
      Array.isArray(o.questions) &&
      o.questions.length > 0 &&
      o.questions.every((q) => isValidSharedQuestion(q))
    );
  }
  return false;
}

function loadSavedFromStorage(): SavedQuestionItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidSavedItem).slice(0, MAX_SAVED_ITEMS);
  } catch {
    return [];
  }
}

/**
 * ブラウザ内 localStorage 完結で演習問題・10問ミニ模試をブックマーク保存・JSON出力/取込するフック。
 */
export function useSavedQuestions() {
  const [savedItems, setSavedItems] = useState<SavedQuestionItem[]>(() => loadSavedFromStorage());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedItems));
    } catch {
      // 容量制限等で localStorage 書き込みに失敗した場合は黙って無視
    }
  }, [savedItems]);

  const isDrillSaved = useCallback(
    (q: GeneratedDrillQuestion | null | undefined): boolean => {
      if (!q) return false;
      const key = getQuestionKey(q);
      return savedItems.some((item) => item.kind === 'drill' && item.key === key);
    },
    [savedItems],
  );

  const isMiniMockSaved = useCallback(
    (qs: GeneratedDrillQuestion[]): boolean => {
      if (qs.length === 0) return false;
      const key = getMiniMockKey(qs);
      return savedItems.some((item) => item.kind === 'minimock' && item.key === key);
    },
    [savedItems],
  );

  const toggleSaveDrill = useCallback((q: GeneratedDrillQuestion) => {
    const key = getQuestionKey(q);
    setSavedItems((prev) => {
      if (prev.some((item) => item.kind === 'drill' && item.key === key)) {
        return prev.filter((item) => !(item.kind === 'drill' && item.key === key));
      }
      const next: SavedQuestionItem = {
        id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        key,
        savedAt: new Date().toISOString(),
        title: q.promptTitle,
        genreLabel: q.genreLabel,
        kind: 'drill',
        question: q,
      };
      return [next, ...prev].slice(0, MAX_SAVED_ITEMS);
    });
  }, []);

  const toggleSaveMiniMock = useCallback((qs: GeneratedDrillQuestion[]) => {
    if (qs.length === 0) return;
    const key = getMiniMockKey(qs);
    setSavedItems((prev) => {
      if (prev.some((item) => item.kind === 'minimock' && item.key === key)) {
        return prev.filter((item) => !(item.kind === 'minimock' && item.key === key));
      }
      const nowStr = new Date().toLocaleDateString('ja-JP');
      const next: SavedQuestionItem = {
        id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        key,
        savedAt: new Date().toISOString(),
        title: `実戦ミニ模試（${qs.length}問セット・${nowStr}）`,
        genreLabel: '10問ミニ模試',
        kind: 'minimock',
        questions: qs,
      };
      return [next, ...prev].slice(0, MAX_SAVED_ITEMS);
    });
  }, []);

  const removeSaved = useCallback((id: string) => {
    setSavedItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAllSaved = useCallback(() => {
    setSavedItems([]);
  }, []);

  const exportSavedJson = useCallback(() => {
    const payload = {
      app: 'kyoute-chiri',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: savedItems,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kyoute_chiri_saved_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [savedItems]);

  const importSavedJson = useCallback((rawText: string): { added: number; error?: string } => {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : null;
      if (!arr) return { added: 0, error: '有効なJSON問題バックアップ形式ではありません。' };
      const valid = arr.filter(isValidSavedItem);
      if (valid.length === 0) return { added: 0, error: '取り込める有効な問題が見つかりませんでした。' };

      let addedCount = 0;
      setSavedItems((prev) => {
        const existingKeys = new Set(prev.map((p) => p.key));
        const news: SavedQuestionItem[] = [];
        for (const item of valid) {
          if (!existingKeys.has(item.key)) {
            existingKeys.add(item.key);
            news.push(item);
            addedCount += 1;
          }
        }
        return [...news, ...prev].slice(0, MAX_SAVED_ITEMS);
      });
      return { added: addedCount };
    } catch {
      return { added: 0, error: 'JSONファイルの解析に失敗しました。' };
    }
  }, []);

  return {
    savedItems,
    savedCount: savedItems.length,
    isDrillSaved,
    isMiniMockSaved,
    toggleSaveDrill,
    toggleSaveMiniMock,
    removeSaved,
    clearAllSaved,
    exportSavedJson,
    importSavedJson,
  };
}
