package co.cupo.parking.recommendation;

import co.cupo.parking.report.ReportService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.model.Models.Destination;
import co.cupo.model.Models.ParkingLot;
import co.cupo.model.Models.Zone;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Recomienda dónde parquear cerca de CUALQUIER punto (no solo de los destinos del piloto).
 * - probabilidad base = cupos libres + rotación − aumento de demanda − carros que llegan mientras vas en camino
 * - se corrige con los reportes recientes de conductores (pesan menos con el tiempo)
 * - si hay histórico real de esa hora y tipo de día, se mezcla con la fórmula (pesa más cuantas más lecturas haya)
 * - si el dato es real pero viejo, la probabilidad se acerca a 50 %: no se promete lo que no se sabe
 * - riesgo = inseguridad (más de noche) + árboles grandes si llueve
 * - puntaje = probabilidad − riesgo − minutos caminando (más con lluvia) − precio (privado, salvo lluvia o noche)
 * Lo que no tiene datos en vivo (parqueaderos de barrios nuevos) se estima por hora y se marca "sin_dato".
 */
@Service
public class RecommendationService {
    private static final ZoneId MEDELLIN = ZoneId.of("America/Bogota");
    /** Radio de búsqueda alrededor del destino; si hay menos de 2 opciones se amplía. */
    static final double RADIUS_METERS = 800, WIDE_RADIUS_METERS = 1000;
    /** Demanda relativa por hora del día (0..1), de ejemplo hasta que el histórico real la reemplace. */
    private static final double[] DEMAND = {.2, .15, .1, .1, .1, .15, .35, .6, .8, .85, .85, .9,
            .95, .9, .85, .85, .85, .9, .95, .95, .85, .7, .5, .3};

    private final ParkingStore store;
    private final ReportService reports;
    private final HistoryService history;

    public RecommendationService(ParkingStore store, ReportService reports, HistoryService history) {
        this.store = store;
        this.reports = reports;
        this.history = history;
    }

    public record Option(String id, String kind, String name, String detail, double lat, double lng,
                         int probability, long freeNow, int walkMinutes, String riskLevel,
                         List<String> reasons, double score,
                         /** vivo | estimado | sin_dato */
                         String confidence, int dataAgeMinutes, String dataNote,
                         Integer pricePer30, String priceNote) {}

    public List<Option> recommend(Destination dest, int etaMinutes, boolean rain) {
        double h = hour();
        double arrival = h + etaMinutes / 60.0;
        double later = demand(arrival);
        double shift = later - demand(h);
        double pressure = 0.004 * etaMinutes * later; // carros que llegan mientras vas en camino
        boolean night = h >= 19 || h < 6;
        boolean weekend = HistoryService.isWeekend(ZonedDateTime.now(MEDELLIN));
        boolean useHistory = store.simHour() == null; // en un caso de demo no mezclamos el histórico
        double walkWeight = rain ? 9 : 6;
        List<Option> out = new ArrayList<>();

        synchronized (store) {
            double radius = RADIUS_METERS;
            if (countWithin(dest, radius) < 2) radius = WIDE_RADIUS_METERS;
            for (Zone z : store.zones()) {
                double[] m = z.middle();
                if (haversineMeters(m[0], m[1], dest.lat(), dest.lng()) > radius) continue;
                long free = z.free();
                long occ = z.spots.size() - free;
                double expected = free + occ * 0.05 * etaMinutes / 10.0 - shift * z.spots.size() * 1.2
                        - z.spots.size() * 7.5 * pressure;
                double p = clamp(sigmoid(1.4 * (expected - 0.6)), .03, .97);

                List<String> why = new ArrayList<>();
                String source = z.source();
                Instant at = z.updatedAt();
                var rep = reports.summary("zone", z.id);
                if (rep.count() > 0) {
                    p = clamp(p + 0.25 * Math.tanh(rep.net()), .03, .97);
                    why.add(reportNote(rep));
                    if (at == null || rep.lastAt().isAfter(at)) { source = "conductor"; at = rep.lastAt(); }
                }
                p = withHistory(p, "zone", z.id, arrival, weekend, useHistory, why);
                p = shrinkIfStale(p, source, at);
                String conf = Freshness.confidence(true, source, at);

                int walk = walkMinutes(m[0], m[1], dest);
                double risk = z.insecurity * (night ? 1.3 : 0.6);
                if (night && z.insecurity >= .35) why.add("De noche: reportes de inseguridad");
                if (rain && z.bigTrees) { risk += .5; why.add("Árboles grandes: riesgo de ramas con lluvia"); }
                else if (z.bigTrees) why.add("Sombra de árboles");
                if (!rain && !night) why.add("Más económica");
                out.add(option("zona-" + z.id, "zona", z.name, "Pública · zona regulada en la calle · " + free + " libres",
                        m[0], m[1], p, free, walk, risk, why, walkWeight, 0,
                        conf, Freshness.ageMinutes(at), Freshness.note(conf, source, at),
                        (int) ParkingStore.fee(30), "$1.000 por 30 min (tarifa de ejemplo)"));
            }
            for (ParkingLot l : store.lots()) {
                if (haversineMeters(l.lat, l.lng, dest.lat(), dest.lng()) > radius) continue;
                int free = l.free();
                List<String> why = new ArrayList<>();
                double p;
                String source = l.source;
                Instant at = l.updatedAt;
                var rep = reports.summary("lot", l.id);
                if (l.live) {
                    double expected = free - shift * l.capacity * .5 - l.capacity * pressure;
                    p = clamp(sigmoid(1.2 * (expected - 0.6)), .02, .98);
                    if (rep.count() > 0) { p = clamp(p + 0.25 * Math.tanh(rep.net()), .02, .98); why.add(reportNote(rep)); }
                } else {
                    // Sin talanquera: estimación por hora, nunca muy alta. Si hay reportes, pesan la mitad.
                    p = clamp(0.1 + 0.8 * (1 - later), .2, .6);
                    if (rep.count() > 0) {
                        double pr = clamp(0.5 + 0.35 * Math.tanh(rep.net()), .05, .95);
                        p = 0.5 * p + 0.5 * pr;
                        why.add(reportNote(rep));
                    } else {
                        why.add("Sin datos en vivo: estimación por hora");
                    }
                }
                if (rep.count() > 0 && (at == null || rep.lastAt().isAfter(at))) { source = "conductor"; at = rep.lastAt(); }
                p = withHistory(p, "lot", l.id, arrival, weekend, useHistory, why);
                if (l.live) p = shrinkIfStale(p, source, at);
                String conf = Freshness.confidence(l.live, source, at);
                if (!l.live && rep.count() > 0) conf = "vivo"; // reportes recientes de conductores = dato en vivo

                int walk = walkMinutes(l.lat, l.lng, dest);
                double risk = .05;
                if (l.covered) why.add(rain ? "Cubierto: sin riesgo por lluvia" : "Cubierto");
                else if (rain) { risk += .15; why.add("Descubierto"); }
                if (night) why.add("Vigilado de noche");
                if (l.live && free == 0) why.add("Lleno ahora");
                // Privado cuesta más: solo compensa con lluvia, de noche o si la calle no da. Sin datos en vivo, otros 10 puntos menos.
                double pricePenalty = (!rain && !night ? 18 : 0) + ("sin_dato".equals(conf) ? 10 : 0);
                String detail = l.live ? "Privado · " + free + " de " + l.capacity + " libres" : "Privado · sin datos en vivo";
                String priceNote = l.pricePer30 == null ? "Tarifa por confirmar"
                        : "$" + String.format(new Locale("es", "CO"), "%,d", l.pricePer30) + " por 30 min (confirmada)";
                out.add(option("parqueadero-" + l.id, "parqueadero", l.name, detail, l.lat, l.lng, p,
                        l.live ? free : -1, walk, risk, why, walkWeight, pricePenalty,
                        conf, Freshness.ageMinutes(at), Freshness.note(conf, source, at), l.pricePer30, priceNote));
            }
        }
        out.sort(Comparator.comparingDouble(Option::score).reversed());
        return out;
    }

    /** La mejor opción del otro tipo (calle ↔ privado): el plan B. */
    public static Option alternative(List<Option> options, Option best) {
        if (best == null) return null;
        return options.stream().filter(o -> !o.kind().equals(best.kind())).findFirst().orElse(null);
    }

    /** Tranquilidad: probabilidad de parquear entre la opción principal y el plan B (0..100). */
    public static int calm(Option best, Option alt) {
        if (best == null) return 0;
        double pb = best.probability() / 100.0, pa = alt == null ? 0 : alt.probability() / 100.0;
        return (int) Math.round(100 * (1 - (1 - pb) * (1 - pa)));
    }

    private int countWithin(Destination d, double meters) {
        int n = 0;
        for (Zone z : store.zones()) { double[] m = z.middle(); if (haversineMeters(m[0], m[1], d.lat(), d.lng()) <= meters) n++; }
        for (ParkingLot l : store.lots()) if (haversineMeters(l.lat, l.lng, d.lat(), d.lng()) <= meters) n++;
        return n;
    }

    /** Mezcla la fórmula con el histórico real de esa hora, si hay suficientes lecturas. */
    private double withHistory(double p, String kind, int id, double arrivalHour, boolean weekend, boolean use, List<String> why) {
        if (!use) return p;
        var prior = history.prior(kind, id, arrivalHour, weekend);
        if (prior.isEmpty()) return p;
        double w = prior.get().weight();
        if (w >= 0.3) why.add("Histórico de esta hora (" + prior.get().n() + " lecturas)");
        return clamp(w * prior.get().p() + (1 - w) * p, .02, .98);
    }

    /** Un dato real pero viejo vale menos: la probabilidad se acerca a 50 % según pasan los minutos. */
    private static double shrinkIfStale(double p, String source, Instant at) {
        if (!Freshness.REAL.contains(source) || at == null) return p;
        int age = Freshness.ageMinutes(at);
        if (age <= Freshness.LIVE_MINUTES) return p;
        double f = Math.exp(-(age - Freshness.LIVE_MINUTES) / 60.0);
        return 0.5 + (p - 0.5) * (0.5 + 0.5 * f);
    }

    private static String reportNote(ReportService.Summary r) {
        long min = Math.max(0, java.time.Duration.between(r.lastAt(), Instant.now()).toMinutes());
        String quien = r.count() == 1 ? "1 conductor" : r.count() + " conductores";
        String que = r.net() >= 0 ? "reportó cupo" : "reportó lleno";
        if (r.count() > 1) que = r.net() >= 0 ? "reportaron cupo" : "reportaron lleno";
        return quien + " " + que + " hace " + min + " min";
    }

    private double hour() {
        Double sim = store.simHour();
        if (sim != null) return sim;
        LocalTime now = LocalTime.now(MEDELLIN);
        return now.getHour() + now.getMinute() / 60.0;
    }

    private static Option option(String id, String kind, String name, String detail, double lat, double lng,
                                 double p, long free, int walk, double risk, List<String> why,
                                 double walkWeight, double pricePenalty,
                                 String confidence, int age, String note, Integer price, String priceNote) {
        String level = risk >= .5 ? "alto" : risk >= .25 ? "medio" : "bajo";
        double score = p * 100 - risk * 70 - walk * walkWeight - pricePenalty;
        return new Option(id, kind, name, detail, lat, lng, (int) Math.round(p * 100), free, walk, level, why, score,
                confidence, age, note, price, priceNote);
    }

    /** Caminando a ~80 m/min. */
    static int walkMinutes(double lat, double lng, Destination d) {
        return Math.max(1, (int) Math.round(haversineMeters(lat, lng, d.lat(), d.lng()) / 80));
    }

    public static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        double r = 6_371_000, dLat = Math.toRadians(lat2 - lat1), dLng = Math.toRadians(lng2 - lng1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLng / 2), 2);
        return 2 * r * Math.asin(Math.sqrt(a));
    }

    private static double demand(double h) {
        h = ((h % 24) + 24) % 24;
        int a = (int) h, b = (a + 1) % 24;
        return DEMAND[a] + (DEMAND[b] - DEMAND[a]) * (h - a);
    }

    private static double sigmoid(double x) { return 1 / (1 + Math.exp(-x)); }

    private static double clamp(double v, double lo, double hi) { return Math.max(lo, Math.min(hi, v)); }
}
