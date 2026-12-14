import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { api, Loc, Option, Place, Turn } from '../../../api';
import { isYes, listen, say, stopSpeaking } from '../../../voice';

type Deps = {
  rain: boolean;
  myLoc: Loc | null;
  setDest: (id: number) => void;
  setCustom: (p: Place | null) => void;
  setPicked: (o: Option | null) => void;
  /** Cuando dices "sí"/"dale" a la última recomendación: te lleva de una. */
  onConfirmGo: (o: Option) => void;
};

/**
 * Todo lo de hablar con el agente: escuchar, pensar, responder y recordar la conversación.
 * Una sola responsabilidad: la conversación. El viaje y los datos de recomendación son de otros hooks.
 */
export function useVoiceAgent({ rain, myLoc, setDest, setCustom, setPicked, onConfirmGo }: Deps) {
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [mode, setMode] = useState('');
  const [typed, setTyped] = useState('');
  const [agentPick, setAgentPick] = useState<Option | null>(null);
  const [agentAlt, setAgentAlt] = useState<Option | null>(null);
  const [reserved, setReserved] = useState<string | null>(null);

  const history = useRef<Turn[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  // Animación del anillo del micrófono mientras escucha.
  useEffect(() => {
    if (!listening) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  const ask = async (text: string, rainNow: boolean = rain, loc: Loc | null = myLoc) => {
    if (!text.trim()) return;
    setHeard(text);
    if (isYes(text) && agentPick) {
      say('Listo, te llevo.');
      onConfirmGo(agentPick);
      return;
    }
    setThinking(true);
    setReply('');
    setAgentPick(null);
    setAgentAlt(null);
    setReserved(null);
    try {
      const r = await api.agent(text, history.current, rainNow, loc);
      history.current = [...history.current, { role: 'user' as const, text }, { role: 'assistant' as const, text: r.reply }].slice(-8);
      setReply(r.reply);
      setMode(r.mode);
      if (r.destination) {
        if (r.destination.id >= 0) {
          setDest(r.destination.id);
          setCustom(null);
        } else {
          setCustom({ name: r.destination.name, lat: r.destination.lat, lng: r.destination.lng });
        }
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
    if (listening) {
      stopRef.current?.();
      return;
    }
    stopSpeaking();
    setHeard('');
    try {
      stopRef.current = await listen({
        onPartial: setHeard,
        onFinal: ask,
        onEnd: () => setListening(false),
        onError: (m) => {
          setListening(false);
          setReply('No te escuché bien (' + m + '). Intenta de nuevo o escríbelo.');
        },
      });
      setListening(true);
    } catch (e) {
      setReply((e as Error).message);
    }
  };

  const send = () => {
    ask(typed);
    setTyped('');
  };

  const clearAgent = () => {
    setPicked(null);
    setAgentPick(null);
    setAgentAlt(null);
    setReserved(null);
    setReply('');
    setHeard('');
    history.current = [];
  };

  const reserve = async (o: Option) => {
    try {
      const r = await api.reserve(+o.id.replace('parqueadero-', ''));
      const t = new Date(r.until).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
      setReserved(t);
      say(`Listo, te aparté el cupo hasta las ${t}.`);
    } catch (e) {
      setReserved(null);
      setReply((e as Error).message);
    }
  };

  return {
    listening, thinking, heard, reply, mode, typed, setTyped,
    agentPick, setAgentPick, agentAlt, setAgentAlt, reserved,
    pulse,
    ask, toggleMic, send, clearAgent, reserve,
  };
}
