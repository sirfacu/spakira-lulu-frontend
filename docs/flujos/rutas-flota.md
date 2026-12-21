# Rutas y flota

## Dónde

Menú de primer nivel **Rutas** (`/panel/rutas`). El enlace viejo bajo Hotel redirige acá.

Requisito: módulo Hotel encendido y rol admin o capacidad `hotel.operate`.

## Recorridos

1. Elegí la fecha del día.
2. **Revisar hotel** arma recogidas/entregas a partir de salidas del hotel (nombres del día, sin AM/PM).
3. Podés crear un recorrido con nombre libre y vehículo opcional.
4. Paradas: reordenar, quitar, o **Asignar a…** otro recorrido.
5. **Copiar WhatsApp** y **Abrir Maps** usan el orden de la tabla.

## Flota

- Admin: alta de conductores y vehículos (marca, modelo, placa, particular/público, ciudad, cupo).
- Colaborador con hotel: ve la flota en solo lectura.
- Placa se normaliza (sin guiones, mayúsculas). No se desactiva un conductor con vehículo activo.

## Pico y placa (demo)

- Banner por ciudad según reglas de demostración (no es la norma oficial vigente).
- Vehículo particular restringido ese día: no se asigna; admin puede **Asignar igual** (queda auditado).
- Público o día libre: se asigna sin bloqueo.

## Fuera de este flujo

Pago al conductor, GPS en vivo y domicilio spa completo quedan para cortes posteriores.
