import { ageText } from '../lib/format';

const STALE_AFTER_S = 60;

interface Props {
  /** Age of the newest position when the response arrived; null if there never was one. */
  dataAgeS: number | null | undefined;
  failed: boolean;
}

export function StaleNotice({ dataAgeS, failed }: Props) {
  let message = '';
  if (failed) {
    message = 'Não foi possível atualizar os dados. As posições mostradas podem estar antigas.';
  } else if (dataAgeS === null) {
    message = 'Ainda não há dados ao vivo.';
  } else if (dataAgeS !== undefined && dataAgeS >= STALE_AFTER_S) {
    message = `Atenção: dados de há ${ageText(dataAgeS)}.`;
  }
  // The live region stays in the page so that screen readers announce changes.
  return <div role="status">{message !== '' && <p className="notice">{message}</p>}</div>;
}
