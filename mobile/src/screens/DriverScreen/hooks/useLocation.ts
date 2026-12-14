import { useState } from 'react';
import * as Location from 'expo-location';
import { Loc } from '../../../api';

/** Tu ubicación del GPS, pedida solo cuando hace falta (reportar o "cerca de mí"). */
export function useLocation() {
  const [myLoc, setMyLoc] = useState<Loc | null>(null);

  const getLoc = async (): Promise<Loc> => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') throw new Error('Necesito el permiso de ubicación para eso.');
    const p = await Location.getCurrentPositionAsync({});
    const loc = { lat: p.coords.latitude, lng: p.coords.longitude };
    setMyLoc(loc);
    return loc;
  };

  return { myLoc, getLoc };
}
