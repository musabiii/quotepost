import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { crc32 } from "node:zlib";
import { preview, type PreviewServer } from "vite";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const image = (page: Page) => page.locator(".artwork canvas");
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
    await print.click();
    await expect(page.locator("body")).toHaveAttribute("data-printed", "true");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("header")).toBeHidden();
    await expect(page.locator("aside")).toBeHidden();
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
