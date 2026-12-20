import { useEffect, useState } from 'react';

import type { Position } from '../lib/place';

/** Set once the person has asked, so that the next visit does not ask them to tap again. */
const ASKED = 'pontual-nearby';

function asked(): boolean {
  try {
    return window.localStorage.getItem(ASKED) === '1';
  } catch {
    return false;
  }
}

export function usePosition() {
  const [wanted, setWanted] = useState(asked);
  const [position, setPosition] = useState<Position | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!wanted || !('geolocation' in navigator)) {
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (found) => {
        setProblem('');
        setPosition({ lat: found.coords.latitude, lon: found.coords.longitude });
        try {
          window.localStorage.setItem(ASKED, '1');
        } catch {
          // Asked again next time.
        }
      },
      () => {
        setProblem('Não foi possível obter a tua localização.');
        setWanted(false);
      },
      { maximumAge: 60_000, timeout: 15_000 },
    );
  }, [wanted]);

  const unsupported = wanted && !('geolocation' in navigator);
  return {
    position,
    problem: unsupported ? 'Este navegador não permite obter a localização.' : problem,
    searching: wanted && !unsupported && position === null && problem === '',
    ask: () => {
      setProblem('');
      setWanted(true);
    },
  };
}
