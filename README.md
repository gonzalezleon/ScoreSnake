# Score Snake

Score Snake es una version potenciada del clasico Snake hecha solo con HTML, CSS y JavaScript. Cada segmento del cuerpo muestra los digitos del puntaje y ahora podes elegir entre modos, temas y fondos mientras perseguis tu propio record.

## Caracteristicas principales

- **Inicio bajo demanda:** La partida arranca cuando moves la serpiente o presionas R; el juego permanece pausado al cargar la pagina.
- **Tres modos de juego:** 
  - *Clasico* mantiene las colisiones tradicionales.
  - *Zen* elimina colisiones con bordes y cuerpo para un flujo relajado.
  - *Survival* suma combo de velocidad, comidas negativas/bonus y paredes temporales.
- **Temas y fondos:** Cuatro temas (Classic Green/Blue/Red y Modern) mas modo claro/oscuro intercambiables en vivo.
- **HUD adaptable:** Panel con puntaje actual, record por modo, controles rapidos y estadisticas de combo en Survival.
- **Soporte completo de audio:** Sonidos para direccion, pausa, combo, paredes, nuevas comidas y un tono especial si superas tu record.
- **Control de sonido:** Boton dedicado y tecla **M** para silenciar o reactivar todos los efectos rapidamente.
- **Compatibilidad tactil y desktop:** Swipe en moviles, flechas en teclado, Espacio pausa y R reinicia tambien tras un Game Over.
- **Registros por modo:** Los records se guardan localmente por cada modo de juego.

## Controles

| Accion                | Teclado/Mouse                         | Pantalla tactil                 |
| --------------------- | ------------------------------------- | -------------------------------- |
| Mover                 | Flechas (arriba, abajo, izquierda, derecha) | Desliza en la direccion deseada  |
| Pausar/Reanudar       | Barra espaciadora                     | Boton de pausa (HUD)             |
| Reiniciar             | Tecla **R**                           | Boton de reinicio (HUD)          |
| Reinicio tras Game Over | Tecla **R** o boton "Jugar otra vez" | Boton "Jugar otra vez"           |
| Sonido On/Off         | Tecla **M**                           | Boton de sonido/mute (HUD)       |

## Modos de juego

- **Clasico:** El choque con paredes o cuerpo termina la partida. Ritmo acelerado a medida que comes.
- **Zen:** No hay choque. El tablero envuelve y, si el espacio se agota, la partida se reinicia automaticamente.
- **Survival:** 
  - Comer rapido aumenta el multiplicador de combo (hasta x4).
  - Aparecen comidas negativas, divisoras (/2) y multiplicadoras (x2) con tiempos de vida limitados.
  - Se generan paredes temporales de 3 a 5 celdas.
  - Cambiar de modo reinicia la partida y evita mezclar puntajes.

## Personalizacion

- **Temas:** Classic Green, Classic Blue, Classic Red y Modern (con estetica renovada y tipografia sans-serif).
- **Fondos:** Alterna entre modo claro y oscuro, optimizado para mantener legibilidad en los selectores y HUD.

## Estructura del proyecto

- `index.html` - Layout del juego, encabezado informativo y HUD.
- `style.css` - Temas, modo claro/oscuro, tablero responsivo y estilo del encabezado.
- `script.js` - Logica del juego, modos, combo Survival, audio y almacenamiento local.

## Ejecutar el proyecto

1. Clona o descarga el repositorio.
2. Abri `index.html` en tu navegador favorito. No se requiere servidor.
3. Ajusta los enlaces de la seccion "Desarrollador" del encabezado con tus datos de contacto.

## Personalizacion sugerida

- Reemplaza el nombre, email y enlaces del panel "Desarrollador" en `index.html` con tu informacion.
- Modifica los sonidos o los tiempos de los eventos en `script.js` para ajustar la dificultad de Survival.
- Anadi nuevos temas simplemente definiendo variables CSS (`--primary-color`, `--board-background`, etc.).

## Licencia

Proyecto disponible bajo la licencia MIT. Se aceptan issues y mejoras.
