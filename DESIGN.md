---
version: alpha
name: Ficha de Cancha
description: Control antropométrico y charla para fútbol juvenil.
colors:
  background: "#080B11"
  surface: "#0E1520"
  surface-raised: "#131D2A"
  input: "#0A1018"
  border: "#253040"
  control: "#526075"
  text: "#F4F6F8"
  muted: "#A8B5C7"
  primary: "#DEC27C"
  on-primary: "#11141B"
  danger: "#F5A0A7"
typography:
  display:
    fontFamily: Space Grotesk Variable
    fontSize: 48px
    fontWeight: 700
    lineHeight: 1.01
  body:
    fontFamily: DM Sans Variable
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: DM Sans Variable
    fontSize: 14px
    fontWeight: 650
    lineHeight: 1.5
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
rounded:
  control: 8px
  tile: 10px
  card: 16px
components:
  primary-action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: 47px
  input:
    backgroundColor: "{colors.input}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 44px
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.card}"
---

## Overview

Una persona mide a varios jugadores en el celular. Los datos se cargan en el orden en que los usa y el resultado aparece al lado o debajo. El lenguaje visual toma el azul noche, el dorado y las familias tipográficas de Tiago Systems en el commit `a9211fa`. Las líneas de cancha dan contexto deportivo. La composición prioriza controles, resultado y planilla.

## Colors

El dorado identifica la acción principal y el foco. Las etiquetas de resultado combinan texto y color. Violeta para delgadez severa, azul para delgadez, verde para rango esperado, ámbar para sobrepeso y coral para obesidad.

## Typography

Space Grotesk para títulos y DM Sans para lectura y controles. Los valores y las fechas usan cifras tabulares para facilitar la lectura de la planilla.

## Layout

Formulario y resultado en dos columnas en escritorio. En el celular el resultado precede al botón de guardado y cada fila de la planilla se convierte en una ficha. La charla usa bloques breves que pueden leerse en voz alta.

En rendimiento, una barra por prueba comparte la misma anchura y señala su referencia con una marca vertical. Cada barra muestra marca, unidad y comparación en texto.

## Elevation & Depth

Bordes finos y niveles de luminosidad de las superficies, siguiendo la referencia de Linear incluida en Awesome Design MD. El único realce de fondo destaca el encabezado. Las vistas de trabajo mantienen la atención en sus datos.

## Shapes

Radios de 8 a 16 px. Las etiquetas muestran estados y mantienen su texto cuando cambia el ancho disponible.

## Components

Campos con unidades visibles, errores junto al campo, resultados codificados por color y texto, filtros nativos, historial en un diálogo y editor de charla de texto plano.

## Do's and Don'ts

Conservar nombres y unidades en pantalla, dar foco visible y verificar la lectura en móvil. Usar movimiento breve para el cambio de estado y respetar la preferencia de movimiento reducido. Mantener la separación del formulario y el enlace de la charla en la navegación.
