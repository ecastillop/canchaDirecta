import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { OwnerStore } from '../../core/api/owner.store';
import { AuthStore } from '../../core/auth/auth.store';
import { PortalIconComponent } from '../../shared/ui/portal-icon/portal-icon.component';
import { CdSkeletonComponent } from '../../shared/ui/skeleton/cd-skeleton.component';
import { CdThemeToggleComponent } from '../../shared/ui/theme-toggle/cd-theme-toggle.component';
import { PortalDrawerDirective } from '../../shared/layout/portal-drawer.directive';
import { GUIAS_MODULOS, GuiaModulo } from './panel-guia.data';

@Component({
  selector: 'app-panel-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CdSkeletonComponent, PortalIconComponent, CdThemeToggleComponent, PortalDrawerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel-shell" [class.panel-shell--colapsado]="drawer.collapsed()" cdPortalDrawer #drawer="cdPortalDrawer">
      <div class="portal-backdrop" [class.visible]="drawer.open()" (click)="drawer.cerrar()" aria-hidden="true"></div>
      <aside class="panel-side" id="panel-menu" [class.abierto]="drawer.open()" [class.panel-side--colapsado]="drawer.collapsed()">
        <button type="button" class="drawer-close" (click)="drawer.cerrar()" aria-label="Cerrar menú">×</button>
        <a routerLink="/" class="marca-lateral" aria-label="CanchaDirecta, ir al inicio" title="CanchaDirecta">
          <span class="marca__icono" aria-hidden="true">A</span>
          <span class="logo-name">
            cancha<span>directa</span>
            <small>RESERVA · JUEGA · REPITE</small>
          </span>
        </a>

        <div class="workspace-label">ESPACIO DE TRABAJO <span>Propietario</span></div>
        <nav class="panel-side__nav" aria-label="Menú del panel del propietario">
          <a routerLink="/panel" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: true }" title="Resumen">
            <cd-portal-icon name="grid" /> <span class="side-link-text">Resumen</span>
          </a>
          <a routerLink="/panel/metricas" routerLinkActive="activo" title="Métricas"><cd-portal-icon name="chart" /> <span class="side-link-text">Métricas</span></a>
          <a routerLink="/panel/reservas" routerLinkActive="activo" title="Reservas"><cd-portal-icon name="ticket" /> <span class="side-link-text">Reservas</span></a>
          <a routerLink="/panel/agenda" routerLinkActive="activo" title="Agenda"><cd-portal-icon name="calendar" /> <span class="side-link-text">Agenda</span></a>
          <a routerLink="/panel/actividades" routerLinkActive="activo" title="Actividades"><cd-portal-icon name="spark" /> <span class="side-link-text">Actividades</span></a>
          <a routerLink="/panel/promociones" routerLinkActive="activo" title="Promociones"><cd-portal-icon name="receipt" /> <span class="side-link-text">Promociones</span></a>
          <a routerLink="/panel/liquidaciones" routerLinkActive="activo" title="Liquidaciones"><cd-portal-icon name="wallet" /> <span class="side-link-text">Liquidaciones</span></a>
        </nav>

        <div class="panel-side__end">
          <a routerLink="/" class="panel-side__site" title="Volver al sitio"><cd-portal-icon name="logout" [size]="17" /> <span class="side-link-text">Volver al sitio</span></a>
          <button type="button" class="panel-side__salir" (click)="salir()" title="Cerrar sesión"><span class="side-link-text">Cerrar sesión</span></button>
        </div>
      </aside>

      <div class="panel-main">
        <header class="portal-top">
          <button
            type="button"
            class="portal-menu-btn"
            (click)="drawer.alternar()"
            [attr.aria-expanded]="drawer.open()"
            aria-controls="panel-menu"
            aria-label="Abrir menú del panel"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          <div class="portal-top-left">
            <span class="breadcrumb">CanchaDirecta <span>/</span> Propietario</span>
            <h1 class="portal-title">Gestión de espacios</h1>
          </div>
          <div class="portal-actions">
            <button
              type="button"
              class="btn-guia-header"
              (click)="alternarGuia()"
              [class.activo]="guiaAbierta()"
              title="Guía paso a paso y consideraciones de este módulo"
              aria-label="Abrir guía del módulo"
            >
              <cd-portal-icon name="spark" [size]="15" />
              <span>Guía</span>
            </button>
            <cd-theme-toggle />
            <a routerLink="/notificaciones" class="icono-mini" aria-label="Notificaciones">
              <cd-portal-icon name="bell" [size]="19" />
            </a>
            <details #menuCuenta class="cuenta-menu">
              <summary class="avatar" [attr.aria-label]="'Menú de ' + (auth.fullName() || 'usuario')">
                {{ iniciales() }}
              </summary>
              <div class="cuenta-menu__backdrop" (click)="menuCuenta.open = false" aria-hidden="true"></div>
              <div class="cuenta-menu__panel" (click)="menuCuenta.open = false">
                <div class="cuenta-menu__perfil">
                  <span class="avatar" aria-hidden="true">{{ iniciales() }}</span>
                  <div>
                    <strong>{{ auth.fullName() }}</strong>
                    <small>{{ auth.user()?.correo }}</small>
                  </div>
                </div>
                <a routerLink="/mis-reservas">Mis reservas</a>
                <a routerLink="/perfil">Mi perfil</a>
                @if (auth.isOwner() || auth.isOperador() || auth.isAdmin()) {
                  <div class="cuenta-menu__seccion-titulo">Cambiar de panel</div>
                  <a routerLink="/mi-resumen" class="panel-opcion">Cliente</a>
                  <a routerLink="/panel" class="panel-opcion activo">Propietario</a>
                  @if (auth.isOperador()) {
                    <a routerLink="/recepcion" class="panel-opcion">Recepción</a>
                  }
                  @if (auth.isAdmin()) {
                    <a routerLink="/admin" class="panel-opcion">Administración</a>
                  }
                }
                <a routerLink="/" class="panel-opcion">Volver al sitio</a>
                <button type="button" class="cuenta-menu__salir" (click)="salir()">Cerrar sesión</button>
              </div>
            </details>
          </div>
        </header>

        <div class="portal-content">
          @if (store.cargando()) {
            <cd-skeleton height="80px" radius="12px" />
          } @else if (auth.isAdmin() && !auth.isOwner()) {
            <div class="cd-card pendiente" role="status">
              <h2>Cuenta de administración</h2>
              <p class="cd-muted">
                No necesitas solicitar el rol de propietario. Si vas a publicar canchas propias, asigna el rol
                <strong>OWNER</strong> a tu cuenta desde Administración → Usuarios → Roles. Si solo vas a supervisar
                la operación, usa Administración → Supervisión.
              </p>
              <div class="cd-row">
                <a routerLink="/admin" class="cd-btn cd-btn--primary">Ir a Administración</a>
                <a routerLink="/perfil" class="cd-btn cd-btn--secondary">Ver mi perfil</a>
              </div>
            </div>
          } @else if (!store.aprobado()) {
            <div class="cd-card pendiente" role="status">
              <h2>Solicitud de propietario no aprobada</h2>
              <p class="cd-muted">
                @if (store.solicitud(); as s) {
                  Tu solicitud está en estado <strong>{{ s.estadoValidacion }}</strong>. Un administrador debe
                  validarla antes de publicar canchas.
                } @else {
                  Aún no tienes solicitud de propietario. Envía tu documento desde tu perfil.
                }
              </p>
              <a routerLink="/perfil" class="cd-btn cd-btn--primary">Ir a mi perfil</a>
            </div>
          } @else {
            <router-outlet />
          }
        </div>

        @if (guiaAbierta()) {
          <div class="guia-backdrop" (click)="guiaAbierta.set(false)" aria-hidden="true"></div>
          <aside class="guia-drawer" role="complementary" aria-label="Guía paso a paso y consideraciones">
            <div class="guia-drawer__header">
              <div class="guia-drawer__titulo">
                <cd-portal-icon [name]="guiaActual().icono" [size]="20" />
                <div>
                  <h2>{{ guiaActual().titulo }}</h2>
                  <small>{{ guiaActual().subtitulo }}</small>
                </div>
              </div>
              <button type="button" class="guia-drawer__close" (click)="guiaAbierta.set(false)" aria-label="Cerrar guía">✕</button>
            </div>

            <div class="guia-drawer__cuerpo">
              <div class="guia-bloque">
                <h3 class="guia-subtitulo">📋 Flujo recomendado</h3>
                <ol class="guia-pasos">
                  @for (paso of guiaActual().pasos; track paso) {
                    <li>{{ paso }}</li>
                  }
                </ol>
              </div>

              <div class="guia-bloque guia-bloque--destacado">
                <h3 class="guia-subtitulo">💡 Consideraciones clave</h3>
                <ul class="guia-lista">
                  @for (item of guiaActual().consideraciones; track item) {
                    <li>{{ item }}</li>
                  }
                </ul>
              </div>

              @if (guiaActual().faqs.length > 0) {
                <div class="guia-bloque">
                  <h3 class="guia-subtitulo">❓ Preguntas frecuentes</h3>
                  <dl class="guia-faqs">
                    @for (faq of guiaActual().faqs; track faq.pregunta) {
                      <dt>{{ faq.pregunta }}</dt>
                      <dd>{{ faq.respuesta }}</dd>
                    }
                  </dl>
                </div>
              }
            </div>
          </aside>
        }
      </div>
    </div>
  `,
  styles: `
    .panel-shell {
      display: grid;
      grid-template-columns: 252px minmax(0, 1fr);
      min-height: 100dvh;
      background: var(--cd-color-bg);
      transition: grid-template-columns 0.2s ease;
    }
    .panel-shell.panel-shell--colapsado {
      grid-template-columns: 74px minmax(0, 1fr);
    }
    .panel-side {
      position: sticky;
      top: 0;
      align-self: start;
      display: flex;
      flex-direction: column;
      height: 100dvh;
      min-height: 100dvh;
      min-width: 0;
      padding: 27px 14px 18px;
      background: #121f21;
      color: #ddece5;
      transition: width 0.2s ease, padding 0.2s ease;
    }
    .panel-side.panel-side--colapsado {
      width: 74px;
      padding: 24px 8px 18px;
    }
    .panel-side--colapsado .marca-lateral {
      padding: 5px 0 24px;
      justify-content: center;
    }
    .panel-side--colapsado .logo-name,
    .panel-side--colapsado .workspace-label,
    .panel-side--colapsado .side-link-text {
      display: none !important;
    }
    .panel-side--colapsado .panel-side__nav a,
    .panel-side--colapsado .panel-side__site,
    .panel-side--colapsado .panel-side__salir {
      justify-content: center;
      padding: 12px 0;
      gap: 0;
    }
    .panel-main {
      min-width: 0;
    }
    .marca-lateral {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 5px 13px 26px;
      color: #fff;
      text-decoration: none;
      white-space: nowrap;
    }
    .marca__icono {
      display: inline-grid;
      place-items: center;
      width: 38px;
      height: 38px;
      border-radius: 11px;
      background: var(--cd-color-primary, #328a6c);
      color: #fff;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.04em;
      flex-shrink: 0;
    }
    .logo-name {
      font-family: var(--cd-font-display);
      font-size: 21px;
      font-weight: 900;
      line-height: 0.93;
      letter-spacing: -0.055em;
      color: #fff;
    }
    .logo-name > span {
      color: #9ed77c;
    }
    .logo-name small {
      display: block;
      margin-top: 6px;
      color: #a0b3a8;
      font-family: var(--cd-font-sans, 'DM Sans', sans-serif);
      font-size: 7px;
      font-weight: 800;
      letter-spacing: 0.2em;
      text-transform: uppercase;
    }
    .workspace-label {
      margin: 13px 11px 19px;
      color: #607c76;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 0.17em;
      text-transform: uppercase;
    }
    .workspace-label span {
      display: block;
      margin-top: 9px;
      color: #b9d0c4;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0;
      text-transform: none;
    }
    .panel-side__nav {
      display: grid;
      gap: 3px;
    }
    .panel-side__nav a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      color: #96b0a7;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .panel-side__nav a:hover {
      background: #233b37;
      color: #fff;
    }
    .panel-side__nav a.activo {
      background: #284638;
      color: #ddffd4;
      box-shadow: inset 3px 0 #b4ed7c;
    }
    .panel-side__nav a cd-portal-icon {
      opacity: 0.85;
    }
    .panel-side__end {
      margin-top: auto;
      display: grid;
      gap: 6px;
    }
    .panel-side__site,
    .panel-side__salir {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: #96b0a7;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    .panel-side__site:hover {
      background: #233b37;
      color: #fff;
    }
    .panel-side__salir:hover {
      background: #3a2628;
      color: #ffb7b7;
    }
    .portal-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
      height: 78px;
      padding: 0 34px;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface);
    }
    .portal-top-left {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .breadcrumb {
      color: #9aa99e;
      font-size: 10px;
    }
    .breadcrumb span {
      margin: 0 4px;
      color: #bdcfc0;
    }
    .portal-title {
      margin: 0;
      font-family: var(--cd-font-display);
      font-size: 18px;
      letter-spacing: -0.02em;
    }
    .portal-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .icono-mini {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      color: var(--cd-color-text-muted);
      text-decoration: none;
    }
    .icono-mini:hover {
      background: var(--cd-color-surface-alt);
      color: var(--cd-color-text);
    }
    .accion-sitio {
      color: var(--cd-color-teal);
      font-size: 11px;
      font-weight: 800;
      text-decoration: none;
    }
    .accion-sitio:hover {
      text-decoration: underline;
    }
    .avatar {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: var(--cd-color-success-soft);
      color: var(--cd-color-success);
      font-family: var(--cd-font-display);
      font-size: 12px;
      font-weight: 900;
    }
    .portal-content {
      width: 100%;
      max-width: 1520px;
      margin: 0 auto;
      padding: 35px 35px 90px;
      min-width: 0;
    }
    .pendiente {
      display: grid;
      gap: var(--cd-space-3);
      justify-items: start;
    }
    @media (max-width: 900px) {
      .panel-shell {
        grid-template-columns: 1fr;
      }
      .portal-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 70;
        background: rgba(10, 20, 18, 0.58);
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.22s ease, visibility 0.22s ease;
      }
      .portal-backdrop.visible {
        opacity: 1;
        visibility: visible;
      }
      .panel-side {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 80;
        width: min(84vw, 304px);
        max-width: 304px;
        height: 100dvh;
        min-height: 0;
        padding: 22px 14px 18px;
        overflow-y: auto;
        border: 0;
        border-right: 1px solid #2b433a;
        display: block;
        transform: translateX(-100%);
        visibility: hidden;
        transition: transform 0.24s ease, visibility 0.24s ease;
      }
      .panel-side.abierto {
        transform: none;
        visibility: visible;
      }
      .drawer-close {
        display: grid;
        place-items: center;
        position: absolute;
        top: 16px;
        right: 14px;
        z-index: 2;
        width: 32px;
        height: 32px;
        border: 1px solid #365049;
        border-radius: 8px;
        background: #1b2f2b;
        color: #dfeee6;
        font-size: 17px;
        line-height: 1;
        cursor: pointer;
      }
      .marca-lateral {
        padding-right: 44px;
      }
      .panel-side__nav {
        display: grid;
        gap: 3px;
        width: auto;
        max-width: none;
        overflow: visible;
      }
      .panel-side__nav a {
        padding: 12px 14px;
      }
      .panel-side__end {
        margin-top: 24px;
      }
      .portal-menu-btn {
        display: inline-grid;
        place-items: center;
        flex: none;
        width: 44px;
        height: 44px;
        padding: 0;
        border: 0;
        border-radius: 10px;
        background: transparent;
        color: var(--cd-color-text);
        cursor: pointer;
      }
      .portal-menu-btn:hover {
        background: var(--cd-color-surface-alt);
      }
      .portal-menu-btn svg {
        display: block;
        width: 24px;
        height: 24px;
      }
      .portal-top {
        position: sticky;
        top: 0;
        z-index: 50;
        height: 64px;
        padding: 0 14px;
        gap: 10px;
      }
      .portal-top-left {
        flex: 1;
        min-width: 0;
      }
      .portal-content {
        padding: 20px 18px 70px;
      }
    }

    .btn-guia-header {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border: 1px solid var(--cd-color-border);
      border-radius: var(--cd-radius-full, 9999px);
      background: var(--cd-color-surface);
      color: var(--cd-color-text);
      font-size: var(--cd-text-xs);
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .btn-guia-header:hover,
    .btn-guia-header.activo {
      border-color: var(--cd-color-accent);
      background: color-mix(in srgb, var(--cd-color-accent) 12%, transparent);
      color: var(--cd-color-accent-strong, var(--cd-color-accent));
    }
    .guia-backdrop {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: rgba(0, 0, 0, 0.4);
      backdrop-filter: blur(2px);
    }
    .guia-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 100;
      width: 100%;
      max-width: 420px;
      background: var(--cd-color-surface);
      border-left: 1px solid var(--cd-color-border);
      box-shadow: -10px 0 30px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      animation: deslizarGuia 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes deslizarGuia {
      from {
        transform: translateX(100%);
      }
      to {
        transform: translateX(0);
      }
    }
    .guia-drawer__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 20px;
      border-bottom: 1px solid var(--cd-color-border);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.02));
    }
    .guia-drawer__titulo {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .guia-drawer__titulo h2 {
      margin: 0;
      font-size: var(--cd-text-base);
      font-weight: 700;
      line-height: 1.25;
    }
    .guia-drawer__titulo small {
      display: block;
      margin-top: 2px;
      color: var(--cd-color-text-muted);
      font-size: var(--cd-text-xs);
    }
    .guia-drawer__close {
      border: 0;
      background: transparent;
      font-size: 18px;
      color: var(--cd-color-text-muted);
      cursor: pointer;
      padding: 4px;
      line-height: 1;
    }
    .guia-drawer__close:hover {
      color: var(--cd-color-text);
    }
    .guia-drawer__cuerpo {
      flex: 1;
      overflow-y: auto;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .guia-bloque {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .guia-subtitulo {
      margin: 0;
      font-size: var(--cd-text-sm);
      font-weight: 700;
      color: var(--cd-color-text);
    }
    .guia-pasos {
      margin: 0;
      padding-left: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .guia-pasos li {
      padding: 8px 12px;
      border-radius: var(--cd-radius-sm);
      background: var(--cd-color-surface-alt, rgba(0, 0, 0, 0.03));
      border: 1px solid var(--cd-color-border);
      font-size: var(--cd-text-xs);
      line-height: 1.45;
    }
    .guia-bloque--destacado {
      padding: 14px;
      border-radius: var(--cd-radius-md);
      background: var(--cd-color-warning-soft, rgba(234, 179, 8, 0.08));
      border: 1px solid color-mix(in srgb, var(--cd-color-warning, #d97706) 25%, transparent);
    }
    .guia-bloque--destacado .guia-subtitulo {
      color: var(--cd-color-warning-strong, #b45309);
    }
    .guia-lista {
      margin: 0;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: var(--cd-text-xs);
      line-height: 1.4;
    }
    .guia-faqs {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .guia-faqs dt {
      font-weight: 700;
      font-size: var(--cd-text-xs);
      color: var(--cd-color-text);
    }
    .guia-faqs dd {
      margin: 2px 0 0;
      font-size: var(--cd-text-xs);
      color: var(--cd-color-text-muted);
      line-height: 1.4;
    }
  `,
})
export class PanelLayoutComponent implements OnInit {
  protected readonly store = inject(OwnerStore);
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly guiaAbierta = signal(false);

  protected readonly guiaActual = computed<GuiaModulo>(() => {
    const url = this.router.url;
    if (url.includes('/panel/agenda')) return GUIAS_MODULOS['agenda']!;
    if (url.includes('/panel/reservas')) return GUIAS_MODULOS['reservas']!;
    if (url.includes('/panel/liquidaciones')) return GUIAS_MODULOS['liquidaciones']!;
    if (url.includes('/panel/promociones')) return GUIAS_MODULOS['promociones']!;
    if (url.includes('/panel/metricas')) return GUIAS_MODULOS['metricas']!;
    if (url.includes('/panel/actividades')) return GUIAS_MODULOS['actividades']!;
    return GUIAS_MODULOS['resumen']!;
  });

  protected alternarGuia(): void {
    this.guiaAbierta.update((abierta) => !abierta);
  }

  ngOnInit(): void {
    void this.store.init();
  }

  protected async salir(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/']);
  }

  protected iniciales(): string {
    return this.auth
      .fullName()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte.charAt(0).toUpperCase())
      .join('') || 'CD';
  }
}
