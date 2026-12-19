import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { startBrowserCheck } from './browser-database.mjs';
import { chromium } from 'playwright';

const browserOptions = process.env.CANCHA_BROWSER_CHANNEL ? { channel: process.env.CANCHA_BROWSER_CHANNEL } : {};
const browser = await chromium.launch(browserOptions);
const sandbox = await startBrowserCheck();
const url = sandbox.url;
const output = 'test-results';
const errors = [];
await mkdir(output, { recursive: true });
const shot = (page, file) => page.screenshot({ path: join(output, file + '.png'), fullPage: true });
const nav = (page, name) => page.getByRole('button', { name, exact: true });
const checkWidth = async (page, context) => assert.equal(
  await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, context,
);

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  desktop.on('pageerror', (error) => errors.push(error.message));
  await desktop.goto(url);
  await nav(desktop, 'Abrir registro en este equipo').click();
  await nav(desktop, 'Guardar y cargar otro').waitFor();
  await shot(desktop, 'carga-desktop');
  await nav(desktop, 'Guardar y cargar otro').click();
  await desktop.getByText('Ingresá la cédula con 4 a 12 dígitos.').waitFor();
  assert.equal(await desktop.evaluate(() => document.activeElement.id), 'ci');
  await desktop.getByLabel('Cédula de identidad').fill('9.010.026');
  await desktop.getByLabel('Nombre y apellido').fill('Agustín Ejemplo');
  await desktop.getByLabel('Fecha de nacimiento').fill('2013-07-19');
  await desktop.getByLabel('Fecha de medición').fill('2026-11-20');
  await desktop.getByLabel('Altura', { exact: true }).fill('160');
  await desktop.getByLabel('Peso', { exact: true }).fill('56');
  await desktop.getByLabel('Circunf. abdominal').fill('74,5');
  assert.equal(await desktop.getByLabel(/Pliegue de tríceps/).isVisible(), false);
  await desktop.getByText('Composición corporal', {exact:false}).first().click();
  await desktop.getByLabel(/Pliegue de tríceps/).fill('12');
  await desktop.getByLabel(/Pliegue de pantorrilla/).fill('10');
  await desktop.getByText('Grasa corporal estimada', {exact:true}).waitFor();
  await desktop.getByLabel(/Cargar medidas para estimar músculo/).check();
  await desktop.getByLabel(/Pliegue del muslo/).fill('14');
  await desktop.getByLabel(/Perímetro de brazo relajado/).fill('25');
  await desktop.getByLabel(/Perímetro medio de muslo/).fill('48');
  await desktop.getByLabel(/Perímetro de pantorrilla/).fill('35');
  await desktop.getByText('Músculo esquelético estimado', {exact:true}).waitFor();
  const result = desktop.getByRole('complementary', { name: 'Resultado' });
  await result.getByText('Sobrepeso', { exact: true }).waitFor();
  await nav(desktop, 'Guardar y cargar otro').click();
  await desktop.getByText('Medición guardada.').waitFor();
  await nav(desktop, 'Ver planilla').click();
  const player = desktop.getByRole('button', { name: /Agustín Ejemplo/ });
  await player.waitFor();
  await shot(desktop, 'planilla-desktop');
  await desktop.getByPlaceholder('Nombre o CI').fill('agustin');
  assert.equal(await desktop.locator('tbody tr').count(), 1);
  await player.click();
  await desktop.getByRole('dialog').waitFor();
  await desktop.getByText('Historial de mediciones').waitFor();
  await desktop.getByRole('dialog').getByText('Músculo esquelético estimado').waitFor();
  await desktop.keyboard.press('Escape');
  await desktop.getByRole('dialog').waitFor({ state: 'hidden' });
  await nav(desktop, 'Rendimiento').click();
  await desktop.getByLabel('Jugador', { exact: true }).selectOption('9010026');
  await desktop.getByLabel('Posición', { exact: true }).selectOption('extremo');
  await desktop.getByLabel('Carrera de 10 m').fill('2,7');
  await desktop.getByLabel(/Salto horizontal/).fill('10');
  await nav(desktop, 'Guardar prueba').click();
  await desktop.getByText('Prueba guardada.').waitFor();
  const speed = desktop.locator('.performance-metric').filter({ hasText: 'Aceleración' });
  await speed.getByText(/Meta automática · 2,65 s/).waitFor();
  await desktop.getByText('Editar metas', {exact:true}).click();
  await desktop.getByLabel('Meta de Aceleración').fill('2,60');
  await nav(desktop, 'Guardar metas').click();
  await speed.getByText(/Meta del entrenador · 2,6 s/).waitFor();
  await desktop.getByLabel('Carrera de 10 m').fill('2,55');
  await nav(desktop, 'Guardar prueba').click();
  await speed.getByText(/Meta anterior alcanzada · 2,6 s/).waitFor();
  await speed.getByText(/Meta automática · 2,5 s/).waitFor();

  assert.equal(await desktop.getByRole('progressbar').count(), 2);
  await shot(desktop, 'rendimiento-desktop');
  assert.match(await desktop.locator('.performance-metric').filter({ hasText: 'Potencia de piernas' }).innerText(), /10 cm/);
  await desktop.getByLabel('Carrera de 10 m').fill('3,05');
  await nav(desktop, 'Guardar prueba').click();
  await desktop.getByText('Para trabajar primero: Aceleración').waitFor();
  await nav(desktop, 'Planilla').click();
  await nav(desktop, 'Rendimiento').click();
  await desktop.getByLabel('Jugador', { exact: true }).selectOption('9010026');
  await desktop.getByText('Para trabajar primero: Aceleración').waitFor();
  await desktop.locator('.performance-metric').filter({hasText:'Potencia de piernas'}).getByText('10', {exact:false}).first().waitFor();
  await nav(desktop, 'Planilla').click();
  await player.click();
  const pendingPdf = desktop.waitForEvent('download');
  await nav(desktop, 'Descargar ficha en PDF').click();
  const pdf = await pendingPdf;
  assert.equal(pdf.suggestedFilename(), 'ficha-agustin-ejemplo.pdf');
  await pdf.saveAs(join(output, 'ficha-ejemplo.pdf'));
  await nav(desktop, 'Ver alimentación').click();
  await desktop.getByRole('heading', {name:'Comidas para el día'}).waitFor();
  await desktop.getByLabel('Horario de práctica').selectOption('morning');
  await desktop.getByText(/avena con yogur y banana/).waitFor();
  await desktop.getByText('Calorías y macronutrientes', {exact:true}).click();
  await desktop.getByLabel('Actividad habitual').selectOption('active');
  await desktop.getByText(/kcal\/día/).waitFor();
  await desktop.getByText('Carbohidratos', {exact:true}).waitFor();
  await desktop.getByText('Vitamina D', {exact:true}).waitFor();
  await nav(desktop, 'Charla').click();
  await nav(desktop, 'Editar charla').click();
  await desktop.getByLabel('Título', { exact: true }).first().fill('Charla editada de prueba');
  await nav(desktop, 'Guardar charla').click();
  await desktop.getByText('Charla guardada.').waitFor();
  await desktop.reload();
  await nav(desktop, 'Charla').click();
  await desktop.getByRole('heading', { name: 'Charla editada de prueba' }).waitFor();
  await desktop.goto(url + '?vista=charla');
  await desktop.getByRole('heading', { name: 'Charla editada de prueba' }).waitFor();
  assert.equal(await nav(desktop, 'Editar charla').count(), 0);
  assert.equal(await nav(desktop, 'Planilla').count(), 0);
  await desktop.goto(url);
  await nav(desktop, 'Planilla').click();
  await player.waitFor();
  await player.click();
  await nav(desktop, 'Nueva medición').click();
  assert.equal(await desktop.getByLabel('Cédula de identidad').inputValue(), '9010026');
  assert.equal(await desktop.getByLabel('Nombre y apellido').inputValue(), 'Agustín Ejemplo');

  const recovered = {
    requestId: 'bbc65216-fb20-4adb-95aa-6f74ab079018', ci: '9010027', name: 'Jugador Local',
    birthDate: '2012-05-10', measuredOn: '2026-11-20', heightCm: 174, weightKg: 55, waistCm: 65,
  };
  await desktop.evaluate((row) => {
    localStorage.setItem('ficha-de-cancha:demo:v1', JSON.stringify([row, { ...row, name: 'Ficha automática', requestId: 'ejemplo-9000001-2026-11-20' }]));
    localStorage.setItem('ficha-de-cancha:rendimiento:v1', JSON.stringify([{
      requestId: 'b9ac5d7c-9d3d-4732-9247-fec7c7920e02', ci:row.ci, position:'medio', date:row.measuredOn, agility:6, goals:{agility:5.5},
    }]));
  }, recovered);
  await nav(desktop, 'Planilla').click();
  await desktop.getByText('Datos anteriores de este navegador').waitFor();
  assert.equal(await desktop.getByText('Ficha automática').count(), 0);
  const examples = desktop.locator('.legacy-row').filter({hasText:'Ejemplos precargados'});
  await examples.getByRole('button', {name:'Descartar', exact:true}).click();
  await examples.getByRole('button', {name:'Sí, descartar'}).click();
  await examples.waitFor({state:'hidden'});
  await nav(desktop, 'Conservar en la planilla').click();
  await desktop.getByRole('button', {name: /Jugador Local/}).click();
  await nav(desktop, 'Ver rendimiento').click();
  const recoveredCard = desktop.locator('.performance-metric').filter({hasText:'Cambio de dirección'});
  await recoveredCard.getByText(/Por recortar: 0,5 s/).waitFor();
  await nav(desktop, 'Planilla').click();
  await desktop.getByRole('button', {name: /Jugador Local/}).click();
  await nav(desktop, 'Eliminar ficha').click();
  await desktop.getByText(/1 medición y 1 prueba/).waitFor();
  await nav(desktop, 'Cancelar').click();
  await nav(desktop, 'Eliminar ficha').click();
  await nav(desktop, 'Sí, eliminar ficha').click();
  await desktop.getByText('Ficha eliminada.').waitFor();
  await desktop.reload();
  await nav(desktop, 'Planilla').click();
  await player.waitFor();
  assert.equal(await desktop.getByRole('button', {name: /Jugador Local/}).count(),0);

  const phone = await browser.newPage({
    viewport: { width: 390, height: 860 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  phone.on('pageerror', (error) => errors.push(error.message));
  for (const width of [360, 390, 768, 1280]) {
    await phone.setViewportSize({ width, height: 860 });
    await phone.goto(sandbox.link.replace('/#', '/?width=' + width + '#'));
    await nav(phone, 'Guardar y cargar otro').waitFor();
    await checkWidth(phone, 'Carga ' + width);
    if (width === 390) await shot(phone, 'carga-movil');
    await nav(phone, 'Planilla').click();
    await phone.getByText('Registros', { exact: true }).waitFor();
    await checkWidth(phone, 'Planilla ' + width);
    if (width === 390) await shot(phone, 'planilla-movil');
    await nav(phone, 'Rendimiento').click();
    await phone.getByText('Para trabajar primero: Aceleración').waitFor();
    await checkWidth(phone, 'Rendimiento ' + width);
    if (width === 390) await shot(phone, 'rendimiento-movil');
    await nav(phone, 'Alimentación').click();
    await phone.getByText('Vitaminas y minerales', {exact:true}).waitFor();
    await checkWidth(phone, 'Alimentación ' + width);
    await nav(phone, 'Charla').click();
    await phone.getByRole('heading', { name: 'Acostate temprano' }).waitFor();
    await checkWidth(phone, 'Charla ' + width);
    if (width === 390) await shot(phone, 'charla-movil');
  }
  await nav(desktop, 'Cargar medición').first().click();
  await desktop.getByLabel('Cédula de identidad').fill('8521749');
  await desktop.getByLabel('Nombre y apellido').fill('Persona Externa');
  await desktop.getByLabel('Fecha de nacimiento').fill('1986-11-20');
  await desktop.getByLabel('Fecha de medición').fill('2026-11-20');
  await desktop.getByLabel('Tipo de evaluación').selectOption('external');
  await desktop.getByLabel('Altura', {exact:true}).fill('176');
  await desktop.getByLabel('Peso', {exact:true}).fill('75');
  await nav(desktop, 'Guardar y cargar otro').click();
  await desktop.getByText('Medición guardada.').waitFor();
  await nav(desktop, 'Ver rendimiento').click();
  const scope = desktop.getByLabel('Tipo de prueba');
  await scope.waitFor();
  await desktop.getByLabel('Posición').selectOption('extremo');
  assert.equal(await scope.inputValue(), 'external');
  await desktop.getByLabel('Carrera de 10 m').fill('2,80');
  await nav(desktop, 'Guardar prueba').click();
  await desktop.getByText('Prueba guardada.').waitFor();
  assert.deepEqual(errors, []);
  console.log('Carga, relectura, filtros, historial y edición de charla probados en navegador. Anchos verificados 360–1440 px.');
} catch (error) {
  if (errors.length) console.error('Errores de la página:', errors);
  throw error;
} finally {
  await browser.close();
  await sandbox.close();
}
