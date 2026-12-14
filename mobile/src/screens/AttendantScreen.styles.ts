import { StyleSheet } from 'react-native';
import { C, FONT } from '../theme';

const T = { fontFamily: FONT, color: C.ink };

export const s = StyleSheet.create({
  h1: { ...T, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  lead: { ...T, color: C.mute, fontSize: 15, marginTop: 2 },
  chip: { backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, height: 40, justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { ...T, fontWeight: '700', fontSize: 14 },

  hero: { borderRadius: 24, padding: 18 },
  heroK: { fontFamily: FONT, color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '600' },
  heroName: { fontFamily: FONT, color: '#fff', fontSize: 19, fontWeight: '800', marginTop: 2 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14 },
  heroBig: { fontFamily: FONT, color: '#fff', fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  heroSmall: { fontSize: 18, color: 'rgba(255,255,255,0.7)' },
  heroLbl: { fontFamily: FONT, color: 'rgba(255,255,255,0.8)', fontSize: 13 },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 12, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },

  alert: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#FFF7E6', borderRadius: 16, padding: 12, marginTop: 12, borderWidth: 1, borderColor: '#FDE1A7' },
  alertDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.warn, alignItems: 'center', justifyContent: 'center' },
  alertT: { ...T, flex: 1, fontSize: 13, color: '#8A5300', fontWeight: '600' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  spot: { width: '22.6%', minHeight: 92, backgroundColor: C.card, borderRadius: 18, padding: 10, borderWidth: 2, borderColor: 'transparent' },
  spotFree: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderStyle: 'dashed' },
  spotTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  spotN: { ...T, fontSize: 18, fontWeight: '800' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  plate: { ...T, fontSize: 12, fontWeight: '800', marginTop: 10, letterSpacing: 0.5 },
  spotSub: { ...T, fontSize: 11, color: C.mute, marginTop: 2 },
  note: { ...T, color: C.mute, fontSize: 12, marginTop: 16, textAlign: 'center' },

  action: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 28, gap: 12 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5DBE5' },
  aTitle: { ...T, fontSize: 20, fontWeight: '800' },
  aRow: { flexDirection: 'row', gap: 10 },
  aStat: { flex: 1, backgroundColor: C.soft, borderRadius: 16, padding: 12 },
  aK: { ...T, color: C.mute, fontSize: 12 },
  aV: { ...T, fontSize: 20, fontWeight: '800', marginTop: 2 },
  warnT: { ...T, color: C.warn, fontWeight: '700' },
  input: { ...T, backgroundColor: C.soft, borderRadius: 16, height: 58, paddingHorizontal: 16, fontSize: 24, fontWeight: '800', letterSpacing: 4, textAlign: 'center' },
  btn: { height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 16 },
  cancel: { alignItems: 'center', paddingVertical: 4 },
  cancelT: { ...T, color: C.mute, fontWeight: '700' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  toastT: { fontFamily: FONT, color: '#fff', fontWeight: '700' },
});
