import { StyleSheet } from 'react-native';
import { C, FONT } from '../theme';

const T = { fontFamily: FONT, color: C.ink };

export const s = StyleSheet.create({
  h1: { ...T, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  lead: { ...T, color: C.mute, fontSize: 15, marginTop: 4, marginBottom: 6 },
  label: { ...T, fontSize: 13, fontWeight: '700', color: C.mute, marginTop: 18, marginBottom: 8 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderRadius: 14, height: 52, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  selectT: { ...T, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(11,18,32,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: 24, paddingHorizontal: 18, maxHeight: '70%' },
  sheetTitle: { ...T, fontSize: 16, fontWeight: '800', marginBottom: 6, paddingVertical: 8 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.line },
  sheetRowT: { ...T, fontSize: 15, flex: 1, marginRight: 8 },
  code: { ...T, backgroundColor: C.card, borderRadius: 16, height: 58, borderWidth: 1, borderColor: C.line, fontSize: 26, fontWeight: '800', letterSpacing: 8, textAlign: 'center' },
  btn: { height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 16 },
  note: { ...T, color: C.mute, fontSize: 12, marginTop: 16, textAlign: 'center' },

  hero: { borderRadius: 24, padding: 18, marginTop: 8 },
  heroK: { fontFamily: FONT, color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '600' },
  heroName: { fontFamily: FONT, color: '#fff', fontSize: 19, fontWeight: '800', marginTop: 2 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14 },
  heroBig: { fontFamily: FONT, color: '#fff', fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  heroSmall: { fontSize: 20, color: 'rgba(255,255,255,0.7)' },
  heroLbl: { fontFamily: FONT, color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  liveT: { fontFamily: FONT, color: '#BBF7D0', fontSize: 13, fontWeight: '800', marginTop: 2 },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 12, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },

  row: { flexDirection: 'row', gap: 10, marginTop: 14 },
  big: { flex: 1, height: 110, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bigN: { fontFamily: FONT, color: '#fff', fontSize: 34, fontWeight: '800' },
  bigT: { fontFamily: FONT, color: '#fff', fontSize: 14, fontWeight: '700', marginTop: 2 },
  full: { marginTop: 10, height: 48, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  fullT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 15 },
  inRow: { flexDirection: 'row', gap: 8 },
  input: { ...T, flex: 1, backgroundColor: C.card, borderRadius: 14, height: 48, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, fontSize: 17, fontWeight: '700' },
  save: { backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 16, justifyContent: 'center' },
  saveT: { ...T, fontWeight: '800' },
  out: { ...T, color: C.mute, fontWeight: '700' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, maxWidth: '92%' },
  toastT: { fontFamily: FONT, color: '#fff', fontWeight: '700' },
});
