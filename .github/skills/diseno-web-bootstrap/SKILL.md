---
name: diseno-web-bootstrap
description: Construye y adapta las páginas del sistema SGTJ a partir de sus mockups y guía de estilos, priorizando Bootstrap y manteniendo todo el CSS en archivos externos.
---

# Diseño web SGTJ con Bootstrap

## Objetivo

Implementa interfaces web para SGTJ fieles a los mockups y a la identidad visual de la empresa. Mantén el HTML estructural y semántico, usa Bootstrap para los componentes y la disposición habitual, y reserva el CSS propio para los ajustes específicos del proyecto.

## Fuentes de diseño

Antes de implementar o modificar una pantalla:

1. Identifica el perfil de usuario y consulta sus versiones de escritorio y móvil. Los perfiles son **Administrador**, **Cliente**, **Coordinador de operaciones** y **Operador de maquinaria**.
2. Consulta la guía de estilos de la empresa para obtener los colores y demás decisiones visuales. No inventes ni sustituyas los colores corporativos.
3. Usa los mockups como referencia de contenido, jerarquía, navegación y composición. Si una interacción o detalle no está definido, sigue los patrones existentes del proyecto y evita inventar funcionalidades.

Documentos de referencia proporcionados:

- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\ADMINISTRADOR_ESCRITORIO.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\ADMINISTRADOR_MOVIL.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\CLIENTE_ESCRITORIO .pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\CLIENTE_MOVIL.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\COORDINADOR_OPERACIONES_ESCRITORIO.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\COORDINADOR_OPERACIONES_MOVIL.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\OPERADOR_MAQUINARIA_ESCRITORIO.pdf`
- `C:\Users\gabri\Downloads\MOCKUPS\MOCKUPS\OPERADOR_MAQUINARIA_MOVIL.pdf`
- `C:\Users\gabri\Downloads\Guia de estilos.pdf`

## Reglas de implementación

### Separación entre HTML y CSS

- No escribas reglas CSS en atributos `style` ni en bloques `<style>`.
- Guarda todos los estilos propios en un archivo `.css` externo y enlázalo desde el HTML con `<link rel="stylesheet">`.
- Conserva el orden de carga: Bootstrap primero y el CSS del proyecto después, para que los ajustes propios puedan complementar Bootstrap.
- No uses CSS propio para recrear componentes o utilidades que Bootstrap ya ofrece.
- Evita duplicar reglas, selectores demasiado generales y `!important`. Usa nombres de clase específicos de la pantalla o del componente.

### Uso de Bootstrap

- Reutiliza la versión y la forma de instalación de Bootstrap que ya tenga el proyecto. Si todavía no está configurado, comprueba el contexto del proyecto antes de añadirlo.
- Prioriza el grid (`container`, `row`, `col-*`), las utilidades responsive, espaciado, tipografía, formularios, botones, navegación, tablas y componentes de Bootstrap.
- Usa clases de Bootstrap para las variaciones de escritorio y móvil siempre que sea suficiente.
- No combines versiones distintas de Bootstrap ni agregues una dependencia nueva si el proyecto ya ofrece el componente necesario.

### CSS propio e identidad visual

- Limita el CSS propio a necesidades puntuales que Bootstrap no cubra: colores de marca, detalles visuales exactos del mockup y ajustes específicos de componentes.
- Define los colores corporativos como variables CSS en el archivo externo de estilos y asígnales los valores consultados en la guía. No adivines valores si la guía no está disponible.
- Mantén los estilos reutilizables en un lugar común y evita repetir valores de marca por las distintas páginas.
- No uses estilos en línea, ni siquiera para resolver rápidamente un caso responsive.

### Diseño responsive

- Implementa cada pantalla para escritorio y móvil siguiendo las dos referencias del perfil correspondiente.
- Usa el enfoque mobile-first y los breakpoints de Bootstrap; reorganiza, apila u oculta contenido únicamente cuando lo justifiquen el mockup y la usabilidad.
- Evita anchos rígidos que causen desbordamiento en móvil. Comprueba especialmente navegación, tablas, formularios, tarjetas y acciones.
- Mantén el contenido y las acciones principales accesibles en ambos tamaños.

### Estructura y calidad

- Conserva la estructura, convenciones, idioma y organización de archivos existentes.
- Usa HTML semántico, etiquetas asociadas a sus campos y controles con nombres accesibles.
- Mantén separados el contenido, la presentación y el comportamiento; no incluyas CSS ni JavaScript de comportamiento dentro del HTML.
- No agregues contenido, pantallas o interacciones que no estén en el alcance de los mockups o del proyecto.

## Verificación

Al terminar una pantalla:

1. Confirma que el HTML no contiene atributos `style` ni bloques `<style>`, y que enlaza el archivo CSS externo.
2. Comprueba que Bootstrap se carga antes del CSS propio.
3. Revisa la pantalla en los tamaños de escritorio y móvil representados por sus mockups.
4. Verifica que los colores usados coincidan con la guía y que no haya desbordamiento horizontal en móvil.
5. Ejecuta las validaciones disponibles del proyecto, si existen, y corrige los errores introducidos por el cambio.
