import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Severity } from '../types/models';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatRelative(iso: string, nowIso?: string): string {
  const now = nowIso ? new Date(nowIso).getTime() : Date.now();
  const target = new Date(iso).getTime();
  const diffMin = Math.round((now - target) / 60000);
  if (diffMin < 1 && diffMin >= -1) return 'Just now';
  if (diffMin > 0) {
    if (diffMin < 60) return `${diffMin}m ago`;
    const hrs = Math.round(diffMin / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.round(hrs / 24);
    return `${days}d ago`;
  } else {
    const absMin = Math.abs(diffMin);
    if (absMin < 60) return `In ${absMin}m`;
    const hrs = Math.round(absMin / 60);
    if (hrs < 24) return `In ${hrs}h`;
    const days = Math.round(hrs / 24);
    return `In ${days}d`;
  }
}

export function severityStyle(sev: Severity): { bg: string; text: string; dot: string; border: string } {
  switch (sev) {
    case 'critical':
      return {
        bg: 'bg-[#F4DFDD]',
        text: 'text-[#8E2823]',
        dot: 'bg-[#B93832]',
        border: 'border-[#B93832]/30',
      };
    case 'high':
      return {
        bg: 'bg-[#F8E3DA]',
        text: 'text-[#A83C14]',
        dot: 'bg-[#E65C28]',
        border: 'border-[#E65C28]/30',
      };
    case 'medium':
      return {
        bg: 'bg-[#F5EBD4]',
        text: 'text-[#7D5714]',
        dot: 'bg-[#B88428]',
        border: 'border-[#B88428]/30',
      };
    default:
      return {
        bg: 'bg-[#E3EAE5]',
        text: 'text-[#314836]',
        dot: 'bg-[#46644D]',
        border: 'border-[#46644D]/30',
      };
  }
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined)[][],
): void {
  const escape = (val: string | number | boolean | undefined) => {
    const raw = String(val ?? '');
    const s = typeof val === 'string' && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Downscale uploaded or camera images to keep LocalStorage/IndexedDB fast and bounded.
 */
export async function fileToCompressedDataUrl(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!file.type.startsWith('image/')) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = result;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
