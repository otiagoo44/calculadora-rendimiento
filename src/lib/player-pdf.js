import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { ageAt, categories, dateInParaguay, referenceLabels, scopeLabels } from './measurement.js';
import { compositionFields } from './composition.js';
import { metrics, performanceAnalysis, positions } from './performance.js';

const date = (iso) => iso.split('-').reverse().join('/');
const num = (value, digits = 2) => value == null ? '—' : Number(value).toLocaleString('es-PY', { maximumFractionDigits: digits });
const ageLabel = (years, months) => years + ' a ' + months + ' m';
const scope = (value) => scopeLabels[value ?? 'school'];

export function playerPdf(player, measurements, tests, settings) {
  const doc = new jsPDF({ format: 'a4' });
  doc.setProperties({ title: 'Ficha de Cancha | ' + player.name, subject: 'Informe individual de evaluación' });
  const ink = [24, 39, 56];
  const navy = [31, 55, 76];
  const margin = 15;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  let y = 17;
  const write = (value, size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...ink);
    const lines = doc.splitTextToSize(value, width);
    const height = lines.length * size * .43;
    if (y + height > 275) { doc.addPage(); y = 17; }
    doc.text(lines, margin, y);
    y += height + 3;
  };
  const table = (title, head, body) => {
    if (y > 245) { doc.addPage(); y = 17; }
    write(title, 13, true);
    if (!body.length) { write('Todavía no hay registros en esta sección.'); return; }
    autoTable(doc, {
      startY: y - 1, head: [head], body,
      margin: { top: 15, bottom: 15, left: margin, right: margin },
      theme: 'striped', rowPageBreak: 'avoid',
      headStyles: { fillColor: navy, textColor: [255, 255, 255], fontSize: 8 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.25, overflow: 'linebreak', textColor: ink },
    });
    y = doc.lastAutoTable.finalY + 10;
  };

  write('Ficha de Cancha', 23, true);
  write(player.name, 16, true);
  write('CI ' + player.ci + ' | Nacimiento ' + date(player.birthDate) + ' | Emitido ' + date(dateInParaguay()));
  write('Informe individual para la familia', 10);
  write('El IMC y la composición corporal orientan el seguimiento. Las pruebas de cancha comparan las marcas personales del jugador.', 9);

  table('Mediciones', ['Fecha / tipo', 'Edad', 'Altura / longitud', 'Peso', 'Cintura', 'IMC', 'Resultado'], measurements.map((row) => [
    date(row.measuredOn) + '\n' + scope(row.scope), ageLabel(row.ageYears, row.ageMonths),
    num(row.heightCm) + ' cm', num(row.weightKg) + ' kg', row.waistCm == null ? '—' : num(row.waistCm) + ' cm',
    row.bmi == null ? '—' : num(row.bmi) + ' kg/m²',
    categories[row.category].label + '\n' + referenceLabels[row.reference ?? 'who2007'] + (row.z == null ? '' : '\nZ ' + num(row.z, 3)),
  ]));

  const composition = measurements.filter((row) => row.composition != null);
  if (composition.length) {
    table('Composición corporal estimada', ['Fecha', 'Grasa corporal', 'Músculo esquelético', 'Pliegues y perímetros'], composition.map((row) => [
      date(row.measuredOn), num(row.composition.fatPercent) + ' %',
      row.composition.musclePercent == null ? '—' : num(row.composition.musclePercent) + ' %',
      Object.entries(compositionFields).filter(([key]) => row.composition[key] != null)
        .map(([key, [label, unit]]) => label + ' ' + num(row.composition[key]) + ' ' + unit).join('\n'),
    ]));
  }
  table('Pruebas de rendimiento', ['Fecha / tipo', 'Edad', 'Posición', '10 m', '5–10–5', 'Salto horizontal'], tests.map((row) => {
    const age = ageAt(player.birthDate, row.date);
    return [
      date(row.date) + '\n' + scope(row.scope), age ? ageLabel(age.years, age.months) : '—', positions[row.position].label,
      ...Object.entries(metrics).map(([key, item]) => row[key] == null ? '—' : num(row[key]) + ' ' + item.unit),
    ];
  }));
  if (tests.length) {
    const [latest, ...history] = tests;
    const analysis = performanceAnalysis(latest, history, settings);
    table('Marcas y metas vigentes', ['Prueba', 'Última marca', 'Meta vigente', 'Última meta alcanzada'], analysis.rows.map((row) => [
      row.test + (row.priority ? ' (prioridad)' : ''),
      row.current == null ? '—' : num(row.current) + ' ' + row.unit,
      row.goal == null ? '—' : num(row.goal) + ' ' + row.unit + (row.source === 'manual' ? ' (manual)' : ' (automática)'),
      row.lastReached ? num(row.lastReached.goal) + ' ' + row.unit + ' · ' + date(row.lastReached.date) : '—',
    ]).concat([['Enfoque recomendado', { content: analysis.focus?.focus ?? analysis.position.note, colSpan: 3 }]]));
    const historicalGoals = tests.filter((row) => Object.values(row.goals ?? {}).some((value) => value != null));
    if (historicalGoals.length) table('Metas incluidas en pruebas anteriores', ['Fecha', 'Metas registradas'], historicalGoals.map((row) => [
      date(row.date),
      Object.entries(metrics).filter(([key]) => row.goals[key] != null)
        .map(([key, item]) => item.test + ' ' + num(row.goals[key]) + ' ' + item.unit).join('\n'),
    ]));
  }
  const count = doc.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    doc.setPage(i);
    doc.setDrawColor(205, 218, 226);
    doc.line(margin, 282, margin + width, 282);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Ficha de Cancha · Informe individual', margin, 287);
    doc.text(i + ' / ' + count, margin + width, 287, { align: 'right' });
  }
  return doc;
}

export function downloadPlayerPdf(player, measurements, tests, settings) {
  const slug = player.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  playerPdf(player, measurements, tests, settings).save('ficha-' + (slug || 'jugador') + '.pdf');
}
