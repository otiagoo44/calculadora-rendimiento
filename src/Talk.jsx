import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, ClipboardCheck, Clock, Droplets, Link, Moon, Pencil, Sandwich, Utensils } from 'lucide-react';
import { defaultTalk } from './lib/talk.js';
import { loadTalk, saveTalk } from './lib/storage.js';

const icons = [Sandwich, Droplets, Utensils, Moon];
const sources = [
  ['Alimentación deportiva · AAP', 'https://www.healthychildren.org/English/healthy-living/nutrition/Pages/Sports-Nutrition-for-Busy-Families-and-Busy-Lifestyles.aspx'],
  ['Guía para adolescentes · MSPBS', 'https://www.mspbs.gov.py/dependencias/progsalud/adjunto/74ebb3-LibretaDELADOLESCENTEVARON.pdf#page=35'],
  ['Horas de sueño · CDC', 'https://www.cdc.gov/healthy-schools/sleep/'],
];

function Editor({ content, cancel, onSave }) {
  const [draft, setDraft] = useState(content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (key, text) => setDraft((value) => ({ ...value, [key]: text }));
  function updateSection(index, key, text) {
    setDraft((value) => ({
      ...value, sections: value.sections.map((section, i) => i === index ? { ...section, [key]: text } : section),
    }));
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSave(await saveTalk(draft));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="card talk-editor" onSubmit={submit}>
    <h2>Editar charla</h2>
    <p>El texto guardado aparecerá en el enlace para jugadores.</p>
    <label>Título<input required maxLength={90} value={draft.title} onChange={(event) => update('title', event.target.value)} /></label>
    <label>Introducción<textarea required maxLength={280} rows={2} value={draft.intro} onChange={(event) => update('intro', event.target.value)} /></label>
    {draft.sections.map((section, index) => <fieldset key={index} disabled={busy}>
      <legend>Consejo {index + 1}</legend>
      <label>Título<input required maxLength={60} value={section.title} onChange={(event) => updateSection(index, 'title', event.target.value)} /></label>
      <label>Texto<textarea required maxLength={460} rows={3} value={section.text} onChange={(event) => updateSection(index, 'text', event.target.value)} /></label>
    </fieldset>)}
    <label>Actividad de cierre<textarea required maxLength={280} rows={2} value={draft.takeaway} onChange={(event) => update('takeaway', event.target.value)} /></label>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="talk-actions"><button className="primary" disabled={busy}><Check size={18} /> {busy ? 'Guardando…' : 'Guardar charla'}</button>
      <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button></div>
  </form>;
}

export default function Talk({ editable }) {
  const [content, setContent] = useState(defaultTalk);
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    setLoadError(false);
    loadTalk().then((talk) => {
      if (active) { setContent(talk); setLoaded(true); }
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [retry]);
  const shareUrl = new URL('?vista=charla', window.location.origin + window.location.pathname).href;
  const Heading = editable ? 'h2' : 'h1';
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setMessage('Enlace de la charla copiado.');
    } catch {
      setMessage('Abrí el enlace para jugadores y copialo desde el navegador.');
    }
  }
  return <section className="talk" aria-label="Charla para jugadores">
    {editable && <div className="talk-toolbar">
      <a className="text-button" href={shareUrl} target="_blank" rel="noreferrer"><ArrowUpRight size={17} /> Enlace para jugadores</a>
      <button className="secondary" onClick={copy}><Link size={16} /> Copiar enlace</button>
      <button className="secondary" disabled={editing || !loaded} onClick={() => { setEditing(true); setMessage(''); }}><Pencil size={16} /> Editar charla</button>
    </div>}
    {loadError && <p role="alert">Mostrando la charla inicial. No se pudo leer la versión guardada. <button className="text-button" onClick={() => setRetry((value) => value + 1)}>Reintentar</button></p>}
    {message && <p className="talk-status" role="status">{message}</p>}
    {editing && <Editor content={content} cancel={() => setEditing(false)} onSave={(talk) => {
      setContent(talk); setEditing(false); setMessage('Charla guardada.');
    }} />}
    <div className="talk-intro card"><span className="talk-time"><Clock size={16} /> Charla de 5 minutos</span><Heading>{content.title}</Heading><p>{content.intro}</p></div>
    <div className="talk-grid">
      {content.sections.map((section, index) => {
        const Icon = icons[index];
        return <article className="talk-tip card" key={index}><span className="icon-tile"><Icon size={19} /></span>
          <div><h3>{section.title}</h3><p>{section.text}</p></div></article>;
      })}
    </div>
    <div className="takeaway card"><ClipboardCheck size={22} /><div><h3>Probalo esta semana</h3><p>{content.takeaway}</p></div></div>
    <div className="method-links talk-sources">
      {sources.map(([label, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{label} <ArrowUpRight size={13} /></a>)}
    </div>
  </section>;
}
