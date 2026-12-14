import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from '../../../components/Icon';
import { Scenario } from '../../../api';
import { C, FONT } from '../../../theme';

type Props = { visible: boolean; scenarios: Scenario[]; active: Scenario | null; onPlay: (sc: Scenario) => void; onExit: () => void };

/** Carrusel de prompts para probar la app de una, y la cinta de "caso de demo activo". */
export default function ScenarioCarousel({ visible, scenarios, active, onPlay, onExit }: Props) {
  return (
    <>
      {visible && (
        <>
          <Text style={s.tryLabel}>Prueba preguntarle esto</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8, marginBottom: 20 }}>
            {scenarios.map((sc) => (
              <Pressable key={sc.id} onPress={() => onPlay(sc)} style={[s.tryCard, { backgroundColor: sc.rain ? '#0C4A6E' : '#1E1B4B' }]}>
                <View style={s.tryIcon}><Icon name={sc.rain ? 'rain' : 'spark'} size={16} color="#fff" /></View>
                <Text style={s.tryQuote} numberOfLines={3}>“{sc.say}”</Text>
                <Text style={s.tryWhen} numberOfLines={1}>{sc.when}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
      {active && (
        <View style={s.caseOn}>
          <View style={{ flex: 1 }}>
            <Text style={s.caseOnK}>Caso de demo · {active.when}</Text>
            <Text style={s.caseOnT}>{active.lesson}</Text>
          </View>
          <Pressable onPress={onExit} style={s.caseExit}><Text style={s.caseExitT}>Salir</Text></Pressable>
        </View>
      )}
    </>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  tryLabel: { ...T, color: C.mute, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  tryCard: { width: 190, borderRadius: 20, padding: 14, justifyContent: 'space-between', minHeight: 120 },
  tryIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tryQuote: { fontFamily: FONT, color: '#fff', fontSize: 14, fontWeight: '700', lineHeight: 19, fontStyle: 'italic' },
  tryWhen: { fontFamily: FONT, color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '700', marginTop: 10 },
  caseOn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EEF4FF', borderRadius: 16, padding: 12, marginTop: 14, borderWidth: 1, borderColor: '#C7D7FE' },
  caseOnK: { ...T, color: C.blue, fontSize: 12, fontWeight: '800' },
  caseOnT: { ...T, fontSize: 14, fontWeight: '600', marginTop: 2 },
  caseExit: { backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  caseExitT: { fontFamily: FONT, color: '#fff', fontWeight: '700', fontSize: 13 },
});
