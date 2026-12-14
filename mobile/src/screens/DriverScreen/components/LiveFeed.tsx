import { StyleSheet, Text, View } from 'react-native';
import { LiveEvent } from '../../../useLive';
import { C, FONT } from '../../../theme';

type Props = { events: LiveEvent[] };

/** Los últimos cambios en vivo, para sentir que la app está viva. */
export default function LiveFeed({ events }: Props) {
  if (events.length === 0) return null;
  return (
    <View style={s.feed}>
      <Text style={s.feedH}>En vivo</Text>
      {events.slice(0, 2).map((e, i) => (
        <View key={i} style={s.feedRow}>
          <Text style={s.feedTime}>{new Date(e.at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text style={s.feedT} numberOfLines={2}>{e.message}</Text>
        </View>
      ))}
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  feed: { backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 14 },
  feedH: { ...T, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  feedRow: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.soft },
  feedTime: { ...T, fontSize: 12, fontWeight: '700', color: C.mute, width: 44 },
  feedT: { ...T, fontSize: 13, flex: 1 },
});
