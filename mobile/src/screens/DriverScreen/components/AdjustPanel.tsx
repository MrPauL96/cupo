import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../../../components/Icon';
import { C, FONT } from '../../../theme';

type Props = {
  eta: number;
  rain: boolean;
  show: boolean;
  onToggle: () => void;
  onEtaChange: (eta: number) => void;
  onRainToggle: () => void;
};

/** Minutos y lluvia: el agente ya los entiende por voz, esto es solo para ajustar a mano. */
export default function AdjustPanel({ eta, rain, show, onToggle, onEtaChange, onRainToggle }: Props) {
  return (
    <>
      <Pressable onPress={onToggle} style={s.casesToggle}>
        <Text style={s.casesToggleT}>{eta} min{rain ? ' · lluvia' : ''} · ajustar a mano</Text>
        <Icon name={show ? 'minus' : 'plus'} size={14} color={C.mute} />
      </Pressable>
      {show && (
        <View style={s.filters}>
          <View style={s.pill}>
            <Icon name="clock" size={16} color={C.mute} />
            <Pressable style={s.stepB} onPress={() => onEtaChange(Math.max(0, eta - 5))}><Icon name="minus" size={16} /></Pressable>
            <Text style={s.pillT}>{eta} min</Text>
            <Pressable style={s.stepB} onPress={() => onEtaChange(Math.min(45, eta + 5))}><Icon name="plus" size={16} /></Pressable>
          </View>
          <Pressable onPress={onRainToggle} style={[s.pill, rain && { backgroundColor: '#E0F2FE', borderColor: C.blue2 }]}>
            <Icon name="rain" size={18} color={rain ? '#0369A1' : C.mute} />
            <Text style={[s.pillT, rain && { color: '#0369A1' }]}>{rain ? 'Aguacero' : 'Sin lluvia'}</Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  casesToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, paddingVertical: 4 },
  casesToggleT: { ...T, color: C.mute, fontSize: 13, fontWeight: '700' },
  filters: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 12, height: 46, borderWidth: 1, borderColor: C.line },
  pillT: { ...T, fontWeight: '700', fontSize: 14, minWidth: 48, textAlign: 'center' },
  stepB: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});
