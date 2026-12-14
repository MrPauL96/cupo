import { useEffect, useState } from 'react';
import { api, Place, Scenario } from '../../../api';
import { stopSpeaking } from '../../../voice';

type Deps = {
  clearAgent: () => void;
  ask: (text: string, rainNow?: boolean) => void;
  setRain: (v: boolean) => void;
  setEta: (v: number) => void;
  setDest: (v: number) => void;
  setCustom: (v: Place | null) => void;
  refresh: () => void;
};

/**
 * Casos de demo: los prueba (carrusel de la pantalla) y los puede salir en cualquier momento.
 * Una sola responsabilidad: activar/desactivar un caso, no cómo se ve ni cómo responde el agente.
 */
export function useScenarios({ clearAgent, ask, setRain, setEta, setDest, setCustom, refresh }: Deps) {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [active, setActive] = useState<Scenario | null>(null);

  useEffect(() => {
    api.scenarios().then(setScenarios).catch(() => {});
  }, []);

  const playScenario = async (sc: Scenario) => {
    stopSpeaking();
    clearAgent();
    try {
      await api.applyScenario(sc.id);
    } catch {
      return;
    }
    setActive(sc);
    setRain(sc.rain);
    setEta(sc.eta);
    setDest(sc.destination);
    setCustom(null);
    ask(sc.say, sc.rain);
  };

  const exitScenario = async () => {
    await api.resetScenario().catch(() => {});
    setActive(null);
    setRain(false);
    clearAgent();
    refresh();
  };

  return { scenarios, active, playScenario, exitScenario };
}
