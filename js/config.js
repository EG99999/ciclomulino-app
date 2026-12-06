// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Impostazioni di pubblicazione. Il Client ID Microsoft è PUBBLICO (non è un segreto): lo ottieni registrando
// l'app su Microsoft Entra (vedi GUIDA-ONEDRIVE.md) e lo incolli qui una volta sola, prima di pubblicare.
// Se resta vuoto, ogni utente può incollare il proprio Client ID dal menu (sezione OneDrive).
export const MS_CLIENT_ID = '946102aa-63b4-4285-8700-8b6a231c73b0';
// Dove sta il codice sorgente (l'AGPL chiede di offrirlo a chi usa il sito): chi pubblica una copia modificata mette qui il proprio repository.
export const REPO_URL = 'https://github.com/EG99999/ciclomulino-app';
// Versione della build: finisce nella prima riga del log di debug, così so sempre con quale codice è stato registrato.
export const BUILD = '2026-12-06 telefono-1';
// Numero di versione per Elia (dal 4 dic 2026 si tiene traccia degli aggiornamenti): uguale al numero della cache in sw.js. In cima la più recente.
export const VERSION = 33;
export const NOVITA = [
  { v: 33, data: '2026-12-06', voci: [
    'Telefono e tablet: in pedalata numeri grandi per potenza, cadenza, FC, tempo e obiettivo dello step; gli altri in una striscia da scorrere col dito. Funziona in verticale e in orizzontale',
    'Gioco senza tastiera: tasti a schermo per pedalare, frenare, sterzare, saltare e mettere in pausa (anche con due dita insieme)',
    'Tasti che compaiono solo quando servono: RIPRENDI ORA durante lo stacco, -5 W / +5 W nella pedalata libera e nel tratto da 20 minuti del test FTP, ◀ STEP PRIMA nel menu accanto a SALTA STEP (anche col mouse sul PC)',
    'iPhone e iPad: niente trainer e fascia cardio (il trainer si collega solo dal PC o da Android); allenamenti e pedalata libera vanno col simulatore',
    'Grafica «Automatica» su telefono e tablet: parte media e scende da sola se il telefono rallenta. Sul PC resta la scelta di prima',
    'Sul telefono dritto la visuale 3D è più alta e negli stili a pixel l’immagine non è più stirata; corretto un errore della v32 nella strada dell’allenamento dietro il punto di partenza'] },
  { v: 32, data: '2026-12-06', voci: [
    'Mattoncini: colline e montagne a gradoni veri, uno scalino alto un mattoncino (1,2 m) coi giunti scuri sul muretto; vicino alla strada resta una fascia piana e la strada è liscia come prima',
    'Case, chiesa e cascine poggiano sul gradone più basso sotto di loro: mai sospese sopra uno scalino. Filari, recinti, rotoballe, sassi e animali non stanno mai a cavallo di uno scalino',
    'Vicino a incroci, rotonde e immissioni il terreno resta liscio, così le strade laterali non finiscono sopra un gradone; anche le montagne lontane hanno più gradini',
    'Gioco con la tastiera: la barra dei tasti sta nello spazio libero sotto i numeri, non copre più la bici'] },
  { v: 31, data: '2026-12-05', voci: [
    'Nuovo stile «Mattoncini» (tasto 7): tutto fatto di blocchi di plastica lucida coi bottoncini in cima, coi colori vivaci di una scatola di giochi',
    'Strada e prati a piastre: vicino a te si vedono i bottoncini, in lontananza le piastre restano lisce (così resta fluido)',
    'Il ciclista è fatto di mattoncini impilati coi colori esatti della tua divisa: testa a cubo, casco a piastra con un bottoncino',
    'La bici ha il telaio a travi quadre coi fori e i perni grigi nei giunti; ruote tonde. Auto, furgoni, pedoni e animali sono a mattoncini, coi bottoncini sul tetto',
    'Mentre pedali i riquadri (numeri, step, menu, cambio gomma, fine partita) diventano mattoncini colorati coi bottoncini; Home, Allenamenti e Impostazioni restano come prima',
    'Si sceglie da Impostazioni → Grafica, nella prima configurazione o col tasto 7; anche l’anteprima nella scheda Bici è a mattoncini'] },
  { v: 30, data: '2026-12-05', voci: [
    'Nel gioco (tastiera) le gomme si bucano: nelle buche e a volte a caso, anche se non salti niente. Le buche non tolgono più vite: forano',
    'Forato: la bici accosta sul bordo e ti fermi, al sicuro (il traffico passa). Poi cambi la gomma premendo i tasti a schermo nell’ordine giusto, frecce e SPAZIO, e vedi anche i due passi dopo',
    'Tasto sbagliato: +10 s sul tempo del cambio e rifai il passo. Alla fine medaglia d’oro, d’argento o di bronzo e record personale per tipo di gomma e ruota (dietro ci sono anche pignone e catena)',
    'Scheda Bici: scegli le gomme di ogni bici, camera d’aria (di serie sul catalogo), tubeless con lattice (di serie su «La mia bici») o tubolare. Camera ≈ una foratura ogni 20 min, tubolare ≈ 30, tubeless ≈ 40 e il lattice ne tappa da solo circa metà',
    'Le gomme cambiano anche la velocità, di poco: rispetto al tubeless la camera perde circa 0,2 km/h a 250 W in pianura, il tubolare 0,1 (anche negli allenamenti). Con «La mia bici» tutto come prima',
    'A fine partita vedi quante forature hai preso e quanto tempo hai passato a cambiare le gomme'
  ] },
  { v: 29, data: '2026-12-05', voci: [
    '«La mia bici» in cima all’elenco: la tua Giant Propel rossa con ruote medie, gruppo SRAM nero, due borracce nere, ciclocomputer, pompa e borsetta sottosella',
    'Su «La mia bici» si cambia tutto: forma (modello), colore e sfumatura, scritte, manubrio, ruote, copertoni col fianco marrone, gruppo e colore, sella, nastro, borracce, ciclocomputer, pompa e borsetta',
    'Ogni bici ha la sua forma in 3D: aero, da salita, tuttofare ed endurance, con qualche dettaglio del modello vero; anche i ciclisti che incontri per strada',
    'Cinque bici endurance nuove in fondo all’elenco: Giant Defy, Trek Domane, Specialized Roubaix, Canyon Endurace, Cannondale Synapse',
    'La bici conta, ma poco come nella realtà: con la tua Propel tutto come prima; una bici da salita perde circa mezzo km/h in pianura e guadagna un decimo al 7%, le ruote alte aiutano in pianura. I watt restano i tuoi: cambiano velocità, distanza (anche nel .FIT) e la durata degli step a distanza',
    'Scheda Bici: anteprima 3D nello stile che usi, la giri trascinandola e puoi togliere il ciclista; sotto la scelta vedi quanto va più forte o più piano della tua Propel',
    'Il ciclista siede sulla sella e tiene le mani sulle leve (a uovo sulla parte bassa del manubrio); ruote, pedivelle, catena e cambio veri',
    'Visuale in sella: manubrio, nastro e attacco coi colori della tua bici; il ciclocomputer c’è solo se l’hai scelto',
    'Alla prima apertura di questa versione «La mia bici» diventa la bici in uso, poi resta quella che scegli'] },
  { v: 28, data: '2026-12-05', voci: [
    'Nuovo stile «PS2» (tasto 6): le forme del Realistico come in un gioco PlayStation 2, con l’immagine un po’ morbida, la foschia in lontananza e i colori un po’ slavati, sempre di giorno',
    'Nella prima configurazione si possono scegliere anche Realistico e PS2'] },
  { v: 27, data: '2026-12-05', voci: [
    'Nuovo stile «Realistico» (tasto 5): luce del sole, ombre vere, colori naturali; alla prima apertura di questa versione diventa il tuo stile, poi resta quello che scegli',
    'La strada segue il workout: sale nei lavori e scende nei recuperi; pianura, paese, colline e montagna cambiano con la pendenza',
    'Paesi lombardi: case in fila coi coppi, chiesa col campanile e il sagrato, cartelli d’inizio e fine paese col nome (paesi veri attorno a Chiari; sui percorsi veri quello giusto)',
    'Franciacorta e Prealpi: cipressi e vigneti in collina, abeti, sassi e capre in montagna, Prealpi innevate a nord',
    'In paese è giorno (niente più cielo viola) in tutti gli stili; nel PS1 fuori dal paese resta il tramonto e il cielo cambia piano entrando e uscendo',
    'Mezzi italiani senza marchi: utilitarie, station wagon, furgoni, camion, moto, autobus arancioni in paese e corriere blu anche fuori (non in montagna)',
    'Rotonde: l’asfalto si allarga sul lato di chi arriva di fronte, così autobus e camion che girano attorno all’isola non escono più dalla strada',
    'Mezzi quasi fermi: non girano più il muso di traverso, e nessun mezzo esce con uno spigolo dalla strada (nemmeno gli autobus che partono in sorpasso)',
    'HD-2D: le montagne lontane sono azzurrine con la neve in cima (prima erano piramidi color sabbia nella nebbia)',
    'Nel Realistico anche l’isola delle rotonde e i cartelli di STOP e precedenza sono come quelli veri',
    'Il tuo ciclista rinuncia a un sorpasso solo se chi sta davanti va davvero più forte'] },
  { v: 26, data: '2026-12-04', voci: [
    'Il ciclista sta a un metro dal bordo, piega nelle curve e pedala con gambe e pedivelle vere; si alza sui pedali in salita, quando spingi forte a bassa cadenza e in volata',
    'Buche: un saltino vero di 20 cm, anche nel gioco con la tastiera',
    'Auto come nella realtà: restano nella loro corsia, se arriva qualcuno di fronte ti seguono piano e ti superano a 1,5 m',
    'Ciclisti diversi e vivi; in scia a uno di loro l’aria frena fino al 30% in meno (svanisce a 8 m): velocità e distanza salgono anche nel FIT, i watt restano i tuoi',
    'Dietro a chi non si può superare rallenti (frenata virtuale: watt uguali, km/h e distanza più bassi); dopo 8 secondi in coda passi comunque, come in Zwift',
    'Cantieri più stretti, solo sul bordo; se sei in coda a un semaforo diventa verde',
    'Visuale in sella: occhi a 1,5 m e la testa che piega con la bici; da dietro, la moto delle riprese TV',
    'Persone alle strisce (aspettano, attraversano e tutti si fermano) e persone ferme sul bordo: alla fermata, al bar in città, a chiacchierare, col cane'] },
  { v: 25, data: '2026-12-04', voci: [
    'Traffico realistico: le auto non si compenetrano più e non passano dentro il ciclista (stessa velocità nella stessa corsia, incroci con una corsia per senso, immissioni una alla volta, rotonde che lasciano passare chi va dritto)',
    'Le auto non volano più dopo gli incroci: strade laterali, immissioni e rotonde seguono il terreno',
    'Le persone camminano sul marciapiede (non entrano più nelle case); niente alberi e case sulle strade laterali',
    'Cantieri sul bordo destro e della misura giusta: la transenna non attraversa più il ciclista',
    'Animali, finestre e lampioni orientati bene; in HD-2D le auto che attraversano si vedono di lato',
    'Stile PS1: spariti i triangoli rosa nel cielo e la lastra grigia sospesa vicino alle immissioni',
    'Schermo: il titolo del riquadro percorso non si sovrappone più ai km; la «W» in grassetto non è più un quadratino'] },
  { v: 24, data: '2026-12-04', voci: [
    'Stacco: se cali sotto metà del carico per 5 secondi l’ERG va a 80 W e la seduta continua; torna con più di 85 rpm per 3 secondi (dopo 10 secondi di respiro) o con Invio',
    'AVVIA: la seduta parte quando tieni 80 W per 3 secondi; da fermo pausa dopo un minuto, si riparte con 80 W per 3 secondi',
    'Tab: step successivo · Shift+Tab: step precedente',
    'Pulsante ESCI (home e menu): salva la seduta in corso e chiude l’app',
    'Potenza grande: è quella istantanea (etichetta più chiara) · numeri di versione e questa pagina delle novità'] },
  { v: 23, data: '2026-11-15', voci: ['ERG come Zwift: da fermo pausa con blip e trainer libero, ripartenza quando tieni la potenza dello step'] },
  { v: 22, data: '2026-11-15', voci: ['Pausa da fermo dopo 5 secondi, ripresa dopo 1 secondo di pedalata'] },
  { v: 21, data: '2026-11-14', voci: ['Il piano del coach si legge direttamente da OneDrive · pannelli più larghi'] },
  { v: 20, data: '2026-11-14', voci: ['Nuovo schermo di pedalata (menu unico, dati in basso, altimetria e mappa in alto a destra)'] },
];
