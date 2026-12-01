// Kolomkoppen herkennen en per kolom een regel voorstellen: hele kolom maskeren, cellen scannen of laten.
// De gebruiker bevestigt het voorstel altijd zelf voordat er iets gemaskeerd wordt.
import type { PiiType } from "./types.js";
import { detecteer } from "./detecteer.js";

export type KolomActie = "maskeer-kolom" | "scan" | "laat";

export interface KolomkopHerkenning {
  type: PiiType | null;
  actie: KolomActie;
  reden: string;
}

export interface KolomVoorstel extends KolomkopHerkenning {
  /** Aandeel van de gevulde waarden dat het voorgestelde type helemaal is (0..1), als dat gemeten is. */
  dekking?: number;
}

/** "KlantID" → "klant id", "E-mail" → "e mail", "Geboortedatum" → "geboortedatum". */
export function normaliseerKop(kop: string): string {
  return kop
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type Regel = [RegExp, PiiType | null, KolomActie, string];

// Volgorde telt: de eerste regel die past wint ("gebruikersnaam" is een ID, geen persoonsnaam).
const REGELS: Regel[] = [
  [/geboorte ?(datum|dag|jaar)|\bgeb datum\b|\bdate of birth\b|\bdob\b|\bbirth ?date\b|\bbirthday\b|\bgeboren\b/, "DATUM", "maskeer-kolom", "geboortedatum"],
  [/\bbsn\b|burgerservice|\bsofi|social security|\bssn\b/, "BSN", "maskeer-kolom", "BSN"],
  [/\biban\b|rekening ?(nummer|nr)?\b|bankrekening|bank ?account|account ?(number|nr|no)\b/, "IBAN", "maskeer-kolom", "rekeningnummer"],
  [/\be ?mail|\bmail\b|mailadres/, "EMAIL", "maskeer-kolom", "e-mail"],
  [/\btel(efoon\w*|nr)?\b|\bmobiel\w*|\bgsm\b|\bphone\b|\bmobile\b|\bfax\b|\bcell\b/, "TELEFOON", "maskeer-kolom", "telefoon"],
  [/postcode|\bzip\b|\bzip ?code|postal/, "POSTCODE", "maskeer-kolom", "postcode"],
  [/\bkv ?k\b|\bkvk\w*|kamer van koophandel|\bcoc\b|chamber of commerce/, "KVK", "maskeer-kolom", "KvK-nummer"],
  [/kenteken|licen[cs]e plate|nummerplaat/, "KENTEKEN", "maskeer-kolom", "kenteken"],
  [/\bip ?(adres|address)?\b/, "IP", "maskeer-kolom", "IP-adres"],
  [
    /\b(klant|student|personeels?|medewerker|patient|lid|leden|dossier|client|relatie|polis|debiteur|crediteur|werknemer|cursist|gebruikers?|customer|employee|member|user|account|deelnemer)s? ?(id|nr|nummer|number|code|no)\b|\b(klant|student|personeel|patient|lid|dossier|client|relatie|polis|debiteur|werknemer|gebruiker)nummer\b|gebruikersnaam|\buser ?name\b|\blogin\b/,
    "ID",
    "maskeer-kolom",
    "identificatienummer van een persoon",
  ],
  [/bedrijfsnaam|organisatienaam|\bbedrijf\b|organisatie|werkgever|\bfirma\b|\bcompany\b|organi[sz]ation|\bemployer\b|\bwerkgever\b/, "ORGANISATIE", "maskeer-kolom", "organisatie"],
  [
    /\b(product|artikel|bestand|file|project|tabblad|sheet|kolom|categorie|merk|model|item|dienst|cursus|vak|module|groep|team|afdeling)s? ?naam\b|\b(product|file|project|category|brand|item|course|group|team|department) name\b/,
    null,
    "laat",
    "naam van iets anders dan een persoon",
  ],
  [/straat|adres\b|huisnummer|huisnr|\baddress\b|\bstreet\b/, "ADRES", "maskeer-kolom", "adres"],
  [/woonplaats|geboorteplaats|vestigingsplaats|\bplaats\b|\bstad\b|\bcity\b|\btown\b|\bgemeente\b|place of birth/, "PLAATS", "maskeer-kolom", "plaats"],
  [
    /naam\b|\bnaam|voornaam|achternaam|initialen|voorletters|tussenvoegsel|\bname\b|\bsurname\b|contactpersoon|\bmedewerker\b|behandelaar|\bpatient\b|\bstudent\b|\bdocent\b|\bdeelnemer\b|\brespondent\b|\bcontact\b|\beigenaar\b|\bowner\b|\bauteur\b|\bauthor\b|\bemployee\b|\bclient\b/,
    "PERSOON",
    "maskeer-kolom",
    "persoonsnaam",
  ],
  [
    /opmerking|notitie|toelichting|omschrijving|beschrijving|\bcomments?\b|\bnotes?\b|\bmemo\b|bericht|feedback|reactie|antwoord|vrije tekst|description|remarks?|\bmessage\b/,
    null,
    "scan",
    "vrije tekst: cellen scannen",
  ],
  [/^(klant|customer|persoon|person|wie|who)$/, null, "scan", "kan een naam of een nummer zijn: cellen scannen"],
];

export function herkenKolomkop(kop: string): KolomkopHerkenning {
  const n = normaliseerKop(kop);
  for (const [re, type, actie, reden] of REGELS) {
    if (re.test(n)) return { type, actie, reden: `kolomkop "${kop}": ${reden}` };
  }
  return { type: null, actie: "laat", reden: `kolomkop "${kop}" zegt niets over persoonsgegevens` };
}

/** Tekst van een celwaarde, ook voor ExcelJS-objecten (formule, rich text, hyperlink). Datums: null. */
function celTekst(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return null;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return celTekst(o.result);
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    if (typeof o.text === "string") return o.text;
    return null;
  }
  const s = String(v).trim();
  return s === "" ? null : s;
}

export function kolomVoorstel(kop: string, waarden: unknown[], opties: { steekproef?: number } = {}): KolomVoorstel {
  const opKop = herkenKolomkop(kop);
  if (opKop.actie === "maskeer-kolom") return opKop;

  const teksten = waarden
    .map(celTekst)
    .filter((s): s is string => s !== null)
    .slice(0, opties.steekproef ?? 200);
  if (teksten.length === 0) return opKop;

  const heelPerType = new Map<string, number>();
  let metIets = 0;
  for (const t of teksten) {
    const ds = detecteer(t);
    if (ds.length) metIets++;
    const heel = ds.length === 1 && ds[0]!.start === 0 && ds[0]!.eind === t.length ? ds[0]! : null;
    if (heel) heelPerType.set(heel.type, (heelPerType.get(heel.type) ?? 0) + 1);
  }
  const [besteType, aantal] = [...heelPerType.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const dekking = aantal / teksten.length;
  if (besteType && dekking >= 0.5) {
    return {
      type: besteType as PiiType,
      actie: "maskeer-kolom",
      reden: `${Math.round(dekking * 100)}% van de waarden is ${besteType}`,
      dekking,
    };
  }
  if (opKop.actie === "scan") return opKop;
  if (metIets > 0) return { type: null, actie: "scan", reden: `${metIets} van ${teksten.length} waarden bevat persoonsgegevens` };

  const gemLengte = teksten.reduce((s, t) => s + t.length, 0) / teksten.length;
  const metSpaties = teksten.filter((t) => /\s/.test(t)).length / teksten.length;
  if (gemLengte > 25 && metSpaties > 0.5) return { type: null, actie: "scan", reden: "vrije tekst: kan namen bevatten" };

  return { ...opKop, reden: opKop.type === null && opKop.reden.includes("zegt niets") ? `${opKop.reden}; waarden zien er niet persoonlijk uit` : opKop.reden };
}
