package pe.com.canchadirecta.shared.application.port.out;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Puerto de salida para enviar correos transaccionales de reservas. El adaptador concreto
 * (SMTP) decide el formato; los servicios de reservas solo aportan los datos.
 */
public interface NotificadorCorreo {

    void reservaRegistrada(String correo, Long idReserva, String cancha,
                           Instant inicio, Instant fin, BigDecimal total);

    void reservaConfirmada(String correo, Long idReserva, String cancha, Instant inicio, Instant fin);

    void pagoAprobado(String correo, Long idReserva, BigDecimal monto);
}
