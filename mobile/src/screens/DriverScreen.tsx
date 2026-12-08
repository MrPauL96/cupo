import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { api, calm, Destination, distM, kindLabel, Loc, Lot, Option, Place, Scenario, Turn, Zone } from '../api';
import { getDeviceId } from '../device';
import { AREAS } from '../areas';
import CupoMap from '../components/CupoMap';
import Icon from '../components/Icon';
import { useLive } from '../useLive';
import { isYes, listen, say, stopSpeaking } from '../voice';
import { C, FONT, GRAD, GRAD_MIC, gmapsUrl, probColor, probLabel, riskColor, shadow, wazeUrl } from '../theme';

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://cupo-rust.vercel.app';
type Trip = { id: number; option: Option; eta: number; startedAt: number; startProb: number };

export default function DriverScreen({ top = 0 }: { top?: number }) {
  const bottomInset = useSafeAreaInsets().bottom;
  const [zones, setZones] = useState<Zone[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [dests, setDests] = useState<Destination[]>([]);
  const [dest, setDest] = useState(0); // id del destino
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [active, setActive] = useState<Scenario | null>(null);
  const [reserved, setReserved] = useState<string | null>(null);
  const [eta, setEta] = useState(10);
  const [rain, setRain] = useState(false);
  const [options, setOptions] = useState<Option[]>([]);
  const [picked, setPicked] = useState<Option | null>(null);
  const [agentPick, setAgentPick] = useState<Option | null>(null);
  const [agentAlt, setAgentAlt] = useState<Option | null>(null);
  const [filter, setFilter] = useState<'todas' | 'zona' | 'parqueadero'>('todas');
  const [error, setError] = useState<string | null>(null);
  const [custom, setCustom] = useState<Place | null>(null); // lugar libre buscado (no es uno de los destinos fijos)
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [myLoc, setMyLoc] = useState<Loc | null>(null);
  const [notice, setNotice] = useState('');
  const [showAdjust, setShowAdjust] = useState(false);
  const [trip, setTrip] = useState<Trip | null>(null); // "voy en camino"
  const [routeAlert, setRouteAlert] = useState<{ msg: string; alt: Option | null } | null>(null);
  const deviceId = useRef('');

  // Agente de voz
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [mode, setMode] = useState('');
  const [typed, setTyped] = useState('');
  const history = useRef<Turn[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  const refresh = useCallback(async () => {
    try {
      const [z, l, o] = await Promise.all([
        api.zones(), api.lots(),
        custom ? api.recommendationsAt(custom.lat, custom.lng, custom.name, eta, rain) : api.recommendations(dest, eta, rain),
      ]);
      setZones(z); setLots(l); setOptions(o); setError(null);
    } catch {
      setError('No me pude conectar al backend. Revisa EXPO_PUBLIC_API_URL y que el servidor esté corriendo.');
    }
  }, [dest, eta, rain, custom]);

  useEffect(() => {
    api.destinations().then(setDests).catch(() => {});
    api.scenarios().then(setScenarios).catch(() => {});
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { getDeviceId().then((id) => { deviceId.current = id; }); }, []);
  // Enlace compartido en la web: ?d=Plaza%20Mayor&eta=10
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sp = new URLSearchParams((globalThis as any).location?.search ?? '');
    const place = sp.get('d');
    if (!place) return;
    const e = parseInt(sp.get('eta') ?? '', 10);
    if (e >= 0 && e <= 45) setEta(e);
    api.geocode(place).then((r) => { if (r[0]) setCustom(r[0]); }).catch(() => {});
  }, []);

  const { connected, events } = useLive((e) => {
    refresh();
    // Aviso: lo que te recomendamos (o a donde vas) se llenó → sugerimos el plan B
    if (e.type !== 'alert') return;
    const watched = trip?.option ?? agentPick;
    if (!watched || e.target !== watched.id) return;
    const alt = (watched.id === agentPick?.id ? agentAlt : null) ?? options.find((o) => o.id !== watched.id) ?? null;
    setRouteAlert({ msg: e.message, alt });
    say(e.message + (alt ? ' Te sugiero cambiar al plan B.' : ''));
  });

  // "Voy en camino": cada minuto revisamos si la opción que elegiste sigue igual de buena
  useEffect(() => {
    if (!trip) return;
    const id = setInterval(async () => {
      const remaining = Math.max(0, trip.eta - Math.round((Date.now() - trip.startedAt) / 60000));
      try {
        const opts = custom ? await api.recommendationsAt(custom.lat, custom.lng, custom.name, remaining, rain) : await api.recommendations(dest, remaining, rain);
        const cur = opts.find((o) => o.id === trip.option.id);
        if (!cur || cur.probability <= trip.startProb - 15) {
          const alt = opts.find((o) => o.id !== trip.option.id) ?? null;
          setRouteAlert((prev) => prev ?? { msg: `${trip.option.name} bajó a ${cur?.probability ?? 0}% de probabilidad de cupo.`, alt });
        }
      } catch { /* sin conexión: se reintenta en un minuto */ }
    }, 60000);
    return () => clearInterval(id);
  }, [trip, custom, dest, rain]);

  useEffect(() => {
    if (!listening) { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [listening]);

  const best = picked ?? options[0];
  // Lo que se muestra en la tarjeta grande: la respuesta del agente si hablaste, o la mejor opción de una vez si no.
  const heroPick = agentPick ?? best;
  const heroAlt = agentAlt ?? options.find((o) => o.id !== heroPick?.id) ?? null;
  const goTo = (o: Option) => Linking.openURL(wazeUrl(o.lat, o.lng));

  const ask = async (text: string, rainNow: boolean = rain, loc: Loc | null = myLoc) => {
    if (!text.trim()) return;
    setHeard(text);
    if (isYes(text) && heroPick) { say('Listo, te llevo.'); startTrip(heroPick); return; }
    setThinking(true); setReply(''); setAgentPick(null); setAgentAlt(null); setReserved(null);
    try {
      const r = await api.agent(text, history.current, rainNow, loc);
      history.current = [...history.current, { role: 'user' as const, text }, { role: 'assistant' as const, text: r.reply }].slice(-8);
      setReply(r.reply);
      setMode(r.mode);
      if (r.destination) {
        if (r.destination.id >= 0) { setDest(r.destination.id); setCustom(null); }
        else setCustom({ name: r.destination.name, lat: r.destination.lat, lng: r.destination.lng });
      }
      if (r.reservedUntil) setReserved(new Date(r.reservedUntil).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }));
      setAgentPick(r.suggestion);
      setAgentAlt(r.alternative ?? null);
      if (r.suggestion) setPicked(r.suggestion);
      say(r.reply);
    } catch (e) {
      setReply('Uy, no pude responder. ' + (e as Error).message);
    } finally {
      setThinking(false);
    }
  };

  const toggleMic = async () => {
    if (listening) { stopRef.current?.(); return; }
    stopSpeaking();
    setHeard('');
    try {
      stopRef.current = await listen({
        onPartial: setHeard,
        onFinal: ask,
        onEnd: () => setListening(false),
        onError: (m) => { setListening(false); setReply('No te escuché bien (' + m + '). Intenta de nuevo o escríbelo.'); },
      });
      setListening(true);
    } catch (e) {
      setReply((e as Error).message);
    }
  };

  const send = () => { ask(typed); setTyped(''); };
  const d: Destination | undefined = custom
    ? { id: -1, area: 'otro', name: custom.name, lat: custom.lat, lng: custom.lng }
    : dests.find((x) => x.id === dest);
  const area = d?.area ?? 'laureles';
  // En el mapa mostramos lo que está a menos de 1,2 km del destino, sea cual sea el barrio
  const mapZones = d ? zones.filter((z) => z.spots.length > 0 && distM(d, z.spots[0]) <= 1200) : zones;
  const mapLots = d ? lots.filter((l) => distM(d, l) <= 1200) : lots;

  const clearAgent = () => { setPicked(null); setAgentPick(null); setAgentAlt(null); setReserved(null); setReply(''); setHeard(''); history.current = []; };
  const playScenario = async (sc: Scenario) => {
    stopSpeaking();
    clearAgent();
    try { await api.applyScenario(sc.id); } catch { return; }
    setActive(sc); setRain(sc.rain); setEta(sc.eta); setDest(sc.destination);
    ask(sc.say, sc.rain);
  };
  const exitScenario = async () => { await api.resetScenario().catch(() => {}); setActive(null); setRain(false); clearAgent(); refresh(); };
  const reserve = async (o: Option) => {
    try {
      const r = await api.reserve(+o.id.replace('parqueadero-', ''));
      const t = new Date(r.until).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
      setReserved(t);
      say(`Listo, te aparté el cupo hasta las ${t}.`);
    } catch (e) { setReserved(null); setReply((e as Error).message); }
  };

  // ---------- Ubicación, búsqueda libre, reportes, en camino y compartir ----------
  const getLoc = async (): Promise<Loc> => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') throw new Error('Necesito el permiso de ubicación para eso.');
    const p = await Location.getCurrentPositionAsync({});
    const loc = { lat: p.coords.latitude, lng: p.coords.longitude };
    setMyLoc(loc);
    return loc;
  };
  const nearMe = async () => {
    try {
      const loc = await getLoc();
      clearAgent();
      setCustom({ name: 'tu ubicación', lat: loc.lat, lng: loc.lng });
      ask('¿Dónde parqueo cerca de mí?', rain, loc);
    } catch (e) { setNotice((e as Error).message); }
  };
  const runSearch = async () => {
    const t = search.trim();
    if (t.length < 3) return;
    setSearching(true); setNotice('');
    try {
      const r = await api.geocode(t);
      setResults(r);
      if (r.length === 0) setNotice('No encontré ese lugar en el Valle de Aburrá. Prueba con otro nombre.');
    } catch (e) { setNotice((e as Error).message); } finally { setSearching(false); }
  };
  const pickPlace = (p: Place) => { setCustom(p); setResults([]); setSearch(''); clearAgent(); };
  const report = async (o: Option, hasSpace: boolean) => {
    try {
      const loc = await getLoc();
      await api.report(o.id, hasSpace, loc, deviceId.current);
      const st = await api.stats(deviceId.current).catch(() => null);
      setNotice('Gracias, avisamos a otros conductores.' + (st ? ` Esta semana: ${st.weekReports} aviso(s), ${st.weekConfirmed} confirmado(s) por otros.` : ''));
      refresh();
    } catch (e) { setNotice((e as Error).message); }
  };
  const startTrip = async (o: Option) => {
    goTo(o);
    setRouteAlert(null);
    try {
      const t = await api.tripStart(deviceId.current, o.id, o.probability, d?.name ?? '');
      setTrip({ id: t.id, option: o, eta, startedAt: Date.now(), startProb: o.probability });
    } catch { /* sin conexión: igual te llevamos */ }
  };
  const endTrip = async (parked: boolean) => {
    if (!trip) return;
    api.tripOutcome(trip.id, parked).catch(() => {});
    setTrip(null); setRouteAlert(null);
    setNotice(parked ? '¡Qué bueno! Gracias por contarnos.' : 'Gracias, lo tendremos en cuenta para mejorar.');
  };
  const switchTo = (o: Option) => { setAgentPick(o); setPicked(o); setAgentAlt(null); setRouteAlert(null); if (trip) startTrip(o); };
  const share = async (o: Option) => {
    const place = d?.name ?? 'mi destino';
    const link = `${WEB_URL}/?d=${encodeURIComponent(place)}&eta=${eta}`;
    const msg = `Voy para ${place}. Cupo me recomendó ${o.name} (${o.probability}% de cupo, ${o.walkMinutes} min caminando). Ruta: ${gmapsUrl(o.lat, o.lng)}\nAbre Cupo: ${link}`;
    try { await Share.share({ message: msg }); } catch {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (globalThis as any).navigator.clipboard.writeText(msg);
        setNotice('Enlace copiado.');
      } catch { setNotice('No pude compartir desde aquí.'); }
    }
  };
  const calmPct = calm(heroPick, heroAlt);
  const ring = { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }], opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }) };

  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 110 + bottomInset }} keyboardShouldPersistTaps="handled">
      {/* ---------- Mapa a pantalla completa ---------- */}
      <View style={{ height: 360 + top * 0.4 }}>
        <CupoMap area={area} zones={mapZones} lots={mapLots} dest={d} best={best} />
        <View style={[s.live, { top: top + 6 }, shadow(4, 14, 0.12)]}>
          <View style={[s.liveDot, { backgroundColor: connected ? C.free : C.mute }]} />
          <Text style={s.liveT}>{connected ? 'En vivo' : 'Sin conexión'}</Text>
        </View>
        <View style={[s.legend, shadow(4, 14, 0.12)]}>
          <View style={[s.legendDot, { backgroundColor: C.free }]} /><Text style={s.liveT}>Libre</Text>
          <View style={[s.legendDot, { backgroundColor: C.occ }]} /><Text style={s.liveT}>Ocupado</Text>
          <Text style={s.legendP}>P</Text><Text style={s.liveT}>Privado</Text>
        </View>
      </View>

      {/* ---------- Hoja inferior ---------- */}
      <View style={[s.sheet, shadow(-6, 30, 0.10)]}>
        <View style={s.handle} />

        {routeAlert && (
          <View style={s.alertB}>
            <Text style={s.alertT}>{routeAlert.msg}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {routeAlert.alt && (
                <Pressable style={s.alertGo} onPress={() => switchTo(routeAlert.alt as Option)}>
                  <Text style={s.alertGoT}>Cambiar a {routeAlert.alt.name}</Text>
                </Pressable>
              )}
              <Pressable style={s.alertX} onPress={() => setRouteAlert(null)}><Text style={s.alertXT}>Seguir igual</Text></Pressable>
            </View>
          </View>
        )}
        {trip && (
          <View style={s.tripB}>
            <Text style={s.tripK}>En camino</Text>
            <Text style={s.tripT} numberOfLines={1}>{trip.option.name}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <Pressable style={s.tripYes} onPress={() => endTrip(true)}><Text style={s.tripYesT}>Ya parqué</Text></Pressable>
              <Pressable style={s.tripNo} onPress={() => endTrip(false)}><Text style={s.tripNoT}>No encontré cupo</Text></Pressable>
              <Pressable style={s.alertX} onPress={() => { setTrip(null); setRouteAlert(null); }}><Text style={s.alertXT}>Cancelar</Text></Pressable>
            </View>
          </View>
        )}

        {!reply && !heard && !thinking && <Text style={s.h1}>¿A dónde vas?</Text>}

        {/* Carrusel de prompts: toca uno para ver a Cupo responder de una */}
        {!reply && !heard && !thinking && (
          <>
            <Text style={s.tryLabel}>Prueba preguntarle esto</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8, marginBottom: 20 }}>
              {scenarios.map((sc) => (
                <Pressable key={sc.id} onPress={() => playScenario(sc)} style={[s.tryCard, { backgroundColor: sc.rain ? '#0C4A6E' : '#1E1B4B' }]}>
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
            <Pressable onPress={exitScenario} style={s.caseExit}><Text style={s.caseExitT}>Salir</Text></Pressable>
          </View>
        )}

        {/* Conversación */}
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

        {/* Recomendación: la del agente si hablaste, o la mejor de una vez si no */}
        {heroPick && (
          <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.pick, shadow(14, 30, 0.25)]}>
            <View style={s.pickTop}>
              <View style={s.pickBadge}><Icon name={heroPick.kind === 'zona' ? 'pin' : 'parking'} size={12} color="#fff" /><Text style={s.pickBadgeT}>{kindLabel(heroPick.kind)}</Text></View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.pickPct}>{probLabel(heroPick.probability)}</Text>
                <Text style={s.pickPctSm}>{heroPick.probability}% de cupo</Text>
              </View>
            </View>
            <Text style={s.pickName}>{heroPick.name}</Text>
            <Text style={s.pickSub}>{heroPick.detail}</Text>
            <View style={s.pickStats}>
              <View style={s.stat}><Icon name="walk" size={16} color="#fff" /><Text style={s.statT}>{heroPick.walkMinutes} min</Text></View>
              <View style={s.stat}><Icon name="shield" size={16} color="#fff" /><Text style={s.statT}>Riesgo {heroPick.riskLevel}</Text></View>
              <View style={s.stat}><Icon name="parking" size={16} color="#fff" /><Text style={s.statT}>{heroPick.freeNow >= 0 ? `${heroPick.freeNow} libres` : 'Sin dato'}</Text></View>
            </View>
            {!!(heroPick.reasons[0] || heroPick.dataNote) && (
              <Text style={s.pickWhy} numberOfLines={1}>{[heroPick.reasons[0], heroPick.dataNote, heroPick.priceNote].filter(Boolean).join(' · ')}</Text>
            )}
            <View style={s.calm}>
              <Text style={s.calmT}>Tranquilidad {calmPct >= 90 ? 'alta' : calmPct >= 70 ? 'media' : 'baja'}{heroAlt ? ' con tu plan B' : ''}</Text>
              <View style={s.calmBar}><View style={[s.calmFill, { width: `${calmPct}%`, backgroundColor: calmPct >= 90 ? '#6EE7B7' : calmPct >= 70 ? '#FDE68A' : '#FCA5A5' }]} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Pressable style={[s.go, { flex: 1, marginTop: 0 }]} onPress={() => startTrip(heroPick)}>
                <Icon name="nav" size={18} color={C.blue} />
                <Text style={s.goT}>Llevarme</Text>
              </Pressable>
              {heroPick.kind === 'parqueadero' && (
                <Pressable style={[s.reserve, reserved && { backgroundColor: 'rgba(110,231,183,0.25)', borderColor: '#6EE7B7' }]} onPress={() => !reserved && reserve(heroPick)}>
                  <Icon name={reserved ? 'check' : 'clock'} size={18} color="#fff" />
                  <Text style={s.reserveT}>{reserved ? `Apartado hasta ${reserved}` : 'Apartar 15 min'}</Text>
                </Pressable>
              )}
            </View>
            <View style={s.repRow}>
              <Text style={s.repLabel}>¿Confirmas el dato?</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable style={s.repIcon} onPress={() => report(heroPick, true)} accessibilityLabel="Hay cupo aquí"><Icon name="thumbUp" size={16} color="#fff" /></Pressable>
                <Pressable style={s.repIcon} onPress={() => report(heroPick, false)} accessibilityLabel="Está lleno"><Icon name="thumbDown" size={16} color="#fff" /></Pressable>
                <Pressable style={s.repIcon} onPress={() => share(heroPick)} accessibilityLabel="Compartir"><Icon name="share" size={16} color="#fff" /></Pressable>
              </View>
            </View>
          </LinearGradient>
        )}
        {heroAlt && (
          <Pressable onPress={() => setPicked(heroAlt)} style={[s.alt, shadow(4, 16, 0.06)]}>
            <View style={[s.altIcon, { backgroundColor: heroAlt.kind === 'zona' ? '#ECFDF5' : '#EEF2FF' }]}>
              <Icon name={heroAlt.kind === 'zona' ? 'pin' : 'parking'} size={20} color={heroAlt.kind === 'zona' ? C.free : C.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.altK}>Plan B</Text>
              <Text style={s.optName} numberOfLines={1}>{heroAlt.name}</Text>
              <Text style={s.optSub}>{heroAlt.probability}% · {heroAlt.walkMinutes} min</Text>
            </View>
            <Pressable onPress={() => startTrip(heroAlt)} style={s.altGo} accessibilityLabel="Llevarme a la alternativa"><Icon name="nav" size={18} color="#fff" /></Pressable>
          </Pressable>
        )}

        {error && <Text style={s.error}>{error}</Text>}
        {!!notice && <Pressable onPress={() => setNotice('')}><Text style={s.notice}>{notice}</Text></Pressable>}

        {/* Destino */}
        <Text style={s.h2}>¿Hacia dónde?</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8, marginBottom: 10 }}>
          {AREAS.map((a) => (
            <Pressable key={a.id} onPress={() => { const first = dests.find((x) => x.area === a.id); if (first) { setDest(first.id); setCustom(null); clearAgent(); } }} style={[s.chipSm, a.id === area && s.chipSmOn]}>
              <Text style={[s.chipSmT, a.id === area && s.chipSmTOn]}>{a.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {dests.filter((x) => x.area === area).map((x) => (
            <Pressable key={x.id} onPress={() => { setDest(x.id); setCustom(null); clearAgent(); }} style={[s.chip, x.id === dest && s.chipPrimary]}>
              <Icon name="pin" size={15} color={x.id === dest ? '#fff' : C.mute} />
              <Text style={[s.chipT, x.id === dest && { color: '#fff' }]}>{x.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={s.searchRow}>
          <View style={s.search}>
            <Icon name="search" size={16} color="#9AA3B2" />
            <TextInput style={s.searchIn} placeholder="Buscar otro lugar" placeholderTextColor="#9AA3B2"
              value={search} onChangeText={setSearch} onSubmitEditing={runSearch} returnKeyType="search" />
          </View>
          {!!search && (
            <Pressable style={s.searchB} onPress={runSearch} accessibilityLabel="Buscar lugar">
              {searching ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="search" size={16} color="#fff" />}
            </Pressable>
          )}
        </View>
        {results.map((p, i) => (
          <Pressable key={i} onPress={() => pickPlace(p)} style={[s.chip, { marginTop: 8, alignSelf: 'flex-start' }]}>
            <Icon name="pin" size={15} color={C.mute} /><Text style={s.chipT}>{p.name}</Text>
          </Pressable>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Pressable onPress={nearMe} style={s.chip}><Icon name="pin" size={15} color={C.blue} /><Text style={[s.chipT, { color: C.blue }]}>Cerca de mí</Text></Pressable>
          {custom && (
            <Pressable onPress={() => { setCustom(null); clearAgent(); }} style={[s.chip, s.chipPrimary]}>
              <Text style={[s.chipT, { color: '#fff' }]} numberOfLines={1}>{custom.name}</Text>
              <Icon name="close" size={13} color="#fff" />
            </Pressable>
          )}
        </View>
        {/* Minutos y lluvia: el agente ya los entiende por voz, esto es solo para ajustar a mano */}
        <Pressable onPress={() => setShowAdjust((v) => !v)} style={s.casesToggle}>
          <Text style={s.casesToggleT}>{eta} min{rain ? ' · lluvia' : ''} · ajustar a mano</Text>
          <Icon name={showAdjust ? 'minus' : 'plus'} size={14} color={C.mute} />
        </Pressable>
        {showAdjust && (
          <View style={s.filters}>
            <View style={s.pill}>
              <Icon name="clock" size={16} color={C.mute} />
              <Pressable style={s.stepB} onPress={() => setEta(Math.max(0, eta - 5))}><Icon name="minus" size={16} /></Pressable>
              <Text style={s.pillT}>{eta} min</Text>
              <Pressable style={s.stepB} onPress={() => setEta(Math.min(45, eta + 5))}><Icon name="plus" size={16} /></Pressable>
            </View>
            <Pressable onPress={() => { setRain(!rain); setPicked(null); }} style={[s.pill, rain && { backgroundColor: '#E0F2FE', borderColor: C.blue2 }]}>
              <Icon name="rain" size={18} color={rain ? '#0369A1' : C.mute} />
              <Text style={[s.pillT, rain && { color: '#0369A1' }]}>{rain ? 'Aguacero' : 'Sin lluvia'}</Text>
            </Pressable>
          </View>
        )}

        {/* Opciones: sin repetir lo que ya se ve arriba */}
        <Text style={s.h2}>Otras opciones</Text>
        <View style={s.seg}>
          {([['todas', 'Todas'], ['zona', 'En la calle'], ['parqueadero', 'Privados']] as const).map(([k, t]) => (
            <Pressable key={k} onPress={() => setFilter(k)} style={[s.segB, filter === k && s.segOn]}>
              {k === 'zona' && <View style={[s.legendDot, { backgroundColor: C.free }]} />}
              {k === 'parqueadero' && <Text style={[s.legendP, filter === k && { backgroundColor: '#fff', color: C.ink }]}>P</Text>}
              <Text style={[s.segT, filter === k && { color: '#fff' }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
        {options.filter((o) => (filter === 'todas' || o.kind === filter) && o.id !== heroPick?.id && o.id !== heroAlt?.id).slice(0, 5).map((o) => {
          const on = o.id === best?.id;
          return (
            <Pressable key={o.id} onPress={() => setPicked(o)} style={[s.opt, on && { borderColor: C.blue, backgroundColor: '#F5F8FF' }]}>
              <View style={[s.ring, { borderColor: probColor(o.probability) }]}>
                <Text style={[s.ringT, { color: probColor(o.probability) }]}>{o.probability}%</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name={o.kind === 'zona' ? 'pin' : 'parking'} size={13} color={o.kind === 'zona' ? C.free : C.blue} />
                  <Text style={s.optName} numberOfLines={1}>{o.name}</Text>
                </View>
                <Text style={s.optSub} numberOfLines={1}>{o.walkMinutes} min · {o.freeNow >= 0 ? `${o.freeNow} libres` : 'sin dato'}</Text>
              </View>
              <View style={[s.risk, { backgroundColor: riskColor(o.riskLevel) + '1A' }]}>
                <View style={[s.riskDot, { backgroundColor: riskColor(o.riskLevel) }]} />
                <Text style={[s.riskT, { color: riskColor(o.riskLevel) }]}>{o.riskLevel}</Text>
              </View>
            </Pressable>
          );
        })}

        {/* En vivo */}
        {events.length > 0 && (
          <View style={s.feed}>
            <Text style={s.feedH}>En vivo</Text>
            {events.slice(0, 2).map((e, i) => (
              <View key={i} style={s.feedRow}>
                <Text style={s.feedTime}>{new Date(e.at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</Text>
                <Text style={s.feedT} numberOfLines={2}>{e.message}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={s.note}>Datos de ejemplo mientras no haya auxiliares o parqueaderos conectados.</Text>
      </View>
    </ScrollView>

      {/* Compositor fijo: siempre visible, sin tener que bajar con scroll */}
      <View style={[s.composerBar, { paddingBottom: Math.max(14, bottomInset) }, shadow(-4, 20, 0.1)]}>
        <View style={s.composer}>
          <View style={[s.inputPill, shadow(4, 16, 0.06)]}>
            <TextInput
              style={s.input}
              placeholder={listening ? 'Te escucho…' : 'Pregúntale a Cupo…'}
              placeholderTextColor="#9AA3B2"
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            {!!typed && (
              <Pressable style={s.sendB} onPress={send} accessibilityLabel="Enviar"><Icon name="send" size={18} color="#fff" /></Pressable>
            )}
          </View>
          <Pressable onPress={toggleMic} accessibilityLabel={listening ? 'Dejar de escuchar' : 'Hablar con Cupo'}>
            <View style={s.micWrap}>
              <Animated.View style={[s.micRing, ring]} />
              <LinearGradient colors={listening ? ['#EF4444', '#F97316'] : GRAD_MIC} style={[s.mic, shadow(10, 24, 0.3)]}>
                <Icon name={listening ? 'stop' : 'mic'} size={26} color="#fff" />
              </LinearGradient>
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const T = { fontFamily: FONT, color: C.ink };
const s = StyleSheet.create({
  live: { position: 'absolute', left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, height: 28 },
  legend: { position: 'absolute', left: 14, bottom: 40, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, height: 28 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveT: { ...T, fontSize: 12, fontWeight: '700' },

  sheet: { marginTop: -28, backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5DBE5', marginBottom: 14 },
  h1: { ...T, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  lead: { ...T, color: C.mute, fontSize: 15, marginTop: 4 },
  h2: { ...T, fontSize: 17, fontWeight: '800', marginTop: 24, marginBottom: 10, letterSpacing: -0.2 },

  userB: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: C.ink, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 },
  userT: { fontFamily: FONT, color: '#fff', fontSize: 15 },
  botRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 12 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  botB: { flex: 1, backgroundColor: C.card, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: C.line },
  botT: { ...T, fontSize: 16, lineHeight: 23, fontWeight: '500' },
  botMute: { ...T, color: C.mute, fontSize: 12, marginTop: 6 },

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

  alt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: C.line },
  altIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  altK: { ...T, color: C.mute, fontSize: 12, fontWeight: '700' },
  altGo: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 999, padding: 4, marginBottom: 12 },
  segB: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 38, borderRadius: 999 },
  segOn: { backgroundColor: C.ink },
  segT: { ...T, fontWeight: '700', fontSize: 13, color: C.mute },
  legendDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#fff' },
  legendP: { fontFamily: FONT, fontSize: 10, fontWeight: '800', color: '#fff', backgroundColor: C.ink, borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' },
  calm: { marginTop: 14, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 10 },
  calmT: { fontFamily: FONT, color: '#fff', fontSize: 12, fontWeight: '700' },
  calmBar: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: 8, overflow: 'hidden' },
  calmFill: { height: 7, borderRadius: 4 },
  reserve: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  reserveT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
  tryLabel: { ...T, color: C.mute, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  tryCard: { width: 190, borderRadius: 20, padding: 14, justifyContent: 'space-between', minHeight: 120 },
  tryIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tryQuote: { fontFamily: FONT, color: '#fff', fontSize: 14, fontWeight: '700', lineHeight: 19, fontStyle: 'italic' },
  tryWhen: { fontFamily: FONT, color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '700', marginTop: 10 },
  casesToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, paddingVertical: 4 },
  casesToggleT: { ...T, color: C.mute, fontSize: 13, fontWeight: '700' },
  case: { width: 150, backgroundColor: C.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: C.line },
  caseActive: { borderColor: C.blue, backgroundColor: '#F5F8FF' },
  caseIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  caseWhen: { ...T, color: C.mute, fontSize: 11, fontWeight: '600', marginTop: 2 },
  caseTitle: { ...T, fontSize: 14, fontWeight: '800' },
  caseOn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EEF4FF', borderRadius: 16, padding: 12, marginTop: 14, borderWidth: 1, borderColor: '#C7D7FE' },
  caseOnK: { ...T, color: C.blue, fontSize: 12, fontWeight: '800' },
  caseOnT: { ...T, fontSize: 14, fontWeight: '600', marginTop: 2 },
  caseExit: { backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  caseExitT: { fontFamily: FONT, color: '#fff', fontWeight: '700', fontSize: 13 },
  composerBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 18, paddingTop: 12 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inputPill: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingLeft: 18, paddingRight: 6, height: 56 },
  input: { ...T, flex: 1, fontSize: 16, height: '100%' },
  sendB: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  micWrap: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: C.occ },
  mic: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  hint: { ...T, color: C.mute, fontSize: 13, marginTop: 10 },
  error: { ...T, color: C.occ, marginTop: 12 },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, height: 42, borderWidth: 1, borderColor: C.line },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { ...T, fontWeight: '700', fontSize: 14 },
  filters: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 12, height: 46, borderWidth: 1, borderColor: C.line },
  pillT: { ...T, fontWeight: '700', fontSize: 14, minWidth: 48, textAlign: 'center' },
  stepB: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },

  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 18, padding: 12, marginBottom: 10, borderWidth: 1.5, borderColor: 'transparent' },
  ring: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  ringT: { fontFamily: FONT, fontSize: 14, fontWeight: '800' },
  optName: { ...T, fontWeight: '700', fontSize: 15 },
  optSub: { ...T, color: C.mute, fontSize: 13, marginTop: 2 },
  risk: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  riskDot: { width: 6, height: 6, borderRadius: 3 },
  riskT: { fontFamily: FONT, fontSize: 12, fontWeight: '700' },

  feed: { backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 14 },
  feedH: { ...T, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  feedRow: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.soft },
  feedTime: { ...T, fontSize: 12, fontWeight: '700', color: C.mute, width: 44 },
  feedT: { ...T, fontSize: 13, flex: 1 },
  note: { ...T, color: C.mute, fontSize: 12, marginTop: 14, textAlign: 'center' },
  notice: { ...T, color: C.blue, fontSize: 13, fontWeight: '600', marginTop: 12 },
  repRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  repLabel: { fontFamily: FONT, color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600' },
  repIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  chipSm: { backgroundColor: 'transparent', borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: 'center' },
  chipSmOn: { backgroundColor: '#EEF2FF' },
  chipSmT: { fontFamily: FONT, color: '#9AA3B2', fontWeight: '700', fontSize: 12 },
  chipSmTOn: { color: C.blue },
  chipPrimary: { backgroundColor: C.blue, borderColor: C.blue },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  searchIn: { ...T, flex: 1, fontSize: 14, height: '100%' },
  searchB: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  alertB: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 12 },
  alertT: { ...T, fontSize: 14, fontWeight: '700', color: '#991B1B' },
  alertGo: { backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center', flexShrink: 1 },
  alertGoT: { fontFamily: FONT, color: '#fff', fontWeight: '700', fontSize: 13 },
  alertX: { backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  alertXT: { ...T, fontWeight: '700', fontSize: 13 },
  tripB: { backgroundColor: '#EEF4FF', borderColor: '#C7D7FE', borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 12 },
  tripK: { ...T, color: C.blue, fontSize: 12, fontWeight: '800' },
  tripT: { ...T, fontSize: 16, fontWeight: '800', marginTop: 2 },
  tripSub: { ...T, color: C.mute, fontSize: 13, marginTop: 4 },
  tripYes: { backgroundColor: C.free, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tripYesT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
  tripNo: { backgroundColor: C.occ, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tripNoT: { fontFamily: FONT, color: '#fff', fontWeight: '800', fontSize: 13 },
});
