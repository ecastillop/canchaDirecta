package pe.com.canchadirecta.shared.application.port.out;

/** Contadores de negocio expuestos al monitoreo (implementados por un adaptador). */
public interface MetricasNegocio {

    void reservaCreada();

    void reservaConfirmada();

    void pagoAprobado();

    void pagoRechazado();
}
