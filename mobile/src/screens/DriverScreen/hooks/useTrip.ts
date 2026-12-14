import { useEffect, useState, type MutableRefObject } from 'react';
import { Linking } from 'react-native';
import { api, Option, Place } from '../../../api';
import { wazeUrl } from '../../../theme';

export type Trip = { id: number; option: Option; eta: number; startedAt: number; startProb: number };
export type RouteAlert = { msg: string; alt: Option | null };

type Deps = {
  dest: number;
  custom: Place | null;
  rain: boolean;
  destName: string;
  deviceIdRef: MutableRefObject<string>;
};

/**
 * "Voy en camino": arranca y termina el viaje, y cada minuto revisa si la opción
 * elegida se puso fea para avisar con tiempo. Una sola responsabilidad: el viaje en curso.
 */
export function useTrip({ dest, custom, rain, destName, deviceIdRef }: Deps) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [routeAlert, setRouteAlert] = useState<RouteAlert | null>(null);

  useEffect(() => {
    if (!trip) return;
    const id = setInterval(async () => {
      const remaining = Math.max(0, trip.eta - Math.round((Date.now() - trip.startedAt) / 60000));
      try {
        const opts = custom
          ? await api.recommendationsAt(custom.lat, custom.lng, custom.name, remaining, rain)
          : await api.recommendations(dest, remaining, rain);
        const cur = opts.find((o) => o.id === trip.option.id);
        if (!cur || cur.probability <= trip.startProb - 15) {
          const alt = opts.find((o) => o.id !== trip.option.id) ?? null;
          setRouteAlert((prev) => prev ?? { msg: `${trip.option.name} bajó a ${cur?.probability ?? 0}% de probabilidad de cupo.`, alt });
        }
      } catch {
        /* sin conexión: se reintenta en un minuto */
      }
    }, 60000);
    return () => clearInterval(id);
  }, [trip, custom, dest, rain]);

  const goTo = (o: Option) => Linking.openURL(wazeUrl(o.lat, o.lng));

  const startTrip = async (o: Option, eta: number) => {
    goTo(o);
    setRouteAlert(null);
    try {
      const t = await api.tripStart(deviceIdRef.current, o.id, o.probability, destName);
      setTrip({ id: t.id, option: o, eta, startedAt: Date.now(), startProb: o.probability });
    } catch {
      /* sin conexión: igual te llevamos */
    }
  };

  const endTrip = async (parked: boolean, onDone: (msg: string) => void) => {
    if (!trip) return;
    api.tripOutcome(trip.id, parked).catch(() => {});
    setTrip(null);
    setRouteAlert(null);
    onDone(parked ? '¡Qué bueno! Gracias por contarnos.' : 'Gracias, lo tendremos en cuenta para mejorar.');
  };

  /** Cancelar sin reportar nada (distinto de "no encontré cupo", que sí se reporta). */
  const cancelTrip = () => {
    setTrip(null);
    setRouteAlert(null);
  };

  return { trip, routeAlert, setRouteAlert, startTrip, endTrip, cancelTrip, goTo };
}
