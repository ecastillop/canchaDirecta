export interface GuiaFaq {
  pregunta: string;
  respuesta: string;
}

export interface GuiaModulo {
  titulo: string;
  icono: string;
  subtitulo: string;
  pasos: string[];
  consideraciones: string[];
  faqs: GuiaFaq[];
}

export const GUIAS_MODULOS: Record<string, GuiaModulo> = {
  resumen: {
    titulo: 'Gestión de Espacios y Canchas',
    icono: 'grid',
    subtitulo: 'Administra tus sedes deportivas, canchas y cocheras asociadas.',
    pasos: [
      '1. Si tienes varias sedes, usa "+ Nuevo espacio" para registrarlas.',
      '2. Selecciona la sede activa en la cuadrícula de "Mis Espacios".',
      '3. Registra las Canchas de esa sede con su precio base y capacidad.',
      '4. Si ofreces estacionamiento opcional, agrega tus Cocheras con su tarifa.',
      '5. Pasa al módulo Agenda para habilitar los horarios de atención al cliente.',
    ],
    consideraciones: [
      'Una cancha recién creada no estará disponible en el catálogo público hasta que tenga horarios en Agenda.',
      'Al dar de baja una cochera, se desactiva y deja de ofrecerse de inmediato a clientes.',
      'Puedes administrar múltiples establecimientos bajo una misma cuenta de propietario.',
    ],
    faqs: [
      {
        pregunta: '¿Por qué mi cancha no aparece en el catálogo?',
        respuesta:
          'Verifica que la cancha esté en estado ACTIVA y que hayas configurado al menos un horario semanal en la sección Agenda.',
      },
      {
        pregunta: '¿Puedo tener precios distintos por horario o día?',
        respuesta:
          'Sí, en la sección Agenda puedes asignar precios diferenciados por día o rango horario.',
      },
    ],
  },
  agenda: {
    titulo: 'Agenda, Horarios y Bloqueos',
    icono: 'calendar',
    subtitulo: 'Configura las franjas de juego y bloquea horarios por mantenimiento.',
    pasos: [
      '1. Selecciona la cancha que deseas configurar en el menú superior.',
      '2. Agrega el Horario Semanal Recurrente (días y horas habituales en que abre).',
      '3. Usa "Bloqueos y excepciones" para días específicos por lluvia, mantenimiento o festivos.',
    ],
    consideraciones: [
      'El horario semanal recurrente se repite de forma perpetua todas las semanas.',
      'Los bloqueos operativos inhabilitan el cupo: la franja se mostrará como Bloqueada/Mantenimiento en el calendario público y nadie podrá reservarla.',
      'Si necesitas un horario puntual para una fecha festiva o torneo, puedes usar excepciones puntuales sin alterar la rutina semanal.',
    ],
    faqs: [
      {
        pregunta: '¿Qué pasa si configuro un bloqueo sobre una reserva existente?',
        respuesta:
          'El sistema te advertirá si existe una reserva confirmada en ese tramo para que coordines con el cliente antes de bloquear.',
      },
      {
        pregunta: '¿Los bloqueos se cobran al cliente?',
        respuesta:
          'No, los bloqueos son cierres operativos internos para mantenimiento, limpieza o eventos privados del local.',
      },
    ],
  },
  reservas: {
    titulo: 'Gestión de Reservas Recibidas',
    icono: 'ticket',
    subtitulo: 'Atención de solicitudes de reserva, confirmaciones y cancelaciones.',
    pasos: [
      '1. Revisa las solicitudes entrantes en la pestaña "Pendientes".',
      '2. Verifica el pago adjunto (medio y código de operación).',
      '3. Presiona "Confirmar" para asegurar el cupo del cliente.',
      '4. Si no puedes atender la reserva, pulsa "Rechazar" (libera el cupo y activa reembolso).',
    ],
    consideraciones: [
      'IMPORTANTE: Confirmar una reserva pagada es requisito indispensable para que pueda entrar en tu módulo de Liquidaciones.',
      'Una reserva en estado PENDIENTE no puede liquidarse hasta que sea confirmada por ti.',
      'Al rechazar una reserva con pago aprobado, la plataforma reembolsa el importe total al cliente de acuerdo con la política de devoluciones.',
    ],
    faqs: [
      {
        pregunta: '¿Cuánto tiempo tengo para confirmar una reserva?',
        respuesta:
          'Se recomienda confirmar lo antes posible para garantizar la asistencia del cliente.',
      },
      {
        pregunta: '¿Puedo revocar una reserva ya confirmada?',
        respuesta:
          'Sí, si surge un imprevisto mayor puedes revocarla. El sistema notificará al titular e iniciará el proceso de devolución.',
      },
    ],
  },
  liquidaciones: {
    titulo: 'Liquidaciones de Ingresos',
    icono: 'wallet',
    subtitulo: 'Genera el corte de ingresos recaudados por reservas pagadas y confirmadas.',
    pasos: [
      '1. Ve a la sección Reservas y confirma todas las reservas pagadas que se jugaron o jugarán.',
      '2. Regresa a Liquidaciones e ingresa el rango de fechas (Desde / Hasta) que cubra la FECHA DEL PARTIDO.',
      '3. Haz clic en "Generar liquidación". El servidor calculará el bruto, la comisión de la plataforma y tu importe neto.',
    ],
    consideraciones: [
      'REGLA CLAVE: Solo entran reservas con pago APROBADO y estado CONFIRMADA o FINALIZADA.',
      'Si la reserva fue pagada pero aún no la confirmaste en "Reservas", el generador NO la incluirá.',
      'El rango de fechas evalúa la fecha del horario reservado (inicio), no la fecha en que se hizo el pago.',
      'Cada reserva se liquida exactamente una vez; las ya liquidadas quedan bloqueadas para futuros cortes.',
    ],
    faqs: [
      {
        pregunta: '¿Por qué me aparece "No hay reservas pagadas y confirmadas"?',
        respuesta:
          'Comprueba que: 1) Hayas hecho clic en "Confirmar" en la pestaña Reservas. 2) La fecha del partido esté dentro del rango Desde/Hasta que ingresaste.',
      },
      {
        pregunta: '¿Cómo recibo el pago neto liquidado?',
        respuesta:
          'Administración procesa las liquidaciones generadas en estado PENDIENTE y realiza la transferencia bancaria al número de cuenta registrado.',
      },
    ],
  },
  promociones: {
    titulo: 'Cupones y Promociones',
    icono: 'receipt',
    subtitulo: 'Crea códigos de descuento para atraer más clientes a tus canchas.',
    pasos: [
      '1. Crea un código promocional fácil de recordar (ej. PROMO10).',
      '2. Define el porcentaje de descuento o monto fijo en soles.',
      '3. Asocia la promoción a una o más canchas de tu establecimiento.',
      '4. Opcionalmente fija un límite máximo de canjes totales o por usuario.',
    ],
    consideraciones: [
      'El descuento se aplica al momento de confirmar la reserva en la pasarela de pagos.',
      'Los cupones expirados o que alcanzaron el límite de canjes se desactivan automáticamente.',
    ],
    faqs: [
      {
        pregunta: '¿Quién asume el costo del descuento?',
        respuesta:
          'El descuento se resta del precio base de la cancha fijado por el establecimiento.',
      },
    ],
  },
  metricas: {
    titulo: 'Métricas de Desempeño',
    icono: 'chart',
    subtitulo: 'Analiza la rentabilidad, ocupación y horas punta de tus canchas.',
    pasos: [
      '1. Observa el porcentaje de ocupación promedio semanal.',
      '2. Identifica cuáles son las canchas y horarios con mayor demanda.',
      '3. Revisa la proyección de ingresos brutos acumulados.',
    ],
    consideraciones: [
      'Las métricas se calculan en tiempo real a partir de las reservas confirmadas.',
      'Úsalas para ajustar tarifas en horas valle o abrir más cupos en fines de semana.',
    ],
    faqs: [],
  },
  actividades: {
    titulo: 'Pichangas y Actividades Públicas',
    icono: 'spark',
    subtitulo: 'Organiza partidos abiertos donde jugadores individuales pagan por cupo.',
    pasos: [
      '1. Publica una actividad seleccionando cancha, fecha y hora.',
      '2. Define el número máximo de participantes y la cuota individual.',
      '3. Los jugadores se inscriben desde la app y tú gestionas la asistencia.',
    ],
    consideraciones: [
      'Una vez alcanzado el cupo máximo, la actividad se cierra automáticamente.',
    ],
    faqs: [],
  },
};
