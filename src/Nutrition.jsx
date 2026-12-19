import React, { useState } from 'react';
import { ChevronDown, Clock, Droplets, Utensils } from 'lucide-react';
import { activityLevels, nutritionReference } from './lib/nutrition.js';

const number = (value) => Number(value).toLocaleString('es-PY');
const date = (iso) => iso.split('-').reverse().join('/');

const examples = {
  morning: ['Antes, desayuná con tiempo. Por ejemplo, avena con yogur y banana.', 'Al terminar, llevá agua y una merienda como un sándwich de huevo y una fruta.'],
  afternoon: ['Almorzá con tiempo. Si entre el almuerzo y la práctica pasan varias horas, llevá una banana o una tostada.', 'Después, cená algo como arroz, pollo y ensalada. Si falta para cenar, llevá yogur y fruta.'],
  evening: ['Merienda con tiempo. Si falta poco y tenés hambre, elegí algo conocido y liviano, como una banana.', 'Dejá lista una cena fácil, como tortilla con papa y ensalada, y reservá tiempo para dormir.'],
  rest: ['Distribuí las comidas a lo largo del día. Si tenés hambre entre comidas, probá fruta con yogur o pan y queso.', 'Ejemplo de almuerzo o cena: mandioca, pescado o porotos y verduras.'],
};

function PlayerPlan({ player }) {
  const [time, setTime] = useState('afternoon');
  const [activity, setActivity] = useState('');
  const reference = nutritionReference(player, activity);
  if (!reference) return <p>Las referencias deportivas de esta sección están disponibles de 8 a 18 años.</p>;
  return <>
    <section className="card nutrition-card">
      <div className="section-heading"><span className="icon-tile"><Clock size={19} /></span>
        <div><h2>Comidas para el día</h2><p>Medición del {date(player.measuredOn)} · {player.ageYears} años y {player.ageMonths} meses al medir.</p></div></div>
      <label className="nutrition-select">Horario de práctica<select aria-label="Horario de práctica" value={time} onChange={(event) => setTime(event.target.value)}>
        <option value="morning">Mañana</option><option value="afternoon">Tarde</option><option value="evening">Noche</option><option value="rest">Día sin práctica</option>
      </select></label>
      <ol className="nutrition-meals">{examples[time].map((item) => <li key={item}>{item}</li>)}</ol>
      <p className="nutrition-water"><Droplets size={20} /> {time === 'rest' ? 'Tené agua a mano durante el día.' : 'Llevá tu botella y tomá agua antes de jugar, en las pausas y al terminar.'}</p>
    </section>
    <section className="card nutrition-card">
      <h2>Vitaminas y minerales</h2><p>Referencias diarias de alimentación según la edad.</p>
      <dl className="nutrition-values">{reference.micronutrients.map(([label, amount, food]) => <div key={label}>
        <dt>{label}</dt><dd><strong>{amount}</strong><span>{food}</span></dd>
      </div>)}</dl>
    </section>
    <details className="method card nutrition-card">
      <summary>Calorías y macronutrientes <ChevronDown size={16} className="summary-chevron" /></summary>
      <div className="method-content">
        <p>La estimación combina la edad, la altura, el peso y la actividad habitual, e incluye el crecimiento. Usala como referencia para conversar con pediatría o nutrición deportiva antes de cambiar el peso o las porciones.</p>
        {player.category === 'review' ? <p>Verificá la altura y el peso antes de estimar la energía.</p> :
          <label className="nutrition-select">Actividad habitual<select aria-label="Actividad habitual" value={activity} onChange={(event) => setActivity(event.target.value)}>
            <option value="">Elegí un nivel de actividad</option>
            {Object.entries(activityLevels).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select></label>}
        {activity && <p>{activityLevels[activity][1]} Para elegir el nivel, contá también el movimiento fuera del fútbol.</p>}
        {reference.macros && <>
          <p className="nutrition-energy"><strong>≈ {number(reference.kcal)} kcal/día</strong> para cubrir actividad y crecimiento.</p>
          <dl className="nutrition-values">{reference.macros.map(([label, [lo, hi], food]) => <div key={label}>
            <dt>{label}</dt><dd><strong>{number(lo)}–{number(hi)} g/día</strong><span>{food}</span></dd>
          </div>)}</dl>
          <p>Los rangos permiten distintas combinaciones. En conjunto, los tres nutrientes aportan toda la energía estimada.</p>
        </>}
      </div>
    </details>
    <div className="method-links">
      <a href="https://www.nationalacademies.org/read/26818/chapter/7" target="_blank" rel="noreferrer">Energía · National Academies</a>
      <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables.html" target="_blank" rel="noreferrer">Nutrientes · Health Canada</a>
      <a href="https://www.healthychildren.org/English/healthy-living/nutrition/Pages/Sports-Nutrition-for-Busy-Families-and-Busy-Lifestyles.aspx" target="_blank" rel="noreferrer">Comidas e hidratación · AAP</a>
    </div>
  </>;
}

export default function Nutrition({ players, ci, onSelect, newPlayer }) {
  const player = players.find((row) => row.ci === ci) ?? (players.length === 1 ? players[0] : undefined);
  return <div className="nutrition-workspace">
    <section className="card nutrition-card">
      <div className="section-heading"><span className="icon-tile"><Utensils size={18} /></span>
        <div><h2>Elegí al jugador</h2><p>Usa su última medición guardada.</p></div></div>
      {players.length ? <select aria-label="Jugador para el plan" value={player?.ci ?? ''} onChange={(event) => onSelect(event.target.value)}>
        <option value="">Elegir de la planilla</option>
        {[...players].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((row) => <option key={row.ci} value={row.ci}>{row.name}</option>)}
      </select> : <button className="secondary" onClick={newPlayer}>Cargar medición</button>}
    </section>
    {player && <PlayerPlan key={player.ci} player={player} />}
  </div>;
}
