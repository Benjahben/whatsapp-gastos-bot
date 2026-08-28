# Bot de WhatsApp para registrar gastos

Este bot recibe mensajes de WhatsApp (por ejemplo "8990 pan") y los va guardando
como filas en una planilla de Google Sheets, en vivo. Tú y tu señora le escriben
cada uno directamente al número del bot (no dentro de un grupo — WhatsApp no lo
permite con una cuenta personal/gratuita, ver nota al final), y ambos mensajes
caen en la misma planilla compartida.

No necesitas saber programar para seguir esta guía, pero sí tener paciencia:
son varios pasos de configuración en sitios distintos (Meta, Google, Render).
Cuenta con 45-60 minutos la primera vez.

---

## Resumen de lo que vamos a hacer

1. Crear la planilla de Google Sheets.
2. Crear una "cuenta de servicio" de Google para que el bot pueda escribir en ella.
3. Crear la app de WhatsApp en Meta for Developers y conseguir tus credenciales.
4. Subir este código a GitHub.
5. Desplegarlo gratis en Render.
6. Conectar el webhook de Meta con tu bot ya desplegado.
7. Probarlo.

---

## Paso 1 — Crear la planilla de Google Sheets

1. Ve a [sheets.google.com](https://sheets.google.com) y crea una planilla nueva.
2. Ponle el nombre que quieras, por ejemplo "Gastos casa".
3. Renombra la primera hoja (la pestaña de abajo) a **Gastos** (exactamente así,
   el bot escribe en una hoja con ese nombre). El bot pondrá los encabezados
   solo la primera vez que registres un gasto, no hace falta que escribas nada más.
4. Copia el ID de la planilla desde la URL. Es la parte larga entre `/d/` y `/edit`:
   ```
   https://docs.google.com/spreadsheets/d/ESTE_ES_EL_ID/edit
   ```
   Guárdalo, lo vas a necesitar en el Paso 5.

## Paso 2 — Cuenta de servicio de Google (para que el bot pueda escribir)

1. Ve a [console.cloud.google.com](https://console.cloud.google.com) (puedes usar
   tu cuenta de Google normal). Crea un proyecto nuevo, por ejemplo "bot-gastos".
2. En el buscador de arriba escribe **Google Sheets API** y haz clic en **Habilitar**.
3. Ve a **APIs y servicios > Credenciales** > **Crear credenciales** >
   **Cuenta de servicio**. Dale un nombre (ej. "bot-gastos") y crea.
4. Entra a la cuenta de servicio recién creada, pestaña **Claves** > **Agregar clave**
   > **Crear clave nueva** > tipo **JSON** > **Crear**. Se descarga un archivo `.json`.
   Ábrelo con un editor de texto: ahí adentro están `client_email` y `private_key`,
   los vas a necesitar en el Paso 5. Guarda bien este archivo, no lo compartas.
5. Vuelve a tu planilla de Google Sheets, botón **Compartir**, y comparte la
   planilla con el email que viste en `client_email` (algo como
   `bot-gastos@tu-proyecto.iam.gserviceaccount.com`), dándole permiso de **Editor**.

## Paso 3 — Crear la app de WhatsApp en Meta

1. Ve a [developers.facebook.com](https://developers.facebook.com), crea una
   cuenta de desarrollador si no tienes, y crea una **App nueva** de tipo
   "Business" (Negocio).
2. Dentro de la app, agrega el producto **WhatsApp**.
3. Meta te da automáticamente un **número de prueba** gratis. Anota:
   - El **Phone number ID** (ID del número de teléfono).
   - El **token de acceso temporal** que aparece ahí mismo (dura 24h; en el
     Paso 6 te explico cómo generar uno permanente).
4. En esa misma pantalla puedes agregar hasta 5 números de destino para pruebas
   (en "To" / destinatarios). Agrega tu número y el de tu señora, y cada uno
   deberá confirmar con un código que WhatsApp les manda.
5. Inventa una palabra secreta para el webhook, por ejemplo `milapiz2026`.
   Anótala, la vas a usar dos veces (Paso 5 y Paso 6).

## Paso 4 — Subir el código a GitHub

1. Si no tienes cuenta, crea una gratis en [github.com](https://github.com).
2. Crea un repositorio nuevo (botón verde **New**), llámalo por ejemplo
   `whatsapp-gastos-bot`, y déjalo **público** (Render gratis lo requiere) o
   privado si conectas tu cuenta de GitHub a Render.
3. En la página del repo recién creado, usa **"uploading an existing file"**
   (subir archivos existentes) y arrastra todos los archivos de esta carpeta
   que te envié (`index.js`, `package.json`, `.gitignore`, `.env.example`,
   este `README.md`). **No subas ningún archivo `.env` real ni el JSON de la
   cuenta de servicio** — esos son secretos, van directo en Render (paso 5).
4. Confirma ("Commit changes").

## Paso 5 — Desplegar en Render (gratis)

1. Ve a [render.com](https://render.com) y crea una cuenta gratis (puedes
   entrar con tu cuenta de GitHub, es lo más simple).
2. **New > Web Service**, y elige el repositorio `whatsapp-gastos-bot` que
   acabas de subir.
3. Configuración:
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
4. Antes de crear el servicio, agrega las **Environment Variables** (variables
   de entorno) — botón "Advanced" o la sección de variables:

   | Variable | Valor |
   |---|---|
   | `WHATSAPP_TOKEN` | el token del Paso 3 |
   | `WHATSAPP_PHONE_NUMBER_ID` | el Phone number ID del Paso 3 |
   | `VERIFY_TOKEN` | tu palabra secreta, ej. `milapiz2026` |
   | `GOOGLE_SHEET_ID` | el ID de la planilla del Paso 1 |
   | `GOOGLE_SERVICE_ACCOUNT_EMAIL` | el `client_email` del JSON del Paso 2 |
   | `GOOGLE_PRIVATE_KEY` | el `private_key` del JSON del Paso 2 (pégalo completo, con los `-----BEGIN PRIVATE KEY-----` y saltos de línea; Render lo maneja bien si lo pegas tal cual) |

5. Haz clic en **Create Web Service**. Render va a instalar todo y levantar el
   servidor. Cuando termine (estado "Live"), copia la URL pública que te da,
   algo como `https://whatsapp-gastos-bot.onrender.com`.
6. Abre esa URL en el navegador: deberías ver el texto
   "Bot de gastos funcionando ✅". Si ves eso, vas bien.

   > Nota: en el plan gratis, Render "duerme" el servicio si no recibe tráfico
   > por 15 minutos, y tarda ~30-50 segundos en despertar con el siguiente
   > mensaje. Es normal que a veces la primera respuesta del bot demore un
   > poco. Si esto te molesta, más adelante puedes pasar a un plan pago
   > (~7 USD/mes) para que esté siempre despierto.

## Paso 6 — Conectar el Webhook en Meta

1. Vuelve a [developers.facebook.com](https://developers.facebook.com), tu app,
   producto WhatsApp > **Configuration** (Configuración).
2. En **Webhook**, haz clic en **Edit** (Editar) y pon:
   - **Callback URL**: `https://TU-URL-DE-RENDER.onrender.com/webhook`
   - **Verify token**: la misma palabra secreta que pusiste en `VERIFY_TOKEN`
     (ej. `milapiz2026`)
3. Guarda. Si todo coincide, Meta lo marcará como verificado.
4. En la lista de **Webhook fields**, suscríbete al campo **messages**.
5. (Opcional pero recomendado) En **Configuration**, genera un **token
   permanente**: crea un **System User** en el
   [Business Manager](https://business.facebook.com) con rol Admin, asígnale
   la app y el activo de WhatsApp, y genera un token sin expiración. Reemplaza
   `WHATSAPP_TOKEN` en Render por ese token permanente, así no se corta cada
   24 horas.

## Paso 7 — Probar

1. Desde tu celular (el número que agregaste como destinatario de prueba en
   el Paso 3), escríbele al número de WhatsApp del bot: `8990 pan`.
2. Deberías recibir de vuelta: "Listo ✅ Registré $8.990 en Comida (pan)."
3. Revisa tu planilla de Google Sheets: debería aparecer la fila.
4. Pídele a tu señora que agregue el mismo número y pruebe también — sus
   gastos van a caer en la misma planilla.
5. Escribe `resumen` para ver el total del mes, o `ayuda` para ver los
   ejemplos de formato.

### Formato de mensajes que entiende el bot

```
8990 pan y leche
15000 bencina
25.000 arriendo internet
5000 taxi #transporte      (fuerza la categoría "Transporte")
resumen                    (total del mes, por persona)
ayuda                      (recordatorio del formato)
```

El bot intenta adivinar la categoría (Comida, Transporte, Hogar, Salud,
Entretenimiento, Otros) según palabras clave; si se equivoca, puedes forzarla
con `#categoria` al final del mensaje.

---

## Nota sobre "un grupo de WhatsApp"

Pediste idealmente un grupo con tu señora. Meta permite que un número de
WhatsApp Business participe en grupos reales solo si la cuenta tiene el sello
de **Cuenta Oficial de Negocio** ("tick azul"), algo que Meta reserva para
marcas reconocidas y que no se obtiene para un uso personal como este. Por eso
este bot funciona con **chats individuales**: cada uno le escribe directo al
bot, y como ambos gastos caen en la misma planilla en vivo, en la práctica
igual tienen "un solo lugar" compartido para verlo, solo que no es
técnicamente un grupo de WhatsApp.

Si en algún momento de verdad quieres que sea dentro de un grupo real, existe
la alternativa de automatizar tu WhatsApp personal (con librerías como
Baileys o whatsapp-web.js, escaneando un código QR), pero eso va en contra de
los términos de uso de WhatsApp y hay riesgo de que Meta bloquee el número
usado, además de ser una conexión más inestable. No lo armé por esa razón,
pero puedo hacerlo si prefieres asumir ese riesgo.

---

## ¿Algo no funciona?

- **"Bot de gastos funcionando ✅" no carga en Render**: revisa los "Logs" en
  el panel de Render, ahí aparece el error exacto.
- **Meta no logra verificar el webhook**: revisa que `VERIFY_TOKEN` en Render
  sea idéntico, letra por letra, al que pusiste en Meta.
- **El bot no responde**: revisa que el token de WhatsApp no haya expirado
  (los temporales duran 24h) y que el número que te escribe esté en la lista
  de destinatarios de prueba (Paso 3.4), a menos que ya hayas verificado tu
  negocio.
- **No aparece nada en la planilla**: revisa que hayas compartido la planilla
  con el email de la cuenta de servicio (Paso 2.5) y que el nombre de la hoja
  sea exactamente `Gastos`.
