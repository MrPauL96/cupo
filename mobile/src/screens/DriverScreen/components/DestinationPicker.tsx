import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from '../../../components/Icon';
import { Destination, Place } from '../../../api';
import { AREAS } from '../../../areas';
import { C, FONT } from '../../../theme';

type Props = {
  area: string;
  dest: number;
  dests: Destination[];
  custom: Place | null;
  search: string;
  setSearch: (v: string) => void;
  results: Place[];
  searching: boolean;
  onSelectArea: (areaId: string) => void;
  onSelectDest: (id: number) => void;
  onSearch: () => void;
  onPickPlace: (p: Place) => void;
  onNearMe: () => void;
  onClearCustom: () => void;
};

/** A dónde vas: barrio, destino fijo, o cualquier lugar que busques / "cerca de mí". */
export default function DestinationPicker({
  area, dest, dests, custom, search, setSearch, results, searching,
  onSelectArea, onSelectDest, onSearch, onPickPlace, onNearMe, onClearCustom,
}: Props) {
  return (
    <>
      <Text style={s.h2}>¿Hacia dónde?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8, marginBottom: 10 }}>
        {AREAS.map((a) => (
          <Pressable key={a.id} onPress={() => onSelectArea(a.id)} style={[s.chipSm, a.id === area && s.chipSmOn]}>
            <Text style={[s.chipSmT, a.id === area && s.chipSmTOn]}>{a.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
        {dests.filter((x) => x.area === area).map((x) => (
          <Pressable key={x.id} onPress={() => onSelectDest(x.id)} style={[s.chip, x.id === dest && s.chipPrimary]}>
            <Icon name="pin" size={15} color={x.id === dest ? '#fff' : C.mute} />
            <Text style={[s.chipT, x.id === dest && { color: '#fff' }]}>{x.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.searchRow}>
        <View style={s.search}>
          <Icon name="search" size={16} color="#9AA3B2" />
          <TextInput style={s.searchIn} placeholder="Buscar otro lugar" placeholderTextColor="#9AA3B2"
            value={search} onChangeText={setSearch} onSubmitEditing={onSearch} returnKeyType="search" />
        </View>
        {!!search && (
          <Pressable style={s.searchB} onPress={onSearch} accessibilityLabel="Buscar lugar">
            {searching ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="search" size={16} color="#fff" />}
          </Pressable>
        )}
      </View>
      {results.map((p, i) => (
        <Pressable key={i} onPress={() => onPickPlace(p)} style={[s.chip, { marginTop: 8, alignSelf: 'flex-start' }]}>
          <Icon name="pin" size={15} color={C.mute} /><Text style={s.chipT}>{p.name}</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <Pressable onPress={onNearMe} style={s.chip}><Icon name="pin" size={15} color={C.blue} /><Text style={[s.chipT, { color: C.blue }]}>Cerca de mí</Text></Pressable>
        {custom && (
          <Pressable onPress={onClearCustom} style={[s.chip, s.chipPrimary]}>
            <Text style={[s.chipT, { color: '#fff' }]} numberOfLines={1}>{custom.name}</Text>
            <Icon name="close" size={13} color="#fff" />
          </Pressable>
        )}
      </View>
    </>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  h2: { ...T, fontSize: 17, fontWeight: '800', marginTop: 24, marginBottom: 10, letterSpacing: -0.2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, height: 42, borderWidth: 1, borderColor: C.line },
  chipT: { ...T, fontWeight: '700', fontSize: 14 },
  chipPrimary: { backgroundColor: C.blue, borderColor: C.blue },
  chipSm: { backgroundColor: 'transparent', borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: 'center' },
  chipSmOn: { backgroundColor: '#EEF2FF' },
  chipSmT: { fontFamily: FONT, color: '#9AA3B2', fontWeight: '700', fontSize: 12 },
  chipSmTOn: { color: C.blue },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  searchIn: { ...T, flex: 1, fontSize: 14, height: '100%' },
  searchB: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
});
