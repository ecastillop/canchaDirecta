import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OwnerApi } from '../../core/api/owner.api';
import { OwnerStore } from '../../core/api/owner.store';
import { Cochera, Establecimiento } from '../../core/api/owner.models';
import { Foto } from '../../core/api/venues.models';
import { VenuesApi } from '../../core/api/venues.api';
import { Distrito } from '../../core/api/venues.models';
import { toApiError } from '../../core/http/api-error';
import { CdButtonDirective } from '../../shared/ui/button/cd-button.directive';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { CdInputDirective } from '../../shared/ui/input/cd-input.directive';
import { ToastService } from '../../shared/ui/toast/toast.service';

const FOTO_FALLBACK =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="#e8edf4"/><path d="M40 180l60-70 50 55 35-42 75 87z" fill="#b7c3d3"/><text x="160" y="220" text-anchor="middle" font-family="Segoe UI,Arial" font-size="14" fill="#5b6b80">Foto no disponible</text></svg>',
  );

@Component({
  selector: 'app-panel-resumen',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, CdButtonDirective, CdInputDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dashboard-intro">
      <div>
        <p class="eyebrow">Propietario · CanchaDirecta</p>
        <h2 class="intro-title">Mis Espacios Deportivos</h2>
        <p>Administra tus sedes deportivas, sus canchas asociadas y servicios de estacionamiento.</p>
      </div>
      <div class="cd-row">
        <button cdButton variant="primary" size="sm" type="button" (click)="abrirAsistenteNuevoEspacio()">
          + Nuevo espacio
        </button>
        <a routerLink="/panel/metricas" class="cd-btn cd-btn--secondary cd-btn--sm">Ver métricas →</a>
      </div>
    </div>

    @if (error()) {
      <p class="alerta" role="alert">{{ error() }}</p>
    }

    <!-- TABLA / GRILLA PRINCIPAL DE ESPACIOS -->
    <section class="cd-card panel-tabla-card">
      <div class="cd-row cd-row--between cabecera-grilla">
        <div>
          <h2 class="seccion">Espacios registrados ({{ store.establecimientos().length }})</h2>
          <p class="cd-xs cd-muted">
            Complejos y sedes bajo tu administración. Selecciona "Gestionar" para ver y editar sus canchas y cocheras.
          </p>
        </div>
        <div class="cd-row">
          <button cdButton variant="primary" size="sm" type="button" (click)="abrirAsistenteNuevoEspacio()">
            + Nuevo espacio
          </button>
          <button cdButton variant="ghost" size="sm" type="button" (click)="store.recargarEstablecimientos()">
            Actualizar
          </button>
        </div>
      </div>

      <div class="tabla-scroll">
        <table class="tabla">
          <thead>
            <tr>
              <th>Espacio / Sede</th>
              <th>Distrito y Dirección</th>
              <th>Estado</th>
              <th class="th-acciones">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @if (store.cargando()) {
              <tr class="fila-vacia">
                <td colspan="4" class="cargando-fila">Cargando tus espacios deportivos...</td>
              </tr>
            } @else if (store.establecimientos().length === 0) {
              <tr class="fila-vacia">
                <td colspan="4">
                  <div class="sin-datos">
                    <p class="cd-muted">No tienes espacios deportivos registrados en tu cuenta.</p>
                    <button cdButton variant="primary" size="sm" type="button" (click)="abrirAsistenteNuevoEspacio()">
                      + Crear primer espacio
                    </button>
                  </div>
                </td>
              </tr>
            } @else {
              @for (item of store.establecimientos(); track item.id) {
                <tr [class.fila-activa]="item.id === store.establecimientoId()">
                  <td>
                    <div class="espacio-meta">
                      <span class="espacio-nombre">{{ item.nombre }}</span>
                      @if (item.id === store.establecimientoId()) {
                        <span class="badge-en-gestion">En gestión</span>
                      }
                    </div>
                    @if (item.referencia) {
                      <small class="cd-muted">Ref: {{ item.referencia }}</small>
                    }
                  </td>
                  <td>
                    <div class="espacio-distrito">{{ nombreDistrito(item.idDistrito) }}</div>
                    <small class="cd-muted">{{ item.direccion }}</small>
                  </td>
                  <td>
                    <span class="badge-estado" [class.badge-estado--activo]="item.estado === 'ACTIVO'">
                      {{ item.estado }}
                    </span>
                  </td>
                  <td class="td-acciones">
                    <div class="acciones-celda">
                      <button cdButton variant="primary" size="sm" type="button" (click)="abrirGestionEspacio(item.id)">
                        Gestionar
                      </button>
                      <button cdButton variant="ghost" size="sm" type="button" (click)="abrirEdicionEstablecimientoDirecto(item)">
                        Editar
                      </button>
                      @if (item.estado === 'ACTIVO') {
                        <button cdButton variant="danger" size="sm" type="button" (click)="eliminarEstablecimientoDirecto(item.id)">
                          Dar de baja
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
    </section>

    <!-- ========================================================================= -->
    <!-- PANEL LATERAL (DRAWER): ASISTENTE NUEVO ESPACIO (FASES: ESPACIO -> CANCHAS -> COCHERAS) -->
    <!-- ========================================================================= -->
    @if (asistenteNuevoEspacio()) {
      <div class="drawer-backdrop" (click)="cerrarAsistenteNuevoEspacio()" aria-hidden="true"></div>
      <aside class="panel-drawer" role="dialog" aria-modal="true" aria-labelledby="asistente-titulo">
        <div class="panel-drawer__header">
          <div>
            <span class="eyebrow">Asistente por Etapas</span>
            <h3 id="asistente-titulo">Nuevo Espacio Deportivo</h3>
          </div>
          <button type="button" class="btn-cerrar-drawer" (click)="cerrarAsistenteNuevoEspacio()" aria-label="Cerrar">✕</button>
        </div>

        <!-- Indicador de Etapas / Stepper -->
        <div class="stepper">
          <div class="step" [class.step--activo]="asistentePaso() === 1" [class.step--completado]="asistentePaso() > 1">
            <span class="step-num">1</span>
            <span class="step-label">Espacio</span>
          </div>
          <div class="step-line" [class.step-line--activo]="asistentePaso() > 1"></div>
          <div class="step" [class.step--activo]="asistentePaso() === 2" [class.step--completado]="asistentePaso() > 2">
            <span class="step-num">2</span>
            <span class="step-label">Canchas</span>
          </div>
          <div class="step-line" [class.step-line--activo]="asistentePaso() > 2"></div>
          <div class="step" [class.step--activo]="asistentePaso() === 3">
            <span class="step-num">3</span>
            <span class="step-label">Cocheras</span>
          </div>
        </div>

        <div class="panel-drawer__body">
          @if (error()) {
            <p class="alerta" role="alert">{{ error() }}</p>
          }

          <!-- FASE 1: DATOS DEL ESPACIO (PADRE) -->
          @if (asistentePaso() === 1) {
            <div class="fase-bloque">
              <div class="fase-intro">
                <h4>Fase 1: Datos de la sede o complejo deportivo</h4>
                <p class="cd-small cd-muted">
                  Ingresa los datos generales del espacio donde operarán tus canchas.
                </p>
              </div>

              <form class="cd-stack" [formGroup]="establecimientoForm" (ngSubmit)="guardarPaso1Espacio()" novalidate>
                <div class="dos">
                  <label class="cd-field">
                    <span class="cd-field__label">Nombre del espacio / complejo</span>
                    <input cdInput formControlName="nombre" maxlength="120" placeholder="Ej. Complejo San Isidro" />
                  </label>
                  <label class="cd-field">
                    <span class="cd-field__label">Documento de identidad (DNI/RUC)</span>
                    <input cdInput formControlName="documentoIdentidad" maxlength="20" placeholder="Ej. 10456789123" />
                  </label>
                </div>
                <label class="cd-field">
                  <span class="cd-field__label">Distrito</span>
                  <select cdInput formControlName="idDistrito">
                    <option [ngValue]="null">Selecciona un distrito</option>
                    @for (distrito of distritos(); track distrito.id) {
                      <option [ngValue]="distrito.id">{{ distrito.nombre }} ({{ distrito.provincia }})</option>
                    }
                  </select>
                </label>
                <label class="cd-field">
                  <span class="cd-field__label">Dirección física</span>
                  <input cdInput formControlName="direccion" maxlength="200" placeholder="Av. Principal 123" />
                </label>
                <label class="cd-field">
                  <span class="cd-field__label">Referencia <span class="optional">(opcional)</span></span>
                  <input cdInput formControlName="referencia" maxlength="200" placeholder="Frente al parque principal" />
                </label>

                <div class="drawer-acciones">
                  <button cdButton variant="ghost" type="button" (click)="cerrarAsistenteNuevoEspacio()">
                    Cancelar
                  </button>
                  <button cdButton variant="primary" type="submit" [loading]="guardando()">
                    Crear espacio y continuar a Canchas →
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- FASE 2: CANCHAS DEL ESPACIO (PRIMER HIJO) -->
          @if (asistentePaso() === 2) {
            <div class="fase-bloque">
              <div class="fase-intro">
                <h4>Fase 2: Canchas de "{{ nuevoEspacioNombre() }}"</h4>
                <p class="cd-small cd-muted">
                  Todo espacio requiere canchas deportivas para que los clientes puedan reservar. Agrega las que correspondan.
                </p>
              </div>

              <!-- Listado de canchas agregadas en esta sesión -->
              <div class="elementos-agregados">
                <h5>Canchas registradas en este espacio ({{ canchasCreadasEnAsistente().length }})</h5>
                @if (canchasCreadasEnAsistente().length === 0) {
                  <p class="cd-xs cd-muted">Aún no has agregado canchas. Completa el formulario inferior para agregar la primera.</p>
                } @else {
                  <ul class="canchas-lista-mini">
                    @for (cancha of canchasCreadasEnAsistente(); track cancha.id) {
                      <li>
                        <strong>{{ cancha.nombre }}</strong>
                        <span class="cd-xs cd-muted">
                          Capacidad {{ cancha.capacidad }} · {{ cancha.precioBase | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}/h
                        </span>
                        <span class="badge-mini-ok">✓ Creada</span>
                      </li>
                    }
                  </ul>
                }
              </div>

              <!-- Formulario para agregar una cancha -->
              <form class="cd-stack form-mini-crear" [formGroup]="canchaForm" (ngSubmit)="agregarCanchaEnAsistente()" novalidate>
                <h5>+ Agregar nueva cancha al espacio</h5>
                <div class="dos">
                  <label class="cd-field">
                    <span class="cd-field__label">Nombre de la cancha</span>
                    <input cdInput formControlName="nombre" maxlength="100" placeholder="Ej. Cancha Sintética 1" />
                  </label>
                  <label class="cd-field">
                    <span class="cd-field__label">Capacidad de personas</span>
                    <input cdInput type="number" min="1" max="100" formControlName="capacidad" />
                  </label>
                </div>
                <div class="dos">
                  <label class="cd-field">
                    <span class="cd-field__label">Precio por hora (S/)</span>
                    <input cdInput type="number" min="0" step="1" formControlName="precioBase" />
                  </label>
                  <label class="cd-field">
                    <span class="cd-field__label">Descripción <span class="optional">(opcional)</span></span>
                    <input cdInput formControlName="descripcion" maxlength="500" placeholder="Gras sintético monofilamento..." />
                  </label>
                </div>
                <button cdButton variant="secondary" size="sm" type="submit" [loading]="guardando()">
                  + Agregar esta cancha
                </button>
              </form>

              <div class="drawer-acciones">
                <button cdButton variant="ghost" type="button" (click)="finalizarAsistente()">
                  Finalizar sin cocheras
                </button>
                <button cdButton variant="primary" type="button" (click)="avanzarACocheras()">
                  Continuar a Cocheras (Opcional) →
                </button>
              </div>
            </div>
          }

          <!-- FASE 3: COCHERAS (SEGUNDO HIJO - OPCIONAL) -->
          @if (asistentePaso() === 3) {
            <div class="fase-bloque">
              <div class="fase-intro">
                <h4>Fase 3: Estacionamiento y Cocheras (Opcional)</h4>
                <p class="cd-small cd-muted">
                  ¿El complejo "{{ nuevoEspacioNombre() }}" cuenta con estacionamiento para los deportistas?
                </p>
              </div>

              <div class="cochera-toggle-box">
                <label class="cd-field cd-field--check">
                  <input
                    type="checkbox"
                    [checked]="cuentaConCochera()"
                    (change)="cuentaConCochera.set(!cuentaConCochera())"
                  />
                  <strong>Este espacio ofrece servicio de cochera / estacionamiento</strong>
                </label>
              </div>

              @if (cuentaConCochera()) {
                <div class="elementos-agregados">
                  <h5>Cocheras registradas ({{ cocherasCreadasEnAsistente().length }})</h5>
                  @if (cocherasCreadasEnAsistente().length === 0) {
                    <p class="cd-xs cd-muted">Ingresa los datos para registrar la cochera del espacio.</p>
                  } @else {
                    <ul class="canchas-lista-mini">
                      @for (cochera of cocherasCreadasEnAsistente(); track cochera.id) {
                        <li>
                          <strong>{{ cochera.nombre }}</strong>
                          <span class="cd-xs cd-muted">
                            {{ cochera.capacidad }} autos · {{ cochera.tarifaHora | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}/h
                          </span>
                          <span class="badge-mini-ok">✓ Creada</span>
                        </li>
                      }
                    </ul>
                  }
                </div>

                <form class="cd-stack form-mini-crear" [formGroup]="cocheraForm" (ngSubmit)="agregarCocheraEnAsistente()" novalidate>
                  <h5>+ Registrar cochera</h5>
                  <div class="tres">
                    <label class="cd-field">
                      <span class="cd-field__label">Nombre / Zona</span>
                      <input cdInput formControlName="nombre" maxlength="100" placeholder="Ej. Estacionamiento Principal" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Capacidad de autos</span>
                      <input cdInput type="number" min="1" formControlName="capacidad" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Tarifa por hora (S/)</span>
                      <input cdInput type="number" min="0" step="1" formControlName="tarifaHora" />
                    </label>
                  </div>
                  <button cdButton variant="secondary" size="sm" type="submit" [loading]="guardando()">
                    + Agregar esta cochera
                  </button>
                </form>
              }

              <div class="drawer-acciones">
                <button cdButton variant="primary" type="button" (click)="finalizarAsistente()">
                  Finalizar configuración y ver en grilla ✓
                </button>
              </div>
            </div>
          }
        </div>
      </aside>
    }

    <!-- ========================================================================= -->
    <!-- PANEL LATERAL (DRAWER): GESTIÓN Y DETALLE DE UN ESPACIO EXISTENTE -->
    <!-- ========================================================================= -->
    @if (drawerGestionAbierto() && establecimiento()) {
      <div class="drawer-backdrop" (click)="cerrarGestionEspacio()" aria-hidden="true"></div>
      <aside class="panel-drawer panel-drawer--gestion" role="dialog" aria-modal="true" aria-labelledby="gestion-titulo">
        <div class="panel-drawer__header">
          <div>
            <div class="header-tags">
              <span class="badge-estado badge-estado--activo">{{ establecimiento()?.estado }}</span>
              <span class="cd-xs cd-muted">Sede #{{ establecimiento()?.id }}</span>
            </div>
            <h3 id="gestion-titulo">{{ establecimiento()?.nombre }}</h3>
            <p class="cd-xs cd-muted">
              {{ nombreDistrito(establecimiento()?.idDistrito ?? 0) }} · {{ establecimiento()?.direccion }}
            </p>
          </div>
          <button type="button" class="btn-cerrar-drawer" (click)="cerrarGestionEspacio()" aria-label="Cerrar">✕</button>
        </div>

        <!-- Pestañas internas de gestión -->
        <div class="gestion-tabs">
          <button
            type="button"
            class="tab-btn"
            [class.tab-btn--activo]="tabGestion() === 'canchas'"
            (click)="tabGestion.set('canchas')"
          >
            Canchas ({{ store.canchas().length }})
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.tab-btn--activo]="tabGestion() === 'cocheras'"
            (click)="tabGestion.set('cocheras')"
          >
            Cocheras ({{ cocherasActivas().length }})
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.tab-btn--activo]="tabGestion() === 'info'"
            (click)="tabGestion.set('info')"
          >
            Datos de la sede
          </button>
        </div>

        <div class="panel-drawer__body">
          @if (error()) {
            <p class="alerta" role="alert">{{ error() }}</p>
          }

          <!-- TAB 1: CANCHAS DEL ESPACIO -->
          @if (tabGestion() === 'canchas') {
            <div class="cd-stack">
              <div class="cd-row cd-row--between">
                <div>
                  <h4 class="subseccion">Canchas de este espacio</h4>
                  <p class="cd-xs cd-muted">Gestiona el inventario de canchas y sus horarios.</p>
                </div>
                <a [routerLink]="['/panel/agenda']" class="cd-btn cd-btn--secondary cd-btn--sm" (click)="cerrarGestionEspacio()">
                  Ver agenda completa →
                </a>
              </div>

              @if (store.canchas().length === 0) {
                <div class="sin-datos-caja">
                  <p class="cd-small cd-muted">No hay canchas registradas en este espacio.</p>
                </div>
              } @else {
                <ul class="canchas">
                  @for (cancha of store.canchas(); track cancha.id) {
                    <li [id]="'cancha-' + cancha.id">
                      <div>
                        <strong>{{ cancha.nombre }}</strong>
                        <p class="cd-xs cd-muted">
                          Capacidad {{ cancha.capacidad }} ·
                          {{ cancha.precioBase | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}/h ·
                          {{ cancha.estado }}
                        </p>
                      </div>
                      <div class="cd-row">
                        <a
                          [routerLink]="['/panel/agenda']"
                          [queryParams]="{ cancha: cancha.id }"
                          class="cd-btn cd-btn--secondary cd-btn--sm"
                          (click)="cerrarGestionEspacio()"
                        >
                          Agenda
                        </a>
                        <a
                          [routerLink]="['/canchas', cancha.id]"
                          [queryParams]="{ from: 'panel' }"
                          class="cd-btn cd-btn--ghost cd-btn--sm"
                          title="Abre el detalle público de esta cancha"
                          (click)="cerrarGestionEspacio()"
                        >
                          Vista previa
                        </a>
                        <button cdButton variant="ghost" size="sm" type="button" (click)="abrirFotos(cancha.id)">
                          Fotos
                        </button>
                        <button cdButton variant="secondary" size="sm" type="button" (click)="abrirEdicion(cancha.id)">
                          Editar
                        </button>
                        <button cdButton variant="danger" size="sm" type="button" (click)="eliminarCancha(cancha.id)">
                          Eliminar
                        </button>
                      </div>

                      @if (editandoId() === cancha.id) {
                        <form class="edicion" [formGroup]="editarForm" (ngSubmit)="guardarEdicion(cancha.id)" novalidate>
                          <div class="dos">
                            <label class="cd-field">
                              <span class="cd-field__label">Nombre</span>
                              <input cdInput formControlName="nombre" maxlength="100" />
                            </label>
                            <label class="cd-field">
                              <span class="cd-field__label">Capacidad</span>
                              <input cdInput type="number" min="1" max="100" formControlName="capacidad" />
                            </label>
                          </div>
                          <div class="dos">
                            <label class="cd-field">
                              <span class="cd-field__label">Precio base por hora (S/)</span>
                              <input cdInput type="number" min="0" step="1" formControlName="precioBase" />
                            </label>
                            <label class="cd-field">
                              <span class="cd-field__label">Descripción</span>
                              <input cdInput formControlName="descripcion" maxlength="500" />
                            </label>
                          </div>
                          <div class="cd-row">
                            <button cdButton size="sm" type="submit" [loading]="guardando()">Guardar</button>
                            <button cdButton variant="ghost" size="sm" type="button" (click)="editandoId.set(null)">
                              Cancelar
                            </button>
                          </div>
                        </form>
                      }

                      @if (fotosCanchaId() === cancha.id) {
                        <div class="edicion">
                          <h5 class="subseccion">Fotos de {{ cancha.nombre }}</h5>
                          @if (fotos().length === 0) {
                            <p class="cd-xs cd-muted">Sin fotos. Agrega una URL pública (JPG/PNG/WebP).</p>
                          } @else {
                            <ul class="fotos">
                              @for (foto of fotos(); track foto.id) {
                                <li>
                                  <img [src]="foto.url" [alt]="'Foto de ' + cancha.nombre" loading="lazy" (error)="usarFallback($event)" />
                                  <span class="cd-xs">Orden {{ foto.orden }}{{ foto.principal ? ' · principal' : '' }}</span>
                                  <button cdButton variant="danger" size="sm" type="button" (click)="eliminarFoto(cancha.id, foto.id)">
                                    Quitar
                                  </button>
                                </li>
                              }
                            </ul>
                          }
                          <form class="cd-row" [formGroup]="fotoForm" (ngSubmit)="agregarFoto(cancha.id)" novalidate>
                            <label class="cd-field foto-url">
                              <span class="cd-field__label">URL de la foto</span>
                              <input cdInput formControlName="url" placeholder="https://..." maxlength="500" />
                            </label>
                            <label class="cd-field foto-orden">
                              <span class="cd-field__label">Orden</span>
                              <input cdInput type="number" min="1" max="99" formControlName="orden" />
                            </label>
                            <label class="cd-field cd-field--check">
                              <input type="checkbox" formControlName="principal" />
                              <span class="cd-small">Principal</span>
                            </label>
                            <button cdButton variant="secondary" size="sm" type="submit" [loading]="guardando()">Agregar</button>
                          </form>
                        </div>
                      }
                    </li>
                  }
                </ul>
              }

              <!-- Formulario para crear cancha adicional -->
              <div class="caja-formulario-adicional">
                <h4 class="subseccion">+ Nueva cancha para este espacio</h4>
                <form class="cd-stack" [formGroup]="canchaForm" (ngSubmit)="crearCancha()" novalidate>
                  <div class="dos">
                    <label class="cd-field">
                      <span class="cd-field__label">Nombre</span>
                      <input cdInput formControlName="nombre" maxlength="100" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Capacidad</span>
                      <input cdInput type="number" min="1" max="100" formControlName="capacidad" />
                    </label>
                  </div>
                  <div class="dos">
                    <label class="cd-field">
                      <span class="cd-field__label">Precio base por hora (S/)</span>
                      <input cdInput type="number" min="0" step="1" formControlName="precioBase" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Descripción <span class="optional">(opcional)</span></span>
                      <input cdInput formControlName="descripcion" maxlength="500" />
                    </label>
                  </div>
                  <button cdButton type="submit" [loading]="guardando()">Crear cancha</button>
                </form>
              </div>
            </div>
          }

          <!-- TAB 2: COCHERAS DEL ESPACIO -->
          @if (tabGestion() === 'cocheras') {
            <div class="cd-stack">
              <div class="cd-row cd-row--between">
                <div>
                  <h4 class="subseccion">Cocheras de este espacio ({{ cocherasActivas().length }})</h4>
                  <p class="cd-xs cd-muted">Estacionamiento vinculado a esta sede deportiva.</p>
                </div>
                @if (cocherasInactivas().length > 0) {
                  <button
                    cdButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    (click)="mostrarInactivas.set(!mostrarInactivas())"
                  >
                    {{ mostrarInactivas() ? 'Ocultar historial' : 'Historial dadas de baja (' + cocherasInactivas().length + ')' }}
                  </button>
                }
              </div>

              @if (cocherasActivas().length === 0) {
                <div class="sin-datos-caja">
                  <p class="cd-small cd-muted">Sin cocheras activas en esta sede.</p>
                </div>
              } @else {
                <ul class="canchas">
                  @for (cochera of cocherasActivas(); track cochera.id) {
                    <li>
                      <div>
                        <strong>{{ cochera.nombre }}</strong>
                        <p class="cd-xs cd-muted">
                          Capacidad {{ cochera.capacidad }} autos ·
                          {{ cochera.tarifaHora | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}/h ·
                          <span class="badge-estado badge-estado--activo">{{ cochera.estado }}</span>
                        </p>
                      </div>
                      <button cdButton variant="danger" size="sm" type="button" (click)="eliminarCochera(cochera.id)">
                        Eliminar
                      </button>
                    </li>
                  }
                </ul>
              }

              @if (mostrarInactivas() && cocherasInactivas().length > 0) {
                <div class="inactivas-bloque">
                  <h5 class="subseccion cd-muted">Cocheras dadas de baja (historial)</h5>
                  <ul class="canchas">
                    @for (cochera of cocherasInactivas(); track cochera.id) {
                      <li class="cochera-inactiva">
                        <div>
                          <strong class="cd-muted">{{ cochera.nombre }}</strong>
                          <p class="cd-xs cd-muted">
                            Capacidad {{ cochera.capacidad }} · {{ cochera.tarifaHora | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}/h ·
                            <span class="badge-inactiva">DADA DE BAJA</span>
                          </p>
                        </div>
                      </li>
                    }
                  </ul>
                </div>
              }

              <div class="caja-formulario-adicional">
                <h4 class="subseccion">+ Nueva cochera</h4>
                <form class="cd-stack" [formGroup]="cocheraForm" (ngSubmit)="crearCochera()" novalidate>
                  <div class="tres">
                    <label class="cd-field">
                      <span class="cd-field__label">Nombre / Zona</span>
                      <input cdInput formControlName="nombre" maxlength="100" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Capacidad</span>
                      <input cdInput type="number" min="1" formControlName="capacidad" />
                    </label>
                    <label class="cd-field">
                      <span class="cd-field__label">Tarifa por hora (S/)</span>
                      <input cdInput type="number" min="0" step="1" formControlName="tarifaHora" />
                    </label>
                  </div>
                  <button cdButton variant="secondary" type="submit" [loading]="guardando()">Agregar cochera</button>
                </form>
              </div>
            </div>
          }

          <!-- TAB 3: DATOS DE LA SEDE -->
          @if (tabGestion() === 'info') {
            <div class="cd-stack">
              <h4 class="subseccion">Editar información de la sede</h4>
              <form class="cd-stack" [formGroup]="editarEstablecimientoForm" (ngSubmit)="guardarEstablecimiento()" novalidate>
                <div class="dos">
                  <label class="cd-field">
                    <span class="cd-field__label">Nombre del espacio</span>
                    <input cdInput formControlName="nombre" maxlength="120" />
                  </label>
                  <label class="cd-field">
                    <span class="cd-field__label">Distrito</span>
                    <select cdInput formControlName="idDistrito">
                      <option [ngValue]="null">Selecciona un distrito</option>
                      @for (distrito of distritos(); track distrito.id) {
                        <option [ngValue]="distrito.id">{{ distrito.nombre }} ({{ distrito.provincia }})</option>
                      }
                    </select>
                  </label>
                </div>
                <label class="cd-field">
                  <span class="cd-field__label">Dirección física</span>
                  <input cdInput formControlName="direccion" maxlength="200" />
                </label>
                <label class="cd-field">
                  <span class="cd-field__label">Referencia <span class="optional">(opcional)</span></span>
                  <input cdInput formControlName="referencia" maxlength="200" />
                </label>
                <div class="cd-row">
                  <button cdButton size="sm" type="submit" [loading]="guardando()">Guardar cambios</button>
                  <button cdButton variant="danger" size="sm" type="button" (click)="eliminarEstablecimiento()">
                    Dar de baja este espacio
                  </button>
                </div>
              </form>
            </div>
          }
        </div>
      </aside>
    }
  `,
  styles: `
    .dashboard-intro {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    .dashboard-intro .eyebrow {
      margin: 0 0 8px;
      color: var(--cd-color-teal);
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 0.19em;
      text-transform: uppercase;
    }
    .dashboard-intro .intro-title {
      margin: 0 0 8px;
      font-size: clamp(27px, 2.8vw, 39px);
      letter-spacing: -0.045em;
    }
    .dashboard-intro p {
      margin: 0;
      color: var(--cd-color-text-muted);
      font-size: 12px;
    }
    .panel-tabla-card {
      padding: 0;
      overflow: hidden;
    }
    .cabecera-grilla {
      padding: 20px 20px 14px;
      border-bottom: 1px solid var(--cd-color-border);
    }
    .seccion {
      font-size: var(--cd-text-base);
      margin-bottom: 4px;
    }
    .tabla-scroll {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    .tabla th {
      padding: 12px 16px;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
      color: var(--cd-color-text-muted);
      text-align: left;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .th-acciones {
      text-align: right;
    }
    .tabla td {
      padding: 14px 16px;
      border-bottom: 1px solid var(--cd-color-border);
      vertical-align: middle;
    }
    .fila-activa {
      background: rgba(16, 185, 129, 0.04);
    }
    .espacio-meta {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .espacio-nombre {
      font-weight: 700;
      color: var(--cd-color-text);
    }
    .espacio-distrito {
      font-weight: 600;
    }
    .badge-en-gestion {
      font-size: 9px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 4px;
      background: #ecfdf5;
      color: #047857;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .badge-estado {
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--cd-color-border);
      color: var(--cd-color-text-muted);
      text-transform: uppercase;
    }
    .badge-estado--activo {
      background: #ecfdf5;
      color: #047857;
    }
    .acciones-celda {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
    }
    .fila-vacia td {
      padding: 40px 20px;
      text-align: center;
    }
    .sin-datos {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .cargando-fila {
      text-align: center;
      color: var(--cd-color-text-muted);
      padding: 30px;
    }

    /* ========================================================================= */
    /* ESTILOS DE LOS PANELES LATERALES (DRAWERS) */
    /* ========================================================================= */
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(2px);
      animation: fadeInBackdrop 0.18s ease-out;
    }
    @keyframes fadeInBackdrop {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .panel-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 1001;
      width: min(600px, 100%);
      background: var(--cd-color-surface);
      border-left: 1px solid var(--cd-color-border);
      box-shadow: -15px 0 35px rgba(0, 0, 0, 0.18);
      display: flex;
      flex-direction: column;
      animation: slideInDrawer 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes slideInDrawer {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }
    .panel-drawer__header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding: 20px 24px;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
    }
    .panel-drawer__header h3 {
      margin: 4px 0 0;
      font-size: 18px;
    }
    .header-tags {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .btn-cerrar-drawer {
      border: 0;
      background: transparent;
      font-size: 20px;
      cursor: pointer;
      color: var(--cd-color-text-muted);
      padding: 4px 8px;
      border-radius: 6px;
    }
    .btn-cerrar-drawer:hover {
      background: var(--cd-color-border);
      color: var(--cd-color-text);
    }
    .panel-drawer__body {
      flex: 1;
      overflow-y: auto;
      padding: 24px;
    }

    /* STEPPER DEL ASISTENTE */
    .stepper {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 24px;
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.01));
      border-bottom: 1px solid var(--cd-color-border);
    }
    .step {
      display: flex;
      align-items: center;
      gap: 8px;
      opacity: 0.5;
      font-size: 12px;
      font-weight: 600;
    }
    .step--activo {
      opacity: 1;
      color: var(--cd-color-teal);
    }
    .step--completado {
      opacity: 1;
      color: var(--cd-color-text);
    }
    .step-num {
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: var(--cd-color-border);
      color: var(--cd-color-text);
      font-size: 11px;
      font-weight: 700;
    }
    .step--activo .step-num {
      background: var(--cd-color-teal);
      color: white;
    }
    .step--completado .step-num {
      background: #ecfdf5;
      color: #047857;
    }
    .step-line {
      flex: 1;
      height: 2px;
      background: var(--cd-color-border);
      margin: 0 10px;
    }
    .step-line--activo {
      background: var(--cd-color-teal);
    }

    .fase-intro {
      margin-bottom: 20px;
    }
    .fase-intro h4 {
      margin: 0 0 6px;
      font-size: 16px;
    }
    .elementos-agregados {
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-md, 8px);
      padding: 14px;
      margin-bottom: 20px;
    }
    .elementos-agregados h5 {
      margin: 0 0 8px;
      font-size: 13px;
    }
    .canchas-lista-mini {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 8px;
    }
    .canchas-lista-mini li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: var(--cd-color-surface);
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-sm, 6px);
      gap: 10px;
    }
    .badge-mini-ok {
      font-size: 10px;
      font-weight: 700;
      color: #047857;
      background: #ecfdf5;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .form-mini-crear {
      background: var(--cd-color-surface);
      border: 1px dashed var(--cd-color-border);
      border-radius: var(--cd-radius-md, 8px);
      padding: 16px;
      margin-bottom: 20px;
    }
    .form-mini-crear h5 {
      margin: 0 0 12px;
      font-size: 13px;
    }
    .cochera-toggle-box {
      padding: 16px;
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-md, 8px);
      margin-bottom: 18px;
    }
    .drawer-acciones {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid var(--cd-color-border);
    }

    /* PESTAÑAS DE GESTIÓN DE ESPACIO */
    .gestion-tabs {
      display: flex;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.01));
      padding: 0 16px;
    }
    .tab-btn {
      padding: 12px 16px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--cd-color-text-muted);
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .tab-btn:hover {
      color: var(--cd-color-text);
    }
    .tab-btn--activo {
      color: var(--cd-color-teal);
      border-bottom-color: var(--cd-color-teal);
    }
    .subseccion {
      font-size: var(--cd-text-sm);
      margin: 0 0 10px;
    }
    .sin-datos-caja {
      padding: 24px;
      text-align: center;
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
      border-radius: var(--cd-radius-sm, 6px);
      border: 1px dashed var(--cd-color-border);
    }
    .canchas {
      list-style: none;
      padding: 0;
      display: grid;
      gap: var(--cd-space-2);
    }
    .canchas li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--cd-space-3);
      padding: var(--cd-space-3);
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-sm);
      flex-wrap: wrap;
    }
    .canchas .cd-btn {
      text-decoration: none;
    }
    .edicion {
      flex-basis: 100%;
      display: grid;
      gap: var(--cd-space-2);
      padding-top: var(--cd-space-3);
      border-top: 1px dashed var(--cd-color-border);
    }
    .caja-formulario-adicional {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid var(--cd-color-border);
    }
    .fotos {
      list-style: none;
      padding: 0;
      display: grid;
      gap: var(--cd-space-2);
    }
    .fotos li {
      display: flex;
      align-items: center;
      gap: var(--cd-space-3);
      flex-wrap: wrap;
    }
    .fotos img {
      width: 96px;
      height: 64px;
      object-fit: cover;
      border-radius: var(--cd-radius-sm);
    }
    .foto-url {
      flex: 1 1 260px;
    }
    .foto-orden {
      max-width: 90px;
    }
    .alerta {
      margin-bottom: var(--cd-space-3);
      padding: var(--cd-space-3);
      border-radius: var(--cd-radius-sm);
      background: var(--cd-color-danger-soft);
      color: var(--cd-color-danger);
      font-size: var(--cd-text-sm);
      font-weight: 600;
    }
    .badge-inactiva {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: #fef2f2;
      color: #b91c1c;
      text-transform: uppercase;
    }
    .inactivas-bloque {
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px dashed var(--cd-color-border);
    }
    .cochera-inactiva {
      opacity: 0.65;
      background: rgba(0, 0, 0, 0.02);
    }
    .dos {
      display: grid;
      gap: var(--cd-space-3);
    }
    .tres {
      display: grid;
      gap: var(--cd-space-3);
    }
    @media (min-width: 640px) {
      .dos {
        grid-template-columns: 1fr 1fr;
      }
      .tres {
        grid-template-columns: 1fr 1fr 1fr;
      }
    }
  `,
})
export class PanelResumenComponent implements OnInit {
  private readonly ownerApi = inject(OwnerApi);
  private readonly venues = inject(VenuesApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly store = inject(OwnerStore);
  private edicionDesdeQuery = false;

  protected readonly distritos = signal<Distrito[]>([]);
  protected readonly establecimiento = signal<Establecimiento | null>(null);
  protected readonly cocheras = signal<Cochera[]>([]);
  protected readonly cocherasActivas = computed(() =>
    this.cocheras().filter((c) => c.estado === 'ACTIVA')
  );
  protected readonly cocherasInactivas = computed(() =>
    this.cocheras().filter((c) => c.estado !== 'ACTIVA')
  );
  protected readonly mostrarInactivas = signal(false);

  // Estado del Asistente para Nuevo Espacio (Fases: 1. Espacio -> 2. Canchas -> 3. Cocheras)
  protected readonly asistenteNuevoEspacio = signal(false);
  protected readonly asistentePaso = signal<1 | 2 | 3>(1);
  protected readonly nuevoEspacioId = signal<number | null>(null);
  protected readonly nuevoEspacioNombre = signal('');
  protected readonly canchasCreadasEnAsistente = signal<{ id: number; nombre: string; capacidad: number; precioBase: number }[]>([]);
  protected readonly cocherasCreadasEnAsistente = signal<{ id: number; nombre: string; capacidad: number; tarifaHora: number }[]>([]);
  protected readonly cuentaConCochera = signal(false);

  // Estado del Drawer de Gestión de Espacio Existente
  protected readonly drawerGestionAbierto = signal(false);
  protected readonly tabGestion = signal<'canchas' | 'cocheras' | 'info'>('canchas');

  protected readonly editandoId = signal<number | null>(null);
  protected readonly fotosCanchaId = signal<number | null>(null);
  protected readonly fotos = signal<Foto[]>([]);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly establecimientoForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    documentoIdentidad: ['', [Validators.required, Validators.maxLength(20)]],
    idDistrito: [null as number | null, [Validators.required]],
    direccion: ['', [Validators.required, Validators.maxLength(200)]],
    referencia: [''],
  });

  protected readonly editarEstablecimientoForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    idDistrito: [null as number | null, [Validators.required]],
    direccion: ['', [Validators.required, Validators.maxLength(200)]],
    referencia: [''],
  });

  protected readonly canchaForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    capacidad: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
    precioBase: [80, [Validators.required, Validators.min(0)]],
    descripcion: [''],
  });

  protected readonly cocheraForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    capacidad: [10, [Validators.required, Validators.min(1)]],
    tarifaHora: [5, [Validators.required, Validators.min(0)]],
  });

  protected readonly editarForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    capacidad: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
    precioBase: [80, [Validators.required, Validators.min(0)]],
    descripcion: [''],
  });

  protected readonly fotoForm = this.fb.nonNullable.group({
    url: ['', [Validators.required, Validators.maxLength(500)]],
    orden: [1, [Validators.required, Validators.min(1), Validators.max(99)]],
    principal: [false],
  });

  ngOnInit(): void {
    // El layout del panel ya inicializa el OwnerStore; llamarlo aqui provocaba un
    // bucle (init pone cargando=true, el layout destruye el router-outlet y al
    // recrear este componente se volvia a llamar init indefinidamente).
    void this.cargarDistritos();
  }

  constructor() {
    effect(() => {
      const id = this.store.establecimientoId();
      if (id) {
        void this.cargarEstablecimiento();
        void this.cargarCocheras();
      } else {
        this.establecimiento.set(null);
        this.cocheras.set([]);
      }
    });

    effect(() => {
      const canchas = this.store.canchas();
      if (this.edicionDesdeQuery) {
        return;
      }
      const id = Number(this.route.snapshot.queryParamMap.get('editarCancha'));
      if (!Number.isFinite(id) || id <= 0 || !canchas.some((cancha) => cancha.id === id)) {
        return;
      }
      this.edicionDesdeQuery = true;
      void this.abrirEdicion(id).then(() => {
        this.drawerGestionAbierto.set(true);
        this.tabGestion.set('canchas');
        setTimeout(() => {
          document.getElementById(`cancha-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
      });
    });
  }

  protected nombreDistrito(id: number): string {
    return this.distritos().find((distrito) => distrito.id === id)?.nombre ?? `Distrito #${id}`;
  }

  protected usarFallback(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.dataset['fallback'] === 'true') {
      return;
    }
    img.dataset['fallback'] = 'true';
    img.src = FOTO_FALLBACK;
  }

  // =========================================================================
  // ASISTENTE DE CREACIÓN DE NUEVO ESPACIO (PADRE -> HIJOS)
  // =========================================================================
  protected abrirAsistenteNuevoEspacio(): void {
    this.asistentePaso.set(1);
    this.nuevoEspacioId.set(null);
    this.nuevoEspacioNombre.set('');
    this.canchasCreadasEnAsistente.set([]);
    this.cocherasCreadasEnAsistente.set([]);
    this.cuentaConCochera.set(false);
    this.establecimientoForm.reset({
      nombre: '',
      documentoIdentidad: '',
      idDistrito: null,
      direccion: '',
      referencia: '',
    });
    this.canchaForm.reset({ nombre: '', capacidad: 10, precioBase: 80, descripcion: '' });
    this.cocheraForm.reset({ nombre: '', capacidad: 10, tarifaHora: 5 });
    this.error.set(null);
    this.asistenteNuevoEspacio.set(true);
  }

  protected cerrarAsistenteNuevoEspacio(): void {
    this.asistenteNuevoEspacio.set(false);
    if (this.nuevoEspacioId()) {
      void this.store.recargarEstablecimientos();
    }
  }

  protected guardarPaso1Espacio(): void {
    if (this.establecimientoForm.invalid) {
      this.establecimientoForm.markAllAsTouched();
      return;
    }
    const value = this.establecimientoForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .crearEstablecimiento({
        documentoIdentidad: value.documentoIdentidad.trim(),
        idDistrito: value.idDistrito!,
        nombre: value.nombre.trim(),
        direccion: value.direccion.trim(),
        referencia: value.referencia.trim() || null,
      })
      .subscribe({
        next: (respuesta) => {
          this.guardando.set(false);
          this.nuevoEspacioId.set(respuesta.id);
          this.nuevoEspacioNombre.set(value.nombre.trim());
          this.asistentePaso.set(2);
          void this.store.recargarEstablecimientos();
          this.toast.success(`Espacio "${value.nombre}" creado. Ahora agrega sus canchas.`);
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected agregarCanchaEnAsistente(): void {
    const idEstablecimiento = this.nuevoEspacioId();
    if (!idEstablecimiento) {
      return;
    }
    if (this.canchaForm.invalid) {
      this.canchaForm.markAllAsTouched();
      return;
    }
    const value = this.canchaForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .crearCancha(idEstablecimiento, {
        nombre: value.nombre.trim(),
        capacidad: value.capacidad,
        precioBase: value.precioBase,
        descripcion: value.descripcion.trim() || null,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.canchasCreadasEnAsistente.update((prev) => [
            ...prev,
            { id: Date.now(), nombre: value.nombre.trim(), capacidad: value.capacidad, precioBase: value.precioBase },
          ]);
          this.canchaForm.reset({ nombre: '', capacidad: 10, precioBase: 80, descripcion: '' });
          this.toast.success(`Cancha "${value.nombre}" agregada.`);
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected avanzarACocheras(): void {
    this.asistentePaso.set(3);
  }

  protected agregarCocheraEnAsistente(): void {
    const idEstablecimiento = this.nuevoEspacioId();
    if (!idEstablecimiento) {
      return;
    }
    if (this.cocheraForm.invalid) {
      this.cocheraForm.markAllAsTouched();
      return;
    }
    const value = this.cocheraForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .crearCochera(idEstablecimiento, {
        nombre: value.nombre.trim(),
        capacidad: value.capacidad,
        tarifaHora: value.tarifaHora,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.cocherasCreadasEnAsistente.update((prev) => [
            ...prev,
            { id: Date.now(), nombre: value.nombre.trim(), capacidad: value.capacidad, tarifaHora: value.tarifaHora },
          ]);
          this.cocheraForm.reset({ nombre: '', capacidad: 10, tarifaHora: 5 });
          this.toast.success(`Cochera "${value.nombre}" agregada.`);
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected finalizarAsistente(): void {
    const id = this.nuevoEspacioId();
    this.asistenteNuevoEspacio.set(false);
    void this.store.recargarEstablecimientos();
    if (id) {
      this.store.usarEstablecimiento(id);
    }
    this.toast.success('¡Espacio deportivo configurado exitosamente!');
  }

  // =========================================================================
  // GESTIÓN DE ESPACIO EXISTENTE
  // =========================================================================
  protected abrirGestionEspacio(id: number): void {
    this.store.usarEstablecimiento(id);
    this.tabGestion.set('canchas');
    this.drawerGestionAbierto.set(true);
  }

  protected cerrarGestionEspacio(): void {
    this.drawerGestionAbierto.set(false);
  }

  protected abrirEdicionEstablecimientoDirecto(item: Establecimiento): void {
    this.store.usarEstablecimiento(item.id);
    this.editarEstablecimientoForm.reset({
      nombre: item.nombre,
      idDistrito: item.idDistrito,
      direccion: item.direccion,
      referencia: item.referencia ?? '',
    });
    this.tabGestion.set('info');
    this.drawerGestionAbierto.set(true);
  }

  protected guardarEstablecimiento(): void {
    const id = this.store.establecimientoId();
    if (!id) {
      return;
    }
    if (this.editarEstablecimientoForm.invalid) {
      this.editarEstablecimientoForm.markAllAsTouched();
      return;
    }
    const value = this.editarEstablecimientoForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .actualizarEstablecimiento(id, {
        idDistrito: value.idDistrito!,
        nombre: value.nombre.trim(),
        direccion: value.direccion.trim(),
        referencia: value.referencia.trim() || null,
      })
      .subscribe({
        next: (actualizado) => {
          this.guardando.set(false);
          this.establecimiento.set(actualizado);
          this.toast.success('Espacio actualizado con éxito.');
          void this.store.recargarEstablecimientos();
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected async eliminarEstablecimiento(): Promise<void> {
    const id = this.store.establecimientoId();
    if (!id) {
      return;
    }
    await this.eliminarEstablecimientoDirecto(id);
  }

  protected async eliminarEstablecimientoDirecto(id: number): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Dar de baja el espacio deportivo',
      message:
        'El espacio y sus canchas dejarán de mostrarse en el catálogo. Esta acción no se puede deshacer.',
      confirmText: 'Dar de baja',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.ownerApi.eliminarEstablecimiento(id).subscribe({
      next: () => {
        this.drawerGestionAbierto.set(false);
        if (this.store.establecimientoId() === id) {
          this.store.usarEstablecimiento(null);
          this.establecimiento.set(null);
        }
        void this.store.recargarEstablecimientos();
        this.toast.success('Espacio dado de baja.');
      },
      error: (error) => this.toast.error(toApiError(error).message),
    });
  }

  private async cargarEstablecimiento(): Promise<void> {
    const id = this.store.establecimientoId();
    if (!id) {
      this.establecimiento.set(null);
      return;
    }
    try {
      const actual = await firstValueFrom(this.ownerApi.obtenerEstablecimiento(id));
      if (this.store.establecimientoId() === id) {
        this.establecimiento.set(actual);
      }
    } catch (error) {
      if (this.store.establecimientoId() === id) {
        this.establecimiento.set(null);
        this.error.set(toApiError(error).message);
      }
    }
  }

  // =========================================================================
  // CANCHAS Y FOTOS
  // =========================================================================
  protected crearCancha(): void {
    const idEstablecimiento = this.store.establecimientoId();
    if (!idEstablecimiento) {
      return;
    }
    if (this.canchaForm.invalid) {
      this.canchaForm.markAllAsTouched();
      return;
    }
    const value = this.canchaForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .crearCancha(idEstablecimiento, {
        nombre: value.nombre.trim(),
        capacidad: value.capacidad,
        precioBase: value.precioBase,
        descripcion: value.descripcion.trim() || null,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.canchaForm.reset({ nombre: '', capacidad: 10, precioBase: 80, descripcion: '' });
          this.toast.success('Cancha creada.');
          void this.store.cargarCanchas();
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected async abrirEdicion(id: number): Promise<void> {
    try {
      const detalle = await firstValueFrom(this.venues.detalle(id));
      this.editarForm.reset({
        nombre: detalle.nombre,
        capacidad: detalle.capacidad,
        precioBase: detalle.precioBase,
        descripcion: detalle.descripcion ?? '',
      });
      this.editandoId.set(id);
    } catch (error) {
      this.toast.error(toApiError(error).message);
    }
  }

  protected guardarEdicion(id: number): void {
    if (this.editarForm.invalid) {
      this.editarForm.markAllAsTouched();
      return;
    }
    const value = this.editarForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .actualizarCancha(id, {
        nombre: value.nombre.trim(),
        capacidad: value.capacidad,
        precioBase: value.precioBase,
        descripcion: value.descripcion.trim() || null,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.editandoId.set(null);
          this.toast.success('Cancha actualizada.');
          void this.store.cargarCanchas();
          if (this.fotosCanchaId() === id) {
            void this.cargarFotos(id);
          }
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected async abrirFotos(id: number): Promise<void> {
    this.fotosCanchaId.set(this.fotosCanchaId() === id ? null : id);
    this.fotoForm.reset({ url: '', orden: 1, principal: false });
    if (this.fotosCanchaId() === id) {
      await this.cargarFotos(id);
    }
  }

  protected agregarFoto(id: number): void {
    if (this.fotoForm.invalid) {
      this.fotoForm.markAllAsTouched();
      return;
    }
    const value = this.fotoForm.getRawValue();
    this.guardando.set(true);
    this.ownerApi
      .agregarFoto(id, {
        url: value.url.trim(),
        orden: value.orden,
        principal: value.principal,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.toast.success('Foto agregada.');
          void this.cargarFotos(id);
        },
        error: (error) => {
          this.toast.error(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected async eliminarFoto(idCancha: number, idFoto: number): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Quitar foto',
      message: 'La foto dejará de mostrarse en el detalle público.',
      confirmText: 'Quitar',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.ownerApi.eliminarFoto(idCancha, idFoto).subscribe({
      next: () => {
        this.toast.success('Foto eliminada.');
        void this.cargarFotos(idCancha);
      },
      error: (error) => this.toast.error(toApiError(error).message),
    });
  }

  private async cargarFotos(idCancha: number): Promise<void> {
    try {
      const detalle = await firstValueFrom(this.venues.detalle(idCancha));
      this.fotos.set(detalle.fotos);
    } catch (error) {
      this.toast.error(toApiError(error).message);
    }
  }

  protected async eliminarCancha(id: number): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Eliminar cancha',
      message: 'La cancha se dará de baja lógica. No se puede eliminar si tiene reservas vigentes.',
      confirmText: 'Eliminar',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.ownerApi.eliminarCancha(id).subscribe({
      next: () => {
        this.toast.success('Cancha eliminada.');
        void this.store.cargarCanchas();
      },
      error: (error) => this.toast.error(toApiError(error).message),
    });
  }

  // =========================================================================
  // COCHERAS
  // =========================================================================
  protected crearCochera(): void {
    const idEstablecimiento = this.store.establecimientoId();
    if (!idEstablecimiento) {
      return;
    }
    if (this.cocheraForm.invalid) {
      this.cocheraForm.markAllAsTouched();
      return;
    }
    const value = this.cocheraForm.getRawValue();
    this.guardando.set(true);
    this.error.set(null);
    this.ownerApi
      .crearCochera(idEstablecimiento, {
        nombre: value.nombre.trim(),
        capacidad: value.capacidad,
        tarifaHora: value.tarifaHora,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.cocheraForm.reset({ nombre: '', capacidad: 10, tarifaHora: 5 });
          this.toast.success('Cochera agregada.');
          void this.cargarCocheras();
        },
        error: (error) => {
          this.error.set(toApiError(error).message);
          this.guardando.set(false);
        },
      });
  }

  protected async eliminarCochera(id: number): Promise<void> {
    const idEstablecimiento = this.store.establecimientoId();
    if (!idEstablecimiento) {
      return;
    }
    const ok = await this.confirm.confirm({
      title: 'Eliminar cochera',
      message: 'La cochera se dará de baja lógica.',
      confirmText: 'Eliminar',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.ownerApi.eliminarCochera(idEstablecimiento, id).subscribe({
      next: () => {
        this.toast.success('Cochera eliminada.');
        void this.cargarCocheras();
      },
      error: (error) => this.toast.error(toApiError(error).message),
    });
  }

  private async cargarCocheras(): Promise<void> {
    const idEstablecimiento = this.store.establecimientoId();
    if (!idEstablecimiento) {
      this.cocheras.set([]);
      return;
    }
    try {
      this.cocheras.set(await firstValueFrom(this.ownerApi.cocheras(idEstablecimiento)));
    } catch (error) {
      this.error.set(toApiError(error).message);
    }
  }

  private async cargarDistritos(): Promise<void> {
    try {
      this.distritos.set(await firstValueFrom(this.venues.distritos()));
    } catch {
      // el catalogo queda sin opciones si falla
    }
  }
}
