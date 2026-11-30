import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { NotificacionesStore } from '../../core/api/notificaciones.store';
import { PortalIconComponent } from '../../shared/ui/portal-icon/portal-icon.component';
import { CdThemeToggleComponent } from '../../shared/ui/theme-toggle/cd-theme-toggle.component';
import { PortalDrawerDirective } from '../../shared/layout/portal-drawer.directive';

@Component({
  selector: 'app-cuenta-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PortalIconComponent, CdThemeToggleComponent, PortalDrawerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cuenta-shell" [class.cuenta-shell--colapsado]="drawer.collapsed()" cdPortalDrawer #drawer="cdPortalDrawer">
      <div class="portal-backdrop" [class.visible]="drawer.open()" (click)="drawer.cerrar()" aria-hidden="true"></div>
      <aside class="cuenta-side" id="cuenta-menu" [class.abierto]="drawer.open()" [class.cuenta-side--colapsado]="drawer.collapsed()">
        <button type="button" class="drawer-close" (click)="drawer.cerrar()" aria-label="Cerrar menú">×</button>
        <a routerLink="/" class="marca-lateral" aria-label="CanchaDirecta, ir al inicio" title="CanchaDirecta">
          <span class="marca__icono" aria-hidden="true">A</span>
          <span class="logo-name">
            cancha<span>directa</span>
            <small>RESERVA · JUEGA · REPITE</small>
          </span>
        </a>

        <div class="workspace-label">ESPACIO DE TRABAJO <span>Cliente</span></div>
        <nav class="cuenta-side__nav" aria-label="Menú de mi cuenta">
          <a routerLink="/mi-resumen" routerLinkActive="activo" title="Resumen"><cd-portal-icon name="grid" /> <span class="side-link-text">Resumen</span></a>
          <a routerLink="/mis-reservas" routerLinkActive="activo" title="Mis reservas"><cd-portal-icon name="calendar" /> <span class="side-link-text">Mis reservas</span></a>
          <a routerLink="/mis-inscripciones" routerLinkActive="activo" title="Mis inscripciones"><cd-portal-icon name="ticket" /> <span class="side-link-text">Mis inscripciones</span></a>
          <a routerLink="/favoritos" routerLinkActive="activo" title="Favoritos"><cd-portal-icon name="heart" /> <span class="side-link-text">Favoritos</span></a>
          <a routerLink="/notificaciones" routerLinkActive="activo" title="Notificaciones"><cd-portal-icon name="bell" /> <span class="side-link-text">Notificaciones</span></a>
          <a routerLink="/ayuda" routerLinkActive="activo" title="Centro de ayuda"><cd-portal-icon name="help" /> <span class="side-link-text">Centro de ayuda</span></a>
          <a routerLink="/reclamos" routerLinkActive="activo" title="Reclamos"><cd-portal-icon name="receipt" /> <span class="side-link-text">Reclamos</span></a>
          <a routerLink="/perfil" routerLinkActive="activo" title="Mi perfil"><cd-portal-icon name="user" /> <span class="side-link-text">Mi perfil</span></a>
        </nav>

        <div class="cuenta-side__end">
          <a routerLink="/" class="cuenta-side__volver" title="Volver al sitio"><cd-portal-icon name="logout" [size]="17" /> <span class="side-link-text">Volver al sitio</span></a>
          <button type="button" class="cuenta-side__salir" (click)="salir()" title="Cerrar sesión"><span class="side-link-text">Cerrar sesión</span></button>
        </div>
      </aside>

      <div class="cuenta-main">
        <header class="portal-top">
          <button
            type="button"
            class="portal-menu-btn"
            (click)="drawer.alternar()"
            [attr.aria-expanded]="drawer.open()"
            aria-controls="cuenta-menu"
            aria-label="Abrir menú de mi cuenta"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          <div class="portal-top-left">
            <span class="breadcrumb">CanchaDirecta <span>/</span> Cliente</span>
            <strong>Mi cuenta</strong>
          </div>
          <div class="portal-actions">
            <cd-theme-toggle />
            <a
              routerLink="/notificaciones"
              class="icono-mini"
              [attr.aria-label]="
                badge() > 0 ? 'Notificaciones, ' + badge() + ' sin leer' : 'Notificaciones'
              "
            >
              <cd-portal-icon name="bell" [size]="19" />
              @if (badge() > 0) {
                <span class="icono-badge" aria-hidden="true">{{ badge() > 9 ? '9+' : badge() }}</span>
              }
            </a>
            <details #menuCuenta class="cuenta-menu">
              <summary class="avatar" [attr.aria-label]="'Menú de ' + (auth.fullName() || 'usuario')">
                {{ inicial() }}
              </summary>
              <div class="cuenta-menu__backdrop" (click)="menuCuenta.open = false" aria-hidden="true"></div>
              <div class="cuenta-menu__panel" (click)="menuCuenta.open = false">
                <div class="cuenta-menu__perfil">
                  <span class="avatar" aria-hidden="true">{{ inicial() }}</span>
                  <div>
                    <strong>{{ auth.fullName() }}</strong>
                    <small>{{ auth.user()?.correo }}</small>
                  </div>
                </div>
                <a routerLink="/mis-reservas">Mis reservas</a>
                <a routerLink="/perfil">Mi perfil</a>
                @if (auth.isOwner() || auth.isOperador() || auth.isAdmin()) {
                  <div class="cuenta-menu__seccion-titulo">Cambiar de panel</div>
                  <a routerLink="/mi-resumen" class="panel-opcion activo">Cliente</a>
                  @if (auth.isOwner() || auth.isAdmin()) {
                    <a routerLink="/panel" class="panel-opcion">Propietario</a>
                  }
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
          <router-outlet />
        </div>
      </div>
    </div>
  `,
  styles: `
    .cuenta-shell {
      display: grid;
      grid-template-columns: 252px minmax(0, 1fr);
      min-height: 100dvh;
      background: var(--cd-color-bg);
      transition: grid-template-columns 0.2s ease;
    }
    .cuenta-shell.cuenta-shell--colapsado {
      grid-template-columns: 74px minmax(0, 1fr);
    }
    .cuenta-side {
      position: sticky;
      top: 0;
      align-self: start;
      display: flex;
      flex-direction: column;
      gap: 0;
      height: 100dvh;
      min-height: 100dvh;
      min-width: 0;
      padding: 27px 14px 18px;
      background: #121f21;
      color: #ddece5;
      transition: width 0.2s ease, padding 0.2s ease;
    }
    .cuenta-side.cuenta-side--colapsado {
      width: 74px;
      padding: 24px 8px 18px;
    }
    .cuenta-side--colapsado .marca-lateral {
      padding: 5px 0 24px;
      justify-content: center;
    }
    .cuenta-side--colapsado .logo-name,
    .cuenta-side--colapsado .workspace-label,
    .cuenta-side--colapsado .side-link-text {
      display: none !important;
    }
    .cuenta-side--colapsado .cuenta-side__nav a,
    .cuenta-side--colapsado .cuenta-side__volver,
    .cuenta-side--colapsado .cuenta-side__salir {
      justify-content: center;
      padding: 12px 0;
      gap: 0;
    }
    .cuenta-main {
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
    .cuenta-side__nav {
      display: grid;
      gap: 3px;
    }
    .cuenta-side__nav a {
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
    .cuenta-side__nav a:hover {
      background: #233b37;
      color: #fff;
    }
    .cuenta-side__nav a.activo {
      background: #284638;
      color: #ddffd4;
      box-shadow: inset 3px 0 #b4ed7c;
    }
    .cuenta-side__nav a cd-portal-icon {
      opacity: 0.85;
    }
    .cuenta-side__end {
      margin-top: auto;
      display: grid;
      gap: 6px;
    }
    .cuenta-side__volver,
    .cuenta-side__salir {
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
    .cuenta-side__volver:hover {
      background: #233b37;
      color: #fff;
    }
    .cuenta-side__salir:hover {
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
    .portal-top-left strong {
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
      position: relative;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      color: var(--cd-color-text-muted);
      text-decoration: none;
    }
    .icono-badge {
      position: absolute;
      top: 1px;
      right: 1px;
      min-width: 17px;
      height: 17px;
      padding: 0 4px;
      display: inline-grid;
      place-items: center;
      border-radius: var(--cd-radius-pill);
      background: #b55356;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      line-height: 1;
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
      .cuenta-shell {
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
      .cuenta-side {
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
      .cuenta-side.abierto {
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
      .cuenta-side__nav {
        display: grid;
        gap: 3px;
        width: auto;
        max-width: none;
        overflow: visible;
      }
      .cuenta-side__nav a {
        padding: 12px 14px;
      }
      .cuenta-side__end {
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
export class CuentaLayoutComponent {
  protected readonly auth = inject(AuthStore);
  private readonly notificaciones = inject(NotificacionesStore);
  private readonly router = inject(Router);

  protected readonly badge = this.notificaciones.noLeidas;

  protected inicial(): string {
    return this.auth.fullName().charAt(0).toUpperCase() || '?';
  }

  protected async salir(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/']);
  }
}
