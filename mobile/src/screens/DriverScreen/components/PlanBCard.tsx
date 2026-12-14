import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../../../components/Icon';
import { Option } from '../../../api';
import { C, FONT, shadow } from '../../../theme';

type Props = { option: Option; onSelect: () => void; onGo: () => void };

/** La alternativa del otro tipo (calle vs. privado), por si la principal se llena. */
export default function PlanBCard({ option, onSelect, onGo }: Props) {
  return (
    <Pressable onPress={onSelect} style={[s.alt, shadow(4, 16, 0.06)]}>
      <View style={[s.altIcon, { backgroundColor: option.kind === 'zona' ? '#ECFDF5' : '#EEF2FF' }]}>
        <Icon name={option.kind === 'zona' ? 'pin' : 'parking'} size={20} color={option.kind === 'zona' ? C.free : C.blue} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.altK}>Plan B</Text>
        <Text style={s.optName} numberOfLines={1}>{option.name}</Text>
        <Text style={s.optSub}>{option.probability}% · {option.walkMinutes} min</Text>
      </View>
      <Pressable onPress={onGo} style={s.altGo} accessibilityLabel="Llevarme a la alternativa"><Icon name="nav" size={18} color="#fff" /></Pressable>
    </Pressable>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  alt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: C.line },
  altIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  altK: { ...T, color: C.mute, fontSize: 12, fontWeight: '700' },
  altGo: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  optName: { ...T, fontWeight: '700', fontSize: 15 },
  optSub: { ...T, color: C.mute, fontSize: 13, marginTop: 2 },
});
