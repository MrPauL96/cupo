import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Icon from '../../../components/Icon';
import { kindLabel, Option } from '../../../api';
import { C, FONT, GRAD, probLabel, shadow } from '../../../theme';

type Props = {
  option: Option;
  hasAlt: boolean;
  calmPct: number;
  reserved: string | null;
  onGo: () => void;
  onReserve: () => void;
  onReport: (hasSpace: boolean) => void;
  onShare: () => void;
};

/** La recomendación principal: solo aparece cuando hablaste con el agente o probaste un caso. */
export default function HeroRecommendationCard({ option, hasAlt, calmPct, reserved, onGo, onReserve, onReport, onShare }: Props) {
  return (
    <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.pick, shadow(14, 30, 0.25)]}>
      <View style={s.pickTop}>
        <View style={s.pickBadge}>
          <Icon name={option.kind === 'zona' ? 'pin' : 'parking'} size={12} color="#fff" />
          <Text style={s.pickBadgeT}>{kindLabel(option.kind)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.pickPct}>{probLabel(option.probability)}</Text>
          <Text style={s.pickPctSm}>{option.probability}% de cupo</Text>
        </View>
      </View>
      <Text style={s.pickName}>{option.name}</Text>
      <Text style={s.pickSub}>{option.detail}</Text>
      <View style={s.pickStats}>
        <View style={s.stat}><Icon name="walk" size={16} color="#fff" /><Text style={s.statT}>{option.walkMinutes} min</Text></View>
        <View style={s.stat}><Icon name="shield" size={16} color="#fff" /><Text style={s.statT}>Riesgo {option.riskLevel}</Text></View>
        <View style={s.stat}><Icon name="parking" size={16} color="#fff" /><Text style={s.statT}>{option.freeNow >= 0 ? `${option.freeNow} libres` : 'Sin dato'}</Text></View>
      </View>
      {!!(option.reasons[0] || option.dataNote) && (
        <Text style={s.pickWhy} numberOfLines={1}>{[option.reasons[0], option.dataNote, option.priceNote].filter(Boolean).join(' · ')}</Text>
      )}
      <View style={s.calm}>
        <Text style={s.calmT}>Tranquilidad {calmPct >= 90 ? 'alta' : calmPct >= 70 ? 'media' : 'baja'}{hasAlt ? ' con tu plan B' : ''}</Text>
        <View style={s.calmBar}><View style={[s.calmFill, { width: `${calmPct}%`, backgroundColor: calmPct >= 90 ? '#6EE7B7' : calmPct >= 70 ? '#FDE68A' : '#FCA5A5' }]} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Pressable style={[s.go, { flex: 1, marginTop: 0 }]} onPress={onGo}>
          <Icon name="nav" size={18} color={C.blue} />
          <Text style={s.goT}>Llevarme</Text>
        </Pressable>
        {option.kind === 'parqueadero' && (
          <Pressable style={[s.reserve, reserved && { backgroundColor: 'rgba(110,231,183,0.25)', borderColor: '#6EE7B7' }]} onPress={() => !reserved && onReserve()}>
            <Icon name={reserved ? 'check' : 'clock'} size={18} color="#fff" />
            <Text style={s.reserveT}>{reserved ? `Apartado hasta ${reserved}` : 'Apartar 15 min'}</Text>
          </Pressable>
        )}
      </View>
      <View style={s.repRow}>
        <Text style={s.repLabel}>¿Confirmas el dato?</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable style={s.repIcon} onPress={() => onReport(true)} accessibilityLabel="Hay cupo aquí"><Icon name="thumbUp" size={16} color="#fff" /></Pressable>
          <Pressable style={s.repIcon} onPress={() => onReport(false)} accessibilityLabel="Está lleno"><Icon name="thumbDown" size={16} color="#fff" /></Pressable>
          <Pressable style={s.repIcon} onPress={onShare} accessibilityLabel="Compartir"><Icon name="share" size={16} color="#fff" /></Pressable>
        </View>
      </View>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  pick: { borderRadius: 28, padding: 20, marginBottom: 14 },
  pickTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pickBadgeT: { fontFamily: FONT, color: '#fff', fontSize: 12, fontWeight: '700' },
  pickPct: { fontFamily: FONT, color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  pickPctSm: { fontFamily: FONT, color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600', marginTop: 1 },
  pickName: { fontFamily: FONT, color: '#fff', fontSize: 21, fontWeight: '800', marginTop: 4, letterSpacing: -0.3 },
  pickSub: { fontFamily: FONT, color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 2 },
  pickStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  statT: { fontFamily: FONT, color: '#fff', fontSize: 13, fontWeight: '600' },
  pickWhy: { fontFamily: FONT, color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 10 },
  go: { marginTop: 16, backgroundColor: '#fff', borderRadius: 16, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  goT: { fontFamily: FONT, color: C.blue, fontSize: 16, fontWeight: '800' },
  calm: { marginTop: 14, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 10 },
  calmT: { fontFamily: FONT, color: '#fff', fontSize: 12, fontWeight: '700' },
  calmBar: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: 8, overflow: 'hidden' },
  calmFill: { height: 7, borderRadius: 4 },
  reserve: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  reserveT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
  repRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  repLabel: { fontFamily: FONT, color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600' },
  repIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
});
