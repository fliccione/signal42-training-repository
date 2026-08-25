/**
 * Application state.
 *
 * A reducer and a context, no state library: the interesting complexity in this
 * project is the engine, and the UI is a thin projection of it. Everything the
 * engine needs is derived, never stored, so there is exactly one source of truth
 * for every number on screen.
 */

import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { SEED_WARDROBE } from '../engine/seed';
import { UNIFORM_WEIGHTS } from '../engine/gap';
import { analyseGaps } from '../engine/gap';
import { analyseWardrobe } from '../engine/metrics';
import type { ContextWeights, GapAnalysis } from '../engine/gap';
import type { WardrobeReport } from '../engine/metrics';
import type { Item } from '../engine/types';

export interface LlmCall {
  id: string;
  kind: 'vision' | 'narration';
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  prompt: string;
  response: string;
  at: string;
}

export interface AppState {
  items: Item[];
  weights: ContextWeights;
  /** Held in memory and localStorage only. Never serialised into the repo. */
  apiKey: string | null;
  calls: LlmCall[];
  /** True while the wardrobe is still the untouched seed. */
  isDemo: boolean;
}

export type Action =
  | { type: 'addItems'; items: Item[] }
  | { type: 'removeItem'; id: string }
  | { type: 'updateItem'; item: Item }
  | { type: 'setWeight'; key: keyof ContextWeights; value: number }
  | { type: 'resetWeights' }
  | { type: 'setApiKey'; key: string | null }
  | { type: 'logCall'; call: LlmCall }
  | { type: 'resetToDemo' }
  | { type: 'clearWardrobe' };

const STORAGE_KEY = 'wardrobe-auditor/v1';
const API_KEY_STORAGE = 'wardrobe-auditor/api-key';

export const initialState: AppState = {
  items: [...SEED_WARDROBE],
  weights: { ...UNIFORM_WEIGHTS },
  apiKey: null,
  calls: [],
  isDemo: true,
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'addItems':
      return { ...state, items: [...state.items, ...action.items], isDemo: false };
    case 'removeItem':
      return { ...state, items: state.items.filter((i) => i.id !== action.id), isDemo: false };
    case 'updateItem':
      return {
        ...state,
        items: state.items.map((i) => (i.id === action.item.id ? action.item : i)),
        isDemo: false,
      };
    case 'setWeight':
      return { ...state, weights: { ...state.weights, [action.key]: action.value } };
    case 'resetWeights':
      return { ...state, weights: { ...UNIFORM_WEIGHTS } };
    case 'setApiKey':
      return { ...state, apiKey: action.key };
    case 'logCall':
      return { ...state, calls: [action.call, ...state.calls].slice(0, 50) };
    case 'resetToDemo':
      return { ...initialState, apiKey: state.apiKey, calls: state.calls };
    case 'clearWardrobe':
      return { ...state, items: [], isDemo: false };
  }
}

/** Persisted shape. The API key lives under its own key so it is easy to purge. */
interface Persisted {
  items: Item[];
  weights: ContextWeights;
  isDemo: boolean;
}

function load(): AppState {
  if (typeof localStorage === 'undefined') return initialState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const apiKey = localStorage.getItem(API_KEY_STORAGE);
    if (!raw) return { ...initialState, apiKey };
    const parsed = JSON.parse(raw) as Persisted;
    if (!Array.isArray(parsed.items)) return { ...initialState, apiKey };
    return {
      items: parsed.items,
      weights: parsed.weights ?? { ...UNIFORM_WEIGHTS },
      isDemo: parsed.isDemo ?? false,
      apiKey,
      calls: [],
    };
  } catch {
    // A corrupt or partial payload should cost the user their session, not the app.
    return initialState;
  }
}

const StateContext = createContext<AppState>(initialState);
const DispatchContext = createContext<Dispatch<Action>>(() => undefined);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      const persisted: Persisted = { items: state.items, weights: state.weights, isDemo: state.isDemo };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Private-mode browsers throw on write. Losing persistence is acceptable;
      // crashing the app over it is not.
    }
  }, [state.items, state.weights, state.isDemo]);

  useEffect(() => {
    try {
      if (state.apiKey) localStorage.setItem(API_KEY_STORAGE, state.apiKey);
      else localStorage.removeItem(API_KEY_STORAGE);
    } catch { /* see above */ }
  }, [state.apiKey]);

  return (
    <StateContext.Provider value={state}>
      <DispatchContext.Provider value={dispatch}>{children}</DispatchContext.Provider>
    </StateContext.Provider>
  );
}

export const useAppState = () => useContext(StateContext);
export const useDispatch = () => useContext(DispatchContext);

/**
 * The engine's view of the world. Recomputed from scratch whenever inputs change.
 *
 * The engine throws `CombinatorialLimitError` past its guard rather than freezing
 * the tab, so the hook surfaces that as state — a wardrobe too large to audit is a
 * result the UI should explain, not a crash.
 */
export function useAnalysis(): {
  report: WardrobeReport | null;
  gaps: GapAnalysis | null;
  error: string | null;
} {
  const { items, weights } = useAppState();
  return useMemo(() => {
    try {
      return { report: analyseWardrobe(items), gaps: analyseGaps(items, weights), error: null };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'the wardrobe could not be analysed';
      return { report: null, gaps: null, error: message };
    }
  }, [items, weights]);
}
