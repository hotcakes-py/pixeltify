<div align="center">

<img src="public/icon.png" width="120" alt="PIXELTIFY">

# PIXELTIFY

<img src="public/demo.gif" width="320" alt="ecualizador pixel art">

[![version](https://img.shields.io/badge/version-1.0-1ed760?style=for-the-badge)](https://github.com/hotcakes-py/pixeltify/releases)
[![linux](https://img.shields.io/badge/linux-AppImage-ffcc00?style=for-the-badge)](https://github.com/hotcakes-py/pixeltify/releases)
[![windows](https://img.shields.io/badge/windows-zip-ff3366?style=for-the-badge)](https://github.com/hotcakes-py/pixeltify/releases)

</div>

## Qué es

Un reproductor de música de escritorio con estética pixel art, para Windows y Linux. Buscas una canción y te salen varias opciones sin duplicados, le das clic y suena al momento sin descargar. Si te gusta la bajas en MP3 y se queda guardada en tu biblioteca y en tus playlists aunque cierres la app. Aprende de lo que escuchas y te recomienda música, y puedes ver el perfil de cada artista con su top.

Todo funciona con yt-dlp y ffmpeg que ya vienen incluidos en la app, no hay que instalar nada más. Tu biblioteca, playlists, likes e historial viven en tu propio equipo.

## Dónde queda tu música

Junto al exe (o AppImage) se crea la carpeta `playlist`. Cada playlist que creas es una subcarpeta con ese nombre, y adentro van sus canciones: el MP3, su portada y sus datos (título, artista, álbum). Lo que guardas en ME GUSTA se descarga solo a su carpeta. Con el botón ABRIR CARPETA de cada playlist la ves directo en tu explorador.

## Discord Rich Presence

La app puede mostrar en Discord lo que estás escuchando (título, artista y tiempo restante). Ya viene con una aplicación de PIXELTIFY configurada, así que no hay que hacer nada: abre Discord en el escritorio y suena una canción.

Si querés usar tu propia aplicación (por ejemplo para subir tus assets):

1. Entra a https://discord.com/developers/applications y crea una aplicación.
2. Copia su **Application ID** (el número largo de la página general).
3. En PIXELTIFY, clic en el botón **DISCORD** arriba a la derecha, pega el ID y guarda.
4. Ten el cliente de Discord abierto en el escritorio. Si te pide autorizar la aplicación, acepta.

La carátula se busca automáticamente por título y artista en iTunes (y Deezer como respaldo), así que Discord muestra la portada real del álbum que estás escuchando, no la miniatura de YouTube ni el texto "YouTube". Si no se encuentra una portada pública, se usa el asset `pixeltify`: para personalizarlo, sube una imagen con esa clave en **Rich Presence → Art Assets** de tu aplicación. El botón DISCORD muestra el estado de la conexión y sirve para desactivar o reconectar la función. Si no ves el estado, revisa en Discord que *Mostrar la actividad actual como mensaje de estado* esté activado.

## Descargar

Todo está en [releases](https://github.com/hotcakes-py/pixeltify/releases): el AppImage para Linux (doble clic y corre) y el zip para Windows (descomprimir y abrir el exe).

## Correr el código

```bash
npm install
npm run electron:dev   # app en desarrollo
npm run dist:linux     # AppImage + deb en release/
```
