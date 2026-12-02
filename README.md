# Dummydatabouwer

> **Verhuisd.** De Dummydatabouwer is nu onderdeel van [Privacy-lab](https://github.com/mariekevvliet/privacy-lab), samen met de Privacyfilter.
> De webapp staat op https://mariekevvliet.github.io/privacy-lab/#dummy. Deze repo wordt niet meer bijgewerkt.

Synthetische data met dezelfde vorm als je echte data, zonder één echt record. Alles draait op je eigen computer.

**Webapp:** https://mariekevvliet.github.io/privacy-lab/#dummy

## Waarom

Je wilt een tool bouwen op echte data, of met een AI-assistent uitzoeken hoe je een dataset aanpakt. Maar in die data
staan namen, e-mailadressen, BSN's. Die wil je niet uploaden, en eigenlijk ook niet op je scherm hebben terwijl je
aan het bouwen bent.

De dummydatabouwer kijkt naar je echte bestand en maakt een nieuwe dataset die erop lijkt: dezelfde tabbladen en
kolommen, vergelijkbare verdelingen, kloppende koppelingen tussen tabbladen. Alleen de mensen erin bestaan niet.
Daarop kun je bouwen en testen, ook samen met iemand die de echte data niet mag zien.

Het is bewust niet omkeerbaar. Er is geen sleutel die terugleidt naar de echte data.

## Hoe het werkt

1. **Profileren.** Per kolom kijkt hij wat voor gegevens het zijn (getal, datum, categorie, tekst, nummer, persoonsgegeven),
   hoe ze verdeeld zijn en hoeveel er leeg is. Ook kijkt hij welke kolommen samenhangen en welke kolom naar een ander
   tabblad verwijst. Dat komt in `profile.json`. Daar staan geen echte records in, dus dat bestand kun je delen.
2. **Genereren.** Uit het profiel maakt hij nieuwe rijen, zoveel als je wilt, ook meer dan het origineel. Hij husselt
   geen echte rijen door elkaar: elke waarde wordt opnieuw getrokken uit de gemeten verdeling, alsof je gooit met een
   dobbelsteen die op jouw data is afgesteld.
3. **Controleren.** Heb je de echte data erbij, dan vergelijkt hij de uitvoer met het origineel: geen enkele rij mag gelijk
   zijn aan een echte rij, rijen mogen niet verdacht dicht bij echte rijen liggen, en per kolom zie je hoe goed de
   verdeling lijkt. Dat staat in een rapport zonder echte waarden.

Je kunt ook een `profile.json` van iemand anders openen en daar data uit maken. Controleren kan dan niet; dat kan alleen
wie de echte data heeft.

## Wat blijft echt, wat wordt nieuw, wat wordt nep

| Blijft zoals in je bestand | Wordt nieuw, met dezelfde verdeling | Wordt nep |
|---|---|---|
| tabbladen, kolomnamen en volgorde | getallen en datums: elke waarde is nieuw, maar gemiddelde, spreiding en samenhang lijken op het origineel | namen, e-mail, telefoon, adres, BSN, IBAN, KvK, kenteken: verzonnen, in dezelfde vorm |
| categorieën (bijvoorbeeld *Brons, Zilver, Goud*) in dezelfde verhouding; zeldzame worden "Overig" | elke rij: er worden geen echte rijen door elkaar gehusseld | codes zoals `KL-00123`: nieuwe codes in dezelfde vorm |
| hoeveel cellen leeg zijn, formules, welke kolom naar welk tabblad verwijst | | lange tekst (opmerkingen, notities): opvultekst in het Latijn |

## Twee instellingen

**Aantal rijen.** Je kiest hoeveel rijen het eerste tabblad krijgt. Leeg laten betekent evenveel als je bestand. Andere
tabbladen groeien in dezelfde verhouding mee. Heeft je bestand 25 klanten en 60 orders en vraag je 500 klanten, dan
krijg je 1.200 orders: gemiddeld blijven het 2,4 orders per klant.

**Startgetal (seed).** De nepdata wordt met toeval gemaakt. Met hetzelfde startgetal krijg je altijd precies dezelfde
nepdata terug, ook later of op een andere computer. Een ander getal geeft andere namen en getallen, met dezelfde
verdelingen. Welk getal maakt niet uit; het is alleen handig als je een test wilt herhalen of iemand anders exact
dezelfde nepdata wilt laten maken.

## Hoe het profileren werkt

Dezelfde uitleg staat in de webapp onder "Hoe werkt het precies?". Per kolom laat de webapp ook zien waarom hij tot zijn
oordeel kwam.

**Is dit een persoonsgegeven?** Dat bepaalt hij op twee manieren:

- *Aan de kolomkop.* Een lijst van Nederlandse en Engelse woorden: naam, voornaam, contactpersoon, e-mail, telefoon, mobiel,
  BSN, IBAN, rekeningnummer, adres, straat, postcode, woonplaats, geboortedatum, kenteken, KvK, bedrijf, klantnummer,
  studentnummer enzovoort. Woorden als opmerking of notitie betekenen vrije tekst: daar kan van alles in staan.
- *Aan de waarden.* Hij neemt tot 200 waarden uit de kolom en legt die langs herkenners. Die kijken naar de vorm en doen
  waar het kan een controle: een BSN moet de elfproef halen, een IBAN de mod-97-controle, een postcode is 1234 AB, een
  kenteken past in een van de 14 Nederlandse vormen. Is minstens de helft van de waarden helemaal zo'n gegeven, dan geldt
  de hele kolom als persoonsgegeven.

Namen herkent hij alleen aan de kolomkop.

**Wat voor soort gegevens is het?** Getal of datum als alle gevulde cellen dat zijn. Ja/nee bij maar twee waarden.
Unieke code als minstens 98% van de waarden verschillend is en ze dezelfde vorm hebben (KL-00123). Categorie bij hooguit
50 verschillende waarden en hooguit half zoveel als er rijen zijn. Anders tekst.

**Wat hij meet.** Bij getallen en datums de waarde op elke 5% van de verdeling (21 punten), plus gemiddelde en spreiding;
bij datums ook de verdeling over maanden en weekdagen. Bij categorieën hoe vaak elke waarde voorkomt. Bij tekst en
persoonsgegevens alleen lengte en vorm (A = hoofdletter, a = kleine letter, 9 = cijfer). Verder hoeveel cellen leeg zijn,
welke getallen samen op- en neergaan, welke categorieën vaak samen voorkomen, en welke kolom naar een ander tabblad
verwijst (minstens 98% van de waarden komt voor in een unieke-codekolom daar).

## Wat er in het profiel komt, en wat niet

- Kolommen met persoonsgegevens (namen, e-mail, telefoon, BSN, IBAN, adres, postcode, KvK, kenteken, geboortedatum)
  worden herkend aan de kolomkop en aan de waarden. Daarvan komt alleen de vorm in het profiel, nooit een waarde.
  In de nieuwe data zijn ze nep, in hetzelfde formaat: geldige BSN's (elfproef), geldige IBANs, e-mailadressen die bij
  de naam passen. Die adressen staan op example.com, example.net of example.org, domeinen die voor voorbeelden zijn
  gereserveerd. Een nepadres is dus nooit van een echt persoon, en een testmail komt nergens aan.
- Vrije tekst (opmerkingen, notities): alleen de lengte.
- Categorieën die minder dan 5 keer voorkomen worden samengevoegd tot "Overig". Die grens (k) kun je zelf instellen.
- Geboortedatums worden afgerond op de maand.
- **Tabel- en kolomnamen gaan letterlijk mee.** Staat er een naam in een tabbladnaam ("Dossier Jansen"), hernoem die dan
  voordat je het profiel deelt. Dat kan in de webapp of met `--hernoem`.

## Gebruiken

### In de browser

Open de [webapp](https://mariekevvliet.github.io/dummydatabouwer/), sleep er een `.xlsx`, `.csv` of `.json` in, bekijk het
profiel en druk op Genereer. Je bestand wordt niet geüpload: de pagina mag geen verbinding naar buiten maken
(Content-Security-Policy `connect-src 'none'`). Je kunt dat zelf nagaan in de ontwikkelaarstools van je browser.

### Op je eigen computer

Je hebt [Node.js](https://nodejs.org) 22 of nieuwer nodig.

```sh
git clone https://github.com/mariekevvliet/dummydatabouwer.git
cd dummydatabouwer
corepack enable
pnpm install
```

Webapp lokaal starten:

```sh
pnpm web
```

Commandoregel (`dummy`, op Windows ook `dummy.cmd`):

```sh
# profiel en beschrijving voor een AI-assistent
pnpm dummy profile klanten.xlsx --schema beschrijving.md

# 10.000 synthetische klanten (andere tabbladen schalen mee), plus rapport en README
pnpm dummy synth klanten.xlsx --rijen 10000 --seed 1

# uit alleen een profiel, als Excel en CSV
pnpm dummy synth klanten.profile.json --formaat xlsx,csv
```

`dummy synth` maakt een map `<naam>.synthetisch` met de data, `profile.json`, `schema.md` (de beschrijving voor een AI-assistent), `rapport.html` en een README
met de seed en instellingen. Is het oordeel van de controle "probleem", dan stopt hij met exitcode 2.

Zet je echte bestanden liever niet in deze map. Doe je het toch: losse `.xlsx`- en `.csv`-bestanden in de hoofdmap en de
mappen `data/`, `echt/` en `private/` staan in `.gitignore`.

### Met een AI-assistent (ChatGPT, Claude, Copilot, ...)

Kopieer in de webapp de beschrijving voor een AI-assistent, of plak `schema.md` in je prompt. Daarin staan de tabellen, kolommen, typen en koppelingen, zonder records. Laat de
assistent de tool bouwen op de synthetische data. Werkt het, draai het dan zelf op de echte data.

## Wat (nog) niet kan

- Samenhang tussen getallen en categorieën gaat verloren. Als klanten in segment Goud in het echt hogere bedragen hebben,
  zie je dat in de synthetische data niet terug. Samenhang tussen getallen onderling en tussen categorieën onderling
  blijft wel.
- Vrije tekst wordt opvultekst (Latijn).
- Formules binnen een rij worden opnieuw uitgerekend. Formules die naar andere tabbladen verwijzen (VLOOKUP, SUMIF)
  komen wel in het Excel-bestand, maar Excel rekent ze pas uit bij openen.
- Van de opmaak gaan alleen de getalnotatie en verborgen kolommen en tabbladen mee, geen kleuren of lettertypen.
- Herkenning van persoonsgegevens werkt het best in het Nederlands. Een kolom met namen wordt herkend aan de kolomkop
  ("Naam", "Contactpersoon"); staat er "Kolom3" boven, dan ziet hij de namen niet.
- Oude `.xls`-bestanden: eerst in Excel opslaan als `.xlsx`.

Ben je iets tegengekomen dat niet klopt, of mis je iets? Maak een issue aan.

## Hoe het van binnen zit

- **Getallen en datums:** een Gaussian copula. De samenhang komt uit een correlatiematrix op normal scores; elke kolom
  gaat via 21 kwantielen terug naar zijn eigen verdeling.
- **Categorieën:** de gemeten frequenties, met afhankelijkheden uit kruistabellen (Cramér's V ≥ 0,1).
- **Nepgegevens:** [Faker](https://fakerjs.dev) (nl), plus eigen generators voor BSN, IBAN, postcode, KvK en kenteken.
- **Controle:** gelijke rijen, afstand tot de dichtstbijzijnde echte rij (Gower, vergeleken met echte rijen onderling),
  zeldzame combinaties van kenmerken, en per kolom de Kolmogorov-Smirnov-afstand of het verschil in frequenties.
- **Snelheid:** 10.000 rijen uit Excel inlezen, profileren en genereren duurt minder dan een seconde.

```
packages/
  shared/   herkenners van persoonsgegevens, lezen en schrijven van xlsx/csv/json, nepgenerators
  core/     profileren, genereren, controleren, rapport
  cli/      dummy profile / dummy synth
  web/      webapp (Svelte 5), offline via een service worker
fixtures/   een nep-werkboek om op te testen (Faker, vaste seed)
```

`shared` en `core` mogen geen netwerkcode bevatten; een lintregel dwingt dat af en elke test faalt als er tijdens de
test een netwerkverzoek gebeurt.

## Ontwikkelen

```sh
pnpm check      # lint, typecheck, tests en svelte-check
pnpm fixtures   # nep-werkboek opnieuw maken
```

## Licentie

[EUPL-1.2](LICENSE). Het meegeleverde lettertype Noto Sans valt onder de SIL Open Font License
([packages/web/public/fonts/OFL.txt](packages/web/public/fonts/OFL.txt)).

---

### In English

Dummydatabouwer ("dummy data builder") profiles a real Excel, CSV or JSON file and generates a synthetic dataset with the
same sheets, columns, distributions and cross-sheet keys, without any real records. Personal data (Dutch formats first)
is detected and replaced by realistic fake values. It then checks the output against the original: no identical rows,
distance to closest record, rare combinations, per-column distribution distance. Everything runs locally, in the browser
(offline, no network access allowed) or on the command line. The interface and documentation are in Dutch.
