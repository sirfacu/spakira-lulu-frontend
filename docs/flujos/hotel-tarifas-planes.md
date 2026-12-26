# Hotel: tarifas, planes colegio y reglas

## Quién puede editar

- Solo **admin** guarda Tarifas y crea/edita/desactiva planes.
- Colaborador con hotel puede **ver** precios y planes, no cambiarlos.

## Dónde

**Hotel → Configuración → Tarifas** (tres pestañas: Estadía | Colegio | Reglas).

## Estadía

- Precio de noche, pack y tarifas de matriculado.
- Calendario de temporadas (alta / baja / normal) con % o monto.
- Guardar cambios aplica al tarifario del negocio (todas las habitaciones iguales en este corte).

## Colegio

- **Colegio 1 día** + horarios de entrada/salida: se guardan con el botón global de Tarifas.
- **Planes mensuales** (tabla): nombre, días/semana, mínimo de días, precio COP/mes.
  - Agregar, editar, desactivar / reactivar.
  - Desactivar no borra matrículas ya activas; sí impide matrículas y reservas nuevas con ese plan.

## Reglas

- Interruptor **6 noches pagas → 7ª gratis**.
- Porcentajes multi-mascota (2, 3, 4+).
- Festivo Colombia (porcentaje extra) y lista editable de fechas.

## Relación con la reserva

- Noche: el precio efectivo usa temporada/festivo del **día de inicio** (snapshot).
- Colegio día: precio «Colegio 1 día».
- Colegio semana/quincena/mes: precio derivado del **plan** elegido (plano al egresar).
