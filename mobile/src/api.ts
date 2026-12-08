// Cliente del backend Spring Boot.
// En tu celular "localhost" NO es tu computador: usa la IP de tu PC en la red WiFi, ej. http://192.168.1.50:8080
// Configúrala en el archivo .env:  EXPO_PUBLIC_API_URL=http://192.168.1.50:8080
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.50:8080').replace(/\/$/, '');
export const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';

/** vivo = dato real de hace poco · estimado = ejemplo o dato viejo · sin_dato = sin talanquera ni reportes. */
export type Confidence = 'vivo' | 'estimado' | 'sin_dato';

export type Spot = {
  index: number;
  occupied: boolean;
  plate: string | null;
  minutes: number;
  anomaly: boolean;
  estimatedFee: number;
  lat: number;
  lng: number;
};
export type Zone = {
  id: number; area: string; name: string; bigTrees: boolean; free: number; total: number; spots: Spot[];
  confidence?: Confidence; ageMinutes?: number; source?: string; reportsYes?: number; reportsNo?: number;
};
export type Lot = {
  id: number; area: string; name: string; lat: number; lng: number; capacity: number; free: number; covered: boolean;
  live?: boolean; confidence?: Confidence; ageMinutes?: number; source?: string; pricePer30?: number | null; reportsYes?: number; reportsNo?: number;
};
export type Destination = { id: number; area: string; name: string; lat: number; lng: number };
export type Place = { name: string; lat: number; lng: number };
export type Scenario = { id: string; title: string; when: string; area: string; destination: number; eta: number; rain: boolean; say: string; lesson: string };
export type Option = {
  id: string;
  kind: 'zona' | 'parqueadero';
  name: string;
  detail: string;
  lat: number;
  lng: number;
  probability: number;
  /** -1 = no se sabe (parqueadero sin datos en vivo). */
  freeNow: number;
  walkMinutes: number;
  riskLevel: 'bajo' | 'medio' | 'alto';
  reasons: string[];
  confidence?: Confidence;
  dataAgeMinutes?: number;
  dataNote?: string;
  pricePer30?: number | null;
  priceNote?: string;
};
export type Turn = { role: 'user' | 'assistant'; text: string };
export type AgentReply = {
  reply: string; mode: 'ia' | 'reglas'; suggestion: Option | null; alternative: Option | null; destination: Destination | null;
  reservedUntil?: string | null;
};
export type Loc = { lat: number; lng: number };

export const kindLabel = (k: Option['kind']) => (k === 'zona' ? 'Pública · en la calle' : 'Parqueadero privado');

/** Texto corto y honesto sobre qué tan en vivo es el dato. */
export const confidenceLabel = (c?: Confidence) => (c === 'vivo' ? 'En vivo' : c === 'sin_dato' ? 'Sin datos en vivo' : 'Estimado');

/** Distancia en metros entre dos puntos. */
export const distM = (a: Loc, b: Loc) => {
  const R = 6371000, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/** "zona-3" → { kind: 'zone', id: 3 }, "parqueadero-4" → { kind: 'lot', id: 4 } */
export const targetOf = (optionId: string) => {
  const zone = optionId.startsWith('zona-');
  return { kind: zone ? ('zone' as const) : ('lot' as const), id: +optionId.replace(/^(zona|parqueadero)-/, '') };
};

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API_URL + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Error ${res.status}`);
  return body as T;
}

const q = (o: Record<string, string | number | boolean | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');

const realApi = {
  zones: () => http<Zone[]>('/api/zones'),
  lots: () => http<Lot[]>('/api/lots'),
  destinations: () => http<Destination[]>('/api/destinations'),
  recommendations: (destination: number, eta: number, rain?: boolean) =>
    http<Option[]>(`/api/recommendations?destination=${destination}&eta=${eta}&rain=${rain ? 'true' : 'false'}`),
  /** Recomendaciones cerca de cualquier punto (lugar libre o "cerca de mí"). */
  recommendationsAt: (lat: number, lng: number, name: string, eta: number, rain?: boolean) =>
    http<Option[]>('/api/recommendations?' + q({ lat, lng, name, eta, rain: !!rain })),
  geocode: (text: string) => http<Place[]>('/api/geocode?' + q({ q: text })),
  occupy: (zoneId: number, index: number, plate: string) =>
    http<Spot>(`/api/zones/${zoneId}/spots/${index}/occupy`, { method: 'POST', body: JSON.stringify({ plate }) }),
  release: (zoneId: number, index: number) =>
    http<{ fee: number }>(`/api/zones/${zoneId}/spots/${index}/release`, { method: 'POST' }),
  scenarios: () => http<Scenario[]>('/api/demo/scenarios'),
  applyScenario: (id: string) => http<{ ok: boolean }>(`/api/demo/scenarios/${id}`, { method: 'POST' }),
  resetScenario: () => http<{ ok: boolean }>('/api/demo/reset', { method: 'POST' }),
  reserve: (lotId: number) => http<{ until: string }>(`/api/lots/${lotId}/reserve`, { method: 'POST' }),
  agent: (text: string, history: Turn[], rain?: boolean, loc?: Loc | null) =>
    http<AgentReply>('/api/agent', { method: 'POST', body: JSON.stringify({ text, history, rain: !!rain, lat: loc?.lat, lng: loc?.lng }) }),
  /** Reporte de un conductor: hay cupo / está lleno. Pide estar a menos de 300 m. */
  report: (optionId: string, hasSpace: boolean, loc: Loc, deviceId: string) => {
    const t = targetOf(optionId);
    return http<{ ok: boolean; yes: number; no: number }>('/api/reports', {
      method: 'POST', body: JSON.stringify({ kind: t.kind, id: t.id, hasSpace, lat: loc.lat, lng: loc.lng, deviceId }),
    });
  },
  stats: (deviceId: string) => http<{ weekReports: number; weekConfirmed: number }>('/api/me/stats?' + q({ deviceId })),
  tripStart: (deviceId: string, optionId: string, promised: number, destName: string) =>
    http<{ id: number }>('/api/trips', { method: 'POST', body: JSON.stringify({ deviceId, optionId, promised, destName }) }),
  tripOutcome: (id: number, parked: boolean) =>
    http<{ ok: boolean }>(`/api/trips/${id}/outcome`, { method: 'POST', body: JSON.stringify({ parked }) }),
  /** Modo parqueadero: cada parqueadero aliado recibe de Cupo un código de 6 dígitos. */
  operatorLogin: (lotId: number, code: string) =>
    http<Lot>('/api/operator/login', { method: 'POST', body: JSON.stringify({ lotId, code }) }),
  /** delta = +1 salió un carro, -1 entró un carro. */
  operatorAdjust: (lotId: number, code: string, delta: number) =>
    http<Lot>(`/api/operator/lots/${lotId}/adjust`, { method: 'POST', headers: { 'X-Lot-Code': code }, body: JSON.stringify({ delta }) }),
  operatorSetFree: (lotId: number, code: string, free: number) =>
    http<Lot>(`/api/operator/lots/${lotId}/free`, { method: 'POST', headers: { 'X-Lot-Code': code }, body: JSON.stringify({ free }) }),
  operatorPrice: (lotId: number, code: string, pricePer30: number) =>
    http<{ ok: boolean }>(`/api/operator/lots/${lotId}/price`, { method: 'PUT', headers: { 'X-Lot-Code': code }, body: JSON.stringify({ pricePer30 }) }),
};

// EXPO_PUBLIC_API_URL=mock → backend simulado dentro de la app (vista previa web, sin Spring Boot)
export const MOCK = API_URL === 'mock';
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const api: typeof realApi = MOCK ? require('./mock').mockApi : realApi;

/** Tranquilidad: probabilidad de parquear entre la opción principal y el plan B. */
export const calm = (a?: Option | null, b?: Option | null) =>
  !a ? 0 : Math.round(100 * (1 - (1 - a.probability / 100) * (1 - (b?.probability ?? 0) / 100)));

export const money = (v: number) => '$' + v.toLocaleString('es-CO');
