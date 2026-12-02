import React, { useState } from 'react';
import { importPlayer, saveTalk } from './lib/storage.js';
import { validateTalk } from './lib/talk.js';

const keys = { measures: 'ficha-de-cancha:demo:v1', tests: 'ficha-de-cancha:rendimiento:v1', talk: 'ficha-de-cancha:charla:v1' };
const read = (key) => JSON.parse(localStorage.getItem(key));
function readRows(key) {
  const rows = read(key) ?? [];
  if (!Array.isArray(rows) || rows.some((r) => !r?.ci || !r?.requestId)) throw new Error('Formato local desconocido.');
  return rows;
}
const generated = (row) => /^(ejemplo-|rendimiento-demo-)/.test(row.requestId);
function inventory() {
  let examples = 0;
  const byPlayer = new Map();
  try {
    for (const type of ['measures', 'tests']) {
      for (const row of readRows(keys[type])) {
        if (generated(row)) { examples++; continue; }
        if (!byPlayer.has(row.ci)) byPlayer.set(row.ci, { ci: row.ci, measures: [], tests: [] });
        byPlayer.get(row.ci)[type].push(row);
      }
    }
    return { players: [...byPlayer.values()], examples, talk: validateTalk(read(keys.talk)) };
  } catch { return { error: 'No se pudieron leer los datos anteriores de este navegador.' }; }
}

export default function LocalRecords({ refresh, records }) {
  const [stored, setStored] = useState(inventory);
  const [discard, setDiscard] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  if (stored.error) return <p className="registry-status">{stored.error}</p>;
  if (!stored.players.length && !stored.talk && !stored.examples && !notice) return null;

  async function handle(item, keep) {
    setBusy(true);
    setNotice('');
    try {
      if (item === 'examples') {
        for (const type of ['measures', 'tests']) {
          const remaining = readRows(keys[type]).filter((row) => !generated(row));
          localStorage.setItem(keys[type], JSON.stringify(remaining));
        }
      } else if (item === 'talk') {
        if (keep) await saveTalk(stored.talk);
        localStorage.removeItem(keys.talk);
      } else {
        if (keep) await importPlayer(item);
        for (const type of ['measures', 'tests']) {
          const handled = new Set(item[type].map((row) => row.requestId));
          const remaining = readRows(keys[type]).filter((row) => !handled.has(row.requestId));
          localStorage.setItem(keys[type], JSON.stringify(remaining));
        }
      }
      setStored(inventory());
      setDiscard('');
      setNotice(keep ? 'Datos guardados en el registro.' : 'Datos descartados de este navegador.');
      if (keep && item !== 'talk') await refresh();
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  function actions(item, id, allowed) {
    return <div className="talk-actions">{discard === id ? <>
      <span>¿Descartar de este dispositivo?</span>
      <button className="secondary danger" onClick={() => handle(item, false)}>Sí, descartar</button>
      <button className="text-button" onClick={() => setDiscard('')}>Cancelar</button></> : <>
      {item !== 'examples' && <button className="secondary" disabled={!allowed} onClick={() => handle(item, true)}>{item === 'talk' ? 'Usar esta charla' : 'Conservar en la planilla'}</button>}
      <button className="text-button" onClick={() => setDiscard(id)}>Descartar</button></>}</div>;
  }
  return <section className="card legacy-panel" aria-label="Datos de este navegador"><h2>Datos anteriores de este navegador</h2>
    <p>Elegí cuáles querés incorporar a la planilla compartida.</p>
    <fieldset disabled={busy}>{stored.players.map((item) => {
      const name = item.measures[0]?.name ?? records.find((row) => row.ci === item.ci)?.name;
      return <div className="legacy-row" key={item.ci}><strong>{name ? name + ' · ' : ''}CI {item.ci}</strong>
        <p>{item.measures.length} {item.measures.length === 1 ? 'medición' : 'mediciones'} · {item.tests.length} {item.tests.length === 1 ? 'prueba' : 'pruebas'}</p>
        {!name && <p>Para conservar estas pruebas, primero cargá la ficha con esa CI.</p>}
        {actions(item, item.ci, Boolean(name))}</div>;
    })}{stored.talk && <div className="legacy-row"><strong>Charla guardada en este navegador</strong>
      <p>Si la usás, reemplazará la charla compartida.</p>{actions('talk', 'talk', true)}</div>}
      {stored.examples > 0 && <div className="legacy-row"><strong>Ejemplos precargados</strong><p>Podés quitarlos de este equipo. Se conservan las mediciones y pruebas que ingresaste vos.</p>{actions('examples', 'examples', false)}</div>}
    </fieldset>
    {notice && <p role="status">{notice}</p>}</section>;
}
