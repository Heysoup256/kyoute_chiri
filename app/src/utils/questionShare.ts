import type { GeneratedDrillQuestion } from '../components/practice/drillTypes';

export type SharedPracticePayload =
  | { v: 1; kind: 'drill'; question: GeneratedDrillQuestion }
  | { v: 1; kind: 'minimock'; questions: GeneratedDrillQuestion[] };

export const SHARED_HASH_PREFIX = '#shared_q=';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): Uint8Array {
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    const raw = new Uint8Array(input.length + 1);
    raw[0] = 0;
    raw.set(input, 1);
    return raw;
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const ab = await new Response(cs.readable).arrayBuffer();
    const deflated = new Uint8Array(ab);
    const out = new Uint8Array(deflated.length + 1);
    out[0] = 1;
    out.set(deflated, 1);
    return out;
  } catch {
    const raw = new Uint8Array(input.length + 1);
    raw[0] = 0;
    raw.set(input, 1);
    return raw;
  }
}

async function decompressBytes(input: Uint8Array): Promise<Uint8Array> {
  if (input.length === 0) throw new Error('Empty payload');
  const flag = input[0];
  const body = input.subarray(1);
  if (flag === 0) return body;
  if (flag === 1 && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(body));
    await writer.close();
    const ab = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(ab);
  }
  throw new Error('Unsupported compression format');
}

export function isValidSharedQuestion(q: unknown): q is GeneratedDrillQuestion {
  if (!q || typeof q !== 'object') return false;
  const o = q as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.promptTitle === 'string' &&
    typeof o.promptBody === 'string' &&
    Array.isArray(o.choices) &&
    o.choices.length >= 2 &&
    typeof o.correctIndex === 'number' &&
    typeof o.explanation === 'string'
  );
}

export async function encodeSharedPayload(payload: SharedPracticePayload): Promise<string> {
  const jsonText = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(jsonText);
  const packed = await compressBytes(encoded);
  return toBase64Url(packed);
}

export async function decodeSharedPayload(token: string): Promise<SharedPracticePayload | null> {
  try {
    const raw = fromBase64Url(token.trim());
    const inflated = await decompressBytes(raw);
    const parsed = JSON.parse(new TextDecoder().decode(inflated)) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.v !== 1) return null;
    if (obj.kind === 'drill' && isValidSharedQuestion(obj.question)) {
      return { v: 1, kind: 'drill', question: obj.question };
    }
    if (
      obj.kind === 'minimock' &&
      Array.isArray(obj.questions) &&
      obj.questions.length > 0 &&
      obj.questions.every((item) => isValidSharedQuestion(item))
    ) {
      return { v: 1, kind: 'minimock', questions: obj.questions };
    }
    return null;
  } catch {
    return null;
  }
}

export async function buildShareUrl(payload: SharedPracticePayload): Promise<string> {
  const token = await encodeSharedPayload(payload);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${SHARED_HASH_PREFIX}${token}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
