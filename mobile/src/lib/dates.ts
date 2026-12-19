const pad2 = (n: number) => String(n).padStart(2, '0');

/** Jour local au format AAAA-MM-JJ. */
export function dayKey(d: Date | string | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}

export function monthStart(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function timeLabel(iso: string): string {
  const x = new Date(iso);
  return `${pad2(x.getHours())}:${pad2(x.getMinutes())}`;
}

export function dateLabel(d: Date | string): string {
  return new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export const pad = pad2;
