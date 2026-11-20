// Копирование слова из карточки словаря и выбор «родного» значка копирования для устройства.
export type CopyIconStyle = "apple" | "material";

/** Устройства Apple (iPhone, iPad, Mac) рисуют значок копирования тонкими скруглёнными листами; остальные — по Material/Fluent. */
export function copyIconStyle(userAgent: string, platform = ""): CopyIconStyle {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(userAgent) || /^(Mac|iP)/i.test(platform) ? "apple" : "material";
}

/** Склеивает видимые блоки статьи словаря: пустые отбрасываются, внутри блока пробелы и пустые строки сжимаются, блоки разделены пустой строкой. */
export function joinEntryText(parts: string[]): string {
  return parts
    .map((part) => part.replace(/\s*[▼▲]/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Копирует текст в буфер обмена; true — получилось. Запасной путь для браузеров без Clipboard API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* пробуем запасной путь */ }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  } catch {
    return false;
  }
}
