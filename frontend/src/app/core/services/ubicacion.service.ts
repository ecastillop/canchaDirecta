import { Injectable, signal } from '@angular/core';

export interface Coordenadas {
  latitud: number;
  longitud: number;
}

export interface UbicacionUsuario {
  coordenadas: Coordenadas;
  nombre: string;
  origen: 'gps' | 'red' | 'manual';
  precisionM: number | null;
  esEstimada: boolean;
}

/** Coordenadas aproximadas de referencia (centroides) de distritos en Lima y Callao. */
export const COORDENADAS_DISTRITOS: Record<string, Coordenadas> = {
  miraflores: { latitud: -12.1217, longitud: -77.0298 },
  'san isidro': { latitud: -12.0988, longitud: -77.0347 },
  'santiago de surco': { latitud: -12.1408, longitud: -76.9934 },
  surco: { latitud: -12.1408, longitud: -76.9934 },
  'san borja': { latitud: -12.0886, longitud: -77.0019 },
  barranco: { latitud: -12.1492, longitud: -77.021 },
  'la molina': { latitud: -12.0792, longitud: -76.9248 },
  'los olivos': { latitud: -11.9614, longitud: -77.0705 },
  'san miguel': { latitud: -12.0769, longitud: -77.0931 },
  'jesus maria': { latitud: -12.0743, longitud: -77.0475 },
  'jesús maría': { latitud: -12.0743, longitud: -77.0475 },
  'magdalena del mar': { latitud: -12.0911, longitud: -77.0708 },
  magdalena: { latitud: -12.0911, longitud: -77.0708 },
  lince: { latitud: -12.0833, longitud: -77.0361 },
  'pueblo libre': { latitud: -12.0747, longitud: -77.0636 },
  chorrillos: { latitud: -12.1814, longitud: -77.0203 },
  surquillo: { latitud: -12.1122, longitud: -77.0175 },
  'san juan de miraflores': { latitud: -12.1583, longitud: -76.9722 },
  'san juan de lurigancho': { latitud: -11.9792, longitud: -76.9972 },
  comas: { latitud: -11.9333, longitud: -77.05 },
  ate: { latitud: -12.0286, longitud: -76.9189 },
  independencia: { latitud: -11.9833, longitud: -77.05 },
  breña: { latitud: -12.0583, longitud: -77.05 },
  lima: { latitud: -12.0464, longitud: -77.0428 },
  cercado: { latitud: -12.0464, longitud: -77.0428 },
  callao: { latitud: -12.0566, longitud: -77.1181 },
  bellavista: { latitud: -12.0622, longitud: -77.1264 },
  'la perla': { latitud: -12.0694, longitud: -77.1153 },
  'san martin de porres': { latitud: -11.9964, longitud: -77.085 },
  'san martín de porres': { latitud: -11.9964, longitud: -77.085 },
  rimac: { latitud: -12.0306, longitud: -77.0292 },
  rímac: { latitud: -12.0306, longitud: -77.0292 },
  'villa el salvador': { latitud: -12.2111, longitud: -76.9361 },
  'villa maria del triunfo': { latitud: -12.1611, longitud: -76.9389 },
  'villa maría del triunfo': { latitud: -12.1611, longitud: -76.9389 },
};

/** Coordenada por defecto de Lima Metropolitana. */
const COORD_LIMA_DEFAULT: Coordenadas = { latitud: -12.0464, longitud: -77.0428 };

const CLAVE_STORAGE = 'cd_ubicacion_usuario';
const CLAVE_CERCANIA = 'cd_cercania_activa';

@Injectable({ providedIn: 'root' })
export class UbicacionService {
  readonly ubicacion = signal<UbicacionUsuario | null>(this.cargarDeStorage());
  readonly cercaniaHabilitada = signal<boolean>(this.leerCercaniaHabilitada());
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // Si no hay guardada previamente, intentamos auto-detección silenciosa
    if (!this.ubicacion()) {
      void this.detectarUbicacion(false);
    }
  }

  alternarCercania(): boolean {
    const nuevo = !this.cercaniaHabilitada();
    this.cercaniaHabilitada.set(nuevo);
    this.guardarCercaniaHabilitada(nuevo);
    return nuevo;
  }

  setCercaniaHabilitada(valor: boolean): void {
    this.cercaniaHabilitada.set(valor);
    this.guardarCercaniaHabilitada(valor);
  }

  /**
   * Intenta detectar la ubicación usando el sensor/geolocalización del navegador.
   * Si es Ethernet o red fija, detecta la precisión y advierte si es aproximada.
   */
  async detectarUbicacion(mostrarError = true): Promise<boolean> {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      if (mostrarError) {
        this.error.set('Tu navegador no soporta geolocalización. Elige tu distrito manualmente.');
      }
      return false;
    }

    this.cargando.set(true);
    this.error.set(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const accuracy = pos.coords.accuracy ?? null;
          // Si la precisión supera los 2500m suele ser proveedor de red/Ethernet en PC
          const esEstimada = accuracy !== null && accuracy > 2500;
          const distritoCercano = this.distritoMasCercano(lat, lon);

          const data: UbicacionUsuario = {
            coordenadas: { latitud: lat, longitud: lon },
            nombre: distritoCercano ? `Cerca de ${distritoCercano}` : 'Mi ubicación',
            origen: esEstimada ? 'red' : 'gps',
            precisionM: accuracy ? Math.round(accuracy) : null,
            esEstimada,
          };

          this.ubicacion.set(data);
          this.guardarEnStorage(data);
          this.cargando.set(false);
          resolve(true);
        },
        (err) => {
          this.cargando.set(false);
          let msg = 'No se pudo obtener tu ubicación.';
          if (err.code === err.PERMISSION_DENIED) {
            msg = 'Permiso de ubicación denegado. Puedes seleccionar tu distrito manualmente.';
          } else if (err.code === err.TIMEOUT) {
            msg = 'Tiempo de espera agotado al consultar ubicación.';
          }
          if (mostrarError) {
            this.error.set(msg);
          }
          // Si falla y no tenemos nada, usar por defecto Miraflores/Lima
          if (!this.ubicacion()) {
            this.establecerManual('Miraflores');
          }
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 },
      );
    });
  }

  /** Establece manualmente la ubicación basada en el nombre de un distrito o coordenadas. */
  establecerManual(nombreDistrito: string, coordsPersonalizadas?: Coordenadas): void {
    const coords = coordsPersonalizadas ?? this.coordenadasDeDistrito(nombreDistrito);
    const data: UbicacionUsuario = {
      coordenadas: coords,
      nombre: nombreDistrito,
      origen: 'manual',
      precisionM: null,
      esEstimada: false,
    };
    this.ubicacion.set(data);
    this.guardarEnStorage(data);
    this.error.set(null);
  }

  /** Establece coordenadas seleccionadas en el mapa interactivo. */
  establecerCoordenadasManuales(coords: Coordenadas, nombreReferencia?: string): void {
    const distrito =
      nombreReferencia ||
      (this.distritoMasCercano(coords.latitud, coords.longitud)
        ? `Cerca de ${this.distritoMasCercano(coords.latitud, coords.longitud)}`
        : 'Ubicación seleccionada');
    const data: UbicacionUsuario = {
      coordenadas: coords,
      nombre: distrito,
      origen: 'manual',
      precisionM: null,
      esEstimada: false,
    };
    this.ubicacion.set(data);
    this.guardarEnStorage(data);
    this.cercaniaHabilitada.set(true);
    this.guardarCercaniaHabilitada(true);
    this.error.set(null);
  }

  /**
   * Obtiene coordenadas para una cancha o establecimiento. Si no tiene coordenadas explícitas,
   * utiliza el centroide del distrito al que pertenece.
   */
  coordenadasDe(cancha: { latitud?: number | null; longitud?: number | null; distrito?: string }): Coordenadas {
    if (cancha.latitud != null && cancha.longitud != null && (cancha.latitud !== 0 || cancha.longitud !== 0)) {
      return { latitud: cancha.latitud, longitud: cancha.longitud };
    }
    return this.coordenadasDeDistrito(cancha.distrito ?? '');
  }

  /** Retorna las coordenadas de referencia para un distrito conocido. */
  coordenadasDeDistrito(distrito: string): Coordenadas {
    const normalizado = distrito.toLowerCase().trim();
    if (COORDENADAS_DISTRITOS[normalizado]) {
      return COORDENADAS_DISTRITOS[normalizado];
    }
    for (const [clave, coord] of Object.entries(COORDENADAS_DISTRITOS)) {
      if (normalizado.includes(clave) || clave.includes(normalizado)) {
        return coord;
      }
    }
    return COORD_LIMA_DEFAULT;
  }

  /**
   * Calcula la distancia en kilómetros entre dos coordenadas usando la fórmula de Haversine.
   */
  distanciaKm(origen: Coordenadas, destino: Coordenadas): number {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (destino.latitud - origen.latitud) * (Math.PI / 180);
    const dLon = (destino.longitud - origen.longitud) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(origen.latitud * (Math.PI / 180)) *
        Math.cos(destino.latitud * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const dist = R * c;
    return Math.round(dist * 10) / 10;
  }

  /** Encuentra el distrito de referencia más próximo a una latitud/longitud. */
  distritoMasCercano(lat: number, lon: number): string | null {
    let minKm = Infinity;
    let mejor: string | null = null;
    const origen: Coordenadas = { latitud: lat, longitud: lon };
    for (const [nombre, coord] of Object.entries(COORDENADAS_DISTRITOS)) {
      const d = this.distanciaKm(origen, coord);
      if (d < minKm) {
        minKm = d;
        mejor = nombre.charAt(0).toUpperCase() + nombre.slice(1);
      }
    }
    return mejor;
  }

  private leerCercaniaHabilitada(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    try {
      return localStorage.getItem(CLAVE_CERCANIA) === 'true';
    } catch {
      return false;
    }
  }

  private guardarCercaniaHabilitada(val: boolean): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(CLAVE_CERCANIA, String(val));
    } catch {
      // Ignorar
    }
  }

  private cargarDeStorage(): UbicacionUsuario | null {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      return raw ? (JSON.parse(raw) as UbicacionUsuario) : null;
    } catch {
      return null;
    }
  }

  private guardarEnStorage(data: UbicacionUsuario): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(data));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }
}
