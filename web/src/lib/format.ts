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
