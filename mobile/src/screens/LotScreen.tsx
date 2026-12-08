import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, Lot, money } from '../api';
import Icon from '../components/Icon';
import { useLive } from '../useLive';
import { C, FONT, GRAD, shadow } from '../theme';

const KEY = 'cupo.operator';
type Session = { lotId: number; code: string };

const ago = (m?: number) => (m === undefined || m < 0 ? '' : m === 0 ? 'hace menos de 1 min' : `hace ${m} min`);

/** Modo parqueadero: el parqueadero aliado cuenta sus cupos y los conductores los ven en vivo. */
export default function LotScreen({ top = 0 }: { top?: number }) {
  const [lots, setLots] = useState<Lot[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [lot, setLot] = useState<Lot | null>(null);
  const [pickId, setPickId] = useState<number | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [code, setCode] = useState('');
  const [freeIn, setFreeIn] = useState('');
  const [priceIn, setPriceIn] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);

  const loadLots = useCallback(() => api.lots().then(setLots).catch(() => {}), []);
  useEffect(() => { loadLots(); }, [loadLots]);

  // Sesión guardada en el teléfono: el administrador no tiene que escribir el código cada vez
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(async (raw) => {
      if (!raw) return;
      const s = JSON.parse(raw) as Session;
      try { setLot(await api.operatorLogin(s.lotId, s.code)); setSession(s); } catch { AsyncStorage.removeItem(KEY); }
    }).catch(() => {});
  }, []);

  useLive(() => {
    loadLots();
    if (session) api.lots().then((all) => { const l = all.find((x) => x.id === session.lotId); if (l) setLot(l); }).catch(() => {});
  });

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    try { const msg = await fn(); if (msg) setToast(msg); } catch (e) { setToast((e as Error).message); } finally { setBusy(false); }
  };

  const login = () => run(async () => {
    if (pickId === null) return 'Elige tu parqueadero.';
    const c = code.trim();
    const l = await api.operatorLogin(pickId, c);
    const s = { lotId: pickId, code: c };
    await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
    setSession(s); setLot(l); setCode('');
    return 'Listo: tus cupos ya salen en vivo para los conductores.';
  });
  const logout = () => { AsyncStorage.removeItem(KEY).catch(() => {}); setSession(null); setLot(null); };

  const adjust = (delta: number) => run(async () => { if (session) setLot(await api.operatorAdjust(session.lotId, session.code, delta)); });
  const setFree = (n: number) => run(async () => {
    if (!session || !lot) return;
    if (!Number.isInteger(n) || n < 0 || n > lot.capacity) return `Escribe un número entre 0 y ${lot.capacity}.`;
    setLot(await api.operatorSetFree(session.lotId, session.code, n)); setFreeIn('');
    return n === 0 ? 'Marcado como lleno.' : `Actualizado: ${n} cupos libres.`;
  });
  const savePrice = () => run(async () => {
    if (!session) return;
    const p = parseInt(priceIn.replace(/\D/g, ''), 10);
    if (!(p > 0 && p <= 100000)) return 'Escribe la tarifa por 30 minutos, por ejemplo 3500.';
    await api.operatorPrice(session.lotId, session.code, p);
    setPriceIn(''); setLot((l) => (l ? { ...l, pricePer30: p } : l));
    return 'Tarifa guardada: los conductores ya la ven.';
  });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Modo parqueadero</Text>

        {!lot ? (
          <>
            <Text style={s.lead}>Para parqueaderos aliados: cuenta tus cupos aquí y los conductores los ven en vivo en el mapa.</Text>
            <Text style={s.label}>Tu parqueadero</Text>
            <Pressable onPress={() => setPickOpen(true)} style={s.select}>
              <Text style={[s.selectT, pickId === null && { color: '#A7B0BF' }]} numberOfLines={1}>
                {lots.find((l) => l.id === pickId)?.name ?? 'Elige tu parqueadero'}
              </Text>
              <Icon name="chevronDown" size={18} color={C.mute} />
            </Pressable>

            <Modal visible={pickOpen} transparent animationType="fade" onRequestClose={() => setPickOpen(false)}>
              <Pressable style={s.sheetBg} onPress={() => setPickOpen(false)}>
                <Pressable style={s.sheet} onPress={(e) => e.stopPropagation()}>
                  <Text style={s.sheetTitle}>Tu parqueadero</Text>
                  <ScrollView style={{ maxHeight: 360 }}>
                    {lots.map((l) => (
                      <Pressable key={l.id} onPress={() => { setPickId(l.id); setPickOpen(false); }} style={s.sheetRow}>
                        <Text style={[s.sheetRowT, pickId === l.id && { color: C.blue, fontWeight: '800' }]} numberOfLines={1}>{l.name}</Text>
                        {pickId === l.id && <Icon name="check" size={18} color={C.blue} />}
                      </Pressable>
                    ))}
                  </ScrollView>
                </Pressable>
              </Pressable>
            </Modal>

            <Text style={s.label}>Código de 6 dígitos</Text>
            <TextInput style={s.code} placeholder="000000" placeholderTextColor="#A7B0BF" keyboardType="number-pad" maxLength={6}
              value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} onSubmitEditing={login} />
            <Pressable onPress={login} disabled={busy} style={{ marginTop: 14 }}>
              <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btn}>
                {busy ? <ActivityIndicator color="#fff" /> : <><Icon name="check" size={20} color="#fff" /><Text style={s.btnT}>Entrar</Text></>}
              </LinearGradient>
            </Pressable>
            <Text style={s.note}>¿Tienes un parqueadero y quieres más clientes? Pide tu código a Cupo. No cuesta nada.</Text>
          </>
        ) : (
          <>
            <Text style={s.lead}>Cada toque llega al instante a los conductores.</Text>
            <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, shadow(14, 30, 0.22)]}>
              <Text style={s.heroK}>Tu parqueadero</Text>
              <Text style={s.heroName}>{lot.name}</Text>
              <View style={s.heroRow}>
                <View><Text style={s.heroBig}>{lot.free}<Text style={s.heroSmall}> / {lot.capacity}</Text></Text><Text style={s.heroLbl}>cupos libres</Text></View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.heroLbl}>{lot.source === 'parqueadero' ? `Dato tuyo ${ago(lot.ageMinutes)}` : 'Aún sin dato tuyo'}</Text>
                  {lot.confidence === 'vivo' && <Text style={s.liveT}>● En vivo</Text>}
                </View>
              </View>
              <View style={s.bar}><View style={[s.barFill, { width: `${((lot.capacity - lot.free) / lot.capacity) * 100}%` }]} /></View>
            </LinearGradient>

            <View style={s.row}>
              <Pressable onPress={() => adjust(-1)} disabled={busy || lot.free === 0} style={[s.big, { backgroundColor: C.occ }, lot.free === 0 && { opacity: 0.4 }]}>
                <Text style={s.bigN}>−1</Text><Text style={s.bigT}>Entró un carro</Text>
              </Pressable>
              <Pressable onPress={() => adjust(1)} disabled={busy || lot.free === lot.capacity} style={[s.big, { backgroundColor: C.free }, lot.free === lot.capacity && { opacity: 0.4 }]}>
                <Text style={s.bigN}>+1</Text><Text style={s.bigT}>Salió un carro</Text>
              </Pressable>
            </View>

            <Pressable onPress={() => setFree(0)} disabled={busy} style={s.full}><Text style={s.fullT}>Estoy lleno</Text></Pressable>

            <Text style={s.label}>Corregir cupos libres</Text>
            <View style={s.inRow}>
              <TextInput style={s.input} placeholder={`0 a ${lot.capacity}`} placeholderTextColor="#A7B0BF" keyboardType="number-pad"
                value={freeIn} onChangeText={(t) => setFreeIn(t.replace(/\D/g, ''))} onSubmitEditing={() => setFree(parseInt(freeIn, 10))} />
              <Pressable onPress={() => setFree(parseInt(freeIn, 10))} disabled={busy} style={s.save}><Text style={s.saveT}>Guardar</Text></Pressable>
            </View>

            <Text style={s.label}>Tarifa por 30 minutos {lot.pricePer30 ? `· hoy ${money(lot.pricePer30)}` : '· sin confirmar'}</Text>
            <View style={s.inRow}>
              <TextInput style={s.input} placeholder="3500" placeholderTextColor="#A7B0BF" keyboardType="number-pad"
                value={priceIn} onChangeText={(t) => setPriceIn(t.replace(/\D/g, ''))} onSubmitEditing={savePrice} />
              <Pressable onPress={savePrice} disabled={busy} style={s.save}><Text style={s.saveT}>Guardar</Text></Pressable>
            </View>

            <Text style={s.note}>Si pasan más de 30 minutos sin que actualices, los conductores verán tu dato como estimado.</Text>
            <Pressable onPress={logout} style={{ alignItems: 'center', marginTop: 10 }}><Text style={s.out}>Salir del modo parqueadero</Text></Pressable>
          </>
        )}
      </ScrollView>

      {toast && (
        <View style={[s.toast, { top: top + 6 }, shadow(8, 24, 0.2)]}><Text style={s.toastT}>{toast}</Text></View>
      )}
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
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
