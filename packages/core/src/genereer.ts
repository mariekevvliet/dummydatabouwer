// Stap 2 van de dummydatabouwer: synthetische data uit een profiel. Bewust niet omkeerbaar:
// er gaat geen echt record in, alleen verdelingen en vormen.
//
//  - Getallen en datums: Gaussian copula. Samenhang uit de correlatiematrix (normal scores), elke
//    kolom terug naar zijn eigen verdeling via de 21 kwantielen.
//  - Categorieën: gemeten frequenties; afhankelijkheden via de kruistabellen.
//  - Persoonsgegevens: Faker (nl) en de eigen nep-generators, in de vorm van de echte kolom.
//  - Identifiers: zelfde prefix en breedte, nieuwe nummers. Sleutels verwijzen naar nep-ouders.
//  - Formules: opnieuw uitgerekend in dezelfde rij.
//  - Ontbrekende waarden in dezelfde verhouding.
import { Faker, base, en, nl } from "@faker-js/faker";
import { metSpaties, nepBsn, nepIban, nepKenteken, nepKvk, nepPostcode, nepTelefoon, type Bron, type Celwaarde, type Kolom, type Tabel } from "@dummydatabouwer/shared";
import type { Frequentie, KolomProfiel, Profiel, Sleutel, TabelProfiel } from "./profiel.js";
import { normCdf } from "./statistiek.js";
import { berekenFormule, kolomIndex } from "./formule.js";

export interface GenereerOpties {
  /** Zelfde seed + zelfde profiel = zelfde dataset. Standaard 1. */
  seed?: number;
  /** Alle tabellen met deze factor vergroten of verkleinen. */
  schaal?: number;
  /** Aantal rijen per tabel (gaat voor schaal). */
  rijen?: Record<string, number>;
}

const DAG = 86_400_000;

export function maakRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Kans {
  private reserve: number | null = null;
  constructor(readonly u: () => number) {}
  normaal(): number {
    if (this.reserve !== null) {
      const r = this.reserve;
      this.reserve = null;
      return r;
    }
    let u1 = 0;
    while (u1 === 0) u1 = this.u();
    const u2 = this.u();
    const r = Math.sqrt(-2 * Math.log(u1));
    this.reserve = r * Math.sin(2 * Math.PI * u2);
    return r * Math.cos(2 * Math.PI * u2);
  }
  /** Gewogen keuze; gewichten hoeven niet op te tellen tot 1. */
  kiezer<T>(items: T[], gewichten: number[]): () => T {
    const cum: number[] = [];
    let s = 0;
    for (const g of gewichten) cum.push((s += Math.max(0, g)));
    return () => {
      const x = this.u() * s;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid]! > x) hi = mid;
        else lo = mid + 1;
      }
      return items[lo]!;
    };
  }
}

/** Inverse verdelingsfunctie uit kwantielen op gelijke afstanden. */
function uitKwantielen(q: number[], u: number): number {
  const pos = Math.min(Math.max(u, 0), 1) * (q.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, q.length - 1);
  return q[lo]! + (q[hi]! - q[lo]!) * (pos - lo);
}

function cholesky(m: number[][]): number[][] | null {
  const n = m.length;
  const L = m.map(() => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = m[i]![j]!;
      for (let k = 0; k < j; k++) s -= L[i]![k]! * L[j]![k]!;
      if (i === j) {
        if (s <= 1e-10) return null;
        L[i]![j] = Math.sqrt(s);
      } else L[i]![j] = s / L[j]![j]!;
    }
  }
  return L;
}

/** Cholesky, zo nodig met krimp naar de eenheidsmatrix tot de matrix positief definiet is. */
function veiligeCholesky(m: number[][]): number[][] {
  for (let l = 0; l <= 1.0001; l += 0.05) {
    const krimp = m.map((r, i) => r.map((x, j) => (i === j ? 1 : (1 - l) * x)));
    const L = cholesky(krimp);
    if (L) return L;
  }
  return m.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
}

function rond(x: number, d: number): number {
  const f = 10 ** Math.min(d, 10);
  return Math.round(x * f) / f;
}

/** Patroon als "AA-999-A" vullen met willekeurige letters en cijfers. */
function vulPatroon(p: string, u: () => number): string {
  const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const l = "abcdefghijklmnopqrstuvwxyz";
  let s = "";
  for (const c of p) {
    if (c === "A") s += L[Math.floor(u() * 26)];
    else if (c === "a") s += l[Math.floor(u() * 26)];
    else if (c === "9") s += Math.floor(u() * 10);
    else s += c;
  }
  return s;
}

function zonderOverig(c: Frequentie[]): Frequentie[] {
  const z = c.filter((x) => x.waarde !== "Overig");
  return z.length ? z : c;
}

interface Context {
  kans: Kans;
  faker: Faker;
  n: number;
}

function topPatroon(k: KolomProfiel): string | undefined {
  return k.tekst?.patronen[0]?.waarde ?? k.identifier?.patronen[0]?.waarde;
}

function telefoonInVorm(p: string | undefined, ctx: Context): string {
  const acht = Array.from({ length: 8 }, () => Math.floor(ctx.kans.u() * 10)).join("");
  if (p && /^[+9][9 ()-]*$/.test(p)) {
    const n9 = (p.match(/9/g) ?? []).length;
    const cijfers = p.startsWith("+") ? `316${acht}` : n9 === 10 ? `06${acht}` : n9 === 13 ? `00316${acht}` : null;
    if (cijfers && cijfers.length === n9) {
      let i = 0;
      return p.replace(/9/g, () => cijfers[i++]!);
    }
  }
  return nepTelefoon(ctx.faker);
}

/** Nepwaarden voor een kolom met persoonsgegevens, in de vorm van de echte kolom. */
function persoonsgegevens(k: KolomProfiel, ctx: Context, namen?: { voor: string[]; achter: string[] }): Celwaarde[] {
  const { faker, n } = ctx;
  const p = topPatroon(k);
  const uniek = k.uniek >= 0.9;
  const gezien = new Set<string>();
  // Alleen domeinen die voor voorbeelden gereserveerd zijn (RFC 2606): een nepadres kan zo nooit
  // toevallig van een bestaand persoon zijn, en een test-mail komt nergens aan.
  const veiligDomein = () => faker.helpers.arrayElement(["example.com", "example.net", "example.org"]);
  const maak = (f: () => string) => () => {
    let w = f();
    for (let i = 0; uniek && gezien.has(w) && i < 20; i++) w = f();
    gezien.add(w);
    return w;
  };
  let f: (i: number) => string;
  switch (k.persoonsgegeven) {
    case "PERSOON": {
      const alleenVoornaam = p !== undefined && !p.includes(" ") || (k.tekst?.lengte.kwantielen[2] ?? 12) < 8;
      f = (i) => (namen ? (alleenVoornaam ? namen.voor[i]! : `${namen.voor[i]} ${namen.achter[i]}`) : faker.person.fullName());
      break;
    }
    case "EMAIL":
      f = maak(() => faker.internet.email({ provider: veiligDomein() }).toLowerCase());
      if (namen) {
        const basis = maak(() => faker.internet.email({ provider: veiligDomein() }).toLowerCase());
        f = (i) => {
          const w = faker.internet.email({ firstName: namen.voor[i], lastName: namen.achter[i], provider: veiligDomein() }).toLowerCase();
          if (gezien.has(w)) return basis();
          gezien.add(w);
          return w;
        };
      }
      break;
    case "TELEFOON":
      f = maak(() => telefoonInVorm(p, ctx));
      break;
    case "BSN":
      f = maak(() => nepBsn(faker));
      break;
    case "IBAN":
      f = maak(() => (p?.includes(" ") ? metSpaties(nepIban(faker)) : nepIban(faker)));
      break;
    case "POSTCODE":
      f = () => (p && !p.includes(" ") ? nepPostcode(faker).replace(" ", "") : nepPostcode(faker));
      break;
    case "KVK":
      f = maak(() => nepKvk(faker));
      break;
    case "KENTEKEN":
      f = maak(() => nepKenteken(faker));
      break;
    case "ADRES":
      f = () => `${faker.location.street()} ${faker.number.int({ min: 1, max: 250 })}${ctx.kans.u() < 0.2 ? faker.helpers.arrayElement(["a", "b", "c", " II"]) : ""}`;
      break;
    case "PLAATS":
      f = () => faker.location.city();
      break;
    case "ORGANISATIE":
      f = () => faker.company.name();
      break;
    case "IP":
      f = maak(() => faker.internet.ipv4());
      break;
    case "URL":
      f = () => faker.internet.url();
      break;
    case "DATUM":
      f = () => faker.date.birthdate().toISOString().slice(0, 10).split("-").reverse().join("-");
      break;
    default:
      f = maak(() => (p ? vulPatroon(p, ctx.kans.u) : faker.string.alphanumeric({ length: 8, casing: "upper" })));
  }
  const uit: Celwaarde[] = Array.from({ length: n }, (_, i) => f(i));
  if (k.soort === "geheel" || k.soort === "decimaal") return uit.map((w) => (w === null ? null : Number(String(w).replace(/\D/g, ""))));
  return uit;
}

function identifiers(k: KolomProfiel, ctx: Context): Celwaarde[] {
  const { n, kans } = ctx;
  const id = k.identifier;
  if (k.soort === "identifier" && id?.prefix !== undefined && id.cijfers) {
    // Nieuwe nummers in dezelfde breedte, oplopend gesorteerd; geen kopie van de echte nummering.
    const breedte = Math.max(id.cijfers, Math.ceil(Math.log10(n * 3 + 1)));
    const max = 10 ** breedte;
    const gekozen = new Set<number>();
    while (gekozen.size < n) gekozen.add(1 + Math.floor(kans.u() * (max - 1)));
    return [...gekozen].sort((a, b) => a - b).map((x) => `${id.prefix}${String(x).padStart(id.cijfers!, "0")}`);
  }
  if (id?.start !== undefined && !id.patronen.length) return Array.from({ length: n }, (_, i) => id.start! + i);
  const p = topPatroon(k) ?? "AAA-99999";
  const gezien = new Set<string>();
  return Array.from({ length: n }, () => {
    let w = vulPatroon(p, kans.u);
    for (let i = 0; gezien.has(w) && i < 50; i++) w = vulPatroon(p, kans.u);
    gezien.add(w);
    return w;
  });
}

function tekst(k: KolomProfiel, ctx: Context): Celwaarde[] {
  const { n, kans, faker } = ctx;
  const lq = k.tekst?.lengte.kwantielen ?? [5, 8, 10, 14, 20];
  const lengte = () => Math.max(1, Math.round(uitKwantielen(lq, kans.u())));
  if (!k.vrijeTekst && k.tekst?.patronen.length) {
    const kies = kans.kiezer(k.tekst.patronen.map((p) => p.waarde), k.tekst.patronen.map((p) => p.aantal));
    return Array.from({ length: n }, () => vulPatroon(kies(), kans.u));
  }
  return Array.from({ length: n }, () => {
    const L = lengte();
    let s = faker.lorem.sentence();
    while (s.length < L) s += " " + faker.lorem.sentence();
    if (s.length > L) s = s.slice(0, L).trimEnd();
    return k.vrijeTekst && L > 2 && !s.endsWith(".") ? s.replace(/[.,;:\s]*$/, ".") : s;
  });
}

function categorie(k: KolomProfiel, ctx: Context): () => Celwaarde {
  const cats = k.soort === "geheel" ? zonderOverig(k.categorieen!) : k.categorieen!;
  const kies = ctx.kans.kiezer(cats.map((c) => c.waarde), cats.map((c) => c.aantal));
  return k.soort === "geheel" ? () => Number(kies()) : kies;
}

function tabelRijen(tp: TabelProfiel, opties: GenereerOpties): number {
  return Math.max(0, Math.round(opties.rijen?.[tp.naam] ?? tp.rijen * (opties.schaal ?? 1)));
}

function volgorde(profiel: Profiel): TabelProfiel[] {
  const klaar: TabelProfiel[] = [];
  const rest = [...profiel.tabellen];
  while (rest.length) {
    const i = rest.findIndex((t) =>
      profiel.sleutels.filter((s) => s.van.tabel === t.naam && s.naar.tabel !== t.naam).every((s) => klaar.some((k) => k.naam === s.naar.tabel)),
    );
    klaar.push(...rest.splice(i === -1 ? 0 : i, 1));
  }
  return klaar;
}

export function genereer(profiel: Profiel, opties: GenereerOpties = {}): Bron {
  const seed = opties.seed ?? 1;
  const faker = new Faker({ locale: [nl, en, base] });
  faker.seed(seed);
  // Datums van Faker hangen af van 'vandaag'; met de profieldatum blijft dezelfde seed dezelfde dataset.
  faker.setDefaultRefDate(new Date(profiel.gemaakt));
  const kans = new Kans(maakRng(seed * 7919 + 17));
  const gemaakt = new Map<string, Tabel>();

  for (const tp of volgorde(profiel)) {
    const n = tabelRijen(tp, opties);
    const ctx: Context = { kans, faker, n };
    const kols = tp.kolommen;
    const waarden = new Map<string, Celwaarde[]>();
    const zet = (naam: string, w: Celwaarde[]) => waarden.set(naam, w);

    // 1. identifiers
    for (const k of kols) if (k.soort === "identifier") zet(k.naam, identifiers(k, ctx));

    // 2. sleutels naar andere tabellen
    for (const s of profiel.sleutels.filter((x: Sleutel) => x.van.tabel === tp.naam)) {
      if (waarden.has(s.van.kolom)) continue;
      const ouder = gemaakt.get(s.naar.tabel)?.kolommen.find((k) => k.naam === s.naar.kolom)?.waarden;
      if (!ouder?.length) continue;
      const gewichten = ouder.map(() => (kans.u() < s.perOuder.aandeelZonder ? 0 : Math.max(0.01, uitKwantielen(s.perOuder.kwantielen, kans.u()))));
      const kies = kans.kiezer(ouder, gewichten);
      zet(s.van.kolom, Array.from({ length: n }, kies));
    }

    // 3. getallen en datums met samenhang (copula)
    const datumMs = (k: KolomProfiel) => k.datum!.kwantielen.map((d) => Date.parse(d));
    const naarWaarde = (k: KolomProfiel, u: number): Celwaarde => {
      if (k.datum) {
        const ms = uitKwantielen(datumMs(k), u);
        return new Date(k.datum.metTijd ? Math.round(ms / 60000) * 60000 : Math.round(ms / DAG) * DAG);
      }
      const x = uitKwantielen(k.numeriek!.kwantielen, u);
      return k.soort === "geheel" ? Math.round(x) : rond(x, k.numeriek!.decimalen);
    };
    const corr = tp.correlaties;
    if (corr && corr.kolommen.length >= 2) {
      const L = veiligeCholesky(corr.matrix);
      const doel = corr.kolommen.map((naam) => kols.find((k) => k.naam === naam)!);
      const uit = doel.map(() => new Array<Celwaarde>(n));
      for (let r = 0; r < n; r++) {
        const z = doel.map(() => kans.normaal());
        for (let i = 0; i < doel.length; i++) {
          let x = 0;
          for (let j = 0; j <= i; j++) x += L[i]![j]! * z[j]!;
          uit[i]![r] = naarWaarde(doel[i]!, normCdf(x));
        }
      }
      doel.forEach((k, i) => zet(k.naam, uit[i]!));
    }
    for (const k of kols) {
      if (waarden.has(k.naam) || k.formule || k.persoonsgegeven && k.soort !== "datum") continue;
      if (k.soort === "geheel" && k.categorieen?.length && !k.categorieen.some((c) => c.waarde === "Overig")) {
        const f = categorie(k, ctx);
        zet(k.naam, Array.from({ length: n }, f));
      } else if ((k.soort === "geheel" || k.soort === "decimaal") && k.numeriek) {
        zet(k.naam, Array.from({ length: n }, () => naarWaarde(k, kans.u())));
      } else if (k.soort === "datum" && k.datum) {
        zet(k.naam, Array.from({ length: n }, () => naarWaarde(k, kans.u())));
      }
    }

    // 4. categorieën, met afhankelijkheden uit de kruistabellen
    for (const kt of tp.kruistabellen ?? []) {
      const A = kols.find((k) => k.naam === kt.a)!;
      const B = kols.find((k) => k.naam === kt.b)!;
      if (waarden.has(B.naam)) continue;
      if (!waarden.has(A.naam)) zet(A.naam, Array.from({ length: n }, categorie(A, ctx)));
      const kiezers = kt.rijen.map((_, ri) => kans.kiezer(kt.kolommen, kt.aantallen[ri]!.map((x) => (x === null ? 2 : x))));
      const a = waarden.get(A.naam)!;
      zet(B.naam, a.map((w) => {
        const ri = kt.rijen.indexOf(String(w));
        return kiezers[ri === -1 ? kt.rijen.indexOf("Overig") : ri]?.() ?? categorie(B, ctx)();
      }));
    }
    for (const k of kols) {
      if (waarden.has(k.naam)) continue;
      if (k.soort === "categorie" && k.categorieen) zet(k.naam, Array.from({ length: n }, categorie(k, ctx)));
      else if (k.soort === "boolean" && k.boolean) {
        const echteBool = k.boolean.waar === "true" && k.boolean.onwaar === "false";
        const b = k.boolean;
        zet(k.naam, Array.from({ length: n }, () => {
          const w = kans.u() < b.aandeelWaar;
          return echteBool ? w : w ? b.waar : b.onwaar;
        }));
      }
    }

    // 5. persoonsgegevens en tekst
    const persoonKol = kols.find((k) => k.persoonsgegeven === "PERSOON" && !waarden.has(k.naam));
    const namen = persoonKol ? { voor: Array.from({ length: n }, () => faker.person.firstName()), achter: Array.from({ length: n }, () => faker.person.lastName()) } : undefined;
    for (const k of kols) {
      if (waarden.has(k.naam) || k.formule || k.soort === "leeg") continue;
      if (k.persoonsgegeven) zet(k.naam, persoonsgegevens(k, ctx, namen));
      else if (k.soort === "tekst" || k.soort === "categorie") zet(k.naam, tekst(k, ctx));
    }

    // 6. ontbrekende waarden (niet in identifiers, sleutels en formules)
    const sleutelKols = new Set(profiel.sleutels.filter((s) => s.van.tabel === tp.naam).map((s) => s.van.kolom));
    for (const k of kols) {
      const w = waarden.get(k.naam);
      if (!w || k.soort === "identifier" || k.formule || sleutelKols.has(k.naam) || k.ontbrekend <= 0) continue;
      for (let r = 0; r < n; r++) if (kans.u() < k.ontbrekend) w[r] = null;
    }

    // 7. formules, in volgorde van afhankelijkheid
    const letters = new Map(kols.map((k, i) => [i, k.naam]));
    let open = kols.filter((k) => k.formule && !waarden.has(k.naam));
    for (let ronde = 0; open.length && ronde < kols.length; ronde++) {
      const nogOpen: KolomProfiel[] = [];
      for (const k of open) {
        const afh = [...k.formule!.matchAll(/\$?([A-Z]{1,3})\{r\}/g)].map((m) => letters.get(kolomIndex(m[1]!)));
        if (afh.some((naam) => naam !== undefined && naam !== k.naam && kols.find((x) => x.naam === naam)?.formule && !waarden.has(naam))) {
          nogOpen.push(k);
          continue;
        }
        zet(k.naam, Array.from({ length: n }, (_, r) =>
          berekenFormule(k.formule!, (letter) => {
            const naam = letters.get(kolomIndex(letter));
            const v = naam === undefined ? null : waarden.get(naam)?.[r];
            return typeof v === "number" ? v : v instanceof Date ? v.getTime() / DAG + 25569 : null;
          }),
        ));
      }
      if (nogOpen.length === open.length) break;
      open = nogOpen;
    }

    const kolommen: Kolom[] = kols.map((k) => {
      const kol: Kolom = { naam: k.naam, waarden: waarden.get(k.naam) ?? new Array<Celwaarde>(n).fill(null) };
      if (k.formule) kol.formule = k.formule;
      if (k.verborgen) kol.verborgen = true;
      if (k.numFmt) kol.numFmt = k.numFmt;
      return kol;
    });
    const t: Tabel = { naam: tp.naam, kolommen, rijen: n };
    if (tp.verborgen) t.verborgen = true;
    gemaakt.set(tp.naam, t);
  }

  return {
    bestand: profiel.bron.bestand.replace(/(\.[^.]+)?$/, ".synthetisch$1"),
    soort: profiel.bron.soort,
    tabellen: profiel.tabellen.map((t) => gemaakt.get(t.naam)!),
  };
}
