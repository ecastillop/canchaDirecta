package pe.com.canchadirecta.bookings.application.dto;

/** Correo del titular y nombre de la cancha, para armar las notificaciones por email. */
public record DatosNotificacion(String correo, String canchaNombre) {
}
