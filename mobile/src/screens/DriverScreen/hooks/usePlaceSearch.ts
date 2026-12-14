import { useState } from 'react';
import { api, Loc, Place } from '../../../api';

type Deps = {
  rain: boolean;
  clearAgent: () => void;
  ask: (text: string, rainNow?: boolean, loc?: Loc | null) => void;
  setCustom: (p: Place | null) => void;
  getLoc: () => Promise<Loc>;
};

/**
 * Búsqueda libre de lugares (no son los destinos fijos del piloto) y el botón "cerca de mí".
 * Una sola responsabilidad: encontrar dónde vas, no qué parqueadero te conviene.
 */
export function usePlaceSearch({ rain, clearAgent, ask, setCustom, getLoc }: Deps) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState('');

  const nearMe = async () => {
    try {
      const loc = await getLoc();
      clearAgent();
      setCustom({ name: 'tu ubicación', lat: loc.lat, lng: loc.lng });
      ask('¿Dónde parqueo cerca de mí?', rain, loc);
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const runSearch = async () => {
    const t = search.trim();
    if (t.length < 3) return;
    setSearching(true);
    setNotice('');
    try {
      const r = await api.geocode(t);
      setResults(r);
      if (r.length === 0) setNotice('No encontré ese lugar en el Valle de Aburrá. Prueba con otro nombre.');
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const pickPlace = (p: Place) => {
    setCustom(p);
    setResults([]);
    setSearch('');
    clearAgent();
  };

  return { search, setSearch, results, searching, notice, setNotice, nearMe, runSearch, pickPlace };
}
