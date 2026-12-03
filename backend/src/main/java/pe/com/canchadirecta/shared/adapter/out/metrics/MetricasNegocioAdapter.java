package pe.com.canchadirecta.shared.adapter.out.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import pe.com.canchadirecta.shared.application.port.out.MetricasNegocio;

/**
 * Adaptador de metricas de negocio (Micrometer/Prometheus).
 *
 * <p>Los contadores permiten observar el flujo funcional desde Grafana: reservas
 * creadas/confirmadas y pagos aprobados/rechazados. Se registran de forma perezosa en
 * el {@link MeterRegistry} y se incrementan en el punto de exito de cada caso de uso.</p>
 */
@ApplicationScoped
public class MetricasNegocioAdapter implements MetricasNegocio {

    private final MeterRegistry registry;

    @Inject
    public MetricasNegocioAdapter(MeterRegistry registry) {
        this.registry = registry;
    }

    @Override
    public void reservaCreada() {
        contar("reservas.creadas", "Reservas nuevas registradas");
    }

    @Override
    public void reservaConfirmada() {
        contar("reservas.confirmadas", "Reservas confirmadas por propietario o administracion");
    }

    @Override
    public void pagoAprobado() {
        contar("pagos.aprobados", "Pagos simulados aprobados");
    }

    @Override
    public void pagoRechazado() {
        contar("pagos.rechazados", "Pagos simulados rechazados");
    }

    private void contar(String nombre, String descripcion) {
        Counter.builder(nombre)
                .description(descripcion)
                .register(registry)
                .increment();
    }
}
