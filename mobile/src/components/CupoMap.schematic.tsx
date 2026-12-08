import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { C, FONT, MAP_BG } from '../theme';
import type { MapProps } from './mapTypes';

/**
 * Vista previa web: react-native-maps no funciona en navegador, así que dibujamos Laureles en SVG
 * con las calles principales trazadas sobre coordenadas reales (Google Maps). En el celular se usa el mapa real.
 */
import { areaFor, LL } from '../areas';

export default function CupoMap({ area, zones, lots, dest, best }: MapProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const A = areaFor(area, dest);
  const CENTER = A.center;
  const k = size.w / A.span; // px por grado
  const AV = A.streets.filter((s) => s.w);
  const ST = A.streets.filter((s) => !s.w);
  const xy = ([lat, lng]: LL) => [(lng - CENTER[1]) * k + size.w / 2, (CENTER[0] - lat) * k + size.h / 2] as const;
  const pts = (l: LL[]) => l.map((p) => xy(p).join(',')).join(' ');
  const blob = (ll: LL, rx: number, ry: number, fill: string, key: string) => {
    const [x, y] = xy(ll);
    return <Rect key={key} x={x - rx} y={y - ry} width={rx * 2} height={ry * 2} rx={Math.min(rx, ry)} fill={fill} />;
  };
  const label = (t: string, ll: LL, rot = 0, key?: string, size2 = 10, color = '#7E8CB5') => {
    const [x, y] = xy(ll);
    return (
      <SvgText key={key ?? t} x={x} y={y} fontSize={size2} fontWeight="700" fill={color} textAnchor="middle"
        transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} fontFamily={FONT}>{t}</SvgText>
    );
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: MAP_BG }]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id="mapGlow" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#1B2A52" stopOpacity={1} />
              <Stop offset="1" stopColor="#0B1326" stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={size.w} height={size.h} fill="url(#mapGlow)" />

          {/* Zonas verdes y referencias */}
          {A.greens.map((g, i) => blob(g.at, g.rx * k, g.ry * k, g.color ?? '#1F3A2C', 'g' + i))}

          {/* Calles */}
          {ST.map((s, i) => <Polyline key={'s' + i} points={pts(s.pts)} fill="none" stroke="#2A3B64" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />)}
          {AV.map((s, i) => <Polyline key={'ao' + i} points={pts(s.pts)} fill="none" stroke="#1C2A4D" strokeWidth={(s.w ?? 6) + 3} strokeLinecap="round" strokeLinejoin="round" />)}
          {AV.map((s, i) => <Polyline key={'a' + i} points={pts(s.pts)} fill="none" stroke="#3B5BA8" strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />)}

          {/* Nombres */}
          {A.streets.map((s, i) => s.name && s.label ? label(s.name, s.label, s.rot, 'n' + i) : null)}
          {A.greens.map((g, i) => g.label ? label(g.label, [g.at[0] - g.ry * 0.25, g.at[1]], 0, 'gl' + i, 10, g.color ? '#9DB2E8' : '#7FD39A') : null)}

          {/* Cupos en la calle: punto bien visible con borde claro, más grande y con halo si está libre */}
          {zones.flatMap((z) => z.spots.map((p) => {
            const [x, y] = xy([p.lat, p.lng]);
            // En vivo = color pleno con brillo; estimado (ejemplo o dato viejo) = más tenue
            const tone = p.occupied ? C.occ : C.free;
            return (
              <G key={`${z.id}-${p.index}`} opacity={z.confidence === 'vivo' ? 1 : 0.6}>
                {!p.occupied && <Circle cx={x} cy={y} r={12} fill={tone} opacity={0.25} />}
                <Circle cx={x} cy={y} r={6.5} fill={tone} stroke="#F4F6FA" strokeWidth={2} />
              </G>
            );
          }))}

          {/* Opción elegida */}
          {best && (() => { const [x, y] = xy([best.lat, best.lng]); return (
            <G>
              <Circle cx={x} cy={y} r={28} fill="rgba(14,165,233,0.16)" stroke="#38BDF8" strokeWidth={2.5} />
            </G>
          ); })()}

          {/* Parqueaderos privados */}
          {lots.map((l) => {
            const [x, y] = xy([l.lat, l.lng]);
            const unknown = l.live === false && l.confidence !== 'vivo'; // sin talanquera ni reportes
            const full = !unknown && l.free === 0;
            const fill = unknown ? '#3A4463' : full ? '#5B4745' : l.confidence === 'vivo' ? '#0EA5E9' : '#1E2A4A';
            return (
              <G key={'l' + l.id}>
                <Rect x={x - 22} y={y - 11} width={44} height={22} rx={11} fill={fill} stroke="rgba(255,255,255,0.18)" strokeWidth={1} opacity={l.confidence === 'estimado' ? 0.85 : 1} />
                <SvgText x={x} y={y + 4} fontSize={11} fontWeight="800" fill="#fff" textAnchor="middle" fontFamily={FONT}>{unknown ? 'P · ?' : `P · ${l.free}`}</SvgText>
              </G>
            );
          })}

          {/* Destino */}
          {dest && (() => { const [x, y] = xy([dest.lat, dest.lng]); return (
            <G>
              <Path d={`M${x} ${y} l-9 -16 a10.5 10.5 0 1 1 18 0 z`} fill="#F8FAFF" />
              <Circle cx={x} cy={y - 21} r={4} fill={C.blue} />
            </G>
          ); })()}
        </Svg>
      )}
    </View>
  );
}
