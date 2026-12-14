import { useCallback, useEffect, useState } from 'react';
import { api, Destination, Lot, Option, Place, Zone } from '../../../api';

/**
 * Trae y mantiene al día las zonas, los parqueaderos y las opciones recomendadas
 * para el destino (o lugar libre) y las condiciones (minutos, lluvia) actuales.
 * Una sola responsabilidad: los datos de recomendación, nada de voz ni de viaje.
 */
export function useRecommendations(dest: number, eta: number, rain: boolean, custom: Place | null) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [dests, setDests] = useState<Destination[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [z, l, o] = await Promise.all([
        api.zones(),
        api.lots(),
        custom ? api.recommendationsAt(custom.lat, custom.lng, custom.name, eta, rain) : api.recommendations(dest, eta, rain),
      ]);
      setZones(z);
      setLots(l);
      setOptions(o);
      setError(null);
    } catch {
      setError('No me pude conectar al backend. Revisa EXPO_PUBLIC_API_URL y que el servidor esté corriendo.');
    }
  }, [dest, eta, rain, custom]);

  useEffect(() => {
    api.destinations().then(setDests).catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  return { zones, lots, dests, options, error, refresh };
}
