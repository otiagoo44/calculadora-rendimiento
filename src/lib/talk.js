export const defaultTalk = {
  title: 'Comé bien, descansá y jugá mejor',
  intro: 'Para jugar con energía y recuperarte bien, probá estas ideas en tu próximo entrenamiento.',
  sections: [
    { title: 'Antes de jugar', text: 'Si faltan unas horas, comé algo que ya conozcas, como arroz con pollo. Si falta poco y tenés hambre, podés llevar una banana o una tostada.' },
    { title: 'Agua en cada pausa', text: 'Llená tu botella antes de salir. Tomá agua antes, durante las pausas y al terminar. Dejá las gaseosas y las bebidas energéticas fuera del entrenamiento.' },
    { title: 'Después de entrenar', text: 'Tomá agua y elegí una comida que te ayude a recuperar energía, como arroz con huevo y ensalada. Si la cena demora, llevá yogur con banana o un sándwich de queso. Dejá las frituras y los snacks de paquete para ocasiones.' },
    { title: 'Acostate temprano', text: 'Elegí la hora de acostarte según cuándo tenés que levantarte. Si tenés 10 a 12 años, apuntá a dormir 9 a 12 horas. Si tenés 13 a 17, apuntá a 8 a 10. Guardá el celular media hora antes.' },
  ],
  takeaway: 'Para la próxima práctica, elegí un hábito: preparar tu botella, llevar una merienda o acostarte más temprano. Contale al equipo cuál vas a probar.',
};

export function validateTalk(value) {
  const valid = (text, limit) => typeof text === 'string' && text.trim().length > 0 && text.trim().length <= limit;
  if (!valid(value?.title, 90) || !valid(value.intro, 280) || !valid(value.takeaway, 280) ||
      !Array.isArray(value.sections) || value.sections.length !== 4 ||
      !value.sections.every((item) => valid(item?.title, 60) && valid(item.text, 460))) return null;
  return {
    title: value.title.trim(), intro: value.intro.trim(), takeaway: value.takeaway.trim(),
    sections: value.sections.map((item) => ({ title: item.title.trim(), text: item.text.trim() })),
  };
}
