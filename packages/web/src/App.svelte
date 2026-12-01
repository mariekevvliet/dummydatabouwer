<script lang="ts">
  import { onMount } from "svelte";
  import { leesTabelBestand, schrijfCsv, schrijfJson, schrijfXlsx, type Bron, type Celwaarde } from "@dummydatabouwer/shared";
  import {
    controleer,
    genereer,
    leesMij,
    profileer,
    rapportHtml,
    schemaVoorClaude,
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
  const schema = $derived(profiel ? schemaVoorClaude(profiel) : "");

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
      melding = "Schema gekopieerd.";
    } catch {
      melding = "Kopiëren lukte niet; download het schema.";
    }
  }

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
      <p class="zacht">
        Maak een profiel van een Excel-, CSV- of JSON-bestand: per kolom het type, de verdeling en de vorm, zonder één echt record.
        Dat profiel kun je met Claude of een collega delen om een tool te ontwerpen. Daarna maak je er synthetische data van om op te bouwen en te testen. Kreeg je een profile.json van iemand anders, open die dan hier.
      </p>
    </div>
    <ul class="status klein" aria-label="Status">
      <li><span class="stip" class:aan={offlineKlaar}></span>{offlineKlaar ? "Werkt offline" : "Nog niet offline beschikbaar"}</li>
      <li><span class="stip aan"></span>Het bestand verlaat deze computer niet</li>
    </ul>
  </header>

  <section class="paneel">
    <label class="sleepvlak" class:sleep
      ondragover={(e) => { e.preventDefault(); sleep = true; }}
      ondragleave={() => (sleep = false)}
      ondrop={(e) => { e.preventDefault(); sleep = false; open(e.dataTransfer?.files[0]); }}>
      <input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.json" onchange={(e) => open(e.currentTarget.files?.[0])} />
      <strong>{bezig ? "Bezig met lezen…" : "Kies een bestand of sleep het hierheen"}</strong>
      <span class="zacht klein">.xlsx, .csv, .json of een profile.json — oude .xls eerst opslaan als .xlsx</span>
    </label>
    {#if fout}<p class="melding fout" role="alert">{fout}</p>{/if}
  </section>

  {#if profiel}
    <section class="paneel acties">
      <div class="rij">
        <button class="hoofd" onclick={() => download(`${basis}.profile.json`, JSON.stringify(profiel, null, 2), "application/json")}>Download profile.json</button>
        <button onclick={() => download(`${basis}.schema.md`, schema, "text/markdown")}>Download schema (.md)</button>
        <button onclick={kopieerSchema}>Kopieer schema voor Claude</button>
        {#if bron}<label class="k">k <input type="number" min="1" max="50" bind:value={k} aria-describedby="k-uitleg" /></label>{/if}
        {#if melding}<span class="klein" role="status">{melding}</span>{/if}
      </div>
      {#if !bron}<p class="melding">Je hebt een profiel geopend, geen data. Je kunt er synthetische data van maken; controleren tegen het origineel kan alleen degene die de echte data heeft.</p>{/if}
      <p id="k-uitleg" class="klein zacht">k = kleinste groep die zichtbaar blijft. Categorieën die minder vaak voorkomen worden "Overig"; zeldzame patronen en kleine cellen worden weggelaten.</p>
      {#each profiel.waarschuwingen as w, i (i)}<p class="melding">{w}</p>{/each}
    </section>

    {#each profiel.tabellen as t, ti (ti)}
      {@const origineel = bron ? bron.tabellen[ti]!.naam : t.naam}
      <section class="paneel tabel">
        <div class="tabelkop">
          <h2>{t.naam}</h2>
          <span class="zacht">{t.rijen} rijen · {t.kolommen.length} kolommen{t.verborgen ? " · verborgen tabblad" : ""}</span>
          {#if bron}<label class="hernoem klein">Naam in profiel
            <input type="text" placeholder={origineel} value={hernoem[origineel] ?? ""} oninput={(e) => (hernoem = { ...hernoem, [origineel]: e.currentTarget.value })} />
          </label>{/if}
        </div>
        <div class="scroll">
          <table>
            <thead><tr><th>Kolom</th><th>Type</th><th>Persoonsgegeven</th><th>Leeg</th><th>Verdeling</th><th>Toelichting</th></tr></thead>
            <tbody>
              {#each t.kolommen as c (c.naam)}
                {@const s = staven(c)}
                <tr>
                  <td><strong>{c.naam}</strong>{#if c.verborgen}<span class="label">verborgen</span>{/if}</td>
                  <td>{c.soort}</td>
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
        <h2>Koppelingen tussen tabellen</h2>
        <ul>
          {#each profiel.sleutels as s, i (i)}
            <li><code>{s.van.tabel}.{s.van.kolom}</code> → <code>{s.naar.tabel}.{s.naar.kolom}</code> <span class="zacht klein">gemiddeld {s.perOuder.gemiddeld.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} per rij, max {s.perOuder.max}</span></li>
          {/each}
        </ul>
      </section>
    {/if}

    <section class="paneel" aria-labelledby="synth-kop">
      <h2 id="synth-kop">Synthetische data maken</h2>
      <p class="klein zacht">
        Nieuwe rijen met dezelfde vorm en verdelingen, zonder echte records. Heb je de echte data geopend, dan wordt de uitvoer daarna gecontroleerd tegen het origineel.
      </p>
      <div class="rij">
        <label class="inline">Seed <input type="number" bind:value={seed} min="1" /></label>
        <label class="inline">Rijen in {profiel.tabellen[0]!.naam} <input type="number" min="1" placeholder={String(profiel.tabellen[0]!.rijen)} bind:value={rijenEerste} /></label>
        <span class="klein zacht">andere tabellen schalen mee</span>
        <button class="hoofd" onclick={maakSynthetisch} disabled={genereerBezig}>{genereerBezig ? "Bezig…" : "Genereer"}</button>
      </div>
      {#if genereerFout}<p class="melding fout" role="alert">{genereerFout}</p>{/if}

      {#if synth}
        {#if rapport}
          <div class="oordeel {rapport.oordeel.replace(' ', '')}" role="status">
            <strong>Controle: {rapport.oordeel}</strong>
            <ul>{#each rapport.bevindingen as b, i (i)}<li>{b}</li>{/each}</ul>
          </div>
        {:else}
          <div class="oordeel letop" role="status"><strong>Niet gecontroleerd</strong>: gemaakt uit alleen een profiel, zonder de echte data erbij.</div>
        {/if}
        <div class="rij" style="margin:.5rem 0 1rem">
          <button class="hoofd" onclick={downloadXlsx}>Excel (.xlsx)</button>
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
        <p class="klein zacht">De getallen in de kop zijn de afstand tot de verdeling in het origineel. Persoonsgegevens zijn nep en worden niet vergeleken.</p>
      {/if}
    </section>

    <details class="paneel">
      <summary><strong>Schema voor Claude bekijken</strong></summary>
      <pre class="uitvoer">{schema}</pre>
    </details>
  {/if}

  <footer class="klein zacht">dummydatabouwer · EUPL-1.2 · dummydatabouwer: profileren, genereren, controleren</footer>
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
  .acties .k { display: inline-flex; gap: 0.4em; align-items: center; margin: 0 0 0 auto; }
  .acties .k input { width: 4.5rem; padding: 0.3em 0.4em; border: 1.5px solid var(--lijn); border-radius: 6px; }
  .tabelkop { display: flex; gap: 0.8rem; align-items: baseline; flex-wrap: wrap; margin-bottom: 0.6rem; }
  .tabelkop h2 { margin: 0; }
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
