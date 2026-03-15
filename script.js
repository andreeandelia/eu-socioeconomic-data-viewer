// aplicatia foloseste fetch (json local + eurostat api) si trebuie rulata printr-un server local (http://localhost)
// deschiderea prin file:// blocheaza fetch in chrome din motive de securitate (cors/origin null)

const eurostat_base_url = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'; // url de baza pentru eurostat api

// formam vectorii countries si years
let countries = []; // lista cu coduri de tari disponibile in aplicatie
let years = [];     // lista cu anii disponibili (se completeaza din date)

// variabile globale pentru animatie
let bubbleAnimationInterval = null; // referinta la setInterval pentru animatia bubble
let bubbleAnimationIndex = 0;       // indexul curent in lista de ani pentru animatie

// obiect mare cu toate datele
let allData = {
    // fiecare cheie este codul unei tari
    // fiecare tara este un obiect cu ani
    // fiecare an este un obiect cu cei 3 indicatori
}; // structura principala: allData[country][year] = { gdp, life, pop }

const eu_countries = ['BE', 'BG', 'CZ', 'DK', 'DE', 'EE', 'IE', 'EL', 'ES', 'FR', 'HR', 'IT', 'CY', 'LV', 'LT', 'LU', 'HU', 'MT', 'NL', 'AT', 'PL', 'PT', 'RO', 'SI', 'SK', 'FI', 'SE']; // lista cu tarile ue (coduri)
countries = [...eu_countries]; // initial, folosim doar tarile ue

// initializam allData ca sa aiba cheile tarilor
eu_countries.forEach(c => { // parcurg fiecare tara
    allData[c] = {};        // creez un obiect gol pentru anii acelei tari
})

function addDataPoint(country, year, indicator, value) { // adauga o valoare (indicator) pentru o tara si un an
    // daca year nu este in lista de ani, il adaugam
    year = parseInt(year); // convertesc anul la numar
    if (!years.includes(year)) {          // verific daca anul nu exista deja
        years.push(year);                // il adaug in lista
        years.sort((a, b) => a - b);     // sortez lista de ani crescator
    }

    // daca nu exista obiectul pentru country, il cream
    if (!allData[country]) {             // daca tara nu are inca intrare in allData
        allData[country] = {};           // creez obiectul pentru acea tara
        if (!countries.includes(country)) { // daca tara nu e in lista de tari
            countries.push(country);        // o adaug in lista
        }
    }

    if (!allData[country][year]) { // daca nu exista obiectul pentru anul respectiv
        allData[country][year] = { gdp: null, life: null, pop: null }; // initializez cei 3 indicatori
    }

    if (indicator != null) { // verific sa nu fie indicator null
        if (indicator === 'PIB')               // daca indicatorul e pib
            allData[country][year].gdp = value; // salvez in campul gdp
        else if (indicator === 'SV')            // daca e speranta de viata
            allData[country][year].life = value; // salvez in campul life
        else if (indicator === 'POP')           // daca e populatie
            allData[country][year].pop = value;  // salvez in campul pop
    }
}

// preluare date din fisierul json
async function loadLocalData() { // incarca datele din fisierul local eurostat.json
    const response = await fetch('media/eurostat.json'); // cer fisierul json din folderul media
    const data = await response.json();                  // convertesc raspunsul in obiect javascript

    data.forEach(row => { // parcurg fiecare rand din json
        addDataPoint(row.tara, row.an, row.indicator, row.valoare); // adaug punctul de date in structura allData
    });
    console.log(allData, years, countries); // afisez in consola pentru verificare
}

// functie generica pentru a cere un dataset Eurostat
async function fetchEurostatDataset(datasetName, queryParams) { // cere un dataset de la eurostat pe baza numelui si parametrilor
    // queryParams este un sir de genul: "sex=T&age=Y1&lastTimePeriod=15&geo=RO&geo=BG..."
    const url = `${eurostat_base_url}${datasetName}?${queryParams}`; // construiesc url final cu query string
    console.log('Fetching Eurostat:', url); // afisez url-ul pentru debug

    const response = await fetch(url); // fac request catre api
    if (!response.ok) { // verific daca request-ul a fost cu succes
        throw new Error(`Eurostat request failed: ${response.status} ${response.statusText}`); // arunc eroare cu status
    }
    const data = await response.json(); // parsez raspunsul ca json
    return data; // returnez dataset-ul complet
}

function buildGeoParams() { // construieste parametrii geo= pentru toate tarile ue
    return eu_countries.map(c => `geo=${c}`).join('&'); // ex: geo=RO&geo=BG&...
}

//functie care extrage (country,year,value) dintr-un dataset Eurostat
function parseEurostatTimeGeoDataset(dataset) { // transforma structura eurostat in lista de obiecte simple
    // dataset.id ne spune ordinea dimensiunilor, ex: ["time", "geo", ...]
    const dimOrder = dataset.id;      // retin ordinea dimensiunilor (time, geo, etc)
    const sizes = dataset.size;       // retin marimea fiecarei dimensiuni
    const dims = dataset.dimension;   // retin descrierile dimensiunilor

    // aflam pozitia dimensiunilor time si geo in ordinea id-urilor
    const timeIndex = dimOrder.indexOf('time'); // pozitia dimensiunii time
    const geoIndex = dimOrder.indexOf('geo');   // pozitia dimensiunii geo

    if (timeIndex === -1 || geoIndex === -1) { // daca lipseste una dintre dimensiuni
        console.error('Dataset fără dimensiunile necesare time/geo'); // afisez eroarea in consola
        return []; // intorc lista goala
    }

    // map de la eticheta (an / cod tara) la index numeric
    const timeCategories = dims.time.category.index; // map: an -> index (ex "2004":0)
    const geoCategories = dims.geo.category.index;   // map: tara -> index (ex "RO":0)

    const timeLabels = Object.keys(timeCategories); // lista de ani ca string
    const geoLabels = Object.keys(geoCategories);   // lista de tari (coduri)

    const results = []; // aici adun rezultatele finale

    // size produs pentru a calcula index linie
    const strides = []; // vector de pasi pentru index liniar
    let stride = 1;     // pasul de pornire
    for (let i = dimOrder.length - 1; i >= 0; i--) { // calculez stride-urile de la ultima dimensiune
        strides[i] = stride;                          // salvez stride pentru dimensiunea i
        stride *= sizes[i];                           // inmultesc cu marimea dimensiunii curente
    }

    // parcurgem toate combinatiile (time, geo)
    for (const yearLabel of timeLabels) { // parcurg fiecare an
        const tIdx = timeCategories[yearLabel]; // indexul numeric al anului
        const year = parseInt(yearLabel);       // anul ca numar

        for (const countryCode of geoLabels) { // parcurg fiecare tara
            const gIdx = geoCategories[countryCode]; // indexul numeric al tarii

            // construim vectorul de indici pentru fiecare dimensiune
            const indices = new Array(dimOrder.length).fill(0); // initializez cu 0 pentru toate dimensiunile
            indices[timeIndex] = tIdx; // setez indexul pentru time
            indices[geoIndex] = gIdx;  // setez indexul pentru geo

            // index liniar
            let linearIndex = 0; // indexul in vectorul dataset.value
            for (let i = 0; i < indices.length; i++) { // compun indexul liniar
                linearIndex += indices[i] * strides[i]; // formula de conversie multi-dim -> 1d
            }

            const value = dataset.value[linearIndex]; // extrag valoarea
            if (value == null) continue;              // daca nu exista valoare, sar peste

            results.push({ // salvez un obiect simplu
                country: countryCode, // codul tarii
                year: year,           // anul
                value: value          // valoarea indicatorului
            });
        }
    }

    return results; // intorc lista finala
}

// functie care incarca toate cele 3 seturi din API si le pune in allData
async function loadApiData() { // incarca gdp, life si pop din eurostat api
    const geoParams = buildGeoParams(); // parametrii cu tarile
    const timeParam = 'lastTimePeriod=15'; // ultimii 15 ani disponibili

    // pib pe cap de locuitor
    const gdpParams = `na_item=B1GQ&unit=CLV20_EUR_HAB&${timeParam}&${geoParams}`; // parametrii pentru gdp/capita
    const gdpDataset = await fetchEurostatDataset('sdg_08_10', gdpParams);        // cer dataset-ul
    const gdpData = parseEurostatTimeGeoDataset(gdpDataset);                      // il transform in lista simpla
    gdpData.forEach(item => {                                                     // parcurg fiecare punct
        addDataPoint(item.country, item.year, 'PIB', item.value);                 // salvez in allData
    });

    // speranta de viata (Y1, sex=T)
    const lifeParams = `sex=T&age=Y1&${timeParam}&${geoParams}`;           // parametrii pentru life expectancy
    const lifeDataset = await fetchEurostatDataset('demo_mlexpec', lifeParams); // cer dataset-ul
    const lifeData = parseEurostatTimeGeoDataset(lifeDataset);                  // parsez
    lifeData.forEach(item => {                                                  // adaug in allData
        addDataPoint(item.country, item.year, 'SV', item.value);
    });

    // populatie (TOTAL, sex=T)
    const popParams = `sex=T&age=TOTAL&${timeParam}&${geoParams}`;         // parametrii pentru populatie totala
    const popDataset = await fetchEurostatDataset('demo_pjan', popParams); // cer dataset-ul
    const popData = parseEurostatTimeGeoDataset(popDataset);               // parsez
    popData.forEach(item => {                                              // adaug in allData
        addDataPoint(item.country, item.year, 'POP', item.value);
    });

    console.log('API data loaded'); // mesaj de confirmare in consola
}

// seria pentru graficul de linie (tara, indicator)
function getSeriesForCountryIndicator(country, indicator) { // construieste lista (year,value) pentru tara + indicator
    const countryData = allData[country]; // iau obiectul cu anii tarii
    if (!countryData) {                   // daca nu exista
        return [];                        // intorc serie goala
    }

    // ani disponibili pentru country
    const countryYears = Object.keys(countryData).map(y => parseInt(y)).sort((a, b) => a - b); // iau si sortez anii

    // construim seria
    const series = countryYears.map(year => { // transform anii in puncte
        const point = countryData[year]       // obiectul de indicatori pentru anul curent
        return {
            year: year,                       // anul
            value: point ? point[indicator] : null // valoarea indicatorului sau null
        };
    }).filter(p => p.value != null);          // elimin punctele fara valoare

    return series; // intorc seria
}

function getYearData(year) { // ia toate tarile pentru un an si returneaza valorile gdp/life/pop
    return countries
        .filter(c => allData[c] && allData[c][year]) // pastrez doar tarile care au date in acel an
        .map(c => ({                                 // construiesc obiectul pentru fiecare tara
            country: c,
            gdp: allData[c][year].gdp,
            life: allData[c][year].life,
            pop: allData[c][year].pop
        }));
}

function getYearRowData(year) { // wrapper pentru datele tabelului
    return getYearData(year); // returnez direct datele
}

function computeMeans(rows) { // calculeaza mediile pentru cei 3 indicatori pe randurile din tabel
    const n = rows.length; // numarul de tari/randuri
    let sumG = 0, sumL = 0, sumP = 0; // sume pentru gdp, life si pop

    rows.forEach(r => { // adun valorile
        sumG += r.gdp;
        sumL += r.life;
        sumP += r.pop;
    });

    return { // intorc mediile
        gdp: sumG / n,
        life: sumL / n,
        pop: sumP / n
    };
}

function lerp(a, b, t) { // interpolare liniara intre a si b
    return a + (b - a) * t; // formula standard lerp
}

// delta < 0 => rosu -> galben
// delta > 0 => galben -> verde
function getCellColor(delta, minDelta, maxDelta) { // calculeaza o culoare in functie de diferenta fata de medie
    if ((maxDelta === 0 && minDelta === 0) || delta === 0) { // caz special: totul egal sau exact media
        return 'rgb(255,255,0)'; // galben – exact media
    }

    if (delta > 0) { // daca valoarea e peste medie
        // mai bun decat media -> galben -> verde
        const t = maxDelta === 0 ? 1 : delta / maxDelta; // normalizez diferenta in [0..1]
        const r = lerp(255, 0, t);    // 255 -> 0 (scade rosu)
        const g = lerp(255, 180, t);  // 255 -> 180 (verde mai inchis)
        const b = lerp(0, 0, t);      // 0 constant
        return `rgb(${r},${g},${b})`; // intorc culoarea ca string
    } else { // daca valoarea e sub medie
        // sub media -> rosu -> galben
        const t = minDelta === 0 ? 1 : delta / minDelta; // minDelta < 0, deci raportul ramane pozitiv
        const r = 255;               // rosu ramane maxim
        const g = lerp(0, 255, t);   // verde creste spre galben
        const b = 0;                 // albastru ramane 0
        return `rgb(${r},${g},${b})`; // intorc culoarea
    }
}

async function init() { // porneste aplicatia: incarca datele si initializeaza interfata
    await loadLocalData(); // datele din fisierul local

    // datele noi din API (ultimii 15 ani)
    try {
        await loadApiData(); // incerc sa iau si datele din api
    } catch (e) {
        console.error('Eroare la incarcarea datelor din Eurostat API:', e); // afisez eroarea in consola
    }

    // de aici in jos, allData contine combinatia local + API
    populateCountrySelect();   // umplu select-ul de tari
    setupChartInteraction();   // leg evenimentele pentru graficul de linie
    drawCurrentSelection();    // desenez graficul pentru selectia curenta

    // bubble chart
    populateBubbleYearSelect();     // umplu select-ul de ani pentru bubble
    setupBubbleChartInteraction();  // leg evenimentele pentru bubble + butoane
    if (years.length > 0) {         // daca exista ani incarcati
        const sortedYears = [...years].sort((a, b) => a - b); // sortez anii
        const firstYear = sortedYears[0];                     // iau primul an

        const yearBubbleSelect = document.getElementById('yearBubbleSelect'); // select-ul bubble
        yearBubbleSelect.value = firstYear;                                   // setez anul initial
        drawBubbleChart(firstYear);                                           // desenez bubble chart

        // tabel
        populateTableYearSelect(); // umplu select-ul de ani pentru tabel
        const yearTableSelect = document.getElementById('yearTableSelect'); // select-ul tabel
        yearTableSelect.value = firstYear;                                  // setez anul initial
        setupTableInteraction();                                            // leg evenimentul de schimbare an
        renderTable(firstYear);                                             // render tabel pentru anul initial
    }
}

window.addEventListener('load', () => { // pornesc init dupa ce pagina s-a incarcat complet
    init().catch(err => console.log(err)); // prind eventuale erori
});

const countryNames = { // mapare cod tara -> nume pentru afisare
    BE: "Belgia",
    BG: "Bulgaria",
    CZ: "Cehia",
    DK: "Danemarca",
    DE: "Germania",
    EE: "Estonia",
    IE: "Irlanda",
    EL: "Grecia",
    ES: "Spania",
    FR: "Franta",
    HR: "Croatia",
    IT: "Italia",
    CY: "Cipru",
    LV: "Letonia",
    LT: "Lituania",
    LU: "Luxemburg",
    HU: "Ungaria",
    MT: "Malta",
    NL: "Olanda",
    AT: "Austria",
    PL: "Polonia",
    PT: "Portugalia",
    RO: "Romania",
    SI: "Slovenia",
    SK: "Slovacia",
    FI: "Finlanda",
    SE: "Suedia"
};

function populateCountrySelect() { // completeaza select-ul de tari din html
    const countrySelect = document.getElementById('countrySelect'); // iau elementul select
    countrySelect.innerHTML = ''; // sterg optiunile vechi

    countries.forEach(c => { // parcurg tarile
        const opt = document.createElement('option'); // creez option
        opt.value = c;                                // setez value cu codul tarii
        opt.textContent = countryNames[c];            // setez textul cu numele tarii
        countrySelect.append(opt);                    // adaug option in select
    });
}

function setupChartInteraction() { // leaga evenimentele pentru selectia de tara/indicator
    const countrySelect = document.getElementById('countrySelect');     // select tara
    const indicatorSelect = document.getElementById('indicatorSelect'); // select indicator

    countrySelect.addEventListener('change', drawCurrentSelection);   // la schimbare tara, redesenez
    indicatorSelect.addEventListener('change', drawCurrentSelection); // la schimbare indicator, redesenez
}

function drawCurrentSelection() { // citeste selectiile curente si deseneaza graficul de linie
    const countrySelect = document.getElementById('countrySelect');     // element select tara
    const indicatorSelect = document.getElementById('indicatorSelect'); // element select indicator

    const country = countrySelect.value;       // tara selectata
    const indicator = indicatorSelect.value;   // indicator selectat (gdp/life/pop)

    drawLineChart(country, indicator); // desenez graficul pentru tara si indicator
}

const indicatorLabels = { // etichete pentru fiecare indicator
    gdp: 'PIB pe cap de locuitor',
    life: 'Speranta de viata',
    pop: 'Populatie'
}

function formatNumberForIndicator(value, indicatorKey) { // formateaza numerele diferit in functie de indicator
    if (value == null) return '-'; // daca lipseste, afisez minus
    if (indicatorKey === 'life') {
        return Number(value).toFixed(1); // life – o zecimala
    }
    return Number(value).toFixed(0);     // pib / pop – fara zecimale
}

function showTooltipForCircle(e) { // afiseaza tooltip-ul pentru punctele din line chart
    const tooltip = document.getElementById('tooltip'); // iau elementul tooltip
    const circle = e.target;                            // cercul peste care am hover

    const year = circle.dataset.year;             // anul salvat in dataset
    const country = circle.dataset.country;       // tara salvat in dataset
    const indicatorKey = circle.dataset.indicator;// indicatorul salvat in dataset
    const value = circle.dataset.value;           // valoarea salvata in dataset

    const countryLabel = countryNames[country] || country;           // numele tarii pentru afisare
    const indicatorLabel = indicatorLabels[indicatorKey] || indicatorKey; // numele indicatorului
    const formattedValue = formatNumberForIndicator(value, indicatorKey); // valoare formatata

    tooltip.innerHTML = `
        <strong>${countryLabel}</strong><br>
        An: ${year}<br>
        ${indicatorLabel}: ${formattedValue}
    `; // construiesc continutul tooltip-ului

    tooltip.style.left = (e.clientX + 10) + 'px'; // pozitionez tooltip-ul langa cursor
    tooltip.style.top = (e.clientY + 10) + 'px';  // pozitionez tooltip-ul langa cursor
    tooltip.style.display = 'block';              // il fac vizibil
}

function moveTooltip(e) { // muta tooltip-ul odata cu mouse-ul
    const tooltip = document.getElementById('tooltip'); // iau tooltip-ul
    tooltip.style.left = (e.clientX + 10) + 'px';       // actualizez pozitia x
    tooltip.style.top = (e.clientY + 10) + 'px';        // actualizez pozitia y
}

function hideTooltip() { // ascunde tooltip-ul
    const tooltip = document.getElementById('tooltip'); // iau tooltip-ul
    tooltip.style.display = 'none';                     // il ascund
}

function drawLineChart(country, indicatorKey) { // deseneaza graficul de linie in svg
    const svg = document.getElementById('lineChart'); // iau svg-ul

    // curatam tot ce era inainte
    while (svg.firstChild) {      // cat timp exista copii
        svg.removeChild(svg.firstChild); // ii sterg
    }

    const series = getSeriesForCountryIndicator(country, indicatorKey); // seria de puncte pentru grafic
    if (!series.length) { // daca nu am date
        return;           // ies
    }

    const width = svg.clientWidth || svg.getAttribute('width');   // latimea svg-ului
    const height = svg.clientHeight || svg.getAttribute('height'); // inaltimea svg-ului
    const w = Number(width);   // convertesc la numar
    const h = Number(height);  // convertesc la numar

    const padding = 50; // margine interioara pentru axe si etichete

    const yearsList = series.map(p => p.year);   // lista de ani
    const values = series.map(p => p.value);     // lista de valori

    const minYear = Math.min(...yearsList); // anul minim
    const maxYear = Math.max(...yearsList); // anul maxim

    const minVal = Math.min(...values);     // valoarea minima
    const maxVal = Math.max(...values);     // valoarea maxima

    function xScale(year) { // transforma un an in coordonata x
        if (maxYear === minYear) return w / 2; // caz special: un singur an
        return padding + (year - minYear) * (w - 2 * padding) / (maxYear - minYear); // mapare liniara
    }

    function yScale(value) { // transforma o valoare in coordonata y
        if (maxVal === minVal) return h / 2; // caz special: toate valorile egale
        // inversam axa y, ca in svg y creste in jos
        return h - padding - (value - minVal) * (h - 2 * padding) / (maxVal - minVal); // mapare liniara inversa
    }

    const axisColor = '#333';     // culoarea axelor
    const fontSizeSmall = 10;     // marime font pentru tick-uri

    // === AXE ===

    // axa x: linie de jos
    const xAxis = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // creez linia axei x
    xAxis.setAttribute('x1', padding);      // punct start x
    xAxis.setAttribute('y1', h - padding);  // punct start y
    xAxis.setAttribute('x2', w - padding);  // punct final x
    xAxis.setAttribute('y2', h - padding);  // punct final y
    xAxis.setAttribute('stroke', axisColor); // culoare
    xAxis.setAttribute('stroke-width', '1.5'); // grosime
    svg.appendChild(xAxis); // adaug in svg

    // axa y: linie stanga
    const yAxis = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // creez linia axei y
    yAxis.setAttribute('x1', padding);
    yAxis.setAttribute('y1', padding);
    yAxis.setAttribute('x2', padding);
    yAxis.setAttribute('y2', h - padding);
    yAxis.setAttribute('stroke', axisColor);
    yAxis.setAttribute('stroke-width', '1.5');
    svg.appendChild(yAxis);

    // === TICK-URI SI LABEL-URI AXA X (ANI) ===
    yearsList.forEach(year => { // pentru fiecare an din serie
        const x = xScale(year);     // coordonata x
        const y = h - padding;      // coordonata y (jos)

        // tick mic
        const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // creez tick-ul
        tick.setAttribute('x1', x);
        tick.setAttribute('y1', y);
        tick.setAttribute('x2', x);
        tick.setAttribute('y2', y + 5);
        tick.setAttribute('stroke', axisColor);
        svg.appendChild(tick);

        // eticheta anului
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text'); // creez textul
        label.setAttribute('x', x);
        label.setAttribute('y', y + 18);
        label.setAttribute('font-size', fontSizeSmall);
        label.setAttribute('text-anchor', 'middle');
        label.textContent = year; // pun anul ca text
        svg.appendChild(label);
    });

    // === TICK-URI SI LABEL-URI AXA Y (VALORI) ===
    const steps = 5; // cate linii orizontale
    for (let i = 0; i <= steps; i++) { // generez tick-uri si grid
        const t = i / steps;                        // t in [0..1]
        const val = minVal + t * (maxVal - minVal); // valoarea intermediara
        const y = yScale(val);                      // coordonata y

        // tick
        const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // tick pe y
        tick.setAttribute('x1', padding - 5);
        tick.setAttribute('y1', y);
        tick.setAttribute('x2', padding);
        tick.setAttribute('y2', y);
        tick.setAttribute('stroke', axisColor);
        svg.appendChild(tick);

        // linie orizontala (grid)
        const grid = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // grid line
        grid.setAttribute('x1', padding);
        grid.setAttribute('y1', y);
        grid.setAttribute('x2', w - padding);
        grid.setAttribute('y2', y);
        grid.setAttribute('stroke', '#ddd');
        grid.setAttribute('stroke-width', '0.5');
        svg.appendChild(grid);

        // eticheta valorii
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text'); // text pe y
        label.setAttribute('x', padding - 8);
        label.setAttribute('y', y + 3);
        label.setAttribute('font-size', fontSizeSmall);
        label.setAttribute('text-anchor', 'end');
        label.textContent = val.toFixed(0); // afisez fara zecimale
        svg.appendChild(label);
    }

    // === LABEL-URI AXE ===

    // label axa x
    const xLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text'); // label x
    xLabel.setAttribute('x', w / 2);
    xLabel.setAttribute('y', h - 10);
    xLabel.setAttribute('font-size', 12);
    xLabel.setAttribute('text-anchor', 'middle');
    xLabel.textContent = 'Ani'; // textul axei
    svg.appendChild(xLabel);

    // label axa y (rotit)
    const yLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text'); // label y
    yLabel.setAttribute('x', 15);
    yLabel.setAttribute('y', h / 2);
    yLabel.setAttribute('font-size', 12);
    yLabel.setAttribute('text-anchor', 'middle');
    yLabel.setAttribute('transform', `rotate(-90 15 ${h / 2})`); // rotesc textul
    yLabel.textContent = indicatorLabels[indicatorKey] || indicatorKey; // pun numele indicatorului
    svg.appendChild(yLabel);

    // === LINIA PRINCIPALA ===

    const pointsAttr = series
        .map(p => `${xScale(p.year)},${yScale(p.value)}`) // convertesc fiecare punct in "x,y"
        .join(' ');                                       // concatenez in string pentru polyline

    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); // creez linia
    polyline.setAttribute('points', pointsAttr);   // setez punctele
    polyline.setAttribute('fill', 'none');         // fara umplere
    polyline.setAttribute('stroke', 'black');      // culoare linie
    polyline.setAttribute('stroke-width', '2');    // grosime
    svg.appendChild(polyline);

    // === PUNCTE (cercuri) – pentru tooltip ===

    series.forEach(p => { // adaug un cerc pentru fiecare punct
        const cx = xScale(p.year);  // coordonata x
        const cy = yScale(p.value); // coordonata y

        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); // creez cercul
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', 4);         // raza cercului
        circle.setAttribute('fill', 'blue'); // culoarea punctului

        circle.dataset.year = p.year;             // salvez anul pentru tooltip
        circle.dataset.value = p.value;           // salvez valoarea pentru tooltip
        circle.dataset.country = country;         // salvez tara pentru tooltip
        circle.dataset.indicator = indicatorKey;  // salvez indicatorul pentru tooltip

        // aici legam showTooltip / hideTooltip
        circle.addEventListener('mouseenter', showTooltipForCircle); // afisez tooltip la intrare
        circle.addEventListener('mouseleave', hideTooltip);         // ascund tooltip la iesire
        circle.addEventListener('mousemove', moveTooltip);          // mut tooltip cu mouse-ul

        svg.appendChild(circle); // adaug cercul in svg
    });
}

// populam select-ul de ani pentru bubble chart
function populateBubbleYearSelect() { // completeaza lista de ani pentru bubble chart
    const yearSelect = document.getElementById('yearBubbleSelect'); // iau select-ul
    yearSelect.innerHTML = ''; // golesc optiunile

    // sortam anii
    const sortedYears = [...years].sort((a, b) => a - b); // sortez crescator

    sortedYears.forEach(y => { // adaug fiecare an ca option
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        yearSelect.appendChild(opt);
    });
}

function setupBubbleChartInteraction() { // seteaza evenimentele pentru bubble chart
    const yearSelect = document.getElementById('yearBubbleSelect'); // select an
    const playBtn = document.getElementById('playBubble');          // buton play
    const stopBtn = document.getElementById('stopBubble');          // buton stop

    // cand se schimba anul manual, oprim animatia
    yearSelect.addEventListener('change', () => {
        stopBubbleAnimation();   // opresc animatia daca era pornita
        drawCurrentBubbleChart(); // redesenez pentru anul ales
    });

    playBtn.addEventListener('click', startBubbleAnimation); // pornesc animatia
    stopBtn.addEventListener('click', stopBubbleAnimation);  // opresc animatia
}

function drawCurrentBubbleChart() { // deseneaza bubble chart pentru anul selectat
    const yearSelect = document.getElementById('yearBubbleSelect'); // iau select-ul
    const year = parseInt(yearSelect.value); // transform la numar
    drawBubbleChart(year); // desenez bubble chart
}

function drawBubbleChart(year) { // deseneaza bubble chart in canvas pentru anul dat
    const canvas = document.getElementById('bubbleCanvas'); // iau canvas-ul
    const ctx = canvas.getContext('2d');                    // iau contextul 2d

    // curatam canvas-ul
    ctx.clearRect(0, 0, canvas.width, canvas.height); // sterg desenul anterior

    const data = getYearData(year).filter(d =>
        d.gdp != null && d.life != null && d.pop != null
    ); // pastrez doar tarile cu toate cele 3 valori

    if (!data.length) { // daca nu am date complete
        ctx.fillText('Nu exista date pentru acest an.', 20, 20); // mesaj de avertizare
        return; // ies
    }

    const padding = 50;      // margine pentru axe
    const w = canvas.width;  // latime canvas
    const h = canvas.height; // inaltime canvas

    const gdpValues = data.map(d => d.gdp);  // vector de gdp
    const lifeValues = data.map(d => d.life);// vector de life
    const popValues = data.map(d => d.pop);  // vector de pop

    const minG = Math.min(...gdpValues); // gdp minim
    const maxG = Math.max(...gdpValues); // gdp maxim

    const minL = Math.min(...lifeValues); // life minim
    const maxL = Math.max(...lifeValues); // life maxim

    const minP = Math.min(...popValues); // pop minim
    const maxP = Math.max(...popValues); // pop maxim

    function xScale(gdp) { // mapare gdp -> x
        if (maxG === minG) return w / 2; // caz special
        return padding + (gdp - minG) * (w - 2 * padding) / (maxG - minG); // mapare liniara
    }

    function yScale(life) { // mapare life -> y
        if (maxL === minL) return h / 2; // caz special
        // y invers, la fel ca in svg
        return h - padding - (life - minL) * (h - 2 * padding) / (maxL - minL); // mapare inversa
    }

    function rScale(pop) { // mapare populatie -> raza bulei
        if (maxP === minP) return 10; // caz special
        const rMin = 5;   // raza minima
        const rMax = 35;  // raza maxima
        return rMin + (pop - minP) * (rMax - rMin) / (maxP - minP); // mapare liniara a razei
    }

    // === AXELE ===
    ctx.strokeStyle = '#333'; // culoare axe
    ctx.lineWidth = 1.5;      // grosime axe

    // axa x
    ctx.beginPath();
    ctx.moveTo(padding, h - padding);
    ctx.lineTo(w - padding, h - padding);
    ctx.stroke();

    // axa y
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, h - padding);
    ctx.stroke();

    ctx.font = '10px sans-serif';    // font pentru tick-uri
    ctx.fillStyle = '#000000ff';     // culoare text tick-uri

    // tick-uri pe axa x (pib)
    const stepsX = 5;
    for (let i = 0; i <= stepsX; i++) {
        const t = i / stepsX;                       // procent pe axa
        const val = minG + t * (maxG - minG);       // valoare intermediara
        const x = xScale(val);                      // coordonata x

        ctx.beginPath();
        ctx.moveTo(x, h - padding);
        ctx.lineTo(x, h - padding + 5);
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(val.toFixed(0), x, h - padding + 7); // afisez valoarea gdp
    }

    // tick-uri pe axa y (life)
    const stepsY = 5;
    for (let i = 0; i <= stepsY; i++) {
        const t = i / stepsY;                       // procent pe axa
        const val = minL + t * (maxL - minL);       // valoare intermediara
        const y = yScale(val);                      // coordonata y

        ctx.beginPath();
        ctx.moveTo(padding - 5, y);
        ctx.lineTo(padding, y);
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(val.toFixed(1), padding - 7, y); // afisez life cu 1 zecimala
    }

    // label axa x
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('PIB pe cap de locuitor', w / 2, h - padding + 30); // titlu axa x

    // label axa y (rotit)
    ctx.save();
    ctx.translate(15, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Speranta de viata', 0, 0); // titlu axa y
    ctx.restore();

    // === BULELE ===

    ctx.fillStyle = 'rgba(0, 150, 255, 0.7)'; // culoare de umplere pentru bule
    ctx.strokeStyle = '#003366';              // contur mai inchis pentru bule

    data.forEach(d => { // desenez cate o bula pentru fiecare tara
        const x = xScale(d.gdp);   // pozitie x
        const y = yScale(d.life);  // pozitie y
        const r = rScale(d.pop);   // raza

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2); // desenez cercul
        ctx.globalAlpha = 1;              // opacitate completa (ca sa nu se mosteneasca)
        ctx.fill();                       // umplu bula
        ctx.stroke();                     // trasez conturul

        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000';           // text negru pentru codul tarii
        ctx.fillText(d.country, x, y);    // scriu codul tarii in centru

        ctx.fillStyle = 'rgba(0, 150, 255, 0.7)'; // revin la culoarea bulei
    });
}

function startBubbleAnimation() { // porneste animatia bubble (trece automat prin ani)
    const yearSelect = document.getElementById('yearBubbleSelect'); // select-ul anilor
    if (!years.length) return; // daca nu am ani, ies

    // sortam anii si ii folosim ca timeline
    const sortedYears = [...years].sort((a, b) => a - b); // lista de ani sortata

    // daca deja ruleaza, oprim si repornim de la anul selectat
    if (bubbleAnimationInterval) { // daca exista interval
        clearInterval(bubbleAnimationInterval); // il opresc
    }

    const currentYear = parseInt(yearSelect.value); // anul selectat acum
    let startIndex = sortedYears.indexOf(currentYear); // indexul de start
    if (startIndex === -1) startIndex = 0; // daca nu-l gasesc, pornesc de la 0

    bubbleAnimationIndex = startIndex; // setez indexul global

    bubbleAnimationInterval = setInterval(() => { // pornesc intervalul de animatie
        const year = sortedYears[bubbleAnimationIndex]; // anul curent in animatie

        // actualizam selectul si redesenam bubble chart-ul
        yearSelect.value = year;   // schimb select-ul vizual
        drawBubbleChart(year);     // redesenez

        // trecem la urmatorul an (cu wrap-around)
        bubbleAnimationIndex++; // cresc indexul
        if (bubbleAnimationIndex >= sortedYears.length) { // daca am ajuns la final
            bubbleAnimationIndex = 0; // revin la inceput
        }
    }, 800); // 800ms per cadru – viteza animatiei
}

function stopBubbleAnimation() { // opreste animatia bubble
    if (bubbleAnimationInterval) {         // daca ruleaza
        clearInterval(bubbleAnimationInterval); // opresc intervalul
        bubbleAnimationInterval = null;    // resetez referinta
    }
}

function populateTableYearSelect() { // completeaza select-ul de ani pentru tabel
    const yearSelect = document.getElementById('yearTableSelect'); // iau select-ul
    yearSelect.innerHTML = ''; // golesc optiunile

    const sortedYears = [...years].sort((a, b) => a - b); // sortez anii

    sortedYears.forEach(y => { // adaug fiecare an ca option
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        yearSelect.appendChild(opt);
    });
}

function setupTableInteraction() { // seteaza evenimentul de schimbare an pentru tabel
    const yearSelect = document.getElementById('yearTableSelect'); // iau select-ul
    yearSelect.addEventListener('change', () => { // la schimbarea anului
        const year = parseInt(yearSelect.value); // iau anul ca numar
        renderTable(year); // redesenez tabelul
    });
}

function renderTable(year) { // genereaza randurile tabelului pentru anul selectat
    const tbody = document.querySelector('#dataTable tbody'); // iau tbody-ul tabelului
    tbody.innerHTML = ''; // sterg randurile vechi

    const rows = getYearRowData(year)
        .filter(r => r.gdp != null || r.life != null || r.pop != null); // pastrez tarile care au macar un indicator disponibil in anul selectat

    if (!rows.length) { // daca nu exista date pentru anul ales
        const tr = document.createElement('tr'); // creez un rand
        const td = document.createElement('td'); // creez o celula
        td.colSpan = 4; // ocup toate cele 4 coloane
        td.textContent = 'Nu exista date pentru acest an.'; // mesaj
        tr.appendChild(td);
        tbody.appendChild(tr);
        return; // ies
    }

    const means = computeMeans(rows); // calculez mediile pe indicatori

    // liste de diferente fata de medie
    const deltasG = rows.map(r => r.gdp - means.gdp);  // diferente gdp
    const deltasL = rows.map(r => r.life - means.life); // diferente life
    const deltasP = rows.map(r => r.pop - means.pop);  // diferente pop

    const minDG = Math.min(...deltasG), maxDG = Math.max(...deltasG); // extreme pentru gdp
    const minDL = Math.min(...deltasL), maxDL = Math.max(...deltasL); // extreme pentru life
    const minDP = Math.min(...deltasP), maxDP = Math.max(...deltasP); // extreme pentru pop

    rows.forEach((r, i) => { // construiesc fiecare rand in tabel
        const tr = document.createElement('tr'); // creez randul

        // tara
        const tdCountry = document.createElement('td'); // celula tara
        tdCountry.textContent = countryNames[r.country] || r.country; // numele tarii
        tr.appendChild(tdCountry);

        // pib
        const tdG = document.createElement('td'); // celula gdp
        if (r.gdp != null) {
            tdG.textContent = r.gdp.toFixed(0); // afisez fara zecimale
            const dG = deltasG[i]; // diferenta fata de medie
            if (dG != null && minDG != null && maxDG != null) {
                tdG.style.backgroundColor = getCellColor(dG, minDG, maxDG); // colorez doar daca am diferenta valida
            }
        } else {
            tdG.textContent = '-';
        }
        tr.appendChild(tdG);

        // speranta de viata
        const tdL = document.createElement('td'); // celula life
        if (r.life != null) {
            tdL.textContent = r.life.toFixed(1); // afisez cu 1 zecimala
            const dL = deltasL[i]; // diferenta fata de medie
            if (dL != null && minDL != null && maxDL != null) {
                tdL.style.backgroundColor = getCellColor(dL, minDL, maxDL); // colorez doar daca am diferenta valida
            }
        } else {
            tdL.textContent = '-';
        }
        tr.appendChild(tdL);

        // populatie
        const tdP = document.createElement('td'); // celula pop
        if (r.pop != null) {
            tdP.textContent = r.pop.toFixed(0); // afisez fara zecimale
            const dP = deltasP[i]; // diferenta fata de medie
            if (dP != null && minDP != null && maxDP != null) {
                tdP.style.backgroundColor = getCellColor(dP, minDP, maxDP); // colorez doar daca am diferenta valida
            }
        } else {
            tdP.textContent = '-';
        }
        tr.appendChild(tdP);

        tbody.appendChild(tr); // adaug randul in tabel
    });
}