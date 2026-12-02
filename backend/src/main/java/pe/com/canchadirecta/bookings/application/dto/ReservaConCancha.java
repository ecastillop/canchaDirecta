package pe.com.canchadirecta.bookings.application.dto;

import pe.com.canchadirecta.bookings.domain.model.Reserva;

/**
 * Reserva junto con el nombre de su cancha, resuelto en la misma consulta. Evita que el
 * cliente tenga que pedir el detalle de cada cancha (N+1) solo para mostrar su nombre.
 */
public record ReservaConCancha(Reserva reserva, String canchaNombre) {
}
