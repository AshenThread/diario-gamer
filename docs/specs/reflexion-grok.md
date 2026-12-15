# Spec — Reflexión del diario con Grok

## Contexto

La ficha ya responde qué se está jugando, cuánto tiempo lleva y qué avance tiene.
Esta función redacta una reflexión corta a partir de esos datos, con la API de
xAI (Grok). La arquitectura sigue en capas: el navegador no habla con xAI y no
ve la clave. Si `XAI_API_KEY` no está, el diario sigue igual y la función
responde que no está activada.

## DEBE

1. `GET /api/ia` responde 200 con `{ "disponible": true | false, "funcion": "reflexion" }` y no llama a xAI.
2. `POST /api/videojuegos/:id/reflexion` acepta un cuerpo vacío o `{ "nota": "texto" }` de hasta 280 caracteres.
3. Con clave, el backend arma el contexto (juego, hasta 8 sesiones, resumen y semana) y llama a `POST https://api.x.ai/v1/chat/completions` con el modelo `grok-4.7` (o `XAI_MODEL` si está definido).
4. La respuesta es `{ reflexion, sugerencia, basadaEn }` en español, solo con los datos enviados.
5. Sin clave: 503, código `NO_DISPONIBLE`. La ficha desactiva el botón.
6. Id inválido → 400. Juego inexistente → 404. Sin sesiones → 400 y no llama a Grok.
7. Nota de más de 280 caracteres → 400. Cuerpo JSON mayor a 64 KB → 400.
8. Como máximo 8 reflexiones por minuto por dirección. Al pasar el tope: 429, código `LIMITE`, cabecera `Retry-After: 60`.
9. Tiempo máximo de la llamada: 15 s. Si Grok falla o no devuelve el JSON esperado: 502, código `SERVICIO_EXTERNO`, sin la clave ni el cuerpo crudo.
10. Tests del cliente, del servicio y de la ruta con la llamada simulada. CI no abre red.

## NO DEBE

1. Poner `XAI_API_KEY` en el frontend, en los logs o en el mensaje de error.
2. Inventar sesiones, logros o juegos que no estén en el contexto.
3. Guardar la reflexión en MongoDB.
4. Cambiar el cálculo de resumen, semana o rachas.
5. Exigir la clave para arrancar la API o para pasar los tests.

## Criterio → verificación

| Criterio             | Verificación                                     |
| -------------------- | ------------------------------------------------ |
| Sin clave            | `GET /api/ia` con `disponible: false` y POST 503 |
| Con cliente simulado | POST 200 y el servicio recibe id y nota          |
| Sin sesiones         | 400 y el cliente de Grok no se llama             |
| Límite               | la petición 9 en un minuto → 429                 |
| Fallo de Grok        | 502 sin la clave en el cuerpo                    |
| Botón                | desactivado si `disponible` es false             |
