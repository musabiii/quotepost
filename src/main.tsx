import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, Clipboard, Copy, Download, Maximize, Printer, Redo2, Shuffle, Type, Undo2, X,
} from "lucide-react";
import { example, formats, useEditor } from "./editor";
import { fontNames, loadPrintFonts, printFonts, templateFont } from "./print-fonts";
import { drawSheet, scalePreview, sheetLayout, sizes, type Position } from "./sheet";
import { copyCard, downloadCard } from "./export";
import {
  type CardAssets, type PageStyle, drawQuoteCard, quoteCardAssets,
} from "./quote-card";
import "./fonts.css";
import "./print-fonts.css";
import "./style.css";

type Artwork = { assets: CardAssets | null; text: string; author: string };

function Gallery({ assets, text, author, active, height, select, templates }: Artwork & {
  templates: readonly PageStyle[];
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
  }, [assets, text, author, height, templates]);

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

function SheetControls({ editor, layout }: {
  editor: ReturnType<typeof useEditor>;
  layout: ReturnType<typeof sheetLayout>;
}) {
  const { draft, format, edit } = editor;
  return <div className="sheet-controls" role="group" aria-label="Размер карточки на листе">
    <div className="sheet-sizes">
      {sizes.map(({ parts, name }) => (
        <button type="button" key={parts} aria-pressed={parts === draft.parts} aria-label={name}
          onClick={() => edit({ parts })}>
          <span aria-hidden="true" className={`sheet-icon ${format.page} parts-${parts}`} />
          <span className="size-name">{name}</span>
          <span className="size-short" aria-hidden="true">{parts === 1 ? "A4" : parts === 2 ? "½" : "¼"}</span>
        </button>
      ))}
    </div>
    {layout.parts > 1 && <div className="placement">
      <select aria-label="Размещение на листе" value={draft.position}
        onChange={event => edit({ position: event.target.value === "all" ? "all" : Number(event.target.value) as Position })}>
        {layout.positions.map((name, i) => <option key={i} value={i}>{name}</option>)}
        <option value="all">{layout.parts} копии на листе</option>
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </div>}
  </div>;
}

function App() {
  const editor = useEditor();
  const { draft, template, format, templates, monochrome, chooseTemplate, step, edit, undo, redo, canUndo, canRedo } = editor;
  const [baseAssets, setAssets] = useState<CardAssets | null>(null);
  const [assetFailed, setFailed] = useState(false);
  const [fontState, setFontState] = useState<"idle" | "ready" | "failed">("idle");
  const assets = monochrome && fontState !== "ready" ? null : baseAssets;
  const failed = assetFailed || (monochrome && fontState === "failed");
  const font = monochrome ? templateFont(template) : undefined;
  const [warning, setWarning] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const enlarged = useRef<HTMLCanvasElement>(null);
  const text = draft.text.trim();
  const author = draft.author.trim();
  const sample = (text || example.text).slice(0, 40).replace(/\s+/g, " ").replace(/^(.{10,16}) .+$/, "$1");
  const canSave = !!assets && !!text && !failed && !warning && !busy;
  const pixels = `${format.width} × ${format.height} px`;
  const layout = useMemo(() => sheetLayout(format.width, format.height, format.page ? draft.parts : 1), [format, draft.parts]);
  const sheet = layout.parts === 1 ? "A4" : layout.parts === 2 ? "½ A4" : "¼ A4";
  const width = (format.page === "portrait" ? 210 : 297) / layout.columns;
  const height = (format.page === "portrait" ? 297 : 210) / layout.rows;
  const dimensions = format.page ? `${sheet} · ${width.toLocaleString("ru")} × ${height.toLocaleString("ru")} мм` : pixels;

  useEffect(() => {
    quoteCardAssets().then(setAssets, () => setFailed(true));
  }, []);

  useEffect(() => {
    if (monochrome && fontState === "idle") {
      loadPrintFonts().then(() => setFontState("ready"), () => setFontState("failed"));
    }
  }, [monochrome, fontState]);

  useLayoutEffect(() => {
    if (!assets || !preview.current) return;
    const { quoteClipped, creditClipped } = drawSheet(preview.current, template, text, author, assets, layout, draft.position);
    if (screen.current) scalePreview(preview.current, screen.current);
    setWarning(quoteClipped ? "Цитата не помещается. Сократите текст или смените шаблон."
      : creditClipped ? "Подпись не помещается. Сократите её или смените шаблон." : "");
  }, [assets, template, text, author, layout, draft.position]);

  useLayoutEffect(() => {
    const source = preview.current;
    const target = screen.current;
    if (!source || !target) return;
    const observer = new ResizeObserver(() => scalePreview(source, target));
    observer.observe(source);
    return () => observer.disconnect();
  }, [format.page]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (dialog.current?.open || picker.current?.open || event.isComposing || event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        if (event.code === "KeyZ" || event.code === "KeyY") {
          event.preventDefault();
          if (event.shiftKey || event.code === "KeyY") redo();
          else undo();
        }
      } else if (!(event.target instanceof HTMLElement && event.target.matches("input, textarea, select"))) {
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

  function showFonts() {
    picker.current?.showModal();
    picker.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }

  return <>
    <style>{`@page { size: A4 ${format.page ?? "portrait"}; margin: 0; }`}</style>
    <header>
      <div className="brand"><img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="38" height="38" />QuotePost</div>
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
                {font && <button className="font-picker" type="button" aria-label="Шрифт цитаты" title="Шрифт цитаты"
                  disabled={!assets} aria-haspopup="dialog" onClick={showFonts}>
                  <Type /><span>{font}</span><ChevronDown />
                </button>}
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
        {format.page && <div className="palette" role="group" aria-label="Оформление для печати">
          <button type="button" aria-pressed={!monochrome} onClick={() => edit({ monochrome: false })}>
            <span className="swatch" />Цветные
          </button>
          <button type="button" aria-pressed={monochrome} onClick={() => edit({ monochrome: true })}>
            <span className="swatch mono" />Чёрно-белые
          </button>
        </div>}
        <Gallery assets={assets} text={text} author={author} active={template.id} templates={templates}
          height={format.page ? Math.round(240 * layout.height / layout.width) : 300}
          select={chooseTemplate} />
      </aside>

      <section className={format.page ? "workspace paper" : "workspace"} aria-label="Предпросмотр">
        {format.page && <SheetControls editor={editor} layout={layout} />}
        <div className="stage">
          <button className="arrow" type="button" title="Предыдущий шаблон" aria-label="Предыдущий шаблон"
            onClick={() => step(-1)}><ChevronLeft /></button>
          <button type="button" className="artwork" style={{
            width: `min(100cqw, ${100 * format.width / format.height}cqh, ${format.page === "landscape" ? 1180 : 800}px)`,
          }}
            onClick={expand} disabled={!assets} aria-label="Увеличить карточку">
            <canvas ref={preview} width={format.width} height={format.height}
              role="img" aria-label={`Шаблон «${template.name}». ${text} ${author}`} />
            {format.page && <canvas ref={screen} className="screen-preview" aria-hidden="true" />}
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
    <dialog className="zoom-dialog" ref={dialog} aria-label="Карточка крупным планом" onClick={() => dialog.current?.close()}>
      <button type="button" aria-label="Закрыть" autoFocus><X /></button>
      <canvas ref={enlarged} />
    </dialog>
    {font && <dialog className="font-dialog" ref={picker} aria-labelledby="font-heading"
      onClick={event => { if (event.target === event.currentTarget) picker.current?.close(); }}>
      <div className="font-title">
        <h2 id="font-heading">Шрифт цитаты</h2>
        <button type="button" aria-label="Закрыть" onClick={() => picker.current?.close()}><X size={20} /></button>
      </div>
      <div className="font-list">
        {fontNames.map(name => {
          const face = printFonts[name];
          return <button type="button" key={name} aria-label={name} aria-pressed={name === font}
            onClick={() => { editor.chooseFont(name); picker.current?.close(); }}>
            <span className="font-name">{name}
              {name === editor.originalFont && <span>По шаблону</span>}
              {name === font && <Check size={17} />}
            </span>
            <span className="font-sample" style={{
              fontFamily: face.family, fontWeight: face.weight, fontStyle: "italic" in face ? "italic" : "normal",
            }}>{sample}</span>
          </button>;
        })}
      </div>
    </dialog>}
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
