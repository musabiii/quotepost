import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { crc32 } from "node:zlib";
import { preview, type PreviewServer } from "vite";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const image = (page: Page) => page.locator('.artwork canvas[role="img"]');
const download = (page: Page) => button(page, "Скачать PNG");
const paper = [["A4 книжный", 2480, 3508], ["A4 альбомный", 3508, 2480]] as const;
const formats = [["1:1", 1080, 1080], ["4:5", 1080, 1350], ["9:16", 1080, 1920], ...paper] as const;

let server: PreviewServer;
test.beforeAll(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 4174 } });
});
test.afterAll(async () => { await server.close(); });

test.beforeEach(async ({ page }) => {
  await page.goto(server.resolvedUrls!.local[0]);
  await expect(download(page)).toBeEnabled();
});

test("текст, подпись, выбор оформления и история", async ({ page }) => {
  const quote = page.getByLabel("Текст цитаты", { exact: true });
  const author = page.getByLabel("Автор", { exact: true });
  const text = "Свет над рекой.\n\nНовая строка 🌞";
  await quote.fill(text);
  await expect(author).toHaveValue("");
  await author.fill("Подпись");
  await button(page, "Баухаус").click();
  await button(page, "Следующий шаблон").click();
  await expect(button(page, "Гербарий")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Отменить").click();
  await expect(button(page, "Баухаус")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Повторить").click();
  await button(page, "Увеличить карточку").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.reload();
  await expect(quote).toHaveValue(text);
  await expect(author).toHaveValue("Подпись");
  await expect(button(page, "Гербарий")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Очистить текст").click();
  await expect(download(page)).toBeDisabled();
  await quote.fill("Очень длинный фрагмент. ".repeat(120));
  await expect(page.getByRole("alert")).toContainText("Цитата не помещается");
  await expect(download(page)).toBeDisabled();
  await quote.fill("Коротко");
  await author.fill("О".repeat(500));
  await expect(page.getByRole("alert")).toContainText("Подпись не помещается");
  await button(page, "Убрать автора").click();
  await expect(download(page)).toBeEnabled();
});

test("PNG во всех форматах в точности совпадает с холстом", async ({ page }) => {
  test.setTimeout(60_000);
  await page.locator("textarea").fill("Привет, мир! 🌍\nQuotePost");
  for (const [ratio, width, height] of formats) {
    await button(page, ratio).click();
    const [file] = await Promise.all([page.waitForEvent("download"), download(page).click()]);
    const bytes = await readFile(await file.path());
    expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([width, height]);
    if (ratio.startsWith("A4")) {
      const density = bytes.indexOf("pHYs");
      expect(density).toBeGreaterThan(0);
      expect(density).toBeLessThan(bytes.indexOf("IDAT"));
      expect(bytes.readUInt32BE(density + 4)).toBe(11811);
      expect(bytes.readUInt32BE(density + 8)).toBe(11811);
      expect(bytes[density + 12]).toBe(1);
      expect(bytes.readUInt32BE(density + 13)).toBe(crc32(bytes.subarray(density, density + 13)));
    }
    const url = new URL(`/check-${width}-${height}.png`, page.url()).href;
    await page.route(url, route => route.fulfill({ contentType: "image/png", body: bytes }), { times: 1 });
    const samePixels = await image(page).evaluate(async (canvas: HTMLCanvasElement, url) => {
      const saved = new Image();
      saved.src = url;
      await saved.decode();
      const { width, height } = canvas;
      const decoded = new OffscreenCanvas(width, height).getContext("2d")!;
      decoded.drawImage(saved, 0, 0);
      const actual = decoded.getImageData(0, 0, width, height).data;
      const expected = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
      return actual.every((value, i) => value === expected[i]);
    }, url);
    expect(samePixels).toBe(true);
  }
});

test("все шаблоны во всех пропорциях", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  const options = page.locator(".template");
  await expect(options).toHaveCount(17);
  for (const [ratio] of formats) {
    await button(page, ratio).click();
    const backgrounds = new Set<string>();
    for (const option of await options.all()) {
      await option.click();
      await expect(option).toHaveAttribute("aria-pressed", "true");
      await expect(download(page)).toBeEnabled();
      backgrounds.add(await image(page).evaluate((canvas: HTMLCanvasElement) => {
        const sample = document.createElement("canvas");
        sample.width = sample.height = 16;
        sample.getContext("2d")!.drawImage(canvas, 0, 0, 16, 16);
        return sample.toDataURL();
      }));
    }
    expect(backgrounds.size).toBe(17);
  }
  expect(errors).toEqual([]);
});

test("на узком экране видны кнопки, карточка и редактор", async ({ page }) => {
  await button(page, "A4 альбомный").click();
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    await expect(download(page)).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Печать")).toBeInViewport({ ratio: 1 });
    await expect(image(page)).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator("textarea")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await button(page, "Время").click();
    await expect(image(page)).toBeInViewport();
    await page.locator("aside").evaluate(el => el.scrollTop = 0);
  }
});

test("вставка и копирование через изолированный буфер", async ({ page }) => {
  await page.evaluate(() => {
    let pasted: ClipboardItem[];
    Object.defineProperty(navigator, "clipboard", { value: {
      readText: async () => "Строка 1\r\nСтрока 2",
      write: async (items: ClipboardItem[]) => { pasted = items; },
      read: async () => pasted,
    } });
  });
  await button(page, "Вставить").click();
  await expect(page.locator("textarea")).toHaveValue("Строка 1\nСтрока 2");
  await button(page, "Копировать картинку").click();
  await expect(page.getByRole("status")).toHaveText("Картинка скопирована");
  expect(await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const image = await createImageBitmap(await item.getType("image/png"));
    return [image.width, image.height];
  })).toEqual([1080, 1350]);
});

test("печать одной страницы A4 без интерфейса в обеих ориентациях", async ({ page }) => {
  const print = button(page, "Печать");
  await expect(print).toBeHidden();
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "true"; }; });
  for (const [name, width, height] of paper) {
    await button(page, name).click();
    await expect(print).toBeEnabled();
    await button(page, "Чёрно-белые").click();
    await button(page, width < height ? "Половина" : "Четверть").click();
    await page.getByLabel("Размещение на листе").selectOption("all");
    await print.click();
    await expect(page.locator("body")).toHaveAttribute("data-printed", "true");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("header")).toBeHidden();
    await expect(page.locator("aside")).toBeHidden();
    await expect(page.locator(".sheet-controls")).toBeHidden();
    await expect(image(page)).toBeVisible();
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
    const boxes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
    expect(boxes).toHaveLength(1);
    const [x, y] = boxes[0].slice(1).map(points => Math.round(Number(points) * 25.4 / 72));
    expect([x, y]).toEqual(width < height ? [210, 297] : [297, 210]);
    expect(pdf).toMatch(new RegExp(`/Width ${width}\\s+/Height ${height}\\b`));
    await page.emulateMedia({ media: "screen" });
  }
  await button(page, "Очистить текст").click();
  await expect(print).toBeDisabled();
});

test("чёрно-белые шаблоны сохраняют белый фон даже с цветными эмодзи", async ({ page }) => {
  test.setTimeout(60_000);
  await button(page, "A4 книжный").click();
  await button(page, "Чёрно-белые").click();
  await page.locator("textarea").fill("Свет над рекой 🌅");
  await page.locator("#author").fill("Автор 🌻");
  const options = page.locator(".template");
  await expect(options).toHaveCount(12);
  for (const [name] of paper) {
    await button(page, name).click();
    for (const option of await options.all()) {
      await option.click();
      await expect(download(page)).toBeEnabled();
      const colors = await image(page).evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        let black = 0, white = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) return null;
          if (!data[i]) black++;
          if (data[i] === 255) white++;
        }
        return { black, white: white / (canvas.width * canvas.height) };
      });
      expect(colors?.black).toBeGreaterThan(100);
      expect(colors?.white).toBeGreaterThan(.8);
    }
  }
  await button(page, "1:1").click();
  await expect(button(page, "Чёрно-белые")).toBeHidden();
  await expect(button(page, "Горизонт")).toHaveAttribute("aria-pressed", "true");
  await button(page, "A4 книжный").click();
  await expect(button(page, "Афиша")).toHaveAttribute("aria-pressed", "true");
});

async function cells(page: Page, columns: number, rows: number) {
  return image(page).evaluate((canvas: HTMLCanvasElement, { columns, rows }) => {
    const crop = document.createElement("canvas");
    crop.width = crop.height = 48;
    const context = crop.getContext("2d")!;
    const w = canvas.width / columns, h = canvas.height / rows;
    context.fillStyle = "white";
    context.fillRect(0, 0, 48, 48);
    const empty = crop.toDataURL();
    return Array.from({ length: columns * rows }, (_, i) => {
      context.drawImage(canvas, (i % columns) * w, Math.floor(i / columns) * h, w, h, 0, 0, 48, 48);
      const data = crop.toDataURL();
      return data === empty ? "" : data;
    });
  }, { columns, rows });
}

test("кириллические шрифты загружаются к печати и сохраняются отдельно для каждого шаблона", async ({ page }) => {
  await button(page, "A4 книжный").click();
  await button(page, "Чёрно-белые").click();
  const picker = button(page, "Шрифт цитаты");
  await expect(picker).toBeEnabled();
  const templates = [
    ["Прибой", "Lobster"], ["Ар-деко", "Yeseva One"], ["Письмо", "Marck Script"],
    ["Орбита", "Russo One"], ["Луг", "Cormorant Garamond"], ["Ритм", "Oswald"],
  ];
  for (const [name, font] of templates) {
    await button(page, name).click();
    await expect(picker).toHaveText(font);
    await expect(button(page, "Печать")).toBeEnabled();
  }
  await button(page, "Четверть").click();
  await page.getByLabel("Размещение на листе").selectOption("all");
  const original = await cells(page, 2, 2);
  await picker.click();
  const dialog = page.getByRole("dialog", { name: "Шрифт цитаты" });
  const samples = dialog.locator(".font-sample");
  await expect(samples).toHaveCount(11);
  expect(await samples.evaluateAll(async items => {
    return Promise.all(items.map(async item => {
      const style = getComputedStyle(item);
      const font = `${style.fontStyle} ${style.fontWeight} 48px ${style.fontFamily}`;
      const ready = document.fonts.check(font, "Цитата");
      const faces = await document.fonts.load(font, "Цитата");
      return ready && faces.length > 0;
    }));
  })).toEqual(Array(11).fill(true));
  await expect(button(page, "Oswald")).toContainText("По шаблону");
  await button(page, "Cormorant Garamond").click();
  await expect(dialog).toBeHidden();
  const custom = await cells(page, 2, 2);
  expect(custom[0]).not.toEqual(original[0]);
  expect(new Set(custom).size).toBe(1);
  await button(page, "Отменить").click();
  expect(await cells(page, 2, 2)).toEqual(original);
  await button(page, "Повторить").click();
  await button(page, "Письмо").click();
  await expect(picker).toHaveText("Marck Script");
  await button(page, "Цветные").click();
  await expect(picker).toBeHidden();
  await button(page, "Чёрно-белые").click();
  await button(page, "Ритм").click();
  await page.reload();
  await expect(picker).toBeEnabled();
  await expect(picker).toHaveText("Cormorant Garamond");
  expect(await cells(page, 2, 2)).toEqual(custom);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(picker).toBeInViewport({ ratio: 1 });
  expect(await page.locator("aside").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await picker.click();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Cormorant Garamond")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Oswald").click();
  expect(await cells(page, 2, 2)).toEqual(original);
});

test("одна карточка в выбранной части A4 или одинаковые копии на всём листе", async ({ page }) => {
  test.setTimeout(60_000);
  const position = page.getByLabel("Размещение на листе");
  for (const [name, width, height] of paper) {
    await button(page, name).click();
    for (const palette of ["Чёрно-белые", "Цветные"]) {
      await button(page, palette).click();
      await expect(download(page)).toBeEnabled();
      for (const [size, count] of [["Половина", 2], ["Четверть", 4]] as const) {
        const columns = count === 4 || width > height ? 2 : 1;
        await button(page, size).click();
        for (let i = 0; i < count; i++) {
          await position.selectOption(String(i));
          const parts = await cells(page, columns, count / columns);
          expect(parts.map(Boolean)).toEqual(parts.map((_, n) => n === i));
        }
        await position.selectOption("all");
        const copies = await cells(page, columns, count / columns);
        expect(copies[0]).toBeTruthy();
        expect(new Set(copies).size).toBe(1);
      }
    }
  }
  await position.selectOption("3");
  await button(page, "Отменить").click();
  await expect(position).toHaveValue("all");
  await button(page, "Повторить").click();
  await page.reload();
  await expect(position).toHaveValue("3");
  await button(page, "Половина").click();
  await expect(position).toHaveValue("0");
  await button(page, "Весь лист").click();
  await expect(position).toBeHidden();
  await expect(download(page)).toBeEnabled();
});
