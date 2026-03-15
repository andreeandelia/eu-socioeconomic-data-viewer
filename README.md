# Data Viewer – Analiză indicatori socio-economici (UE)

Aplicație web realizată pentru vizualizarea și compararea indicatorilor socio-economici ai țărilor din Uniunea Europeană.

Proiectul combină date locale (`media/eurostat.json`) cu date actualizate din Eurostat API și le prezintă prin:

- grafic de tip **linie** (SVG),
- grafic de tip **bubble/scatter** (Canvas),
- tabel comparativ pe țări, cu evidențiere colorată față de media anuală.

## Demo funcționalități

### 1) Grafic linie (stânga sus)

- Selectezi **țara** și **indicatorul** (PIB/capita, speranța de viață, populație).
- Aplicația desenează evoluția în timp a indicatorului.
- La hover pe puncte apare tooltip cu detalii (țară, an, valoare).

### 2) Grafic bubble (stânga jos)

- Selectezi **anul**.
- Fiecare bulă reprezintă o țară:
  - axa X: PIB/capita,
  - axa Y: speranța de viață,
  - raza bulei: populația.
- Butoanele **Play/Stop** animă trecerea automată prin ani.

### 3) Tabel comparativ (dreapta)

- Selectezi **anul**.
- Tabelul afișează pentru fiecare țară: PIB/capita, speranța de viață, populație.
- Celulele sunt colorate relativ la media acelui an:
  - roșu: sub medie,
  - galben: aproape de medie,
  - verde: peste medie.

## Structura proiectului

```text
.
├── index.html
├── style.css
├── script.js
└── media/
    └── eurostat.json
```

## Tehnologii folosite

- **HTML5** – structură pagină și controale UI
- **CSS3** – layout și stilizare
- **JavaScript (Vanilla)** – logică, interactivitate, randare grafice
- **Eurostat REST API** – date statistice actualizate

## Sursa datelor

### Date locale

- `media/eurostat.json` – set inițial de date folosit la încărcare.

### Date externe (Eurostat API)

Aplicația interoghează dinamic următoarele dataset-uri:

- `sdg_08_10` – PIB/capita (unități comparabile)
- `demo_mlexpec` – speranța de viață
- `demo_pjan` – populația

Pentru API se folosesc, în general, ultimii 15 ani disponibili (`lastTimePeriod=15`) și codurile țărilor UE.

## Cum rulezi proiectul

> Important: proiectul trebuie rulat prin **server local** (nu direct cu `file://`), deoarece `fetch()` pentru JSON/API poate fi blocat de browser.

### Variantă rapidă cu VS Code (Live Server)

1. Instalează extensia **Live Server**.
2. Deschide folderul proiectului în VS Code.
3. Click dreapta pe `index.html` → **Open with Live Server**.

### Variantă terminal (Python)

Din folderul proiectului:

```bash
python -m http.server 8000
```

Apoi deschide în browser:

```text
http://localhost:8000
```
