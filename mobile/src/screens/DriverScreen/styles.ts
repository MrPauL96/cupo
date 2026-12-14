import { StyleSheet } from 'react-native';
import { C, FONT } from '../../theme';

const T = { fontFamily: FONT, color: C.ink };

/** Estilos propios del orquestador (la hoja inferior y los textos sueltos que no son de ningún componente). */
export const s = StyleSheet.create({
  sheet: { marginTop: -28, backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5DBE5', marginBottom: 14 },
  h1: { ...T, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  error: { ...T, color: C.occ, marginTop: 12 },
  notice: { ...T, color: C.blue, fontSize: 13, fontWeight: '600', marginTop: 12 },
  note: { ...T, color: C.mute, fontSize: 12, marginTop: 14, textAlign: 'center' },
});
