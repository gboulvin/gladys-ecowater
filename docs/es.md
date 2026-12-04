# EcoWater

Descalcificadores de agua EcoWater conectados: nivel de sal, consumo de agua, regeneración.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **EcoWater** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- **Correo** y **contraseña de la cuenta EcoWater**: los de la aplicación móvil de EcoWater.
- **Región de la cuenta**: Europa, o Estados Unidos / Canadá, según dónde se creó la cuenta.
- **Alerta de sal baja (%)**: el nivel en el que se activa el disparador «Nivel de sal bajo» (20 % por defecto).
- **Intervalo de actualización (s)**: frecuencia de lectura de los descalcificadores (600 s por defecto, 300 s como mínimo).

Guarde y use **Probar la conexión con EcoWater** para comprobar la cuenta: el mensaje indica cuántos descalcificadores se encontraron.

El descalcificador solo habla con la nube de EcoWater, no hay conexión local: Gladys necesita Internet y la integración no funciona sin conexión.

## Uso

Cada descalcificador de la cuenta es un dispositivo, que se añade desde la pestaña de descubrimiento. Sus funciones:

- nivel de sal (%), días hasta quedarse sin sal, tipo de sal;
- agua tratada disponible, agua usada hoy, consumo medio diario (litros), caudal (m³/h);
- días desde la última regeneración, estado de la regeneración (ninguna, programada, en curso), regeneración activada.

Los contadores de roca eliminada de la integración de Home Assistant no se exponen: Gladys no tiene unidad de masa.

## Escenas y paneles

Disparadores de escena (filtrables por descalcificador):

- **Nivel de sal bajo**: el nivel bajó al porcentaje de alerta. Variables: `salt_level`, `days_left`, `threshold`.
- **Regeneración iniciada** y **Regeneración terminada**. Variables: `salt_level`, `days_left`.

Acción de escena: **Actualizar datos del descalcificador** pide al descalcificador que informe datos recientes (unos 30 segundos) y devuelve `salt_level`, `water_used_today` y `regeneration_in_progress`.

Widget del panel: **Descalcificador** muestra el nivel de sal, el agua usada hoy, el estado de la regeneración y los días de sal restantes, con un botón para actualizar. Elija el descalcificador en los ajustes del widget (el primero por defecto).

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-ecowater/issues).

Esta integración se basa en la [integración de Home Assistant para EcoWater](https://github.com/barleybobs/homeassistant-ecowater-softener) y usa la misma API de nube no oficial.
