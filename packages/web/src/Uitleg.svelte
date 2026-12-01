<script lang="ts">
  // Alleen tekst; geen logica.
</script>

<!--
  "Hoe werkt het precies?": de uitleg die ook in de README staat, op de pagina zelf.
  Houd deze tekst gelijk met de code: de getallen (200 waarden, k = 5, 98%, 21 kwantielen) komen uit packages/core en packages/shared.
-->
<details class="paneel uitleg-lang">
  <summary><h2>Hoe werkt het precies?</h2><span class="zacht klein">Uitleg over profileren, nepdata maken en controleren. Klik om te openen.</span></summary>

  <h3>1. Profileren: kijken wat er in je bestand zit</h3>
  <p>
    Je bestand wordt in je eigen browser ingelezen. Bij Excel worden alle tabbladen gelezen en is de eerste rij steeds de kolomkop.
    Bij CSV herkent hij zelf of de kolommen met een puntkomma of een komma gescheiden zijn, en Nederlandse getallen (1.234,50) en datums (31-12-2025).
    Daarna bekijkt hij elke kolom apart.
  </p>

  <h4>Is dit een persoonsgegeven?</h4>
  <p>Dat bepaalt hij op twee manieren:</p>
  <ul>
    <li>
      <strong>Aan de kolomkop.</strong> Een lijst van Nederlandse en Engelse woorden: <em>naam, voornaam, contactpersoon, e-mail, telefoon, mobiel, BSN,
      IBAN, rekeningnummer, adres, straat, postcode, woonplaats, geboortedatum, kenteken, KvK, bedrijf, klantnummer, studentnummer</em> enzovoort.
      Woorden als <em>opmerking</em> of <em>notitie</em> betekenen: vrije tekst, daar kan van alles in staan.
    </li>
    <li>
      <strong>Aan de waarden.</strong> Hij neemt tot 200 waarden uit de kolom en legt die langs herkenners. Die kijken naar de vorm en doen waar het kan een
      controle: een BSN moet de elfproef halen, een IBAN de mod-97-controle, een postcode is 1234 AB, een kenteken past in een van de 14 Nederlandse vormen.
      Is minstens de helft van de waarden helemaal zo'n gegeven, dan geldt de hele kolom als persoonsgegeven.
    </li>
  </ul>
  <p>
    Namen herkent hij alleen aan de kolomkop. Staat er <em>Kolom3</em> boven een kolom met namen, dan ziet hij dat niet. Per kolom zie je in het overzicht
    waarom hij tot zijn oordeel kwam.
  </p>

  <h4>Wat voor soort gegevens is het?</h4>
  <ul>
    <li><strong>Getal of datum:</strong> als alle gevulde cellen een getal of een datum zijn.</li>
    <li><strong>Ja/nee:</strong> als er maar twee waarden zijn, zoals ja/nee of true/false.</li>
    <li><strong>Unieke code:</strong> als minstens 98% van de waarden verschillend is en ze dezelfde vorm hebben, zoals KL-00123.</li>
    <li><strong>Categorie:</strong> als er hooguit 50 verschillende waarden zijn en hooguit half zoveel als er rijen zijn, zoals een status of segment.</li>
    <li><strong>Tekst:</strong> al het andere.</li>
  </ul>

  <h4>Wat hij per kolom meet</h4>
  <ul>
    <li><strong>Getallen:</strong> laagste en hoogste waarde, gemiddelde, spreiding, en de waarde op elke 5% van de verdeling (21 punten). Daarmee kan hij later nieuwe getallen trekken met dezelfde verdeling.</li>
    <li><strong>Datums:</strong> hetzelfde, plus hoe ze over de maanden en weekdagen verdeeld zijn.</li>
    <li><strong>Categorieën:</strong> hoe vaak elke waarde voorkomt. Komt een waarde minder dan 5 keer voor (de "kleinste groep", instelbaar), dan wordt hij samengevoegd tot "Overig", zodat een zeldzame waarde niet naar één persoon kan wijzen.</li>
    <li><strong>Tekst en persoonsgegevens:</strong> alleen de lengte en de vorm, nooit de inhoud. De vorm schrijft hij op als A voor een hoofdletter, a voor een kleine letter en 9 voor een cijfer: een kenteken wordt AA-999-A. Ook een vorm wordt alleen bewaard als hij minstens 5 keer voorkomt.</li>
    <li><strong>Hoeveel cellen leeg zijn</strong>, en of de kolom een formule bevat.</li>
  </ul>

  <h4>Samenhang</h4>
  <ul>
    <li><strong>Tussen getallen en datums:</strong> hoe sterk ze samen op- en neergaan (een correlatie op basis van de volgorde van de waarden).</li>
    <li><strong>Tussen categorieën:</strong> welke combinaties vaak samen voorkomen, als de samenhang de moeite waard is (Cramér's V vanaf 0,1). Combinaties die minder dan 5 keer voorkomen worden weggelaten.</li>
    <li><strong>Tussen tabbladen:</strong> een kolom waarvan minstens 98% van de waarden voorkomt in een unieke-codekolom van een ander tabblad, geldt als verwijzing (bijvoorbeeld Orders.KlantID naar Klanten.KlantID).</li>
  </ul>

  <h4>Wat er dus in het profiel staat</h4>
  <p>
    Alleen deze metingen. Geen enkele rij, geen waarde uit een kolom met persoonsgegevens, geen vrije tekst. Geboortedatums worden afgerond op de maand.
    Wat wel letterlijk meegaat: de namen van tabbladen en kolommen, en de waarden van categorieën die vaak genoeg voorkomen. Staat er een naam in een
    tabbladnaam, hernoem die dan voordat je het profiel deelt.
  </p>

  <h3>2. Nepdata maken</h3>
  <ul>
    <li><strong>Getallen en datums:</strong> voor elke rij worden nieuwe waarden getrokken uit de gemeten verdeling. Samenhangende kolommen worden samen getrokken (een zogeheten Gaussian copula), zodat bijvoorbeeld grote bedragen en hoge aantallen nog steeds samen voorkomen.</li>
    <li><strong>Categorieën:</strong> getrokken volgens de gemeten verhouding; als twee categorieën samenhangen, de tweede afhankelijk van de eerste.</li>
    <li><strong>Persoonsgegevens:</strong> verzonnen met <a href="https://fakerjs.dev">Faker</a> (Nederlands) en eigen generators, in dezelfde vorm: een BSN haalt de elfproef, een IBAN klopt, een e-mailadres past bij de naam en staat op example.com, .net of .org, zodat het nooit van een echt persoon is.</li>
    <li><strong>Unieke codes:</strong> nieuwe nummers met hetzelfde voorvoegsel en evenveel cijfers.</li>
    <li><strong>Verwijzingen:</strong> naar een bestaande nep-rij in het andere tabblad, met ongeveer hetzelfde aantal per rij als in het origineel.</li>
    <li><strong>Formules</strong> binnen een rij worden opnieuw uitgerekend. <strong>Lege cellen</strong> komen in dezelfde verhouding terug.</li>
  </ul>
  <p>
    Er wordt dus niets gehusseld: geen enkele rij of cel komt uit je bestand. Het startgetal (seed) bepaalt de toevalstrekkingen; hetzelfde getal geeft
    daarom altijd dezelfde nepdata.
  </p>

  <h3>3. Controleren</h3>
  <p>Heb je je echte bestand geopend, dan legt hij de nepdata ernaast:</p>
  <ul>
    <li><strong>Gelijke rijen:</strong> geen enkele nep-rij mag precies gelijk zijn aan een echte rij.</li>
    <li><strong>Afstand:</strong> hoe ver elke nep-rij van de dichtstbijzijnde echte rij ligt, vergeleken met hoe ver echte rijen onderling van elkaar liggen. Liggen nep-rijen veel dichterbij, dan is dat verdacht.</li>
    <li><strong>Zeldzame combinaties:</strong> nep-rijen met een combinatie van kenmerken die in je echte bestand minder dan 5 keer voorkomt.</li>
    <li><strong>Toevallige overlap:</strong> verzonnen namen of plaatsen die toevallig ook in je bestand staan (bij namen kan dat gewoon gebeuren; bij BSN of IBAN zou het een probleem zijn).</li>
    <li><strong>Verdeling per kolom:</strong> een getal tussen 0 en 1 voor hoe ver de verdeling van het origineel afwijkt. Onder 0,10 lijkt het goed.</li>
  </ul>
  <p>Het rapport bevat alleen aantallen en afstanden, geen echte waarden.</p>

  <h3>Wat (nog) niet kan</h3>
  <ul>
    <li>Samenhang tussen getallen en categorieën gaat verloren: als segment Goud in het echt hogere bedragen heeft, zie je dat in de nepdata niet terug.</li>
    <li>Lange tekst wordt Latijnse opvultekst.</li>
    <li>Formules die naar andere tabbladen verwijzen rekent Excel zelf uit bij openen.</li>
    <li>Van de opmaak gaan alleen getalnotatie en verborgen kolommen en tabbladen mee.</li>
  </ul>
  <p class="klein zacht">De volledige code staat op <a href="https://github.com/mariekevvliet/dummydatabouwer">GitHub</a>; daar kun je nagaan dat het echt zo werkt.</p>
</details>

<style>
  .uitleg-lang summary { cursor: pointer; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.8rem; list-style: none; }
  .uitleg-lang summary::-webkit-details-marker { display: none; }
  .uitleg-lang summary h2 { margin: 0; }
  .uitleg-lang summary h2::before { content: "▸ "; color: var(--teal); }
  .uitleg-lang[open] summary h2::before { content: "▾ "; }
  .uitleg-lang h3 { margin-top: 1.4rem; font-size: 1.15rem; }
  .uitleg-lang h4 { margin: 1rem 0 0.3rem; font-size: 1rem; }
  .uitleg-lang p, .uitleg-lang li { max-width: 52rem; }
  .uitleg-lang ul { padding-left: 1.2rem; }
  .uitleg-lang li { margin-bottom: 0.3rem; }
  .uitleg-lang a { color: var(--teal); }
</style>
