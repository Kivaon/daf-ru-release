/** Проверка заголовка «Authorization: Bearer <секрет>» без утечки по времени сравнения. */
export async function botAuthorized(header: string | null, secret: string): Promise<boolean> {
  const match = header?.match(/^Bearer (.+)$/);
  if (!match || !secret) return false;
  const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(match[1]), digest(secret)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
