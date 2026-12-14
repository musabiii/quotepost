import { useEffect, useReducer } from "react";
import { QUOTE_CARD_HEIGHT, QUOTE_CARD_TEMPLATES, QUOTE_CARD_WIDTH } from "./quote-card";

export const formats = [
  { ratio: "1:1", width: QUOTE_CARD_WIDTH, height: QUOTE_CARD_WIDTH, name: "Квадрат", page: null },
  { ratio: "4:5", width: QUOTE_CARD_WIDTH, height: QUOTE_CARD_HEIGHT, name: "Пост", page: null },
  { ratio: "9:16", width: QUOTE_CARD_WIDTH, height: 1920, name: "Сторис", page: null },
  { ratio: "a4-portrait", width: 2480, height: 3508, name: "A4 книжный", page: "portrait" },
  { ratio: "a4-landscape", width: 3508, height: 2480, name: "A4 альбомный", page: "landscape" },
] as const;

const featured = ["horizon", "rain", "bauhaus", "herbarium", "vaporwave", "paper", "first-step", "light", "index"];
export const templates = [
  ...featured.map(id => QUOTE_CARD_TEMPLATES.find(item => item.id === id)!),
  ...QUOTE_CARD_TEMPLATES.filter(item => !featured.includes(item.id)),
];

export type Draft = {
  text: string;
  author: string;
  template: string;
  ratio: typeof formats[number]["ratio"];
};

export const example: Draft = {
  text: "Путь в тысячу ли начинается с первого шага.",
  author: "Лао-цзы",
  template: "horizon",
  ratio: "4:5",
};

const storageKey = "quotepost.draft.v1";

function restore(): Draft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (typeof saved?.text === "string" && typeof saved.author === "string"
      && formats.some(f => f.ratio === saved.ratio)
      && templates.some(t => t.id === saved.template)) return saved;
  } catch {
    // The editor also works when browser storage is disabled.
  }
  return example;
}

type History = {
  past: Draft[];
  draft: Draft;
  future: Draft[];
  typing?: { field: string; at: number };
};
type Action = { type: "edit"; patch: Partial<Draft>; typing?: History["typing"] } | { type: "undo" | "redo" };

function reduce(state: History, action: Action): History {
  const { past, draft, future, typing } = state;
  if (action.type === "undo") {
    return past.length ? { past: past.slice(0, -1), draft: past.at(-1)!, future: [draft, ...future] } : state;
  }
  if (action.type !== "edit") {
    return future.length ? { past: [...past, draft], draft: future[0], future: future.slice(1) } : state;
  }

  const next = { ...draft, ...action.patch };
  if (draft.text === example.text && draft.author === example.author && draft.text !== next.text) {
    next.author = "";
  }
  if (Object.keys(action.patch).every(key => draft[key as keyof Draft] === next[key as keyof Draft])) return state;
  const merge = typing && action.typing && typing.field === action.typing.field && action.typing.at - typing.at < 650;
  return { past: merge ? past : [...past.slice(-59), draft], draft: next, future: [], typing: action.typing };
}

export function useEditor() {
  const [history, dispatch] = useReducer(reduce, null, () => ({ past: [], draft: restore(), future: [] }));
  const { draft } = history;
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(draft)); } catch { /* Optional draft recovery. */ }
  }, [draft]);

  function edit(patch: Partial<Draft>, field?: "text" | "author") {
    dispatch({ type: "edit", patch, typing: field ? { field, at: Date.now() } : undefined });
  }

  const index = templates.findIndex(item => item.id === draft.template);
  function step(offset: number) {
    const next = (index + offset + templates.length) % templates.length;
    edit({ template: templates[next].id });
  }

  return {
    draft, edit, step,
    template: templates[index],
    format: formats.find(item => item.ratio === draft.ratio)!,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
  };
}
