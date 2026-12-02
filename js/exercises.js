/* Ejercicios y rutina de 5 días (gimnasio y casa).
   Las imágenes vienen de Free Exercise DB (dominio público, licencia Unlicense):
   https://github.com/yuhonas/free-exercise-db — cada ejercicio tiene 2 fotos (inicio y final),
   que la app alterna como una pequeña animación. */
'use strict';
const EX_IMG = id => [0, 1].map(i => `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${id}/${i}.jpg`);

// id: { n: nombre, img: id de la base de imágenes, m: músculos, t: tipo ('reps' | 'time'), steps: pasos }
const EXERCISES = {
  bench: { n: 'Press de banca con barra', img: 'Barbell_Bench_Press_-_Medium_Grip', m: 'Pecho, tríceps, hombro', steps: [
    'Acuéstate en el banco con los ojos bajo la barra y los pies firmes en el piso.',
    'Agarra la barra un poco más ancho que los hombros; junta los omóplatos y saca el pecho.',
    'Baja la barra controlada hasta la parte baja del pecho (codos a ~45°).',
    'Empuja hacia arriba sin despegar glúteos ni hombros del banco. Exhala al subir.'] },
  inclineDb: { n: 'Press inclinado con mancuernas', img: 'Incline_Dumbbell_Press', m: 'Pecho superior, hombro', steps: [
    'Banco a 30–45°. Siéntate con una mancuerna en cada muslo y súbelas al recostarte.',
    'Empieza con las mancuernas a la altura del pecho, palmas hacia adelante.',
    'Empuja hacia arriba y un poco hacia adentro hasta casi juntarlas.',
    'Baja lento (2–3 s) hasta sentir el estiramiento en el pecho.'] },
  flyes: { n: 'Aperturas con mancuernas', img: 'Dumbbell_Flyes', m: 'Pecho', steps: [
    'Acostado en banco plano, mancuernas arriba con los codos un poco doblados.',
    'Abre los brazos en arco hasta que los codos queden a la altura del pecho.',
    'Cierra el arco apretando el pecho, como si abrazaras un árbol.',
    'No bajes más allá de lo cómodo para el hombro.'] },
  pushdown: { n: 'Extensión de tríceps en polea (cuerda)', img: 'Triceps_Pushdown_-_Rope_Attachment', m: 'Tríceps', steps: [
    'De pie frente a la polea alta, agarra la cuerda con los codos pegados al cuerpo.',
    'Empuja hacia abajo hasta estirar los brazos, separando un poco la cuerda al final.',
    'Sube despacio hasta que los antebrazos queden paralelos al piso.',
    'Solo se mueven los antebrazos: codos fijos.'] },
  dips: { n: 'Fondos en paralelas', img: 'Dips_-_Triceps_Version', m: 'Tríceps, pecho', steps: [
    'Sujétate en las paralelas con los brazos estirados y el cuerpo recto.',
    'Baja doblando los codos hasta ~90°, con el torso casi vertical.',
    'Empuja hasta estirar los brazos de nuevo.',
    'Si es muy difícil, usa la máquina asistida o haz fondos en banco.'] },
  pushups: { n: 'Flexiones (lagartijas)', img: 'Pushups', m: 'Pecho, tríceps, hombro', steps: [
    'Manos un poco más anchas que los hombros, cuerpo recto de cabeza a talones.',
    'Baja el pecho hasta casi tocar el piso, codos a ~45° del cuerpo.',
    'Empuja el piso para subir sin dejar caer la cadera.',
    'Más fácil: apoya las rodillas o las manos en una mesa/sofá.'] },
  inclinePush: { n: 'Flexiones inclinadas', img: 'Incline_Push-Up', m: 'Pecho inferior, tríceps', steps: [
    'Apoya las manos en una mesa, sofá o escalón firme.',
    'Cuerpo recto; baja el pecho hacia el borde.',
    'Empuja hasta estirar los brazos.',
    'Cuanto más baja la superficie, más difícil.'] },
  declinePush: { n: 'Flexiones declinadas', img: 'Decline_Push-Up', m: 'Pecho superior, hombro', steps: [
    'Pies en una silla o sofá, manos en el piso.',
    'Mantén el abdomen apretado y el cuerpo recto.',
    'Baja controlado y empuja hacia arriba.',
    'Es más difícil que la flexión normal: haz menos repeticiones si hace falta.'] },
  benchDips: { n: 'Fondos en silla o banco', img: 'Bench_Dips', m: 'Tríceps', steps: [
    'Manos en el borde de una silla firme detrás de ti, dedos hacia adelante.',
    'Piernas estiradas (más difícil) o dobladas (más fácil).',
    'Baja doblando los codos hacia atrás hasta ~90°.',
    'Empuja para subir sin encoger los hombros.'] },
  closePush: { n: 'Flexiones cerradas', img: 'Close-Grip_Push-Up_off_of_a_Dumbbell', m: 'Tríceps, pecho', steps: [
    'Manos juntas bajo el pecho (o sobre una mancuerna).',
    'Codos pegados al cuerpo al bajar.',
    'Empuja hasta estirar los brazos.',
    'Apoya las rodillas si hace falta.'] },
  latPull: { n: 'Jalón al pecho', img: 'Wide-Grip_Lat_Pulldown', m: 'Espalda (dorsales), bíceps', steps: [
    'Siéntate con las rodillas bajo el soporte y agarra la barra ancho.',
    'Saca el pecho e inclínate un poco hacia atrás.',
    'Jala la barra hacia la parte alta del pecho llevando los codos hacia abajo.',
    'Sube despacio hasta estirar los brazos.'] },
  cableRow: { n: 'Remo sentado en polea', img: 'Seated_Cable_Rows', m: 'Espalda media, bíceps', steps: [
    'Siéntate con la espalda recta y las rodillas un poco dobladas.',
    'Jala el agarre hacia el abdomen juntando los omóplatos.',
    'Pausa un segundo y regresa estirando los brazos.',
    'No balancees el torso: la espalda se queda quieta.'] },
  dbRow: { n: 'Remo con mancuerna a una mano', img: 'One-Arm_Dumbbell_Row', m: 'Espalda, bíceps', steps: [
    'Apoya una rodilla y una mano en el banco (o en una silla), espalda plana.',
    'Con la otra mano sujeta la mancuerna con el brazo estirado.',
    'Sube la mancuerna hacia la cadera llevando el codo atrás.',
    'Baja controlado. Cambia de lado.'] },
  bbRow: { n: 'Remo con barra', img: 'Bent_Over_Barbell_Row', m: 'Espalda, glúteos', steps: [
    'Inclínate desde la cadera con la espalda recta y rodillas suaves.',
    'Jala la barra hacia el ombligo.',
    'Baja estirando los brazos sin redondear la espalda.',
    'Si te duele la espalda baja, usa el remo en polea.'] },
  facePull: { n: 'Face pull', img: 'Face_Pull', m: 'Hombro posterior, espalda alta', steps: [
    'Polea alta con cuerda. Agarra con las palmas hacia abajo.',
    'Jala hacia la cara separando las manos, codos altos.',
    'Aprieta los omóplatos al final.',
    'Regresa lento.'] },
  curl: { n: 'Curl de bíceps con mancuernas', img: 'Dumbbell_Bicep_Curl', m: 'Bíceps', steps: [
    'De pie, mancuernas a los lados con las palmas hacia adelante.',
    'Sube doblando los codos sin moverlos del costado.',
    'Aprieta arriba y baja en 2–3 segundos.',
    'Sin balancear el cuerpo.'] },
  hammer: { n: 'Curl martillo', img: 'Hammer_Curls', m: 'Bíceps, antebrazo', steps: [
    'Mancuernas a los lados con las palmas mirándose (agarre neutro).',
    'Sube doblando los codos, sin girar la muñeca.',
    'Baja controlado.',
    'En casa sirven botellas o galones de agua.'] },
  invRow: { n: 'Remo invertido (bajo una mesa)', img: 'Inverted_Row', m: 'Espalda, bíceps', steps: [
    'Acuéstate bajo una mesa muy firme y agarra el borde.',
    'Cuerpo recto, talones en el piso.',
    'Jala el pecho hacia el borde de la mesa.',
    'Baja despacio. Comprueba antes que la mesa aguante tu peso.'] },
  superman: { n: 'Superman', img: 'Superman', m: 'Espalda baja, glúteos', steps: [
    'Acostado boca abajo, brazos estirados al frente.',
    'Levanta brazos y piernas a la vez unos centímetros.',
    'Aguanta 2 segundos arriba.',
    'Baja controlado.'] },
  pullups: { n: 'Dominadas', img: 'Pullups', m: 'Espalda, bíceps', steps: [
    'Cuélgate de la barra con agarre algo más ancho que los hombros.',
    'Jala llevando el pecho hacia la barra.',
    'Baja hasta estirar los brazos.',
    'Si no puedes aún, usa banda elástica o haz solo la bajada lenta.'] },
  squat: { n: 'Sentadilla con barra', img: 'Barbell_Squat', m: 'Piernas, glúteos', steps: [
    'Barra sobre la parte alta de la espalda, pies al ancho de los hombros.',
    'Baja como si te sentaras atrás, pecho arriba y rodillas siguiendo las puntas.',
    'Baja hasta que los muslos queden paralelos al piso (o lo que tu movilidad permita).',
    'Sube empujando con todo el pie.'] },
  legPress: { n: 'Prensa de piernas', img: 'Leg_Press', m: 'Cuádriceps, glúteos', steps: [
    'Espalda y cadera bien apoyadas, pies al ancho de los hombros en la plataforma.',
    'Quita los seguros y baja doblando las rodillas hasta ~90°.',
    'Empuja sin bloquear las rodillas al final.',
    'No despegues la cadera del asiento.'] },
  rdl: { n: 'Peso muerto rumano', img: 'Romanian_Deadlift', m: 'Isquiotibiales, glúteos', steps: [
    'De pie con la barra o mancuernas frente a los muslos.',
    'Lleva la cadera atrás con rodillas suaves, la barra rozando las piernas.',
    'Baja hasta sentir el estiramiento atrás del muslo, espalda recta.',
    'Sube apretando los glúteos.'] },
  legCurl: { n: 'Curl femoral acostado', img: 'Lying_Leg_Curls', m: 'Isquiotibiales', steps: [
    'Acuéstate boca abajo con el rodillo sobre los tobillos.',
    'Dobla las rodillas llevando los talones hacia los glúteos.',
    'Baja despacio.',
    'No levantes la cadera del banco.'] },
  legExt: { n: 'Extensión de piernas', img: 'Leg_Extensions', m: 'Cuádriceps', steps: [
    'Sentado, el rodillo sobre los tobillos y la rodilla alineada con el eje de la máquina.',
    'Estira las piernas por completo.',
    'Aguanta 1 segundo arriba y baja lento.',
    'Peso moderado: cuida las rodillas.'] },
  calf: { n: 'Elevación de talones', img: 'Standing_Calf_Raises', m: 'Pantorrillas', steps: [
    'De pie con la punta de los pies en un escalón.',
    'Sube lo más alto que puedas sobre las puntas.',
    'Baja hasta estirar los talones por debajo del escalón.',
    'Movimiento lento y completo.'] },
  bwSquat: { n: 'Sentadilla con peso corporal', img: 'Bodyweight_Squat', m: 'Piernas, glúteos', steps: [
    'Pies al ancho de los hombros, brazos al frente.',
    'Baja llevando la cadera atrás, pecho arriba.',
    'Baja hasta donde controles con la espalda recta.',
    'Sube empujando con los talones.'] },
  goblet: { n: 'Sentadilla goblet', img: 'Goblet_Squat', m: 'Piernas, glúteos, core', steps: [
    'Sujeta una mancuerna, mochila o galón pegado al pecho.',
    'Baja en sentadilla manteniendo el pecho erguido.',
    'Los codos pasan por dentro de las rodillas abajo.',
    'Sube empujando el piso.'] },
  lunges: { n: 'Zancadas', img: 'Dumbbell_Lunges', m: 'Piernas, glúteos', steps: [
    'Da un paso largo al frente.',
    'Baja hasta que ambas rodillas estén a ~90°, la de atrás casi tocando el piso.',
    'Empuja con el pie de adelante para regresar.',
    'Alterna piernas. Sin peso en casa, o con mochila.'] },
  splitSquat: { n: 'Sentadilla búlgara', img: 'Split_Squats', m: 'Piernas, glúteos', steps: [
    'Pie de atrás apoyado en una silla o sofá.',
    'Baja la rodilla de atrás hacia el piso con el torso erguido.',
    'Sube empujando con la pierna de adelante.',
    'Haz todas las reps de un lado y luego el otro.'] },
  glute: { n: 'Puente de glúteos', img: 'Butt_Lift_Bridge', m: 'Glúteos, isquiotibiales', steps: [
    'Acostado boca arriba, rodillas dobladas y pies en el piso.',
    'Sube la cadera apretando los glúteos hasta formar una línea recta.',
    'Aguanta 2 segundos arriba.',
    'Baja controlado.'] },
  hipThrust: { n: 'Hip thrust con barra', img: 'Barbell_Hip_Thrust', m: 'Glúteos', steps: [
    'Espalda alta apoyada en el banco, barra sobre la cadera (con almohadilla).',
    'Sube la cadera hasta alinear el torso con los muslos.',
    'Aprieta los glúteos arriba 1 segundo.',
    'Baja sin tocar el piso del todo.'] },
  stepUp: { n: 'Subidas al escalón', img: 'Dumbbell_Step_Ups', m: 'Piernas, glúteos', steps: [
    'Frente a un escalón o silla firme.',
    'Sube un pie y empuja con esa pierna hasta quedar arriba.',
    'Baja controlado con la misma pierna.',
    'Alterna o haz todas de un lado.'] },
  shoulderPress: { n: 'Press de hombro con mancuernas', img: 'Dumbbell_Shoulder_Press', m: 'Hombros, tríceps', steps: [
    'Sentado con respaldo, mancuernas a la altura de las orejas.',
    'Empuja hacia arriba hasta casi estirar los brazos.',
    'Baja controlado a la altura de las orejas.',
    'No arquees la espalda baja.'] },
  lateral: { n: 'Elevaciones laterales', img: 'Side_Lateral_Raise', m: 'Hombro lateral', steps: [
    'De pie, mancuernas a los lados, codos un poco doblados.',
    'Sube los brazos hacia los lados hasta la altura de los hombros.',
    'Baja en 2–3 segundos.',
    'Poco peso y buena técnica: no uses impulso.'] },
  uprightRow: { n: 'Remo al mentón', img: 'Standing_Dumbbell_Upright_Row', m: 'Hombros, trapecio', steps: [
    'Mancuernas frente a los muslos.',
    'Súbelas pegadas al cuerpo llevando los codos hacia arriba y afuera.',
    'Para a la altura del pecho.',
    'Baja controlado.'] },
  plank: { n: 'Plancha', img: 'Plank', m: 'Core', t: 'time', steps: [
    'Apoya antebrazos y puntas de los pies; codos bajo los hombros.',
    'Cuerpo recto: aprieta abdomen y glúteos.',
    'Respira normal y aguanta el tiempo indicado.',
    'Si cae la cadera, descansa y vuelve.'] },
  legRaise: { n: 'Elevación de piernas', img: 'Flat_Bench_Lying_Leg_Raise', m: 'Abdomen bajo', steps: [
    'Acostado boca arriba, manos bajo los glúteos o agarrando el banco.',
    'Sube las piernas estiradas hasta 90°.',
    'Baja despacio sin tocar el piso.',
    'La espalda baja pegada al suelo.'] },
  russian: { n: 'Giros rusos', img: 'Russian_Twist', m: 'Oblicuos', steps: [
    'Sentado, rodillas dobladas, torso inclinado atrás ~45°.',
    'Gira el torso de un lado al otro tocando el piso con las manos.',
    'Pies en el piso (fácil) o elevados (difícil).',
    'Cuenta cada lado como una repetición.'] },
  crunch: { n: 'Abdominales (crunch)', img: 'Crunches', m: 'Abdomen', steps: [
    'Acostado boca arriba, rodillas dobladas, manos en el pecho o tras las orejas.',
    'Sube los hombros del piso apretando el abdomen.',
    'Baja despacio.',
    'No jales el cuello con las manos.'] },
  cableCrunch: { n: 'Crunch en polea', img: 'Cable_Crunch', m: 'Abdomen', steps: [
    'De rodillas frente a la polea alta, cuerda junto a la cabeza.',
    'Enrolla el torso hacia abajo llevando los codos a los muslos.',
    'Regresa despacio.',
    'La cadera no se mueve: trabaja el abdomen.'] },
  deadBug: { n: 'Dead bug', img: 'Dead_Bug', m: 'Core', steps: [
    'Boca arriba, brazos al techo, rodillas a 90° en el aire.',
    'Estira un brazo atrás y la pierna contraria al frente.',
    'Regresa y cambia de lado.',
    'Espalda baja siempre pegada al piso.'] },
  mountain: { n: 'Escaladores', img: 'Mountain_Climbers', m: 'Core, cardio', t: 'time', steps: [
    'Posición de flexión con brazos estirados.',
    'Lleva una rodilla al pecho y cambia rápido de pierna.',
    'Cadera baja y abdomen firme.',
    'Ritmo constante durante el tiempo indicado.'] },
  deadlift: { n: 'Peso muerto', img: 'Barbell_Deadlift', m: 'Cuerpo completo', steps: [
    'Pies bajo la barra, agarra justo fuera de las piernas.',
    'Espalda recta, pecho arriba, cadera más alta que las rodillas.',
    'Empuja el piso y extiende cadera y rodillas a la vez.',
    'Baja la barra controlada pegada a las piernas.'] },
  kbSwing: { n: 'Swing con pesa rusa / mancuerna', img: 'One-Arm_Kettlebell_Swings', m: 'Glúteos, cadera, cardio', steps: [
    'Pies algo más anchos que los hombros, pesa entre las piernas.',
    'Lleva la cadera atrás y luego empújala adelante con fuerza.',
    'La pesa sube por impulso de la cadera hasta el pecho, no por los brazos.',
    'Espalda recta todo el tiempo.'] },
  rope: { n: 'Saltar la cuerda', img: 'Rope_Jumping', m: 'Cardio', t: 'time', steps: [
    'Saltos cortos sobre las puntas de los pies.',
    'Gira la cuerda con las muñecas, codos cerca del cuerpo.',
    'Sin cuerda: imita el movimiento.',
    'Descansa cuando lo necesites.'] },
  treadmill: { n: 'Caminata inclinada / cinta', img: 'Walking_Treadmill', m: 'Cardio', t: 'time', steps: [
    'Cinta con inclinación 8–12 % a paso rápido.',
    'No te agarres de las barras.',
    'Debes poder hablar con algo de esfuerzo (zona 2).',
    'Afuera: caminata rápida o subidas.'] },
  bike: { n: 'Bicicleta estática', img: 'Bicycling_Stationary', m: 'Cardio', t: 'time', steps: [
    'Ajusta el asiento: la rodilla casi estirada abajo.',
    'Ritmo moderado y constante.',
    'Puedes hacer intervalos: 30 s rápido / 60 s suave.',
    'Mantente hidratado.'] },
  walk: { n: 'Caminata rápida', img: 'Walking_Treadmill', m: 'Cardio', t: 'time', steps: [
    'Camina a paso rápido afuera o dentro de casa.',
    'Mueve los brazos y mantén la espalda erguida.',
    'Debes poder hablar pero con esfuerzo.',
    'Si hay escaleras, súbelas y bájalas.'] },
};

// Rutina: series (s), repeticiones o segundos (r), descanso en segundos (rest)
const ROUTINE = [
  { day: 1, name: 'Pecho y tríceps', icon: '💪',
    gym: [['bench', 4, '8-10', 90], ['inclineDb', 3, '10-12', 75], ['flyes', 3, '12-15', 60], ['dips', 3, '8-12', 75], ['pushdown', 3, '12-15', 60], ['treadmill', 1, '15 min', 0]],
    home: [['pushups', 4, '10-15', 60], ['declinePush', 3, '8-12', 60], ['inclinePush', 3, '12-15', 60], ['benchDips', 3, '12-15', 60], ['closePush', 3, '8-12', 60], ['mountain', 3, '30 s', 30]] },
  { day: 2, name: 'Espalda y bíceps', icon: '🦾',
    gym: [['latPull', 4, '10-12', 75], ['cableRow', 3, '10-12', 75], ['dbRow', 3, '10-12', 60], ['facePull', 3, '15', 60], ['curl', 3, '10-12', 60], ['hammer', 3, '12', 60]],
    home: [['invRow', 4, '8-12', 60], ['dbRow', 4, '12-15', 60], ['superman', 3, '15', 45], ['curl', 3, '12-15', 45], ['hammer', 3, '12-15', 45], ['rope', 3, '60 s', 45]] },
  { day: 3, name: 'Piernas y glúteos', icon: '🦵',
    gym: [['squat', 4, '8-10', 120], ['legPress', 3, '10-12', 90], ['rdl', 3, '10', 90], ['legCurl', 3, '12', 60], ['legExt', 3, '12-15', 60], ['calf', 4, '15', 45]],
    home: [['goblet', 4, '15', 60], ['splitSquat', 3, '10 c/l', 60], ['lunges', 3, '12 c/l', 60], ['glute', 3, '15-20', 45], ['stepUp', 3, '12 c/l', 60], ['calf', 4, '20', 30]] },
  { day: 4, name: 'Hombros y core', icon: '🎯',
    gym: [['shoulderPress', 4, '8-10', 90], ['lateral', 3, '12-15', 60], ['facePull', 3, '15', 60], ['uprightRow', 3, '12', 60], ['cableCrunch', 3, '15', 45], ['plank', 3, '45 s', 45]],
    home: [['shoulderPress', 4, '10-12', 60], ['lateral', 4, '15', 45], ['uprightRow', 3, '12-15', 45], ['legRaise', 3, '12-15', 45], ['russian', 3, '20', 45], ['plank', 3, '45 s', 45]] },
  { day: 5, name: 'Cuerpo completo y cardio', icon: '🔥',
    gym: [['deadlift', 4, '6-8', 120], ['bench', 3, '10', 90], ['latPull', 3, '10-12', 75], ['hipThrust', 3, '10-12', 75], ['kbSwing', 3, '15', 60], ['bike', 1, '20 min', 0]],
    home: [['bwSquat', 4, '20', 45], ['pushups', 3, '12-15', 45], ['kbSwing', 3, '15', 45], ['glute', 3, '20', 45], ['mountain', 4, '40 s', 30], ['walk', 1, '25 min', 0]] },
];
