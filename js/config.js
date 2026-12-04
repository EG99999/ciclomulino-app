// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Impostazioni di pubblicazione. Il Client ID Microsoft è PUBBLICO (non è un segreto): lo ottieni registrando
// l'app su Microsoft Entra (vedi GUIDA-ONEDRIVE.md) e lo incolli qui una volta sola, prima di pubblicare.
// Se resta vuoto, ogni utente può incollare il proprio Client ID dal menu (sezione OneDrive).
export const MS_CLIENT_ID = '946102aa-63b4-4285-8700-8b6a231c73b0';
// Dove sta il codice sorgente (l'AGPL chiede di offrirlo a chi usa il sito): chi pubblica una copia modificata mette qui il proprio repository.
export const REPO_URL = 'https://github.com/EG99999/ciclomulino-app';
// Versione della build: finisce nella prima riga del log di debug, così so sempre con quale codice è stato registrato.
export const BUILD = '2026-12-04 stacco-esci-1';
// Numero di versione per Elia (dal 4 dic 2026 si tiene traccia degli aggiornamenti): uguale al numero della cache in sw.js. In cima la più recente.
export const VERSION = 24;
export const NOVITA = [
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
