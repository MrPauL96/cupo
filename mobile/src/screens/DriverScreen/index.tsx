import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, calm, Destination, distM, Option, Place } from '../../api';
import { getDeviceId } from '../../device';
import { useLive } from '../../useLive';
import { say } from '../../voice';
import { gmapsUrl, shadow } from '../../theme';

import { useRecommendations } from './hooks/useRecommendations';
import { useLocation } from './hooks/useLocation';
import { useTrip } from './hooks/useTrip';
import { useVoiceAgent } from './hooks/useVoiceAgent';
import { usePlaceSearch } from './hooks/usePlaceSearch';
import { useScenarios } from './hooks/useScenarios';

import MapHeader from './components/MapHeader';
import TripBanner from './components/TripBanner';
import RouteAlertBanner from './components/RouteAlertBanner';
import ScenarioCarousel from './components/ScenarioCarousel';
import AgentConversation from './components/AgentConversation';
import HeroRecommendationCard from './components/HeroRecommendationCard';
import PlanBCard from './components/PlanBCard';
import DestinationPicker from './components/DestinationPicker';
import AdjustPanel from './components/AdjustPanel';
import OptionsList from './components/OptionsList';
import LiveFeed from './components/LiveFeed';
import Composer from './components/Composer';
import { s } from './styles';

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://cupo-rust.vercel.app';

/**
 * Pantalla del conductor. Orquesta los hooks (cada uno con una sola responsabilidad:
 * datos de recomendación, agente de voz, viaje en curso, búsqueda de lugar, casos de demo)
 * y arma los componentes de presentación. La lógica en sí vive en hooks/, el pintado en components/.
 */
export default function DriverScreen({ top = 0 }: { top?: number }) {
  const bottomInset = useSafeAreaInsets().bottom;

  const [dest, setDest] = useState(0); // id del destino
  const [custom, setCustom] = useState<Place | null>(null); // lugar libre buscado (no es uno de los destinos fijos)
  const [eta, setEta] = useState(10);
  const [rain, setRain] = useState(false);
  const [picked, setPicked] = useState<Option | null>(null);
  const [filter, setFilter] = useState<'todas' | 'zona' | 'parqueadero'>('todas');
  const [showAdjust, setShowAdjust] = useState(false);

  const loc = useLocation();
  const recs = useRecommendations(dest, eta, rain, custom);

  const deviceId = useRef('');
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

  const d: Destination | undefined = custom
    ? { id: -1, area: 'otro', name: custom.name, lat: custom.lat, lng: custom.lng }
    : recs.dests.find((x) => x.id === dest);
  const area = d?.area ?? 'laureles';

  const trip = useTrip({ dest, custom, rain, destName: d?.name ?? '', deviceIdRef: deviceId });
  const voice = useVoiceAgent({
    rain, myLoc: loc.myLoc, setDest, setCustom, setPicked,
    onConfirmGo: (o) => trip.startTrip(o, eta),
  });
  const placeSearch = usePlaceSearch({ rain, clearAgent: voice.clearAgent, ask: voice.ask, setCustom, getLoc: loc.getLoc });
  const scenarios = useScenarios({ clearAgent: voice.clearAgent, ask: voice.ask, setRain, setEta, setDest, setCustom, refresh: recs.refresh });

  // Aviso: lo que te recomendamos (o a donde vas) se llenó → sugerimos el plan B
  const { connected, events } = useLive((e) => {
    recs.refresh();
    if (e.type !== 'alert') return;
    const watched = trip.trip?.option ?? voice.agentPick;
    if (!watched || e.target !== watched.id) return;
    const alt = (watched.id === voice.agentPick?.id ? voice.agentAlt : null) ?? recs.options.find((o) => o.id !== watched.id) ?? null;
    trip.setRouteAlert({ msg: e.message, alt });
    say(e.message + (alt ? ' Te sugiero cambiar al plan B.' : ''));
  });

  const best = picked ?? recs.options[0];
  // La tarjeta grande solo aparece cuando hablaste con el agente o probaste un caso; si no, no hace ruido.
  const heroPick = voice.agentPick;
  const heroAlt = voice.agentAlt;
  const calmPct = calm(heroPick, heroAlt);

  // En el mapa mostramos lo que está a menos de 1,2 km del destino, sea cual sea el barrio
  const mapZones = d ? recs.zones.filter((z) => z.spots.length > 0 && distM(d, z.spots[0]) <= 1200) : recs.zones;
  const mapLots = d ? recs.lots.filter((l) => distM(d, l) <= 1200) : recs.lots;

  const switchTo = (o: Option) => {
    voice.setAgentPick(o);
    setPicked(o);
    voice.setAgentAlt(null);
    trip.setRouteAlert(null);
    if (trip.trip) trip.startTrip(o, eta);
  };

  const report = async (o: Option, hasSpace: boolean) => {
    try {
      const l = await loc.getLoc();
      await api.report(o.id, hasSpace, l, deviceId.current);
      const st = await api.stats(deviceId.current).catch(() => null);
      placeSearch.setNotice('Gracias, avisamos a otros conductores.' + (st ? ` Esta semana: ${st.weekReports} aviso(s), ${st.weekConfirmed} confirmado(s) por otros.` : ''));
      recs.refresh();
    } catch (e) { placeSearch.setNotice((e as Error).message); }
  };

  const share = async (o: Option) => {
    const place = d?.name ?? 'mi destino';
    const link = `${WEB_URL}/?d=${encodeURIComponent(place)}&eta=${eta}`;
    const msg = `Voy para ${place}. Cupo me recomendó ${o.name} (${o.probability}% de cupo, ${o.walkMinutes} min caminando). Ruta: ${gmapsUrl(o.lat, o.lng)}\nAbre Cupo: ${link}`;
    try { await Share.share({ message: msg }); } catch {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (globalThis as any).navigator.clipboard.writeText(msg);
        placeSearch.setNotice('Enlace copiado.');
      } catch { placeSearch.setNotice('No pude compartir desde aquí.'); }
    }
  };

  const noConversation = !voice.reply && !voice.heard && !voice.thinking;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 110 + bottomInset }} keyboardShouldPersistTaps="handled">
        <MapHeader top={top} area={area} zones={mapZones} lots={mapLots} dest={d} best={best} connected={connected} />

        <View style={[s.sheet, shadow(-6, 30, 0.1)]}>
          <View style={s.handle} />

          <RouteAlertBanner alert={trip.routeAlert} onSwitch={switchTo} onDismiss={() => trip.setRouteAlert(null)} />
          <TripBanner
            trip={trip.trip}
            onParked={() => trip.endTrip(true, placeSearch.setNotice)}
            onNotFound={() => trip.endTrip(false, placeSearch.setNotice)}
            onCancel={trip.cancelTrip}
          />

          {noConversation && <Text style={s.h1}>¿A dónde vas?</Text>}

          <ScenarioCarousel
            visible={noConversation}
            scenarios={scenarios.scenarios}
            active={scenarios.active}
            onPlay={scenarios.playScenario}
            onExit={scenarios.exitScenario}
          />

          <AgentConversation heard={voice.heard} thinking={voice.thinking} reply={voice.reply} mode={voice.mode} />

          {heroPick && (
            <HeroRecommendationCard
              option={heroPick}
              hasAlt={!!heroAlt}
              calmPct={calmPct}
              reserved={voice.reserved}
              onGo={() => trip.startTrip(heroPick, eta)}
              onReserve={() => voice.reserve(heroPick)}
              onReport={(hasSpace) => report(heroPick, hasSpace)}
              onShare={() => share(heroPick)}
            />
          )}
          {heroAlt && (
            <PlanBCard option={heroAlt} onSelect={() => setPicked(heroAlt)} onGo={() => trip.startTrip(heroAlt, eta)} />
          )}

          {recs.error && <Text style={s.error}>{recs.error}</Text>}
          {!!placeSearch.notice && (
            <Pressable onPress={() => placeSearch.setNotice('')}><Text style={s.notice}>{placeSearch.notice}</Text></Pressable>
          )}

          <DestinationPicker
            area={area}
            dest={dest}
            dests={recs.dests}
            custom={custom}
            search={placeSearch.search}
            setSearch={placeSearch.setSearch}
            results={placeSearch.results}
            searching={placeSearch.searching}
            onSelectArea={(areaId) => {
              const first = recs.dests.find((x) => x.area === areaId);
              if (first) { setDest(first.id); setCustom(null); voice.clearAgent(); }
            }}
            onSelectDest={(id) => { setDest(id); setCustom(null); voice.clearAgent(); }}
            onSearch={placeSearch.runSearch}
            onPickPlace={placeSearch.pickPlace}
            onNearMe={placeSearch.nearMe}
            onClearCustom={() => { setCustom(null); voice.clearAgent(); }}
          />

          <AdjustPanel
            eta={eta}
            rain={rain}
            show={showAdjust}
            onToggle={() => setShowAdjust((v) => !v)}
            onEtaChange={setEta}
            onRainToggle={() => { setRain(!rain); setPicked(null); }}
          />

          <OptionsList
            options={recs.options}
            filter={filter}
            onFilterChange={setFilter}
            excludeIds={[heroPick?.id, heroAlt?.id]}
            bestId={best?.id}
            onPick={setPicked}
          />

          <LiveFeed events={events} />
          <Text style={s.note}>Datos de ejemplo mientras no haya auxiliares o parqueaderos conectados.</Text>
        </View>
      </ScrollView>

      <Composer
        listening={voice.listening}
        typed={voice.typed}
        setTyped={voice.setTyped}
        onSend={voice.send}
        onToggleMic={voice.toggleMic}
        pulse={voice.pulse}
        bottomInset={bottomInset}
      />
    </View>
  );
}
