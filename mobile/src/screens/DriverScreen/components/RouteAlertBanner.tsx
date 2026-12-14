import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Option } from '../../../api';
import { C, FONT } from '../../../theme';
import { RouteAlert } from '../hooks/useTrip';

type Props = { alert: RouteAlert | null; onSwitch: (o: Option) => void; onDismiss: () => void };

/** Aviso de que lo que vigilas (tu viaje o la recomendación) se llenó, con el plan B a la mano. */
export default function RouteAlertBanner({ alert, onSwitch, onDismiss }: Props) {
  if (!alert) return null;
  return (
    <View style={s.alertB}>
      <Text style={s.alertT}>{alert.msg}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {alert.alt && (
          <Pressable style={s.alertGo} onPress={() => onSwitch(alert.alt as Option)}>
            <Text style={s.alertGoT}>Cambiar a {alert.alt.name}</Text>
          </Pressable>
        )}
        <Pressable style={s.alertX} onPress={onDismiss}><Text style={s.alertXT}>Seguir igual</Text></Pressable>
      </View>
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  alertB: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 12 },
  alertT: { ...T, fontSize: 14, fontWeight: '700', color: '#991B1B' },
  alertGo: { backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center', flexShrink: 1 },
  alertGoT: { fontFamily: FONT, color: '#fff', fontWeight: '700', fontSize: 13 },
  alertX: { backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  alertXT: { ...T, fontWeight: '700', fontSize: 13 },
});
