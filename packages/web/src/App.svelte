<script lang="ts">
  import { onMount } from "svelte";
  import Uitleg from "./Uitleg.svelte";
  import { leesTabelBestand, schrijfCsv, schrijfJson, schrijfXlsx, type Bron, type Celwaarde } from "@dummydatabouwer/shared";
  import {
    controleer,
    genereer,
    leesMij,
    profileer,
    rapportHtml,
    schemaVoorAI,
    toelichting,
    type ControleRapport,
    type GenereerOpties,
    type KolomProfiel,
    type Profiel,
    PROFIEL_FORMAAT,
  } from "@dummydatabouwer/core";

  let seed = $state(1);
  let rijenEerste = $state<number | null>(null);
  let synth = $state<Bron | null>(null);
  let rapport = $state<ControleRapport | null>(null);
  let gebruikteOpties = $state<GenereerOpties>({});
  let genereerBezig = $state(false);
  let genereerFout = $state("");

  async function maakSynthetisch() {
    if (!profiel) return;
    genereerBezig = true;
    genereerFout = "";
    // Even de browser laten tekenen voordat het rekenwerk begint.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const opties: GenereerOpties = { seed: Math.round(seed) || 1 };
      const eerste = profiel.tabellen[0]!.rijen;
      if (rijenEerste && rijenEerste > 0 && eerste) opties.schaal = rijenEerste / eerste;
      const s = genereer(profiel, opties);
      // Controleren kan alleen met de echte data erbij; bij een los profiel slaan we dat over.
      rapport = bron ? controleer(bron, s, profiel) : null;
      synth = s;
      gebruikteOpties = opties;
    } catch (e) {
      genereerFout = (e as Error).message;
    } finally {
      genereerBezig = false;
    }
  }

  const toon = (w: Celwaarde) => (w === null ? "" : w instanceof Date ? w.toISOString().slice(0, 10) : String(w));

  async function downloadXlsx() {
    if (!synth) return;
    const data = await schrijfXlsx(synth);
    download(`${basis}.synthetisch.xlsx`, data, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  let bron = $state<Bron | null>(null);
  /** Een profile.json van iemand anders: genereren kan, controleren niet. */
  let geladenProfiel = $state<Profiel | null>(null);
  let k = $state(5);
  let hernoem = $state<Record<string, string>>({});
  let fout = $state("");
  let melding = $state("");
  let bezig = $state(false);
  let sleep = $state(false);
  let offlineKlaar = $state(false);

  const profiel = $derived(bron ? profileer(bron, { k: Math.max(1, Math.round(k) || 5), hernoem: schoon(hernoem) }) : geladenProfiel);
  const schema = $derived(profiel ? schemaVoorAI(profiel) : "");

  function schoon(h: Record<string, string>) {
    return Object.fromEntries(Object.entries(h).filter(([, v]) => v.trim()));
  }

  onMount(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then(() => (offlineKlaar = true));
  });

  async function open(f: File | undefined) {
    if (!f) return;
    fout = melding = "";
    bezig = true;
    try {
      const data = new Uint8Array(await f.arrayBuffer());
      let alsProfiel: Profiel | null = null;
      if (/\.json$/i.test(f.name)) {
        try {
          const j = JSON.parse(new TextDecoder().decode(data));
          if (j?.formaat === PROFIEL_FORMAAT) alsProfiel = j as Profiel;
        } catch {
          // geen geldige JSON: de lezer hieronder geeft een duidelijke melding
        }
      }
      if (alsProfiel) {
        geladenProfiel = alsProfiel;
        bron = null;
      } else {
        bron = await leesTabelBestand(f.name, data);
        geladenProfiel = null;
      }
      hernoem = {};
      synth = null;
      rapport = null;
    } catch (e) {
      fout = (e as Error).message;
      bron = null;
      geladenProfiel = null;
    } finally {
      bezig = false;
    }
  }

  function download(naam: string, inhoud: string | Uint8Array, type: string) {
    const url = URL.createObjectURL(new Blob([inhoud as BlobPart], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = naam;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const basis = $derived(profiel ? profiel.bron.bestand.replace(/\.[^.]+$/, "") : "bron");

  async function kopieerSchema() {
    try {
      await navigator.clipboard.writeText(schema);
      melding = "Beschrijving gekopieerd. Plak hem in je gesprek met de AI-assistent.";
    } catch {
      melding = "Kopiëren lukte niet; download de beschrijving.";
    }
  }

  const SOORT: Record<string, string> = {
    leeg: "leeg",
    geheel: "geheel getal",
    decimaal: "kommagetal",
    datum: "datum",
    boolean: "ja/nee",
    categorie: "categorie",
    tekst: "tekst",
    identifier: "unieke code",
  };

  /** Wat er met deze kolom gebeurt in de nepdata, in gewone woorden. */
  function watGebeurt(c: KolomProfiel, tabel: string): string {
    const sleutel = profiel?.sleutels.find((x) => x.van.tabel === tabel && x.van.kolom === c.naam);
    if (sleutel) return `verwijst naar een nep-rij in ${sleutel.naar.tabel}`;
    if (c.formule) return "opnieuw uitgerekend met de formule";
    if (c.soort === "leeg") return "blijft leeg";
    if (c.soort === "identifier") return "nieuwe codes in dezelfde vorm";
    if (c.persoonsgegeven && c.soort === "datum") return "nieuwe datums met dezelfde spreiding";
    if (c.persoonsgegeven) return "nep, in dezelfde vorm";
    if (c.vrijeTekst) return "opvultekst (Latijn)";
    if (c.soort === "categorie") {
      const overig = c.categorieen?.some((x) => x.waarde === "Overig");
      return `echte categorieën, zelfde verhouding${overig ? `; zeldzame worden "Overig"` : ""}`;
    }
    if (c.soort === "boolean") return "zelfde verhouding ja/nee";
    if (c.soort === "geheel" || c.soort === "decimaal") return "nieuwe getallen, zelfde verdeling";
    if (c.soort === "datum") return "nieuwe datums, zelfde verdeling";
    if (c.tekst?.patronen.length) return "nieuwe tekens in dezelfde vorm";
    return "nieuwe tekst van dezelfde lengte";
  }

  /** De reden uit de herkenners in gewone woorden. */
  function herkend(reden: string | undefined): string {
    if (!reden) return "";
    const r = reden.replace(/: cellen scannen$/, "").replace(/^vrije tekst$/, "vrije tekst, daar kunnen persoonsgegevens in staan");
    if (r.startsWith("kolomkop")) return "Herkend aan de " + r.replace(/: vrije tekst$/, ": vrije tekst, daar kunnen persoonsgegevens in staan");
    return "Herkend aan de waarden: " + r;
  }

  /** Hoeveel rijen elk tabblad krijgt bij het ingevulde aantal. */
  const rijenVoorbeeld = $derived.by(() => {
    if (!profiel) return [];
    const eerste = profiel.tabellen[0]!.rijen;
    const factor = rijenEerste && rijenEerste > 0 && eerste ? rijenEerste / eerste : 1;
    return profiel.tabellen.map((t) => ({ naam: t.naam, rijen: Math.round(t.rijen * factor) }));
  });

  /** Kleine staafjes voor de verdeling: histogram, maanden of categorieën. */
  function staven(c: KolomProfiel): { waarden: number[]; labels: string[] } | null {
    if (c.numeriek) {
      const g = c.numeriek.histogram.grenzen;
      return { waarden: c.numeriek.histogram.aantallen, labels: c.numeriek.histogram.aantallen.map((_, i) => `${g[i]!.toFixed(1)}–${g[i + 1]!.toFixed(1)}`) };
    }
    if (c.datum) return { waarden: c.datum.perMaand, labels: ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"] };
    if (c.categorieen) return { waarden: c.categorieen.map((x) => x.aantal), labels: c.categorieen.map((x) => x.waarde) };
    if (c.boolean) return { waarden: [c.boolean.aandeelWaar, 1 - c.boolean.aandeelWaar], labels: [c.boolean.waar, c.boolean.onwaar] };
    return null;
  }
</script>

<div class="pagina">
  <header>
    <div>
      <h1>Dummydatabouwer</h1>
      <p class="intro">
        Je stopt er een bestand met echte gegevens in. Je krijgt een bestand terug dat er hetzelfde uitziet, met dezelfde kolommen,
        dezelfde soort waarden en dezelfde verhoudingen, maar waarin alle mensen verzonnen zijn. Daarop kun je veilig bouwen, testen of het delen.
      </p>
    </div>
    <ul class="status klein" aria-label="Status">
      <li><span class="stip" class:aan={offlineKlaar}></span>{offlineKlaar ? "Werkt offline" : "Nog niet offline beschikbaar"}</li>
      <li><span class="stip aan"></span>Het bestand verlaat deze computer niet</li>
    </ul>
  </header>

  <section class="paneel uitleg" aria-labelledby="uitleg-kop">
    <h2 id="uitleg-kop">Wat er met je gegevens gebeurt</h2>
    <div class="drie">
      <div>
        <h3>Blijft zoals in je bestand</h3>
        <ul>
          <li>tabbladen, kolomnamen en volgorde</li>
          <li>categorieën, zoals <em>Brons, Zilver, Goud</em>, in dezelfde verhouding (komt een waarde minder dan 5 keer voor, dan wordt het "Overig")</li>
          <li>hoeveel cellen leeg zijn</li>
          <li>formules en welke kolom naar welk tabblad verwijst</li>
        </ul>
      </div>
      <div>
        <h3>Wordt nieuw, met dezelfde verdeling</h3>
        <ul>
          <li>getallen en datums: elke waarde is nieuw, maar gemiddelde, spreiding en samenhang lijken op het origineel</li>
          <li>elke rij is nieuw gemaakt; er worden geen echte rijen door elkaar gehusseld</li>
        </ul>
      </div>
      <div>
        <h3>Wordt nep</h3>
        <ul>
          <li>namen, e-mail, telefoon, adres, BSN, IBAN, kenteken: verzonnen, in dezelfde vorm</li>
          <li>codes zoals <em>KL-00123</em>: nieuwe codes in dezelfde vorm</li>
          <li>lange tekst (opmerkingen): opvultekst in het Latijn</li>
        </ul>
      </div>
    </div>
    <p class="klein zacht">Je bestand wordt niet geüpload. Deze pagina mag geen enkele verbinding naar buiten maken; alles gebeurt in je eigen browser.</p>
  </section>

  <Uitleg />

  <section class="paneel" aria-labelledby="stap1">
    <h2 id="stap1"><span class="stap">1</span> Kies je bestand</h2>
    <label class="sleepvlak" class:sleep
      ondragover={(e) => { e.preventDefault(); sleep = true; }}
      ondragleave={() => (sleep = false)}
      ondrop={(e) => { e.preventDefault(); sleep = false; open(e.dataTransfer?.files[0]); }}>
      <input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.json" onchange={(e) => open(e.currentTarget.files?.[0])} />
      <strong>{bezig ? "Bezig met lezen…" : "Kies een bestand of sleep het hierheen"}</strong>
      <span class="zacht klein">Excel (.xlsx), CSV of JSON. Kreeg je een profile.json van iemand anders? Die kan ook. Oude .xls eerst opslaan als .xlsx.</span>
    </label>
    {#if fout}<p class="melding fout" role="alert">{fout}</p>{/if}
  </section>

  {#if profiel}
    <section class="paneel acties" aria-labelledby="stap2">
      <h2 id="stap2"><span class="stap">2</span> Bekijk wat er in je bestand zit</h2>
      <p>
        Hieronder zie je per tabblad elke kolom: wat voor gegevens erin staan, of het persoonsgegevens zijn, waarom hij dat denkt en wat er in de nepdata mee gebeurt.
        Dit overzicht heet het <strong>profiel</strong>. Er staat geen enkele echte waarde in, dus je mag het delen.
      </p>
      {#if !bron}<p class="melding">Je hebt een profiel geopend, geen data. Je kunt er nepdata van maken; controleren tegen het origineel kan alleen degene die de echte data heeft.</p>{/if}
      {#each profiel.waarschuwingen as w, i (i)}<p class="melding">{w}</p>{/each}

      <h3>Delen zonder echte gegevens</h3>
      <div class="rij">
        <button onclick={kopieerSchema}>Kopieer beschrijving voor een AI-assistent</button>
        <button onclick={() => download(`${basis}.beschrijving.md`, schema, "text/markdown")}>Download beschrijving (.md)</button>
        <button onclick={() => download(`${basis}.profile.json`, JSON.stringify(profiel, null, 2), "application/json")}>Download profiel (profile.json)</button>
        {#if melding}<span class="klein" role="status">{melding}</span>{/if}
      </div>
      <p class="klein zacht">
        <strong>Beschrijving voor een AI-assistent:</strong> een korte tekst over je tabbladen en kolommen, zonder waarden. Plak die in ChatGPT, Claude, Copilot of een andere chatbot
        als je wilt dat die een tool voor je bestand bouwt. <strong>Profiel (profile.json):</strong> hetzelfde overzicht als bestand; iemand anders kan er in deze app nepdata van maken.
      </p>
      {#if bron}
        <details class="klein">
          <summary>Instelling: kleinste groep (nu {k})</summary>
          <p>
            Een categorie die minder dan dit aantal keer voorkomt, wordt samengevoegd tot "Overig", zodat een zeldzame waarde niet naar één persoon kan wijzen.
            Hoger = voorzichtiger, lager = meer detail. Weet je het niet, laat 5 staan.
          </p>
          <label class="inline">Kleinste groep <input type="number" min="1" max="50" bind:value={k} /></label>
        </details>
      {/if}
    </section>

    {#each profiel.tabellen as t, ti (ti)}
      {@const origineel = bron ? bron.tabellen[ti]!.naam : t.naam}
      <section class="paneel tabel">
        <div class="tabelkop">
          <h3 class="tabelnaam">Tabblad: {t.naam}</h3>
          <span class="zacht">{t.rijen} rijen · {t.kolommen.length} kolommen{t.verborgen ? " · verborgen tabblad" : ""}</span>
          {#if bron}<label class="hernoem klein">Naam in profiel
            <input type="text" placeholder={origineel} value={hernoem[origineel] ?? ""} oninput={(e) => (hernoem = { ...hernoem, [origineel]: e.currentTarget.value })} />
          </label>{/if}
        </div>
        <div class="scroll">
          <table>
            <thead><tr><th>Kolom</th><th>Soort gegevens</th><th>Persoonsgegeven</th><th>Leeg</th><th>Verdeling</th><th>Wat er in de nepdata gebeurt</th><th>Waarom zo herkend</th><th>Details</th></tr></thead>
            <tbody>
              {#each t.kolommen as c (c.naam)}
                {@const s = staven(c)}
                <tr>
                  <td><strong>{c.naam}</strong>{#if c.verborgen}<span class="label">verborgen</span>{/if}</td>
                  <td>{SOORT[c.soort] ?? c.soort}</td>
                  <td>{#if c.persoonsgegeven}<span class="pii">{c.persoonsgegeven}</span>{:else if c.vrijeTekst}<span class="pii zacht-pii">vrije tekst</span>{/if}</td>
                  <td><span class="balk" title="{Math.round(c.ontbrekend * 100)}% leeg"><span style:width="{c.ontbrekend * 100}%"></span></span> {Math.round(c.ontbrekend * 100)}%</td>
                  <td>
                    {#if s}
                      {@const max = Math.max(...s.waarden, 1e-9)}
                      <svg class="mini" viewBox="0 0 {s.waarden.length * 8} 24" role="img" aria-label="Verdeling over {s.waarden.length} groepen">
                        {#each s.waarden as w, i (i)}<rect x={i * 8 + 1} y={24 - (w / max) * 22} width="6" height={(w / max) * 22}><title>{s.labels[i]}: {Number.isInteger(w) ? w : `${Math.round(w * 100)}%`}</title></rect>{/each}
                      </svg>
                    {/if}
                  </td>
                  <td class="gebeurt">{watGebeurt(c, t.naam)}</td>
                  <td class="waarom">
                    {#if c.persoonsgegeven || c.vrijeTekst}<div><strong>{herkend(c.reden)}</strong></div>{/if}
                    {#if c.soortReden}<div class="zacht">{c.soortReden}</div>{/if}
                  </td>
                  <td class="klein">{toelichting(c).replace(/`/g, "")}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/each}

    {#if profiel.sleutels.length}
      <section class="paneel">
        <h3>Koppelingen tussen tabbladen</h3>
        <p class="klein zacht">Deze kolommen verwijzen naar een rij in een ander tabblad. In de nepdata verwijzen ze naar een nep-rij, zodat de koppeling blijft werken.</p>
        <ul>
          {#each profiel.sleutels as s, i (i)}
            <li><code>{s.van.tabel}.{s.van.kolom}</code> → <code>{s.naar.tabel}.{s.naar.kolom}</code> <span class="zacht klein">gemiddeld {s.perOuder.gemiddeld.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} per rij, max {s.perOuder.max}</span></li>
          {/each}
        </ul>
      </section>
    {/if}

    <section class="paneel" aria-labelledby="synth-kop">
      <h2 id="synth-kop"><span class="stap">3</span> Maak nepdata</h2>
      <div class="velden">
        <div class="veld">
          <label for="aantal">Hoeveel rijen wil je in <em>{profiel.tabellen[0]!.naam}</em>?</label>
          <input id="aantal" type="number" min="1" placeholder={String(profiel.tabellen[0]!.rijen)} bind:value={rijenEerste} aria-describedby="aantal-uitleg" />
          <p id="aantal-uitleg" class="klein zacht">
            Leeg laten = evenveel als je bestand ({profiel.tabellen[0]!.rijen}).
            {#if profiel.tabellen.length > 1}Andere tabbladen groeien in dezelfde verhouding mee, zodat bijvoorbeeld het aantal orders per klant gelijk blijft.{/if}
          </p>
          {#if profiel.tabellen.length > 1}
            <p class="klein">Je krijgt: {rijenVoorbeeld.map((r) => `${r.naam} ${r.rijen.toLocaleString("nl-NL")} rijen`).join(" · ")}</p>
          {/if}
        </div>
        <div class="veld">
          <label for="seed">Startgetal (seed)</label>
          <input id="seed" type="number" min="1" bind:value={seed} aria-describedby="seed-uitleg" />
          <p id="seed-uitleg" class="klein zacht">
            De nepdata wordt met toeval gemaakt. Met hetzelfde startgetal krijg je altijd precies dezelfde nepdata terug, ook later of op een andere computer.
            Een ander getal geeft andere namen en getallen, met dezelfde verdelingen. Welk getal maakt niet uit; weet je het niet, laat 1 staan.
          </p>
        </div>
      </div>
      <div class="rij">
        <button class="hoofd" onclick={maakSynthetisch} disabled={genereerBezig}>{genereerBezig ? "Bezig…" : "Maak nepdata"}</button>
      </div>
      {#if genereerFout}<p class="melding fout" role="alert">{genereerFout}</p>{/if}

      {#if synth}
        <h2 class="resultaatkop"><span class="stap">4</span> Controleer en download</h2>
        <p class="klein zacht">
          {#if rapport}De nepdata is vergeleken met je echte bestand: geen enkele rij mag gelijk zijn aan een echte rij, en per kolom zie je hoe goed de verdeling lijkt (het getal in de kolomkop; onder 0,10 lijkt het goed).{/if}
        </p>
        {#if rapport}
          <div class="oordeel {rapport.oordeel.replace(' ', '')}" role="status">
            <strong>Controle: {rapport.oordeel}</strong>
            <ul>{#each rapport.bevindingen as b, i (i)}<li>{b}</li>{/each}</ul>
          </div>
        {:else}
          <div class="oordeel letop" role="status"><strong>Niet gecontroleerd</strong>: gemaakt uit alleen een profiel, zonder de echte data erbij.</div>
        {/if}
        <div class="rij" style="margin:.5rem 0 1rem">
          <button class="hoofd" onclick={downloadXlsx}>Download Excel (.xlsx)</button>
          {#each synth.tabellen as t (t.naam)}
            <button onclick={() => download(`${synth!.tabellen.length === 1 ? basis : t.naam}.synthetisch.csv`, schrijfCsv(t), "text/csv")}>CSV {synth.tabellen.length > 1 ? t.naam : ""}</button>
          {/each}
          <button onclick={() => download(`${basis}.synthetisch.json`, schrijfJson(synth!), "application/json")}>JSON</button>
          {#if rapport}<button onclick={() => download("rapport.html", rapportHtml(rapport!, profiel!, gebruikteOpties), "text/html")}>Rapport (.html)</button>{/if}
          <button onclick={() => download("README.md", leesMij(profiel!, gebruikteOpties, rapport, Object.fromEntries(synth!.tabellen.map((t) => [t.naam, t.rijen]))), "text/markdown")}>README</button>
        </div>
        {#each synth.tabellen as t, ti (t.naam)}
          {@const rc = rapport?.tabellen[ti]}
          <h3>{t.naam} <span class="zacht klein">{t.rijen} rijen{rc ? ` · gelijk aan een echte rij: ${rc.gelijkeRijen}` : ""}</span></h3>
          <div class="scroll">
            <table class="voorbeeld">
              <thead>
                <tr>
                  {#each t.kolommen as k (k.naam)}
                    {@const v = rc?.kolommen.find((x) => x.naam === k.naam)}
                    {@const afw = v?.ks ?? v?.tvd}
                    <th>{k.naam}{#if afw !== undefined}<span class="score" class:goed={afw < 0.1} class:matig={afw >= 0.1 && afw < 0.2} class:slecht={afw >= 0.2} title="{v?.ks !== undefined ? 'KS' : 'TVD'}-afstand tot het origineel (onder 0,1 = lijkt goed)">{afw.toFixed(2)}</span>{/if}</th>
                  {/each}
                </tr>
              </thead>
              <tbody>
                {#each Array.from({ length: Math.min(5, t.rijen) }, (_, r) => r) as r (r)}
                  <tr>{#each t.kolommen as k (k.naam)}<td>{toon(k.waarden[r] ?? null)}</td>{/each}</tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/each}
        <p class="klein zacht">Hierboven de eerste 5 rijen van elk tabblad. Het getal in een kolomkop is de afstand tot de verdeling in je echte bestand: groen (onder 0,10) lijkt goed, geel matig, rood slecht. Persoonsgegevens zijn nep en worden niet vergeleken.</p>
      {/if}
    </section>

    <details class="paneel">
      <summary><strong>Beschrijving voor een AI-assistent bekijken</strong></summary>
      <pre class="uitvoer">{schema}</pre>
    </details>
  {/if}

  <footer class="klein zacht">Dummydatabouwer · open source (EUPL-1.2) · <a href="https://github.com/mariekevvliet/dummydatabouwer">broncode en uitleg op GitHub</a></footer>
</div>

<style>
  .pagina { max-width: 1240px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; display: grid; gap: 1.1rem; }
  header { display: flex; gap: 1.5rem; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; }
  header p { max-width: 48rem; }
  .status { list-style: none; margin: 0.3rem 0 0; padding: 0; display: grid; gap: 0.2rem; }
  .status li { display: flex; align-items: center; gap: 0.45rem; }
  .stip { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: var(--lijn); border: 1.5px solid var(--zacht); }
  .stip.aan { background: var(--teal); border-color: var(--teal); }
  .sleepvlak { display: grid; place-items: center; gap: 0.3rem; padding: 2rem 1rem; border: 2px dashed var(--lijn); border-radius: 10px; cursor: pointer; text-align: center; margin: 0; font-weight: 400; position: relative; }
  .sleepvlak input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .sleepvlak:focus-within { outline: 3px solid var(--geel); outline-offset: 2px; }
  .sleepvlak.sleep { border-color: var(--teal); background: #e9f4f2; }
  .tabelkop { display: flex; gap: 0.8rem; align-items: baseline; flex-wrap: wrap; margin-bottom: 0.6rem; }
  .hernoem { margin: 0 0 0 auto; display: inline-flex; gap: 0.4em; align-items: center; font-weight: 400; }
  .hernoem input { width: 14rem; padding: 0.3em 0.5em; }
  .scroll { overflow-x: auto; }
  .pii { display: inline-block; font-size: 0.78rem; font-weight: 800; font-stretch: 75%; color: #fff; background: var(--roze); border-radius: 4px; padding: 0.05em 0.45em; }
  .zacht-pii { background: transparent; color: var(--roze); border: 1.5px solid var(--roze); }
  .label { margin-left: 0.4em; font-size: 0.75rem; color: var(--oranje); font-weight: 700; }
  .balk { display: inline-block; width: 3rem; height: 0.5rem; background: #ece8dd; border-radius: 3px; vertical-align: middle; overflow: hidden; }
  .balk span { display: block; height: 100%; background: var(--oranje); }
  .mini { height: 1.5rem; max-width: 9rem; }
  .mini rect { fill: var(--teal); }
  td { white-space: nowrap; }
  td.klein { white-space: normal; min-width: 16rem; }
  pre.uitvoer { max-height: 28rem; }
  /* grid-kinderen mogen smaller worden dan hun inhoud, zodat alleen de tabellen zelf scrollen */
  .pagina > * { min-width: 0; }
  .intro { font-size: 1.08rem; max-width: 48rem; }
  .uitleg h2 { margin-bottom: 0.6rem; }
  .drie { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
  .drie h3 { font-size: 1rem; margin-bottom: 0.3rem; }
  .drie ul { margin: 0; padding-left: 1.1rem; }
  .drie li { margin-bottom: 0.25rem; }
  .stap { display: inline-grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--blauw); color: #fff; font-size: 0.95rem; margin-right: 0.4rem; vertical-align: 0.1em; }
  .tabelnaam { margin: 0; font-size: 1.2rem; }
  .waarom { white-space: normal; min-width: 14rem; font-size: 0.82rem; }
  .waarom div + div { margin-top: 0.2rem; }
  .gebeurt { white-space: normal; min-width: 12rem; font-weight: 600; color: var(--teal); }
  .velden { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); margin: 0.6rem 0 1rem; }
  .veld input { width: 9rem; padding: 0.35em 0.5em; border: 1.5px solid var(--lijn); border-radius: 6px; }
  .veld p { margin: 0.35rem 0 0; }
  .resultaatkop { margin-top: 1.6rem; }
  footer a { color: inherit; }
  .inline { display: inline-flex; gap: 0.4em; align-items: center; margin: 0; }
  .inline input { width: 7rem; padding: 0.3em 0.5em; border: 1.5px solid var(--lijn); border-radius: 6px; }
  .oordeel { border-left: 5px solid var(--teal); background: #e9f4f2; padding: 0.6rem 0.9rem; border-radius: 6px; margin-top: 1rem; }
  .oordeel.letop { border-color: var(--geel); background: #fbf6e6; }
  .oordeel.probleem { border-color: var(--roze); background: #f8ecf3; }
  .oordeel ul { margin: 0.3rem 0 0; padding-left: 1.2rem; }
  h3 { margin-top: 1.2rem; }
  .voorbeeld td { font-size: 0.85rem; max-width: 16rem; overflow: hidden; text-overflow: ellipsis; }
  .score { display: inline-block; margin-left: 0.35em; font-size: 0.72rem; font-weight: 800; padding: 0 0.3em; border-radius: 3px; color: #fff; }
  .score.goed { background: var(--teal); }
  .score.matig { background: var(--geel); }
  .score.slecht { background: var(--roze); }
  summary { cursor: pointer; }
</style>
