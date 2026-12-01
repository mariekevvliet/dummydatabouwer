// Rapportpagina (zelfstandige HTML) en README bij een synthetische dataset.
// Bevat alleen aantallen en statistiek, geen echte waarden.
import type { ControleRapport, KolomVergelijking } from "./controle.js";
import type { GenereerOpties } from "./genereer.js";
import type { Profiel } from "./profiel.js";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const nl = (x: number | undefined, d = 2) => (x === undefined || Number.isNaN(x) ? "–" : x.toLocaleString("nl-NL", { maximumFractionDigits: d }));

function score(k: KolomVergelijking): { tekst: string; klasse: string } {
  const v = k.ks ?? k.tvd;
  if (v === undefined) return { tekst: k.persoonsgegeven ? "nep, eigen vorm" : "–", klasse: "" };
  const klasse = v < 0.1 ? "goed" : v < 0.2 ? "matig" : "slecht";
  return { tekst: `${k.ks !== undefined ? "KS" : "TVD"} ${nl(v, 3)}`, klasse };
}

export function rapportHtml(rapport: ControleRapport, profiel: Profiel, opties: GenereerOpties): string {
  const r: string[] = [];
  r.push(`<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Controlerapport synthetische data — ${esc(profiel.bron.bestand)}</title>
<style>
body{font-family:system-ui,sans-serif;color:#0b1f38;background:#f7f5f0;max-width:1100px;margin:0 auto;padding:1.5rem;line-height:1.5}
h1,h2{line-height:1.15}table{border-collapse:collapse;width:100%;background:#fff;margin:.5rem 0 1.5rem}
th,td{text-align:left;padding:.35em .55em;border-bottom:1px solid #d9d4c7;font-size:.92rem}
.oordeel{display:inline-block;padding:.2em .7em;border-radius:6px;font-weight:800;color:#fff}
.ok{background:#24837B}.letop{background:#AD8301}.probleem{background:#A02F6F}
.goed{color:#24837B;font-weight:700}.matig{color:#AD8301;font-weight:700}.slecht{color:#A02F6F;font-weight:700}
.zacht{color:#5b6474}code{font-size:.9em}
</style></head><body>`);
  r.push(`<h1>Controlerapport synthetische data</h1>`);
  r.push(`<p>Bron <code>${esc(profiel.bron.bestand)}</code> · seed ${opties.seed ?? 1} · k = ${profiel.k} · gemaakt ${esc(rapport.gemaakt.slice(0, 16).replace("T", " "))}</p>`);
  r.push(`<p><span class="oordeel ${rapport.oordeel.replace(" ", "")}">${rapport.oordeel.toUpperCase()}</span></p><ul>${rapport.bevindingen.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`);
  r.push(`<p class="zacht">Dit rapport bevat geen echte waarden, alleen aantallen en afstanden. KS = Kolmogorov-Smirnov-afstand (getallen, datums), TVD = verschil in frequenties (categorieën); onder 0,1 lijkt de verdeling goed op het origineel.</p>`);
  for (const t of rapport.tabellen) {
    r.push(`<h2>${esc(t.naam)}</h2>`);
    r.push(`<p>${t.rijenEcht} echte rijen → ${t.rijenSynth} synthetische rijen. Gelijk aan een echte rij: <strong>${t.gelijkeRijen}</strong>.`);
    if (t.dcr.kolommen) {
      r.push(` Afstand tot de dichtstbijzijnde echte rij (op ${t.dcr.kolommen} niet-persoonlijke kolommen, steekproef ${t.dcr.steekproef}): mediaan ${nl(t.dcr.mediaanSynth, 3)}, tegen ${nl(t.dcr.mediaanEcht, 3)} tussen echte rijen onderling${t.dcr.verdacht ? " — <strong>verdacht klein</strong>" : ""}.`);
    }
    if (t.correlatieVerschil !== undefined) r.push(` Grootste verschil in correlatie: ${nl(t.correlatieVerschil, 3)}.`);
    r.push(`</p>`);
    r.push(`<table><thead><tr><th>Kolom</th><th>Type</th><th>Leeg echt → synth</th><th>Mediaan echt → synth</th><th>Verdeling</th></tr></thead><tbody>`);
    for (const k of t.kolommen) {
      const s = score(k);
      r.push(
        `<tr><td>${esc(k.naam)}</td><td>${k.soort}${k.persoonsgegeven ? ` · ${k.persoonsgegeven}` : ""}</td><td>${pct(k.ontbrekendEcht)} → ${pct(k.ontbrekendSynth)}</td>` +
          `<td>${k.mediaanEcht !== undefined ? `${nl(k.mediaanEcht)} → ${nl(k.mediaanSynth)}` : ""}</td><td class="${s.klasse}">${s.tekst}</td></tr>`,
      );
    }
    r.push(`</tbody></table>`);
  }
  r.push(`<p class="zacht">dummydatabouwer · EUPL-1.2</p></body></html>`);
  return r.join("\n");
}

export function leesMij(profiel: Profiel, opties: GenereerOpties, rapport: ControleRapport | null, rijen: Record<string, number>): string {
  return `# Synthetische data: ${profiel.bron.bestand}

Deze dataset is gemaakt met de dummydatabouwer. Hij heeft dezelfde tabellen, kolommen en vergelijkbare
verdelingen als het origineel, maar bevat geen echte records. Persoonsgegevens zijn nep (Faker, nl) in dezelfde vorm.
Het is bewust niet omkeerbaar: er is geen koppeling terug naar de echte data.

## Instellingen

- Seed: ${opties.seed ?? 1} (zelfde seed + zelfde profiel = zelfde dataset)
- k (kleinste zichtbare groep in het profiel): ${profiel.k}
- Rijen: ${Object.entries(rijen).map(([t, n]) => `${t} ${n}`).join(", ")}
- Gemaakt: ${new Date().toISOString().slice(0, 10)}

## Wat wel en niet behouden is

- Wel: kolomtypen, ontbrekende waarden, verdelingen van getallen en datums, samenhang tussen getallen (Gaussian copula),
  frequenties van categorieën en samenhang tussen categorieën, vorm van identifiers en persoonsgegevens, koppelingen
  tussen tabellen, formules binnen een rij.
- Niet: samenhang tussen getallen en categorieën, de inhoud van vrije tekst (die is opvultekst), formules die naar andere
  tabbladen verwijzen (Excel rekent die opnieuw uit bij openen), zeldzame categorieën (samengevoegd tot "Overig").

## Controle

${rapport ? `Oordeel: **${rapport.oordeel}**\n\n${rapport.bevindingen.map((b) => `- ${b}`).join("\n")}\n\nZie \`rapport.html\` voor de vergelijking per kolom.` : "Niet gecontroleerd: gegenereerd uit alleen een profiel, zonder de echte data erbij."}

## Bestanden

- \`profile.json\`: het profiel waaruit gegenereerd is (geen echte records)
- \`schema.md\`: korte beschrijving van tabellen en kolommen, om in een prompt te plakken
`;
}
