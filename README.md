# Ficha de Cancha

Registro escolar para futbolistas varones de 8 a 19 años y evaluaciones externas sin límite de edad. Incluye mediciones, planilla con filtros e historial, pruebas por posición y una charla de cinco minutos editable.

## Abrir en este equipo

Con las cuatro variables de servidor de `.env.local` configuradas, ejecutá:

```powershell
npm ci
npm run build
npm run preview
```

Abrí la página y elegí **Abrir registro en este equipo**. La carga y la planilla usan la misma base Supabase que usará la publicación. El botón de acceso local funciona únicamente en el servidor local de este equipo. Para editar el código podés usar `npm run dev`. [Abrir Ficha de Cancha](http://127.0.0.1:4176/)

## Fichas y rendimiento

- Elegí **Evaluación externa** al medir o registrar una prueba fuera del rango escolar. La cintura es opcional para externos. La ficha aplica las curvas OMS 2006 desde los 2 años, OMS 2007 durante la edad escolar y la referencia adulta al terminar la curva. Antes de los 2 años quedan registradas las medidas para que un profesional interprete el crecimiento.
- Abrí **Planilla → nombre del jugador → Descargar ficha en PDF**. El archivo se genera en el dispositivo e incluye sus mediciones, resultados y metas.

- **Rendimiento.** Después de guardar la primera marca de cada prueba, la meta propone mejorar alrededor del 2 %. Cuando una marca alcanza la meta, se muestra el logro y se genera una nueva usando la mejor marca personal. **Editar metas** permite modificar cada prueba sin registrar un control. Borrá un valor manual para volver a la meta automática. El 2 % es un criterio del proyecto y la posición ordena las prioridades.
- **Alimentación.** Elegí el jugador, el horario y su actividad habitual. Se muestran ejemplos de comidas para entrenar y recuperarse, referencias de micronutrientes por edad y energía estimada con DRI 2023. La energía se redondea a 100 kcal. Las bandas de carbohidratos, proteína y grasa son referencias cuya combinación debe sumar el 100 % de la energía. Si se necesita cambiar el peso o ajustar porciones, revisá la evolución del crecimiento con pediatría o nutrición deportiva.
- **Composición corporal.** Abrí la sección beta dentro de la carga de mediciones. El método de Slaughter estima grasa con los pliegues de tríceps y pantorrilla en mm. Para estimar músculo esquelético, el método de Poortmans usa esos pliegues, más el de muslo y tres perímetros en cm. Se ofrece entre los 10 y los 16 años. La ficha guarda las estimaciones y las muestra en el historial de cada control.
- En **Planilla**, tocá el nombre para ver el historial. **Eliminar ficha** consulta cuántas mediciones y pruebas se van a borrar. Si otro dispositivo carga un control mientras se confirma el borrado, la aplicación vuelve a pedir que revises los datos.
- Si hay cargas anteriores en el mismo navegador y dirección local, aparecen en **Datos anteriores de este navegador**. **Conservar en la planilla** incorpora las mediciones y pruebas de esa CI. **Descartar** pide confirmación. Si habías editado la charla, también podés recuperar esa versión. Las fichas automáticas quedan fuera del registro y se pueden quitar de este navegador en **Ejemplos precargados**.

## Publicar en Vercel

1. Seleccioná la raíz del proyecto y el framework **Vite**. El archivo `vercel.json` define el build y la salida `dist`. La función de servidor se encuentra en `api/registro.js`.
2. En las variables de entorno de **Production**, importá los cuatro valores del archivo local `.env.local` de este proyecto. Son `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CANCHA_SERVER_TOKEN` y `ACCESS_LINK_SECRET`. El token del servidor está vinculado a este proyecto Supabase. Mantené los secretos en las variables del servidor. El archivo está excluido de Git y de los archivos enviados a Vercel.
3. Publicá la aplicación y abrí `https://TU-DOMINIO/#acceso=VALOR_DE_ACCESS_LINK_SECRET`. Guardá ese enlace para la persona encargada. Al abrirlo, la página limpia la dirección y establece una sesión privada de siete días. **Cerrar acceso** cierra la sesión del dispositivo. Para invalidar enlaces y sesiones anteriores, cambiá `ACCESS_LINK_SECRET` y volvé a desplegar.
4. Para los jugadores, compartí el **Enlace para jugadores** de la pestaña **Charla**, con la forma `https://TU-DOMINIO/?vista=charla`. Este enlace abre únicamente el contenido nutricional.
5. Tras publicar, comprobá el enlace privado y el público desde dos ventanas independientes. El acceso privado permite cargar y borrar fichas, también desde el celular.

Las migraciones de `supabase/migrations` están aplicadas en `gtmdlijtvbxmgyhjxnuw`. Para instalar en otra base, aplicalas en orden y generá un `CANCHA_SERVER_TOKEN` nuevo de 32 bytes aleatorios en hexadecimal. Guardá su SHA-256 hexadecimal en `cancha_private.server_access.token_hash` con `id = true` desde una conexión administradora. Los permisos y la seguridad por filas restringen el acceso directo a los datos. Los pedidos del servidor se limitan a las operaciones de esta aplicación.

## Cálculo y gráficos

- **OMS.** IMC = kg / m². La edad exacta para el cálculo se obtiene con días entre ambas fechas divididos por 30,4375. Se interpolan los parámetros LMS de la referencia masculina OMS 2007. Se aplican el ajuste para valores extremos y los cortes al puntaje Z con su precisión completa. Un valor fuera de ±5 aparece como **Verificar medidas**. La circunferencia abdominal queda disponible como medida auxiliar de seguimiento. [Referencia OMS](https://www.who.int/toolkits/growth-reference-data-for-5to19-years/indicators/bmi-for-age) · [Archivo LMS de AnthroPlus](https://github.com/WorldHealthOrganization/anthroplus/blob/v1.1.0/data-raw/growthstandards/bfawho2007.txt)
- **Rendimiento.** En las pruebas cronometradas se busca un tiempo menor. En el salto se busca una distancia mayor. Cada barra muestra el progreso hacia la meta vigente. La marca vertical señala esa meta. Cuando hay varias brechas, las capacidades prioritarias para la posición tienen un peso de 1,5 en la sugerencia, frente a 1 para las demás. Las prioridades son orientaciones de entrenamiento. [Estudio de exigencias por posición en fútbol juvenil](https://pmc.ncbi.nlm.nih.gov/articles/PMC6538502/)

## Verificar

```powershell
npm test
npm run build
```

Después del build, ejecutá `node scripts/check-browser.mjs`. La verificación abre un servidor temporal con una base aislada y recorre la carga, filtros, historial, recuperación de fichas, borrado, rendimiento y edición de la charla. En Windows, podés definir `CANCHA_BROWSER_CHANNEL=msedge` para usar Edge. Las capturas se guardan en `test-results/`.
