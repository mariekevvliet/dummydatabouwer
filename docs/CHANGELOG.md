# Changelog

## 0.1.0 (2026-12-01)

Eerste openbare versie.

- Lezen van .xlsx (alle tabbladen, verborgen kolommen, formules), .csv (puntkomma of komma, Nederlandse getallen en datums) en .json.
- Profiel zonder echte records: kolomtypen, ontbrekende waarden, verdelingen, categorieën met k-samenvoeging, patronen, identifiers, formules, correlaties, kruistabellen en sleutels tussen tabbladen. Persoonsgegevens herkend aan kolomkop en waarden.
- Genereren: Gaussian copula voor getallen en datums, categorieën met onderlinge samenhang, nep-persoonsgegevens in dezelfde vorm, kloppende sleutels, formules opnieuw uitgerekend, vaste seed, zelf te kiezen grootte.
- Controle: gelijke rijen, afstand tot de dichtstbijzijnde echte rij, zeldzame combinaties, afstand per kolom. Rapport als HTML en JSON.
- Uitvoer: Excel, CSV, JSON, profile.json, schema voor een AI-assistent, README.
- Commandoregel `dummy profile` / `dummy synth`.
- Webapp (offline, geen netwerkverkeer toegestaan), ook om een losse profile.json om te zetten in data.
