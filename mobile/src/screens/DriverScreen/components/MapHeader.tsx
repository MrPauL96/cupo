import { StyleSheet, Text, View } from 'react-native';
import CupoMap from '../../../components/CupoMap';
import { Destination, Lot, Option, Zone } from '../../../api';
import { C, FONT, shadow } from '../../../theme';

type Props = {
  top: number;
  area: string;
  zones: Zone[];
  lots: Lot[];
  dest?: Destination;
  best?: Option;
  connected: boolean;
};

/** El mapa a pantalla completa con el badge de "en vivo" y la leyenda de colores. */
export default function MapHeader({ top, area, zones, lots, dest, best, connected }: Props) {
  return (
    <View style={{ height: 360 + top * 0.4 }}>
      <CupoMap area={area} zones={zones} lots={lots} dest={dest} best={best} />
      <View style={[s.live, { top: top + 6 }, shadow(4, 14, 0.12)]}>
        <View style={[s.liveDot, { backgroundColor: connected ? C.free : C.mute }]} />
        <Text style={s.liveT}>{connected ? 'En vivo' : 'Sin conexión'}</Text>
      </View>
      <View style={[s.legend, shadow(4, 14, 0.12)]}>
        <View style={[s.legendDot, { backgroundColor: C.free }]} />
        <Text style={s.liveT}>Libre</Text>
        <View style={[s.legendDot, { backgroundColor: C.occ }]} />
        <Text style={s.liveT}>Ocupado</Text>
        <Text style={s.legendP}>P</Text>
        <Text style={s.liveT}>Privado</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  live: { position: 'absolute', left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, height: 28 },
  legend: { position: 'absolute', left: 14, bottom: 40, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, height: 28 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveT: { fontFamily: FONT, color: C.ink, fontSize: 12, fontWeight: '700' },
  legendDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#fff' },
  legendP: { fontFamily: FONT, fontSize: 10, fontWeight: '800', color: '#fff', backgroundColor: C.ink, borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' },
});
