// Fictitious participants and assignments; no network import or real user data.
const roles = [
  'president',
  'treasures',
  'gems',
  'reading',
  'school',
  'livingSpeech',
  'bookConductor',
  'bookReader',
  'finalPrayer',
]
const participants = [
  ['m1', 'Carlos Alejandro Fernández de los Ríos', 'M'],
  ['m2', 'Diego Martín Salcedo', 'M'],
  ['m3', 'Javier Manuel de la Fuente', 'M'],
  ['f1', 'Ana María Fernández de los Ríos', 'F'],
  ['f2', 'Beatriz Isabel de la Fuente', 'F'],
  ['f3', 'Clara Lucía del Valle', 'F'],
].map(([id, name, gender]) => ({
  id,
  name,
  gender,
  hidden: false,
  eligibleRoles: gender === 'M' ? roles : ['school'],
}))
const week = {
  date: '7-13 De Diciembre',
  songs: [1, 2, 3],
  assignedReading: 'ISAÍAS 1-2',
  presidentId: 'm1',
  treasures: {
    title:
      'Un título completo de una asignación bastante largo para comprobar su lectura en pantallas pequeñas',
    duration: 10,
    participantId: 'm1',
  },
  gems: { title: 'Busquemos perlas escondidas', duration: 10, participantId: null },
  reading: { title: 'Lectura', duration: 4, participantId: 'm3' },
  school: [
    {
      title: 'Empiece conversaciones con una persona que tiene muchas preguntas sobre el futuro',
      duration: 3,
      conductorId: 'f1',
      studentId: 'f2',
    },
    { title: 'Haga revisitas', duration: 4, conductorId: null, studentId: null },
    { title: 'Discurso', duration: 5, conductorId: null },
  ],
  livingSpeeches: [
    {
      title: 'Necesidades locales y cómo podemos ayudarnos unos a otros',
      duration: 15,
      participantId: 'm1',
    },
  ],
  bookConductorId: 'm2',
  bookReaderId: 'm3',
  finalPrayerId: null,
}
const history = participants.flatMap((p, i) =>
  Array.from({ length: 4 }, (_, j) => ({
    id: `history-${p.id}-${j}`,
    programId: 'history-program',
    slotKey: `0:school:${i}:conductor`,
    participantIds: [p.id],
    assignmentRole: 'school',
    assignmentTitle: `Parte anterior ${i + 1} con un título largo para verificar el desplazamiento del historial completo`,
    weekDate: '23-29 De Noviembre',
    calendarOrder: Date.UTC(2026, 10, 23),
    chronologicalOrder: i * 4 + j,
    updatedAt: Date.UTC(2026, 10, 23),
  })),
)
export const fixture = {
  participants,
  week,
  history,
  storage: {
    'meetingProgram:v2': {
      id: 'fictional-program',
      createdAt: Date.UTC(2026, 11, 1),
      calendarYear: 2026,
      weeks: [
        week,
        { ...structuredClone(week), date: '14-20 De Diciembre' },
        { ...structuredClone(week), date: '21-27 De Diciembre' },
      ],
    },
    'participants:v2': participants,
    'assignmentHistory:v2': history,
  },
}
