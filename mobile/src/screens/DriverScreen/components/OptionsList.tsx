import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../../../components/Icon';
import { Option } from '../../../api';
import { C, FONT, probColor, probLabel } from '../../../theme';

type Filter = 'todas' | 'zona' | 'parqueadero';

type Props = {
  options: Option[];
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  excludeIds: (string | undefined)[];
  bestId?: string;
  onPick: (o: Option) => void;
};

const TABS: [Filter, string][] = [['todas', 'Todas'], ['zona', 'En la calle'], ['parqueadero', 'Privados']];

/** Las demás opciones cerca, sin repetir la recomendación principal ni el plan B. */
export default function OptionsList({ options, filter, onFilterChange, excludeIds, bestId, onPick }: Props) {
  const list = options.filter((o) => (filter === 'todas' || o.kind === filter) && !excludeIds.includes(o.id)).slice(0, 5);
  return (
    <>
      <Text style={s.h2}>Otras opciones</Text>
      <View style={s.seg}>
        {TABS.map(([k, t]) => (
          <Pressable key={k} onPress={() => onFilterChange(k)} style={[s.segB, filter === k && s.segOn]}>
            {k === 'zona' && <View style={[s.legendDot, { backgroundColor: C.free }]} />}
            {k === 'parqueadero' && <Text style={[s.legendP, filter === k && { backgroundColor: '#fff', color: C.ink }]}>P</Text>}
            <Text style={[s.segT, filter === k && { color: '#fff' }]}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {list.map((o) => {
        const on = o.id === bestId;
        return (
          <Pressable key={o.id} onPress={() => onPick(o)} style={[s.opt, on && { borderColor: C.blue, backgroundColor: '#F5F8FF' }]}>
            <View style={[s.dot, { backgroundColor: probColor(o.probability) }]} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Icon name={o.kind === 'zona' ? 'pin' : 'parking'} size={13} color={o.kind === 'zona' ? C.free : C.blue} />
                <Text style={s.optName} numberOfLines={1}>{o.name}</Text>
              </View>
              <Text style={s.optSub} numberOfLines={1}>{o.walkMinutes} min · {o.freeNow >= 0 ? `${o.freeNow} libres` : 'sin dato'}</Text>
            </View>
            <Text style={[s.optStatus, { color: probColor(o.probability) }]} numberOfLines={1}>{probLabel(o.probability)}</Text>
          </Pressable>
        );
      })}
    </>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  h2: { ...T, fontSize: 17, fontWeight: '800', marginTop: 24, marginBottom: 10, letterSpacing: -0.2 },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 999, padding: 4, marginBottom: 12 },
  segB: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 38, borderRadius: 999 },
  segOn: { backgroundColor: C.ink },
  segT: { ...T, fontWeight: '700', fontSize: 13, color: C.mute },
  legendDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#fff' },
  legendP: { fontFamily: FONT, fontSize: 10, fontWeight: '800', color: '#fff', backgroundColor: C.ink, borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 18, padding: 12, marginBottom: 10, borderWidth: 1.5, borderColor: 'transparent' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  optName: { ...T, fontWeight: '700', fontSize: 15 },
  optSub: { ...T, color: C.mute, fontSize: 13, marginTop: 2 },
  optStatus: { fontFamily: FONT, fontSize: 13, fontWeight: '800', maxWidth: 92, textAlign: 'right' },
});
