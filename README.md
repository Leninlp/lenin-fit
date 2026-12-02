# LENIN Fit

App de entrenamiento personal: **diario, comida, entrenamiento y progreso** en un solo lugar, para Windows, Android y el navegador. Cada persona tiene sus propios datos.

## ✨ Qué tiene

- 🏠 **Inicio**: calorías, proteína y agua del día; peso, IMC, sueño, ánimo y el entreno que toca; gráficas de peso, IMC y calorías; rachas.
- 📓 **Diario**: peso, horas de sueño, ánimo, energía, carga, dolor o molestias, notas; IMC automático; medidas corporales.
- 🍽️ **Comida**: búsqueda por nombre (comidas dominicanas comunes + Open Food Facts + USDA), código de barras, **foto del plato con IA** (Claude, con tu propia llave), favoritas y recientes, contador de agua.
- 🏋️ **Entrenamiento**: rutina de 5 días por zonas (pecho/tríceps, espalda/bíceps, piernas, hombros/core, cuerpo completo), versión **gimnasio y casa**, cada ejercicio con fotos que se mueven y los pasos; registro de series, repeticiones y peso; temporizador de descanso; **baja la intensidad sola** si dormiste poco, estás cargado o tienes dolor.
- 📸 **Progreso**: fotos con comparación antes/después, medidas e historial de peso.
- ⏰ **Recordatorios**: agua, comidas, pesarte, entrenar y dormir (notificaciones + archivo para el calendario del teléfono).
- 🎯 **Plan de calorías**: Mifflin-St Jeor × actividad − déficit; proteína y agua según tu peso. Se recalcula cada vez que anotas un peso.
- ☁️ **Guardado en la nube** con Google Drive (carpeta privada de la app), igual que Learning Tracker.

## ⬇️ Descargar

Ve a **[Releases → última versión](../../releases/latest)**:

- **`LENIN Fit - Instalador X.X.X.exe`** (Windows, se instala) o **`LENIN Fit - Portable X.X.X.exe`** (no se instala).
- **`LENIN-Fit.apk`** (Android).

> Windows puede mostrar **"Windows protegió su PC"**: pulsa **Más información → Ejecutar de todas formas**.
> Android: permite "instalar apps de fuentes desconocidas" para tu navegador o el administrador de archivos.

También funciona desde el navegador del teléfono: **https://leninlp.github.io/lenin-fit/** → menú ⋮ → **Instalar app**.

## ☁️ Guardado en la nube

**Ajustes → Guardado en la nube → Conectar con Google Drive.** Cada cambio se sube a una carpeta privada de la app dentro de tu Drive (la app no ve tus otros archivos). Las fotos de progreso se suben aparte. Usa la app en un dispositivo a la vez.

## 🛠️ Para desarrolladores

```powershell
npm install
npm start          # abre la app de escritorio
npm run build      # instalador y portable en dist/
```

El APK es una *Trusted Web Activity* (Bubblewrap) que abre la versión web publicada en GitHub Pages; así el inicio de sesión con Google funciona igual que en Chrome.

Créditos: imágenes de ejercicios de [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) (dominio público). Alimentos: [Open Food Facts](https://world.openfoodfacts.org) y [USDA FoodData Central](https://fdc.nal.usda.gov).

Las cifras son estimaciones para orientarte, no un consejo médico.
