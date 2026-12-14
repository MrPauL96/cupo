import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Icon from '../../../components/Icon';
import { C, FONT, GRAD_MIC } from '../../../theme';

type Props = { heard: string; thinking: boolean; reply: string; mode: string };

/** Lo que dijiste y lo que te responde Cupo, como un chat corto. */
export default function AgentConversation({ heard, thinking, reply, mode }: Props) {
  return (
    <>
      {!!heard && (
        <View style={s.userB}><Text style={s.userT}>{heard}</Text></View>
      )}
      {(thinking || !!reply) && (
        <View style={s.botRow}>
          <LinearGradient colors={GRAD_MIC} style={s.avatar}><Icon name="spark" size={16} color="#fff" /></LinearGradient>
          <View style={s.botB}>
            {thinking ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={C.blue} />
                <Text style={s.botMute}>Buscando cupo cerca…</Text>
              </View>
            ) : (
              <>
                <Text style={s.botT}>{reply}</Text>
                {!!mode && <Text style={s.botMute}>{mode === 'ia' ? 'Cupo IA' : 'Modo demo · sin IA'}</Text>}
              </>
            )}
          </View>
        </View>
      )}
    </>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  userB: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: C.ink, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 },
  userT: { fontFamily: FONT, color: '#fff', fontSize: 15 },
  botRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 12 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  botB: { flex: 1, backgroundColor: C.card, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: C.line },
  botT: { ...T, fontSize: 16, lineHeight: 23, fontWeight: '500' },
  botMute: { ...T, color: C.mute, fontSize: 12, marginTop: 6 },
});
