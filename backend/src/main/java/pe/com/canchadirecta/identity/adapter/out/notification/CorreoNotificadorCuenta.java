package pe.com.canchadirecta.identity.adapter.out.notification;

import io.quarkus.mailer.Mail;
import io.quarkus.mailer.Mailer;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;
import pe.com.canchadirecta.identity.application.port.out.NotificadorCuenta;
import pe.com.canchadirecta.shared.application.port.out.NotificadorCorreo;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Notificador de cuenta por correo.
 *
 * <p>Con {@code cd.notificaciones.modo=smtp} envia un correo real (Quarkus Mailer)
 * con el enlace de verificacion o recuperacion construido sobre {@code cd.app.url}.
 * Con el modo {@code log} (por defecto) solo registra el envio en el log, util en
 * pruebas locales sin proveedor SMTP configurado.</p>
 *
 * <p>El envio lo realiza el backend de forma saliente hacia el servidor SMTP, por lo
 * que funciona igual en localhost: el tunel (VS Code / cloudflared / ngrok) solo cambia
 * la URL publica de los enlaces, configurable con {@code cd.app.url}.</p>
 */
@ApplicationScoped
public class CorreoNotificadorCuenta implements NotificadorCuenta, NotificadorCorreo {

    private static final Logger LOG = Logger.getLogger(CorreoNotificadorCuenta.class);

    private static final ZoneId ZONA = ZoneId.of("America/Lima");
    private static final DateTimeFormatter FECHA_HORA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZONA);

    @Inject
    Mailer mailer;

    @ConfigProperty(name = "cd.notificaciones.modo", defaultValue = "log")
    String modo;

    @ConfigProperty(name = "cd.notificaciones.registrar-token-en-log", defaultValue = "true")
    boolean registrarTokenEnLog;

    @ConfigProperty(name = "cd.app.url", defaultValue = "http://localhost:8083")
    String appUrl;

    @ConfigProperty(name = "cd.notificaciones.remitente", defaultValue = "no-responder@canchadirecta.pe")
    String remitente;

    @Override
    public void enviarRecuperacionPassword(String correoDestino, String tokenEnClaro, Instant expiraEn) {
        String enlace = enlace("/auth/recuperar?token=" + codificar(tokenEnClaro));
        String cuerpo = """
                Hola,

                Recibimos una solicitud para restablecer la contrasena de tu cuenta en CanchaDirecta.

                Abre este enlace para definir una nueva contrasena:
                %s

                Si el enlace no abre, pega este token en la pantalla de recuperacion:
                %s

                El enlace caduca el %s. Si no solicitaste este cambio, ignora este mensaje.

                — CanchaDirecta
                """.formatted(enlace, tokenEnClaro, expiraEn);
        enviar(correoDestino, "Recupera tu contrasena · CanchaDirecta", cuerpo, tokenEnClaro,
                "Recuperacion de contrasena", expiraEn);
    }

    @Override
    public void enviarVerificacionCorreo(String correoDestino, String tokenEnClaro, Instant expiraEn) {
        String enlace = enlace("/auth/verificar?token=" + codificar(tokenEnClaro));
        String cuerpo = """
                Hola,

                Gracias por registrarte en CanchaDirecta. Confirma tu correo con este enlace:

                %s

                Si el enlace no abre, pega este token en la pantalla de verificacion:
                %s

                El enlace caduca el %s.

                — CanchaDirecta
                """.formatted(enlace, tokenEnClaro, expiraEn);
        enviar(correoDestino, "Verifica tu correo · CanchaDirecta", cuerpo, tokenEnClaro,
                "Verificacion de correo", expiraEn);
    }

    @Override
    public void reservaRegistrada(String correo, Long idReserva, String cancha,
                                  Instant inicio, Instant fin, BigDecimal total) {
        String cuerpo = """
                Hola,

                Registramos tu reserva #%d en CanchaDirecta.

                Cancha: %s
                Horario: %s a %s
                Total estimado: S/ %s

                Puedes verla en: %s

                Recuerda que la reserva queda pendiente hasta que el establecimiento la confirme.

                — CanchaDirecta
                """.formatted(idReserva, cancha, FECHA_HORA.format(inicio), FECHA_HORA.format(fin),
                total, enlace("/mis-reservas/" + idReserva));
        entregar(correo, "Reserva registrada · CanchaDirecta", cuerpo);
    }

    @Override
    public void reservaConfirmada(String correo, Long idReserva, String cancha, Instant inicio, Instant fin) {
        String cuerpo = """
                Hola,

                Tu reserva #%d fue confirmada.

                Cancha: %s
                Horario: %s a %s

                Te esperamos. Puedes ver el detalle en: %s

                — CanchaDirecta
                """.formatted(idReserva, cancha, FECHA_HORA.format(inicio), FECHA_HORA.format(fin),
                enlace("/mis-reservas/" + idReserva));
        entregar(correo, "Reserva confirmada · CanchaDirecta", cuerpo);
    }

    @Override
    public void pagoAprobado(String correo, Long idReserva, BigDecimal monto) {
        String cuerpo = """
                Hola,

                Registramos el pago de tu reserva #%d por S/ %s. El pago fue aprobado.

                Puedes ver el detalle en: %s

                — CanchaDirecta
                """.formatted(idReserva, monto, enlace("/mis-reservas/" + idReserva));
        entregar(correo, "Pago aprobado · CanchaDirecta", cuerpo);
    }

    /** Entrega sin token (reservas/pagos): respeta el modo y no rompe el flujo si falla. */
    private void entregar(String destino, String asunto, String cuerpo) {
        if (!modoSmtp()) {
            LOG.infof("[SIMULADO] Correo '%s' para %s:\n%s", asunto, destino, cuerpo);
            return;
        }
        try {
            mailer.send(Mail.withText(destino, asunto, cuerpo).setFrom(remitente));
            LOG.infof("Correo '%s' enviado a %s", asunto, destino);
        } catch (RuntimeException e) {
            LOG.errorf(e, "No se pudo enviar el correo '%s' a %s; revisa la configuracion SMTP",
                    asunto, destino);
        }
    }

    private boolean modoSmtp() {
        return "smtp".equalsIgnoreCase(modo) || "correo".equalsIgnoreCase(modo);
    }

    private void enviar(String destino, String asunto, String cuerpo, String tokenEnClaro,
                        String tipo, Instant expiraEn) {
        if (!"smtp".equalsIgnoreCase(modo) && !"correo".equalsIgnoreCase(modo)) {
            registrarEnLog(tipo, destino, tokenEnClaro, expiraEn);
            return;
        }
        try {
            mailer.send(Mail.withText(destino, asunto, cuerpo).setFrom(remitente));
            LOG.infof("Correo '%s' enviado a %s", asunto, destino);
        } catch (RuntimeException e) {
            // No romper el flujo (el endpoint responde 202 igual): se deja rastro y,
            // si esta habilitado, el token en el log para poder completar el flujo.
            LOG.errorf(e, "No se pudo enviar el correo '%s' a %s; revisa la configuracion SMTP",
                    asunto, destino);
            if (registrarTokenEnLog) {
                registrarEnLog(tipo, destino, tokenEnClaro, expiraEn);
            }
        }
    }

    private void registrarEnLog(String tipo, String destino, String tokenEnClaro, Instant expiraEn) {
        if (registrarTokenEnLog) {
            LOG.infof("[SIMULADO] %s para %s (expira %s). Token: %s",
                    tipo, destino, expiraEn, tokenEnClaro);
        } else {
            LOG.infof("[SIMULADO] %s para %s (expira %s)", tipo, destino, expiraEn);
        }
    }

    private String enlace(String ruta) {
        String base = appUrl == null ? "" : appUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + ruta;
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor == null ? "" : valor, StandardCharsets.UTF_8);
    }
}
