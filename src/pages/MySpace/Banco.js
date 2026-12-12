// MySpace · Coach · Banco de ejercicios (15 por grupo, 30 de pliometría), pruebas de récord y frases.
// Cada ejercicio: [nombre, equipo] y en pliometría [nombre, equipo, nivel 1–3]. El equipo filtra según dónde entrenas
// (LUGARES en Ejercicios.js). 'corporal' sirve en cualquier lado.

export const GRUPOS = {
  pecho: { l:'Pecho', e:'🫁', lista:[
    ['Press banca con barra','barra'], ['Press inclinado con barra','barra'], ['Press banca con mancuernas','mancuernas'], ['Press inclinado con mancuernas','mancuernas'],
    ['Press declinado','barra'], ['Press en máquina','maquina'], ['Press en Smith inclinado','smith'], ['Aperturas con mancuernas','mancuernas'],
    ['Cruce de poleas','polea'], ['Pec deck','maquina'], ['Fondos en paralelas (pecho)','corporal'], ['Flexiones','corporal'],
    ['Flexiones con pies elevados','corporal'], ['Flexiones explosivas (con palmada)','corporal'], ['Press con banda','banda'] ] },
  espalda: { l:'Espalda', e:'🦅', lista:[
    ['Dominadas','corporal'], ['Dominadas supinas (chin-ups)','corporal'], ['Jalón al pecho','polea'], ['Jalón agarre cerrado','polea'],
    ['Remo con barra','barra'], ['Remo con mancuerna a una mano','mancuernas'], ['Remo en polea baja','polea'], ['Remo en máquina','maquina'],
    ['Remo pecho apoyado','mancuernas'], ['Remo invertido (australiano)','corporal'], ['Pullover en polea','polea'], ['Peso muerto','barra'],
    ['Face pull','polea'], ['Remo con banda','banda'], ['Superman en el piso','corporal'] ] },
  hombro: { l:'Hombro', e:'🛡️', lista:[
    ['Press militar con barra','barra'], ['Press de hombro con mancuernas','mancuernas'], ['Press Arnold','mancuernas'], ['Press en máquina de hombro','maquina'],
    ['Elevaciones laterales con mancuernas','mancuernas'], ['Elevaciones laterales en polea','polea'], ['Elevaciones frontales','mancuernas'], ['Pájaros (deltoide posterior)','mancuernas'],
    ['Reverse pec deck','maquina'], ['Face pull con rotación','polea'], ['Remo al mentón agarre ancho','barra'], ['Flexiones pike','corporal'],
    ['Press landmine','barra'], ['Elevaciones en Y con banda','banda'], ['Paseo del granjero con peso arriba','mancuernas'] ] },
  biceps: { l:'Bíceps', e:'💪', lista:[
    ['Curl con barra','barra'], ['Curl con barra Z','barra'], ['Curl alterno con mancuernas','mancuernas'], ['Curl martillo','mancuernas'],
    ['Curl inclinado','mancuernas'], ['Curl concentrado','mancuernas'], ['Curl predicador','maquina'], ['Curl en polea','polea'],
    ['Curl bayesiano en polea','polea'], ['Curl araña','mancuernas'], ['Curl 21s','barra'], ['Curl inverso (antebrazo)','barra'],
    ['Curl con banda','banda'], ['Dominada supina lenta','corporal'], ['Isométrico de bíceps con toalla','corporal'] ] },
  triceps: { l:'Tríceps', e:'🔱', lista:[
    ['Extensión en polea con cuerda','polea'], ['Extensión en polea con barra','polea'], ['Press francés','barra'], ['Extensión sobre la cabeza con mancuerna','mancuernas'],
    ['Extensión sobre la cabeza en polea','polea'], ['Patada de tríceps','mancuernas'], ['Fondos en paralelas','corporal'], ['Fondos en banco','corporal'],
    ['Press banca agarre cerrado','barra'], ['Flexiones diamante','corporal'], ['Extensión a una mano en polea','polea'], ['Máquina de fondos','maquina'],
    ['Extensión con banda','banda'], ['JM press','smith'], ['Flexiones de tríceps en pared','corporal'] ] },
  cuadriceps: { l:'Pierna (cuádriceps)', e:'🦵', lista:[
    ['Sentadilla con barra','barra'], ['Sentadilla frontal','barra'], ['Sentadilla goblet','mancuernas'], ['Prensa de pierna','maquina'],
    ['Hack squat','maquina'], ['Sentadilla en Smith','smith'], ['Sentadilla búlgara','mancuernas'], ['Zancadas caminando','mancuernas'],
    ['Step-up al cajón','mancuernas'], ['Extensión de cuádriceps','maquina'], ['Sentadilla con pausa','barra'], ['Sentadilla a una pierna al cajón','corporal'],
    ['Sentadilla con salto','corporal'], ['Sentadilla isométrica en pared','corporal'], ['Sentadilla con banda','banda'] ] },
  femoral: { l:'Femoral y glúteo', e:'🍑', lista:[
    ['Peso muerto rumano','barra'], ['Peso muerto rumano con mancuernas','mancuernas'], ['Peso muerto a una pierna','mancuernas'], ['Hip thrust con barra','barra'],
    ['Hip thrust en máquina','maquina'], ['Puente de glúteo','corporal'], ['Curl femoral acostado','maquina'], ['Curl femoral sentado','maquina'],
    ['Nórdicos','corporal'], ['Good morning','barra'], ['Patada de glúteo en polea','polea'], ['Hiperextensiones','maquina'],
    ['Kettlebell swing','mancuernas'], ['Puente a una pierna','corporal'], ['Abducción con banda','banda'] ] },
  pantorrilla: { l:'Pantorrilla y tobillo', e:'🦶', lista:[
    ['Elevación de talones de pie en máquina','maquina'], ['Elevación de talones sentado','maquina'], ['Elevación de talones en Smith','smith'], ['Elevación de talones con mancuerna a una pierna','mancuernas'],
    ['Elevación de talones en prensa','maquina'], ['Elevación de talones en escalón','corporal'], ['Saltos de pantorrilla (pogo jumps)','corporal'], ['Caminata en puntas','corporal'],
    ['Caminata en talones (tibial)','corporal'], ['Tibial con banda','banda'], ['Equilibrio a una pierna ojos cerrados','corporal'], ['Saltos laterales cortos','corporal'],
    ['Elevación de talones con rodilla doblada','corporal'], ['Saltar lazo','corporal'], ['Isométrico de pantorrilla','corporal'] ] },
  core: { l:'Core', e:'🔥', lista:[
    ['Plancha frontal','corporal'], ['Plancha lateral','corporal'], ['Dead bug','corporal'], ['Hollow hold','corporal'],
    ['Elevación de piernas colgado','corporal'], ['Rueda abdominal','corporal'], ['Pallof press','polea'], ['Leñador en polea','polea'],
    ['Mountain climbers','corporal'], ['Russian twist','corporal'], ['Bicho bird-dog','corporal'], ['Crunch en polea','polea'],
    ['V-ups','corporal'], ['Copenhagen (aductor)','corporal'], ['Paseo del granjero a una mano','mancuernas'] ] },
  velocidad: { l:'Velocidad y potencia', e:'⚡', lista:[
    ['Sprints de 20 m','corporal'], ['Sprints de 40 m','corporal'], ['Salidas desde el piso','corporal'], ['Saltos al cajón','corporal'],
    ['Salto largo sin impulso','corporal'], ['Saltos con vallas bajas','corporal'], ['Escalera de coordinación','corporal'], ['Skipping alto','corporal'],
    ['Taloneo','corporal'], ['Cambios de dirección 5-10-5','corporal'], ['Lanzamiento de balón medicinal','corporal'], ['Saltos laterales de patinador','corporal'],
    ['Sprint en subida','corporal'], ['Arranques de 10 m con reacción','corporal'], ['Zancadas con salto alternado','corporal'] ] },
  resistencia: { l:'Resistencia y condición', e:'🫀', lista:[
    ['Burpees','corporal'], ['Intervalos 30 s fuerte / 30 s suave','corporal'], ['Saltar lazo','corporal'], ['Trote continuo 20 min','corporal'],
    ['Fartlek (cambios de ritmo)','corporal'], ['Bicicleta estática por intervalos','maquina'], ['Remo ergómetro','maquina'], ['Circuito AMRAP 12 min','corporal'],
    ['EMOM 10 min (burpees + sentadillas)','corporal'], ['Shuttle run (ida y vuelta)','corporal'], ['Escaleras','corporal'], ['Jumping jacks','corporal'],
    ['Thrusters','mancuernas'], ['Tabata 4 min','corporal'], ['Trote a ritmo de partido (6 × 3 min)','corporal'] ] },
  movilidad: { l:'Movilidad y prevención', e:'🧘', lista:[
    ['Movilidad de cadera 90/90','corporal'], ['Estiramiento de flexor de cadera','corporal'], ['Movilidad de tobillo en pared','corporal'], ['Rotaciones de columna torácica','corporal'],
    ['Glúteo medio con banda (monster walk)','banda'], ['Sentadilla profunda sostenida','corporal'], ['Estiramiento de femoral','corporal'], ['Estiramiento de aductores','corporal'],
    ['Puente con marcha','corporal'], ['Terminal knee extension (rodilla)','banda'], ['Spanish squat (rodilla)','banda'], ['Equilibrio en una pierna','corporal'],
    ['Rodillo de espuma','corporal'], ['Gato-camello','corporal'], ['Respiración y estiramiento final','corporal'] ] },
  pliometria: { l:'Pliometría', e:'🚀', lista:[
    // Nivel 1: aprender a aterrizar y rebotar
    ['Aterrizajes controlados (snap down)','corporal',1], ['Saltos de tobillo en el sitio','corporal',1], ['Saltos adelante y atrás sobre línea','corporal',1], ['Saltos laterales sobre línea','corporal',1],
    ['Saltos al cajón bajo (30 cm)','corporal',1], ['Salto vertical con contramovimiento','corporal',1], ['Saltos en estrella','corporal',1], ['Power skips (skips de potencia)','corporal',1],
    ['Saltos de tijera en el sitio','corporal',1], ['Squat jump con pausa abajo','corporal',1],
    // Nivel 2: más altura, distancia y una pierna
    ['Saltos al cajón alto (50–60 cm)','corporal',2], ['Saltos largos consecutivos (3 seguidos)','corporal',2], ['Saltos a una pierna en el sitio','corporal',2], ['Saltos a una pierna hacia adelante (hops)','corporal',2],
    ['Saltos laterales a una pierna','corporal',2], ['Saltos sobre vallas consecutivos','corporal',2], ['Bounding (zancadas largas saltando)','corporal',2], ['Saltos de patinador con pausa','corporal',2],
    ['Saltos con giro de 90°','corporal',2], ['Lanzamiento rotacional de balón medicinal','mancuernas',2], ['Slam de balón medicinal','mancuernas',2], ['Flexiones pliométricas con manos a step','corporal',2],
    // Nivel 3: reactivo y explosivo (solo con buena base y rodilla sin dolor)
    ['Saltos en profundidad (drop jumps)','corporal',3], ['Depth jump: caer y saltar al máximo','corporal',3], ['Saltos con giro de 180°','corporal',3], ['Saltos a una pierna sobre vallas','corporal',3],
    ['Bounding a una pierna','corporal',3], ['Salto al cajón a una pierna','corporal',3], ['Salto largo + sprint de 10 m','corporal',3], ['Tuck jumps (rodillas al pecho)','corporal',3] ] },
}

// Qué grupos trabaja cada sesión del plan semanal (las letras de Ejercicios.js)
export const SESION_GRUPOS = {
  A: { titulo:'pecho, hombro y tríceps', fuerza:['pecho', 'hombro', 'triceps'], atletico:'velocidad' },
  B: { titulo:'espalda y bíceps',        fuerza:['espalda', 'biceps'],          atletico:'resistencia' },
  S: { titulo:'tren superior',           fuerza:['pecho', 'espalda', 'hombro'], atletico:'resistencia' },
  P: { titulo:'pierna y glúteo',         fuerza:['cuadriceps', 'femoral', 'pantorrilla'], atletico:'velocidad', plio:true },
  Q: { titulo:'prevención y core',       fuerza:['movilidad', 'femoral'],       atletico:'velocidad', plio:true },
  F: { titulo:'cuerpo completo',         fuerza:['cuadriceps', 'espalda', 'hombro'], atletico:'resistencia', plio:true },
}

export const CALENTAMIENTO = ['5 min de trote suave o bicicleta', 'Movilidad de cadera, tobillo y hombros', '2 series ligeras del primer ejercicio']

// Pruebas de récord: mayor = mejor, salvo las de tiempo donde menos es mejor
export const PRUEBAS = [
  { id:'abs1',      l:'Abdominales en 1 min',      u:'reps', mejor:'max', e:'🔥' },
  { id:'flex',      l:'Flexiones seguidas',        u:'reps', mejor:'max', e:'💪' },
  { id:'flex1',     l:'Flexiones en 1 min',        u:'reps', mejor:'max', e:'💪' },
  { id:'domi',      l:'Dominadas seguidas',        u:'reps', mejor:'max', e:'🦅' },
  { id:'plancha',   l:'Plancha frontal',           u:'seg',  mejor:'max', e:'🧱' },
  { id:'burpee1',   l:'Burpees en 1 min',          u:'reps', mejor:'max', e:'🫀' },
  { id:'sentadi1',  l:'Sentadillas en 1 min',      u:'reps', mejor:'max', e:'🦵' },
  { id:'lazo1',     l:'Saltos de lazo en 1 min',   u:'reps', mejor:'max', e:'🪢' },
  { id:'sprint30',  l:'Sprint 30 m',               u:'seg',  mejor:'min', e:'⚡' },
  { id:'saltolargo',l:'Salto largo sin impulso',   u:'cm',   mejor:'max', e:'🐸' },
  { id:'agilidad',  l:'Agilidad 5-10-5',           u:'seg',  mejor:'min', e:'🔀' },
  { id:'cooper',    l:'Cooper: metros en 12 min',  u:'m',    mejor:'max', e:'🏃' },
]

export const FRASES = [
  'Las máquinas no se hacen en un día: se hacen un día a la vez.',
  'El core es tu centro. Si el centro es fuerte, todo lo demás responde.',
  'Nadie va a correr por ti en el minuto 85. Hoy se entrena para ese minuto.',
  'La disciplina es elegir lo que quieres más por encima de lo que quieres ahora.',
  'Velocidad es fuerza aplicada rápido. Hoy construimos las dos.',
  'Hoy cuenta. Mañana también. Así se construye un atleta.',
  'Tu cuerpo escucha todo lo que haces. Dale algo bueno que contar.',
  'No es motivación, es costumbre. Ponte los tenis y empieza.',
  'El cansancio es temporal; la condición que ganas hoy se queda.',
  'Entrena como capitán: primero el ejemplo, después las palabras.',
  'Un récord no se rompe el día de la prueba, se rompe en cada sesión.',
  'Lo que comes hoy es el músculo y la energía de mañana.',
  'El que respira bien, corre más. El que se cuida, juega más años.',
  'Pequeño progreso todos los días. Eso es lo que hace a una máquina.',
  'Hoy no se negocia: se cumple.',
]

// Para que la rutina cambie cada día pero sea la misma si recargas la página
export const semilla = (texto) => [...String(texto)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
// ─── Running: 3 días por semana (intervalos → tempo → fondo), sube cada semana ───
export const RUNNING = {
  intervalos: { l:'Intervalos', e:'⚡', foco:'Velocidad y potencia aeróbica' },
  tempo:      { l:'Tempo',      e:'🔥', foco:'Aguantar un ritmo fuerte más tiempo' },
  fondo:      { l:'Fondo',      e:'🫀', foco:'Base aeróbica: correr más tiempo sin parar' },
}
export function sesionRunning(tipo, semana = 1, suave = false) {
  const w = Math.max(1, semana), sube = (a, paso, max) => Math.min(max, a + paso * (w - 1))
  if (suave) return { titulo:'Rodaje suave (mañana hay partido)', pasos:['20 min trote muy suave, que puedas hablar', '4 aceleraciones de 15 s al final', 'Estiramiento 5 min'], minutos:25 }
  if (tipo === 'intervalos') {
    const reps = sube(6, 1, 12), fuerte = w > 4 ? '1 min 30 s' : '1 min'
    return { titulo:`${reps} × ${fuerte} fuerte`, pasos:['10 min trote suave + skipping y taloneo', `${reps} repeticiones de ${fuerte} a ritmo fuerte (8 de 10), con 1 min caminando o trotando suave entre cada una`, '8 min trote suave y estiramiento'], minutos: 18 + reps * (w > 4 ? 2.5 : 2) }
  }
  if (tipo === 'tempo') {
    const t = sube(15, 2, 35)
    return { titulo:`${t} min a ritmo tempo`, pasos:['10 min trote suave', `${t} min a ritmo cómodo-duro (7 de 10): puedes decir frases cortas, no conversar`, '5 min trote suave y estiramiento'], minutos: t + 15 }
  }
  const t = sube(25, 4, 70)
  return { titulo:`${t} min de fondo`, pasos:[`${t} min a ritmo suave y constante (5 de 10), que puedas conversar`, 'Si te cansas, camina 1 min y sigue: lo importante es el tiempo', 'Estiramiento 5–10 min'], minutos: t + 8 }
}
// Ritmos de running a partir de tu 5K (o de tu prueba de Cooper). Devuelve min/km.
export const LUGARES_DEPORTE = {
  partido: ['Cancha La Enseñanza', 'Cancha sintética', 'Estadio / cancha 11'],
  running: ['Malecón de Barranquilla', 'Ciénaga de Mallorquín', 'Trote urbano', 'Pista atlética'],
}
export const FORMATOS = ['Fútbol 5', 'Fútbol 7', 'Fútbol 8', 'Fútbol 9', 'Fútbol 11']
export function ritmos({ min5k, cooper } = {}) {
  let p = Number(min5k) > 0 ? Number(min5k) / 5 : Number(cooper) > 0 ? (12 / (Number(cooper) / 1000)) * 1.06 : null
  if (!p) return null
  return { base: p, facil: [p + 1.3, p + 1.9], tempo: [p + 0.25, p + 0.45], intervalos: [p - 0.25, p] }
}
export const pace = m => { const t = Math.round(m * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }