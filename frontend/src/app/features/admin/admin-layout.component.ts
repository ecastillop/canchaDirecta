import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { PortalIconComponent } from '../../shared/ui/portal-icon/portal-icon.component';
import { CdThemeToggleComponent } from '../../shared/ui/theme-toggle/cd-theme-toggle.component';
import { PortalDrawerDirective } from '../../shared/layout/portal-drawer.directive';

const TITULOS: Record<string, string> = {
  '/admin': 'Visión global',
  '/admin/propietarios': 'Propietarios',
  '/admin/reclamos': 'Reclamos y soporte',
  '/admin/usuarios': 'Usuarios y permisos',
  '/admin/promociones': 'Promociones y cupones',
  '/admin/cocheras': 'Cocheras',
  '/admin/supervision': 'Supervisión',
  '/admin/operadores': 'Operadores de recepción',
  '/admin/transacciones': 'Transacciones',
  '/admin/actividades': 'Actividades',
  '/admin/reportes': 'Reportes',
  '/admin/auditoria': 'Auditoría',
  '/admin/configuracion': 'Configuración',
};

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PortalIconComponent, CdThemeToggleComponent, PortalDrawerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="admin-shell" [class.admin-shell--colapsado]="drawer.collapsed()" cdPortalDrawer #drawer="cdPortalDrawer">
      <div class="portal-backdrop" [class.visible]="drawer.open()" (click)="drawer.cerrar()" aria-hidden="true"></div>
      <aside class="admin-side" id="admin-menu" [class.abierto]="drawer.open()" [class.admin-side--colapsado]="drawer.collapsed()">
        <button type="button" class="drawer-close" (click)="drawer.cerrar()" aria-label="Cerrar menú">×</button>
        <a routerLink="/" class="marca-lateral" aria-label="CanchaDirecta, ir al inicio" title="CanchaDirecta">
          <span class="marca__icono" aria-hidden="true">A</span>
          <span class="logo-name">
            cancha<span>directa</span>
            <small>RESERVA · JUEGA · REPITE</small>
          </span>
        </a>

        <div class="workspace-label">ESPACIO DE TRABAJO <span>Administrador</span></div>
        <nav class="admin-side__nav" aria-label="Menú de administración">
          <a routerLink="/admin" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: true }" title="Visión global">
            <cd-portal-icon name="grid" /> <span class="side-link-text">Visión global</span>
          </a>
          <a routerLink="/admin/propietarios" routerLinkActive="activo" title="Propietarios">
            <cd-portal-icon name="shield" /> <span class="side-link-text">Propietarios</span>
          </a>
          <a routerLink="/admin/reclamos" routerLinkActive="activo" title="Reclamos y soporte">
            <cd-portal-icon name="help" /> <span class="side-link-text">Reclamos y soporte</span>
          </a>
          <a routerLink="/admin/usuarios" routerLinkActive="activo" title="Usuarios">
            <cd-portal-icon name="users" /> <span class="side-link-text">Usuarios</span>
          </a>
          <a routerLink="/admin/promociones" routerLinkActive="activo" title="Promociones">
            <cd-portal-icon name="ticket" /> <span class="side-link-text">Promociones</span>
          </a>
          <a routerLink="/admin/cocheras" routerLinkActive="activo" title="Cocheras">
            <cd-portal-icon name="building" /> <span class="side-link-text">Cocheras</span>
          </a>
          <a routerLink="/admin/supervision" routerLinkActive="activo" title="Supervisión">
            <cd-portal-icon name="list" /> <span class="side-link-text">Supervisión</span>
          </a>
          <a routerLink="/admin/operadores" routerLinkActive="activo" title="Operadores">
            <cd-portal-icon name="users" /> <span class="side-link-text">Operadores</span>
          </a>
          <a routerLink="/admin/transacciones" routerLinkActive="activo" title="Transacciones">
            <cd-portal-icon name="credit" /> <span class="side-link-text">Transacciones</span>
          </a>
          <a routerLink="/admin/actividades" routerLinkActive="activo" title="Actividades">
            <cd-portal-icon name="spark" /> <span class="side-link-text">Actividades</span>
          </a>
          <a routerLink="/admin/reportes" routerLinkActive="activo" title="Reportes">
            <cd-portal-icon name="chart" /> <span class="side-link-text">Reportes</span>
          </a>
          <a routerLink="/admin/auditoria" routerLinkActive="activo" title="Auditoría">
            <cd-portal-icon name="receipt" /> <span class="side-link-text">Auditoría</span>
          </a>
          <a routerLink="/admin/configuracion" routerLinkActive="activo" title="Configuración">
            <cd-portal-icon name="settings" /> <span class="side-link-text">Configuración</span>
          </a>
        </nav>

        <div class="admin-side__end">
          <a routerLink="/" class="admin-side__site" title="Volver al sitio"><cd-portal-icon name="logout" [size]="17" /> <span class="side-link-text">Volver al sitio</span></a>
          <button type="button" class="admin-side__salir" (click)="salir()" title="Cerrar sesión"><span class="side-link-text">Cerrar sesión</span></button>
        </div>
      </aside>

      <div class="admin-main">
        <header class="portal-top">
          <button
            type="button"
            class="portal-menu-btn"
            (click)="drawer.alternar()"
            [attr.aria-expanded]="drawer.open()"
            aria-controls="admin-menu"
            aria-label="Abrir menú de administración"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          <div class="portal-top-left">
            <span class="breadcrumb">CanchaDirecta <span>/</span> Administrador</span>
            <h1 class="portal-title">{{ titulo() }}</h1>
          </div>
          <div class="portal-actions">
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
                  @if (auth.isOwner() || auth.isAdmin()) {
                    <a routerLink="/panel" class="panel-opcion">Propietario</a>
                  }
                  @if (auth.isOperador() || auth.isAdmin()) {
                    <a routerLink="/recepcion" class="panel-opcion">Recepción</a>
                  }
                  <a routerLink="/admin" class="panel-opcion activo">Administración</a>
                }
                <a routerLink="/" class="panel-opcion">Volver al sitio</a>
                <button type="button" class="cuenta-menu__salir" (click)="salir()">Cerrar sesión</button>
              </div>
            </details>
          </div>
        </header>

        <div class="portal-content">
          <router-outlet />
        </div>
      </div>
    </div>
  `,
  styles: `
    .admin-shell {
      display: grid;
      grid-template-columns: 252px minmax(0, 1fr);
      min-height: 100dvh;
      background: var(--cd-color-bg);
      transition: grid-template-columns 0.2s ease;
    }
    .admin-shell.admin-shell--colapsado {
      grid-template-columns: 74px minmax(0, 1fr);
    }
    .admin-side {
      position: sticky;
      top: 0;
      align-self: start;
      display: flex;
      flex-direction: column;
      height: 100dvh;
      min-width: 0;
      padding: 27px 14px 18px;
      background: #121f21;
      color: #ddece5;
      transition: width 0.2s ease, padding 0.2s ease;
    }
    .admin-side.admin-side--colapsado {
      width: 74px;
      padding: 24px 8px 18px;
    }
    .admin-side--colapsado .marca-lateral {
      padding: 5px 0 24px;
      justify-content: center;
    }
    .admin-side--colapsado .logo-name,
    .admin-side--colapsado .workspace-label,
    .admin-side--colapsado .side-link-text {
      display: none !important;
    }
    .admin-side--colapsado .admin-side__nav a,
    .admin-side--colapsado .admin-side__site,
    .admin-side--colapsado .admin-side__salir {
      justify-content: center;
      padding: 12px 0;
      gap: 0;
    }
    .admin-main {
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
    .admin-side__nav {
      display: grid;
      gap: 3px;
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      align-content: start;
    }
    .admin-side__nav a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      color: #96b0a7;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
    }
    .admin-side__nav a:hover {
      background: #233b37;
      color: #fff;
    }
    .admin-side__nav a.activo {
      background: #284638;
      color: #ddffd4;
      box-shadow: inset 3px 0 #b4ed7c;
    }
    .admin-side__nav cd-portal-icon {
      opacity: 0.85;
    }
    .admin-side__end {
      margin-top: auto;
      display: grid;
      gap: 6px;
      flex-shrink: 0;
    }
    .admin-side__site,
    .admin-side__salir {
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
    .admin-side__site:hover {
      background: #233b37;
      color: #fff;
    }
    .admin-side__salir:hover {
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
    @media (max-width: 900px) {
      .admin-shell {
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
      .admin-side {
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
      .admin-side.abierto {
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
      .admin-side__nav {
        display: grid;
        gap: 3px;
        width: auto;
        max-width: none;
        overflow: visible;
      }
      .admin-side__nav a {
        padding: 12px 14px;
      }
      .admin-side__end {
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
  `,
})
export class AdminLayoutComponent {
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      map(() => this.router.url.split('?')[0]),
      startWith(this.router.url.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );

  protected readonly titulo = computed(() => TITULOS[this.url()] ?? 'Administración');
  protected readonly iniciales = computed(
    () =>
      this.auth
        .fullName()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((parte) => parte.charAt(0).toUpperCase())
        .join('') || 'CD',
  );

  protected async salir(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/']);
  }
}
