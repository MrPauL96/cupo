import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, FONT } from '../../../theme';
import { Trip } from '../hooks/useTrip';

type Props = { trip: Trip | null; onParked: () => void; onNotFound: () => void; onCancel: () => void };

/** Mientras vas en camino: confirmar que parqueaste, o que no encontraste cupo. */
export default function TripBanner({ trip, onParked, onNotFound, onCancel }: Props) {
  if (!trip) return null;
  return (
    <View style={s.tripB}>
      <Text style={s.tripK}>En camino</Text>
      <Text style={s.tripT} numberOfLines={1}>{trip.option.name}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <Pressable style={s.tripYes} onPress={onParked}><Text style={s.tripYesT}>Ya parqué</Text></Pressable>
        <Pressable style={s.tripNo} onPress={onNotFound}><Text style={s.tripNoT}>No encontré cupo</Text></Pressable>
        <Pressable style={s.alertX} onPress={onCancel}><Text style={s.alertXT}>Cancelar</Text></Pressable>
      </View>
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  tripB: { backgroundColor: '#EEF4FF', borderColor: '#C7D7FE', borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 12 },
  tripK: { ...T, color: C.blue, fontSize: 12, fontWeight: '800' },
  tripT: { ...T, fontSize: 16, fontWeight: '800', marginTop: 2 },
  tripYes: { backgroundColor: C.free, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tripYesT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
  tripNo: { backgroundColor: C.occ, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tripNoT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
  alertX: { backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  alertXT: { ...T, fontWeight: '700', fontSize: 13 },
});
