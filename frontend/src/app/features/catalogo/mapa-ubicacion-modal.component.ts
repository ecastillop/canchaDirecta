import { DecimalPipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { Coordenadas, COORDENADAS_DISTRITOS, UbicacionService } from '../../core/services/ubicacion.service';
import { CdButtonDirective } from '../../shared/ui/button/cd-button.directive';
import { CdInputDirective } from '../../shared/ui/input/cd-input.directive';
import { CdIconComponent } from '../../shared/ui/icon/cd-icon.component';

@Component({
  selector: 'app-mapa-ubicacion-modal',
  imports: [DecimalPipe, FormsModule, CdButtonDirective, CdInputDirective, CdIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-mapa-backdrop" (click)="cancelar()" aria-hidden="true"></div>
    <div class="modal-mapa-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-mapa-titulo">
      <div class="modal-mapa-header">
        <div>
          <span class="eyebrow">Ubicación Manual y Radio</span>
          <h3 id="modal-mapa-titulo">Elige tu ubicación en el mapa</h3>
          <p class="cd-xs cd-muted">
            Arrastra el marcador, haz clic en cualquier punto del mapa, o escribe una dirección o coordenadas.
          </p>
        </div>
        <button type="button" class="btn-cerrar" (click)="cancelar()" aria-label="Cerrar modal">✕</button>
      </div>

      <!-- Barra de herramientas: Búsqueda, Coordenadas y GPS -->
      <div class="modal-mapa-controles">
        <!-- Búsqueda de dirección -->
        <div class="control-busqueda">
          <input
            cdInput
            type="text"
            [(ngModel)]="textoBusqueda"
            placeholder="Buscar calle, avenida o distrito (ej. Av. Larco, San Isidro...)"
            (keyup.enter)="buscarDireccion()"
          />
          <button cdButton variant="primary" size="sm" type="button" (click)="buscarDireccion()" [loading]="buscando()">
            Buscar
          </button>
        </div>

        <!-- Coordenadas directas y GPS -->
        <div class="control-coords-gps">
          <div class="coords-inputs">
            <label class="coord-label">
              <span>Lat:</span>
              <input cdInput type="number" step="0.0001" [(ngModel)]="latitudActual" (change)="moverACoordenadas()" />
            </label>
            <label class="coord-label">
              <span>Lng:</span>
              <input cdInput type="number" step="0.0001" [(ngModel)]="longitudActual" (change)="moverACoordenadas()" />
            </label>
            <button cdButton variant="secondary" size="sm" type="button" (click)="moverACoordenadas()">
              Ir
            </button>
          </div>
          <button cdButton variant="ghost" size="sm" type="button" class="btn-gps" (click)="usarGps()">
            <cd-icon name="pin" [size]="14" />
            Mi GPS
          </button>
        </div>
      </div>

      @if (mensajeBusqueda()) {
        <p class="mensaje-busqueda" [class.mensaje-busqueda--error]="esErrorBusqueda()">
          {{ mensajeBusqueda() }}
        </p>
      }

      <!-- Contenedor del mapa interactivo Leaflet -->
      <div class="mapa-wrapper">
        <div #mapContainer class="mapa-leaflet-canvas"></div>
        <div class="mapa-hint">
          💡 Puedes arrastrar el marcador 📍 con el cursor o hacer clic en cualquier lugar para moverlo.
        </div>
      </div>

      <!-- Resumen inferior y acciones -->
      <div class="modal-mapa-footer">
        <div class="info-seleccion">
          <strong>Punto seleccionado:</strong>
          <span class="lugar-nombre">{{ lugarReferencia() || 'Cargando referencia...' }}</span>
          <small class="cd-muted">({{ latitudActual | number: '1.4-4' }}, {{ longitudActual | number: '1.4-4' }})</small>
        </div>
        <div class="footer-botones">
          <button cdButton variant="ghost" size="sm" type="button" (click)="cancelar()">
            Cancelar
          </button>
          <button cdButton variant="primary" size="sm" type="button" (click)="confirmar()">
            Confirmar ubicación y ver canchas cercanas
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .modal-mapa-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(15, 23, 42, 0.6);
      backdrop-filter: blur(2px);
      animation: fadeIn 0.18s ease;
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .modal-mapa-dialog {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 1001;
      width: min(840px, 95vw);
      max-height: 92vh;
      background: var(--cd-color-surface);
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-lg, 16px);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: popIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes popIn {
      from { transform: translate(-50%, -46%) scale(0.96); opacity: 0; }
      to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
    }
    .modal-mapa-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding: 18px 22px 14px;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
    }
    .eyebrow {
      margin: 0 0 4px;
      color: var(--cd-color-teal);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .modal-mapa-header h3 {
      margin: 0 0 4px;
      font-size: 18px;
    }
    .btn-cerrar {
      border: 0;
      background: transparent;
      font-size: 20px;
      cursor: pointer;
      color: var(--cd-color-text-muted);
      padding: 4px 8px;
      border-radius: 6px;
    }
    .btn-cerrar:hover {
      background: var(--cd-color-border);
      color: var(--cd-color-text);
    }
    .modal-mapa-controles {
      padding: 12px 22px;
      border-bottom: 1px solid var(--cd-color-border);
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: var(--cd-color-surface);
    }
    .control-busqueda {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .control-busqueda input {
      flex: 1;
    }
    .control-coords-gps {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .coords-inputs {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .coord-label {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .coord-label input {
      width: 110px;
      padding: 4px 8px;
      font-size: 12px;
    }
    .btn-gps {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .mensaje-busqueda {
      margin: 0;
      padding: 6px 22px;
      font-size: 12px;
      background: rgba(16, 185, 129, 0.1);
      color: #047857;
    }
    .mensaje-busqueda--error {
      background: rgba(239, 68, 68, 0.1);
      color: #dc2626;
    }
    .mapa-wrapper {
      position: relative;
      flex: 1;
      min-height: 380px;
      max-height: 52vh;
      background: #e5e7eb;
    }
    .mapa-leaflet-canvas {
      width: 100%;
      height: 100%;
      min-height: 380px;
    }
    .mapa-hint {
      position: absolute;
      bottom: 10px;
      left: 10px;
      right: 10px;
      z-index: 400;
      background: rgba(15, 23, 42, 0.85);
      color: white;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 11px;
      pointer-events: none;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.2);
    }
    .modal-mapa-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding: 14px 22px;
      border-top: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
      flex-wrap: wrap;
    }
    .info-seleccion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 13px;
    }
    .lugar-nombre {
      font-weight: 700;
      color: var(--cd-color-teal);
    }
    .footer-botones {
      display: flex;
      gap: 10px;
      align-items: center;
    }

    /* Estilo del Pin personalizado Leaflet */
    :host ::ng-deep .cd-map-pin {
      background: transparent;
      border: 0;
    }
    :host ::ng-deep .cd-pin-inner {
      width: 34px;
      height: 34px;
      border-radius: 50% 50% 50% 0;
      background: #047857;
      border: 2px solid #ffffff;
      transform: rotate(-45deg);
      box-shadow: 0 6px 12px rgba(0, 0, 0, 0.35);
      display: grid;
      place-items: center;
      cursor: grab;
      transition: transform 0.15s ease;
    }
    :host ::ng-deep .cd-pin-inner:active {
      cursor: grabbing;
      transform: rotate(-45deg) scale(1.15);
    }
    :host ::ng-deep .cd-pin-inner::after {
      content: '';
      width: 12px;
      height: 12px;
      background: #ffffff;
      border-radius: 50%;
    }
  `,
})
export class MapaUbicacionModalComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLDivElement>;

  @Input() coordenadasIniciales?: Coordenadas;
  @Output() cerrar = new EventEmitter<void>();
  @Output() ubicacionConfirmada = new EventEmitter<{ coordenadas: Coordenadas; nombre: string }>();

  private readonly ubicacionService = inject(UbicacionService);

  private map?: L.Map;
  private marker?: L.Marker;

  protected textoBusqueda = '';
  protected buscando = signal(false);
  protected mensajeBusqueda = signal<string | null>(null);
  protected esErrorBusqueda = signal(false);

  protected latitudActual = -12.1217;
  protected longitudActual = -77.0298;
  protected lugarReferencia = signal('Miraflores, Lima');

  ngAfterViewInit(): void {
    const coords = this.coordenadasIniciales ?? this.ubicacionService.ubicacion()?.coordenadas;
    if (coords) {
      this.latitudActual = coords.latitud;
      this.longitudActual = coords.longitud;
    }
    this.actualizarLugarReferencia(this.latitudActual, this.longitudActual);
    this.inicializarMapa();
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
    }
  }

  private inicializarMapa(): void {
    // Inicializar mapa de Leaflet centrado en las coordenadas
    this.map = L.map(this.mapContainer.nativeElement, {
      zoomControl: true,
    }).setView([this.latitudActual, this.longitudActual], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    }).addTo(this.map);

    // Pin personalizado de CanchaDirecta
    const icon = L.divIcon({
      className: 'cd-map-pin',
      html: '<div class="cd-pin-inner"></div>',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
    });

    this.marker = L.marker([this.latitudActual, this.longitudActual], {
      draggable: true,
      icon,
    }).addTo(this.map);

    // Evento de arrastre del pin
    this.marker.on('dragend', () => {
      if (!this.marker) return;
      const pos = this.marker.getLatLng();
      this.actualizarPosicion(pos.lat, pos.lng);
    });

    // Evento de clic en el mapa
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.actualizarPosicion(e.latlng.lat, e.latlng.lng);
      if (this.marker) {
        this.marker.setLatLng(e.latlng);
      }
    });

    // Invalida tamaño después de pintar para asegurar que no queden tiles grises
    setTimeout(() => {
      this.map?.invalidateSize();
    }, 200);
  }

  private actualizarPosicion(lat: number, lon: number, nombreFijo?: string): void {
    this.latitudActual = Math.round(lat * 10000) / 10000;
    this.longitudActual = Math.round(lon * 10000) / 10000;
    if (nombreFijo) {
      this.lugarReferencia.set(nombreFijo);
    } else {
      this.actualizarLugarReferencia(lat, lon);
    }
  }

  private actualizarLugarReferencia(lat: number, lon: number): void {
    const distrito = this.ubicacionService.distritoMasCercano(lat, lon);
    if (distrito) {
      this.lugarReferencia.set(`${distrito}, Lima`);
    } else {
      this.lugarReferencia.set('Punto seleccionado en el mapa');
    }
  }

  protected moverACoordenadas(): void {
    if (!this.map || !this.marker) return;
    const lat = Number(this.latitudActual);
    const lon = Number(this.longitudActual);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    this.map.setView([lat, lon], 16);
    this.marker.setLatLng([lat, lon]);
    this.actualizarLugarReferencia(lat, lon);
  }

  protected async buscarDireccion(): Promise<void> {
    const q = this.textoBusqueda.trim().toLowerCase();
    if (!q) return;

    this.buscando.set(true);
    this.mensajeBusqueda.set(null);
    this.esErrorBusqueda.set(false);

    // 1. Coincidencia rápida en diccionario de centroides locales
    for (const [distrito, coords] of Object.entries(COORDENADAS_DISTRITOS)) {
      if (q === distrito || q.includes(distrito) || distrito.includes(q)) {
        this.centrarMapaEn(coords.latitud, coords.longitud, distrito.toUpperCase());
        this.mensajeBusqueda.set(`Ubicado en el distrito de ${distrito.toUpperCase()}`);
        this.buscando.set(false);
        return;
      }
    }

    // 2. Búsqueda mediante Nominatim OpenStreetMap (acotado a Lima, Perú)
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=pe&viewbox=-77.30,-11.70,-76.75,-12.35&bounded=1&q=${encodeURIComponent(
        q + ', Lima',
      )}`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const item = data[0];
        const lat = parseFloat(item.lat);
        const lon = parseFloat(item.lon);
        const nombre = item.display_name.split(',')[0] || item.display_name;
        this.centrarMapaEn(lat, lon, nombre);
        this.mensajeBusqueda.set(`Encontrado: ${nombre}`);
      } else {
        this.esErrorBusqueda.set(true);
        this.mensajeBusqueda.set('No se encontró la dirección exacta. Puedes buscar por distrito o mover el pin.');
      }
    } catch {
      this.esErrorBusqueda.set(true);
      this.mensajeBusqueda.set('No se pudo conectar al buscador. Arrastra el marcador en el mapa.');
    } finally {
      this.buscando.set(false);
    }
  }

  private centrarMapaEn(lat: number, lon: number, nombre: string): void {
    if (!this.map || !this.marker) return;
    this.actualizarPosicion(lat, lon, nombre);
    this.map.setView([lat, lon], 16);
    this.marker.setLatLng([lat, lon]);
  }

  protected usarGps(): void {
    if (!navigator.geolocation) {
      this.esErrorBusqueda.set(true);
      this.mensajeBusqueda.set('Geolocalización no soportada en tu navegador.');
      return;
    }
    this.buscando.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.buscando.set(false);
        this.centrarMapaEn(pos.coords.latitude, pos.coords.longitude, 'Mi GPS actual');
        this.mensajeBusqueda.set('Ubicación obtenida por GPS del dispositivo.');
      },
      () => {
        this.buscando.set(false);
        this.esErrorBusqueda.set(true);
        this.mensajeBusqueda.set('Permiso de GPS no concedido o no disponible.');
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  }

  protected confirmar(): void {
    const coords: Coordenadas = { latitud: this.latitudActual, longitud: this.longitudActual };
    const nombre = this.lugarReferencia();
    this.ubicacionService.establecerCoordenadasManuales(coords, nombre);
    this.ubicacionConfirmada.emit({ coordenadas: coords, nombre });
  }

  protected cancelar(): void {
    this.cerrar.emit();
  }
}
