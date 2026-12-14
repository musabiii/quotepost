import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check, ChevronLeft, ChevronRight, Clipboard, Copy, Download, Maximize, Printer, Redo2, Shuffle, Undo2, X,
} from "lucide-react";
import { example, formats, templates, useEditor } from "./editor";
import { copyCard, downloadCard } from "./export";
import {
  type CardAssets, drawQuoteCard, quoteCardAssets,
} from "./quote-card";
import "./fonts.css";
import "./style.css";

type Artwork = { assets: CardAssets | null; text: string; author: string };

function Gallery({ assets, text, author, active, height, select }: Artwork & {
  active: string;
  height: number;
  select: (id: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!assets) return;
    const timer = window.setTimeout(() => {
      grid.current?.querySelectorAll("canvas").forEach((canvas, index) => {
        drawQuoteCard(canvas, templates[index], text || example.text, text ? author : example.author, assets);
      });
    }, 90);
    return () => clearTimeout(timer);
  }, [assets, text, author, height]);

  useLayoutEffect(() => {
    const list = grid.current;
    const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!list || !selected || list.scrollHeight <= list.clientHeight) return;
    const item = selected.getBoundingClientRect();
    const area = list.getBoundingClientRect();
    if (item.top < area.top) list.scrollTop += item.top - area.top - 6;
    if (item.bottom > area.bottom) list.scrollTop += item.bottom - area.bottom + 6;
  }, [active, height]);

  return <div className="gallery" ref={grid} role="group" aria-label="Шаблоны цитат">
    {templates.map(item => (
      <button key={item.id} className="template" type="button" aria-pressed={item.id === active}
        onClick={() => select(item.id)}>
        <span className="thumb">
          <canvas width="240" height={height} aria-hidden="true" />
          {active === item.id && <span className="check"><Check size={14} strokeWidth={3} /></span>}
        </span>
        <span className="template-name">{item.name}</span>
      </button>
    ))}
  </div>;
}

const symbols = new Intl.PluralRules("ru");
function counter(text: string) {
  const length = Array.from(text).length;
  const form = symbols.select(length);
  return `${length} ${form === "one" ? "символ" : form === "few" ? "символа" : "символов"}`;
}

function App() {
  const { draft, template, format, step, edit, undo, redo, canUndo, canRedo } = useEditor();
  const [assets, setAssets] = useState<CardAssets | null>(null);
  const [failed, setFailed] = useState(false);
  const [warning, setWarning] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const enlarged = useRef<HTMLCanvasElement>(null);
  const text = draft.text.trim();
  const author = draft.author.trim();
  const canSave = !!assets && !!text && !failed && !warning && !busy;
  const pixels = `${format.width} × ${format.height} px`;
  const dimensions = format.page ? `A4 · ${format.page === "portrait" ? "210 × 297" : "297 × 210"} мм` : pixels;

  useEffect(() => {
    quoteCardAssets().then(setAssets, () => setFailed(true));
  }, []);

  useLayoutEffect(() => {
    if (!assets || !preview.current) return;
    const { quoteClipped, creditClipped } = drawQuoteCard(preview.current, template, text, author, assets);
    setWarning(quoteClipped ? "Цитата не помещается. Сократите текст или смените шаблон."
      : creditClipped ? "Подпись не помещается. Сократите её или смените шаблон." : "");
  }, [assets, template, text, author, format]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (dialog.current?.open || event.isComposing || event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        if (event.code === "KeyZ" || event.code === "KeyY") {
          event.preventDefault();
          if (event.shiftKey || event.code === "KeyY") redo();
          else undo();
        }
      } else if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [undo, redo, step]);

  async function paste() {
    try {
      const value = await navigator.clipboard.readText();
      if (value.trim()) edit({ text: value.replace(/\r\n?/g, "\n") });
      else setNotice("В буфере обмена нет текста");
    } catch {
      textarea.current?.focus();
      textarea.current?.select();
      setNotice("Вставьте текст через меню поля или Ctrl + V");
    }
  }

  async function save(copy: boolean) {
    if (!canSave || !preview.current) return;
    setBusy(true);
    try {
      if (copy) {
        await copyCard(preview.current, !!format.page);
        setNotice("Картинка скопирована");
      } else {
        await downloadCard(preview.current, template.id, !!format.page);
      }
    } catch {
      setNotice(copy ? "Не удалось скопировать картинку. Скачайте PNG." : "Не удалось создать PNG. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  function expand() {
    if (!assets || !enlarged.current || !preview.current || !dialog.current) return;
    enlarged.current.width = format.width;
    enlarged.current.height = format.height;
    enlarged.current.getContext("2d")?.drawImage(preview.current, 0, 0);
    dialog.current.showModal();
  }

  return <>
    <style>{`@page { size: A4 ${format.page ?? "portrait"}; margin: 0; }`}</style>
    <header>
      <div className="brand"><img src="/mark.svg" alt="" width="38" height="38" />QuotePost</div>
      <div className="actions">
        <div className="history">
          <button type="button" aria-label="Отменить" title="Отменить (Ctrl + Z)" disabled={!canUndo} onClick={undo}><Undo2 /></button>
          <button type="button" aria-label="Повторить" title="Повторить (Ctrl + Shift + Z)" disabled={!canRedo} onClick={redo}><Redo2 /></button>
        </div>
        {format.page && <button type="button" className="print-action" disabled={!canSave} onClick={() => window.print()}
          title="Печать на A4 или сохранение в PDF" aria-label="Печать">
          <Printer size={18} /><span>Печать</span>
        </button>}
        <button type="button" className="copy" disabled={!canSave} onClick={() => save(true)}
          title="Копировать картинку" aria-label="Копировать картинку">
          <Copy size={18} /><span>Копировать</span>
        </button>
        <button type="button" className="download" disabled={!canSave} onClick={() => save(false)} aria-label="Скачать PNG">
          <Download size={19} /><span>Скачать <span className="extension">PNG</span></span>
        </button>
      </div>
    </header>

    <main>
      <aside aria-label="Редактор цитаты">
        <div className="controls">
          <div className="field">
            <div className="field-title">
              <label htmlFor="quote">Текст цитаты</label>
              <button type="button" className="link" onClick={paste}><Clipboard />Вставить</button>
            </div>
            <div className="input-shell quote-input">
              <textarea id="quote" placeholder="Напишите или вставьте текст…" ref={textarea}
                value={draft.text} onChange={event => edit({ text: event.target.value }, "text")}
                onFocus={event => { if (draft.text === example.text) event.target.select(); }} />
              <div className="count">
                <span>{counter(draft.text)}</span>
                {draft.text && <button type="button" aria-label="Очистить текст" title="Очистить текст"
                  onClick={() => { edit({ text: "" }); textarea.current?.focus(); }}><X /></button>}
              </div>
            </div>
          </div>
          <div className="field">
            <div className="field-title">
              <label htmlFor="author">Автор</label>
              <span className="optional">необязательно</span>
            </div>
            <div className="input-shell author-input">
              <input id="author" type="text" value={draft.author} placeholder="Имя автора или источник"
                onFocus={event => { if (draft.author === example.author) event.target.select(); }}
                onChange={event => edit({ author: event.target.value }, "author")} />
              {draft.author && <button type="button" aria-label="Убрать автора" title="Убрать автора"
                onClick={() => edit({ author: "" })}><X /></button>}
            </div>
          </div>
          <div className="field" role="group" aria-labelledby="format-title">
            <div className="field-title">
              <span id="format-title">Формат</span>
              {format.page && <span className="print-size">{pixels} · 300 dpi</span>}
            </div>
            <div className="formats">
              {formats.map(item => (
                <button key={item.ratio} type="button" aria-pressed={item === format} title={item.name}
                  className={item.page ? "paper-format" : undefined} onClick={() => edit({ ratio: item.ratio })}>
                  <span className="format-icon" style={{ aspectRatio: item.width / item.height, height: item.page === "landscape" ? 13 : undefined }} />
                  {item.page ? item.name : item.ratio}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="gallery-title">
          <h2>Шаблоны <span>{templates.length}</span></h2>
          <button className="link" type="button" onClick={() => step(1 + Math.floor(Math.random() * (templates.length - 1)))}>
            <Shuffle />Случайный
          </button>
        </div>
        <Gallery assets={assets} text={text} author={author} active={template.id}
          height={format.page ? Math.round(240 * format.height / format.width) : 300}
          select={id => edit({ template: id })} />
      </aside>

      <section className="workspace" aria-label="Предпросмотр">
        <div className="stage">
          <button className="arrow" type="button" title="Предыдущий шаблон" aria-label="Предыдущий шаблон"
            onClick={() => step(-1)}><ChevronLeft /></button>
          <button type="button" className="artwork" style={{
            width: `min(100cqw, ${100 * format.width / format.height}cqh, ${format.page === "landscape" ? 1180 : 800}px)`,
          }}
            onClick={expand} disabled={!assets} aria-label="Увеличить карточку">
            <canvas ref={preview} width={format.width} height={format.height}
              role="img" aria-label={`Шаблон «${template.name}». ${text} ${author}`} />
          </button>
          <button className="arrow" type="button" title="Следующий шаблон" aria-label="Следующий шаблон"
            onClick={() => step(1)}><ChevronRight /></button>
        </div>
        <div className="caption">
          <span aria-live="polite">{template.name}</span>
          <span className="dimensions">{dimensions}</span>
          <button type="button" title="Развернуть" aria-label="Развернуть" disabled={!assets} onClick={expand}>
            <Maximize size={17} />
          </button>
        </div>
        {failed ? <div className="message" role="alert">Не удалось загрузить оформление.
          <button onClick={() => location.reload()}>Повторить</button></div>
          : !assets ? <div className="message" role="status">Готовим шаблоны…</div>
          : warning && <div className="message warning" role="alert">{warning}</div>}
      </section>
    </main>
    {notice && <div className="toast" role="status">{notice}</div>}
    <dialog ref={dialog} aria-label="Карточка крупным планом" onClick={() => dialog.current?.close()}>
      <button type="button" aria-label="Закрыть" autoFocus><X /></button>
      <canvas ref={enlarged} />
    </dialog>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
