/** Presentation only: the API speaks UTC, people read Lisbon time. */

const TIME = new Intl.DateTimeFormat('pt-PT', {
  timeZone: 'Europe/Lisbon',
  hour: '2-digit',
  minute: '2-digit',
});

/** Lower case without accents, so that "estacao" finds "Estação". */
export function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function lisbonTime(iso: string): string {
  return TIME.format(new Date(iso));
}

export function ageText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) {
    return seconds === 1 ? '1 segundo' : `${String(seconds)} segundos`;
  }
  if (minutes < 60) {
    return minutes === 1 ? '1 minuto' : `${String(minutes)} minutos`;
  }
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? '1 hora' : `${String(hours)} horas`;
}

/** How long until an instant, measured against the server's clock. */
export function waitText(at: string, now: string): string {
  const minutes = Math.round((Date.parse(at) - Date.parse(now)) / 60_000);
  if (!(minutes >= 1)) {
    return 'Agora';
  }
  return minutes < 60
    ? `${String(minutes)} min`
    : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** An average delay in words; under half a minute is on time. */
export function delayText(seconds: number): string {
  const minutes = Math.round(Math.abs(seconds) / 60);
  if (minutes === 0) {
    return 'a horas';
  }
  return `${String(minutes)} min ${seconds > 0 ? 'atrasado' : 'adiantado'}`;
}

/** The first day of a period of so many days that ends today, in Lisbon. */
export function since(days: number): string {
  const from = new Date(Date.now() - (days - 1) * 86_400_000);
  return from.toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });
}
