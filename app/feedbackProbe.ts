// Мост между указкой и PDF-листом: лист регистрирует функцию, которая по точке на экране называет зону
// (Гемара, Раши, Тосафот, другое). Так указка не знает устройства листа.
export type PdfProbe = { part: "gemara" | "rashi" | "tosafot" | "pdf"; ref: string; commentRef: string; label: string; quote: string };
type Probe = (clientX: number, clientY: number) => PdfProbe | null;
let current: Probe | null = null;
export const setPdfProbe = (probe: Probe | null) => { current = probe; };
export const probePdf = (clientX: number, clientY: number): PdfProbe | null => { try { return current ? current(clientX, clientY) : null; } catch { return null; } };
