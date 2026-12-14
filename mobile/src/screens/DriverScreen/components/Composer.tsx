import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Icon from '../../../components/Icon';
import { C, FONT, GRAD_MIC, shadow } from '../../../theme';

type Props = {
  listening: boolean;
  typed: string;
  setTyped: (v: string) => void;
  onSend: () => void;
  onToggleMic: () => void;
  pulse: Animated.Value;
  bottomInset: number;
};

/** El texto/micrófono, siempre visible abajo, sin tener que bajar con scroll. */
export default function Composer({ listening, typed, setTyped, onSend, onToggleMic, pulse, bottomInset }: Props) {
  const ring = {
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
  };
  return (
    <View style={[s.composerBar, { paddingBottom: Math.max(14, bottomInset) }, shadow(-4, 20, 0.1)]}>
      <View style={s.composer}>
        <View style={[s.inputPill, shadow(4, 16, 0.06)]}>
          <TextInput
            style={s.input}
            placeholder={listening ? 'Te escucho…' : 'Pregúntale a Cupo…'}
            placeholderTextColor="#9AA3B2"
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={onSend}
            returnKeyType="send"
          />
          {!!typed && (
            <Pressable style={s.sendB} onPress={onSend} accessibilityLabel="Enviar"><Icon name="send" size={18} color="#fff" /></Pressable>
          )}
        </View>
        <Pressable onPress={onToggleMic} accessibilityLabel={listening ? 'Dejar de escuchar' : 'Hablar con Cupo'}>
          <View style={s.micWrap}>
            <Animated.View style={[s.micRing, ring]} />
            <LinearGradient colors={listening ? ['#EF4444', '#F97316'] : GRAD_MIC} style={[s.mic, shadow(10, 24, 0.3)]}>
              <Icon name={listening ? 'stop' : 'mic'} size={26} color="#fff" />
            </LinearGradient>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  composerBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 18, paddingTop: 12 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inputPill: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingLeft: 18, paddingRight: 6, height: 56 },
  input: { ...T, flex: 1, fontSize: 16, height: '100%' },
  sendB: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  micWrap: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: C.occ },
  mic: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
