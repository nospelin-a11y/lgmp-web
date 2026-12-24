/* =====================================================================
   LGMP · Generador de páginas

   Lee de Supabase los eventos y noticias PUBLICADOS y escribe HTML de
   verdad en disco:

     /eventos/<slug>/index.html
     /noticias/<slug>/index.html
     /actividades/index.html      (listados, entre las marcas LGMP:)
     /socios/index.html           (tarjetas de los socios marcados "WEB: SÍ")
     /sitemap.xml

   Se hace así, y no leyendo la base de datos desde el navegador, para que
   el texto siga estando en el HTML que recibe Google. Es lo que hace que
   estas páginas se indexen.

   Uso:  node scripts/generar.mjs
   ===================================================================== */

import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aHtml, resumir } from '../md.js';

const RAIZ  = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE  = 'https://lageneracionmejorpreparada.com';
const URL_SB = process.env.SUPABASE_URL  || 'https://cegicdvznbvbemqoftod.supabase.co';
const CLAVE  = process.env.SUPABASE_ANON || 'sb_publishable_hyev91V4OhpAo79Ox7vqBg_LU_Mfzbh';

// Fecha de hoy en formato ISO: se compara como texto con `eventos.fecha`,
// que es un `date` y viene como 'AAAA-MM-DD'.
// LGMP_HOY permite generar como si fuera otro dia, para comprobar que el
// relevo de la portada ocurre cuando toca. Sin la variable, hoy.
const HOY = process.env.LGMP_HOY || new Date().toISOString().slice(0, 10);

const ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' };
const e = t => String(t ?? '').replace(/[&<>"]/g, c => ESC[c]);

const DIAS = ['Domingo','Lunes','Martes','Mi\u00e9rcoles','Jueves','Viernes','S\u00e1bado'];
const diaSemana = f => new Date(Date.parse(f + 'T12:00:00Z')).getUTCDay();

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const MESES_LARGO = ['enero','febrero','marzo','abril','mayo','junio','julio',
                     'agosto','septiembre','octubre','noviembre','diciembre'];

function partes(fecha) {
  const [a, m, d] = String(fecha).split('-').map(Number);
  return { dia: d, mes: MESES[m-1], mesLargo: MESES_LARGO[m-1], anio: a };
}
const fechaLarga = f => { const p = partes(f); return `${p.dia} de ${p.mesLargo} de ${p.anio}`; };

async function traer(tabla, orden, cols = '*') {
  const r = await fetch(`${URL_SB}/rest/v1/${tabla}?select=${cols}&publicado=eq.true&order=${orden}`, {
    headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE }
  });
  if (!r.ok) throw new Error(`${tabla}: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

/* Socios que salen en la web. Solo se piden las columnas públicas: el resto
   (email, teléfono, DNI…) la base de datos no se lo da a la clave pública. */
async function traerSocios() {
  const cols = 'id,nombre,cargo_asociacion,cargo_profesional,empresa,linkedin,foto_url,orden';
  const r = await fetch(`${URL_SB}/rest/v1/socios?select=${cols}&publicar=eq.true&order=orden.asc,id.asc`, {
    headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE }
  });
  if (!r.ok) throw new Error(`socios: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

const aId = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const ICONO_LINKEDIN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1 4.98 2.12 4.98 3.5zM.5 8.5h4V23h-4V8.5zM8.5 8.5h3.83v1.98h.05c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.78 2.66 4.78 6.11V23h-4v-6.66c0-1.59-.03-3.63-2.21-3.63-2.22 0-2.56 1.73-2.56 3.52V23h-4V8.5z"/></svg>';

function tarjetaSocio(s) {
  const linkedin = /^https:\/\//.test(s.linkedin || '')
    ? `<a href="${e(s.linkedin)}" target="_blank" rel="noopener" aria-label="LinkedIn de ${e(s.nombre)}" style="flex:0 0 auto;background:#1E2A4A;color:#ffffff;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:999px" style-hover="background:#F0503C;color:#ffffff">${ICONO_LINKEDIN}</a>`
    : '';
  const puesto = [s.cargo_profesional, s.empresa].filter(Boolean).join(' · ');
  return `
        <div data-reveal="true" style="background:#ffffff;border:1px solid rgba(30,42,74,.07);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;transition:transform .25s,box-shadow .25s" style-hover="transform:translateY(-6px);box-shadow:0 18px 40px rgba(30,42,74,.14)">
          <div style="height:300px"><image-slot id="socio-${aId((s.foto_url || '').split('/').pop().replace(/\.[a-z]+$/i, '').replace(/-\d{10,}$/, '')) || aId(s.nombre)}" shape="rect" placeholder="Foto del socio"${s.foto_url ? ` src="${e(s.foto_url)}"` : ''}></image-slot></div>
          <div style="padding:24px 24px 28px;display:flex;flex-direction:column;gap:6px;text-align:left">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
              <h3 style="font-family:'Nunito',sans-serif;font-weight:800;font-size:20px;color:#1E2A4A;margin:0">${e(s.nombre)}</h3>${linkedin}
            </div>
            <p style="font-family:'Nunito',sans-serif;font-weight:700;font-size:12.5px;letter-spacing:.12em;text-transform:uppercase;color:#F0503C;margin:0">${e(s.cargo_asociacion || 'Socio')}</p>${puesto ? `
            <p style="font-size:14.5px;line-height:1.5;color:rgba(30,42,74,.65);margin:2px 0 0">${e(puesto)}</p>` : ''}
          </div>
        </div>`;
}

/* Columnas de `eventos` que puede leer la clave pública. El enlace de la
   videollamada (`enlace_reunion`) es privado y no está en la lista. */
const COLS_EVENTOS = 'id,creado_en,titulo,fecha,hora,lugar,descripcion,url_inscripcion,' +
                     'publicado,slug,cuerpo,modalidad,imagen_url,recordatorios,aviso_inscripcion,cartel_url,' +
                     'aforo,acompanantes_max';

// Las imágenes para compartir tienen que ir con la dirección completa.
const absoluta = u => (u && u.startsWith('/') ? BASE + u : u);

const ORGANIZACION = { '@type':'Organization', '@id': BASE + '/#organizacion',
  name:'Asociación La Generación Mejor Preparada', url: BASE + '/' };

/* Fecha + hora del evento en ISO con la zona de Murcia (+01:00 / +02:00).
   `hora` admite '19:00' o '19:00 a 20:30'; `cual` 0 = inicio, 1 = fin.
   Sin hora de fin, el fin coincide con el inicio (mejor escribir las dos). */
function momento(fecha, hora, cual) {
  const horas = String(hora || '').match(/\d{1,2}:\d{2}/g) || [];
  const h = horas[cual] || horas[0];
  if (!h) return fecha;
  const hh = h.padStart(5, '0');
  const zona = new Intl.DateTimeFormat('en-US', { timeZone:'Europe/Madrid', timeZoneName:'longOffset' })
    .formatToParts(new Date(`${fecha}T${hh}:00Z`)).find(p => p.type === 'timeZoneName').value;
  return `${fecha}T${hh}:00${zona.replace('GMT', '') || '+00:00'}`;
}

/* ---------------------------------------------------------------------
   Calendario: enlace de Google Calendar y archivo .ics de cada evento.
   Sin hora, el evento va como de día completo. Sin hora de fin, dura 1 h.
   --------------------------------------------------------------------- */
const aUtc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const diaSiguiente = f => new Date(Date.parse(f + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);

function tramo(ev) {
  const horas = String(ev.hora || '').match(/\d{1,2}:\d{2}/g) || [];
  if (!horas.length) return null;
  const inicio = new Date(momento(ev.fecha, ev.hora, 0));
  const fin = horas[1] ? new Date(momento(ev.fecha, ev.hora, 1)) : new Date(inicio.getTime() + 36e5);
  return { inicio, fin };
}

const dondeEs = ev => ev.lugar || (ev.modalidad === 'online' ? 'Online' : 'Murcia');

function urlGoogle(ev, url) {
  const t = tramo(ev);
  const fechas = t ? `${aUtc(t.inicio)}/${aUtc(t.fin)}`
                   : `${ev.fecha.replace(/-/g, '')}/${diaSiguiente(ev.fecha).replace(/-/g, '')}`;
  const p = new URLSearchParams({ text:ev.titulo,
    details:url,
    location:dondeEs(ev), ctz:'Europe/Madrid' });
  // `dates` va sin codificar: Google espera la barra tal cual.
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&dates=${fechas}&${p}`;
}

function ics(ev, url) {
  const t = tramo(ev);
  const esc = x => String(x).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  // Líneas de 75 caracteres como máximo, como pide el formato.
  const doblar = l => l.length <= 74 ? l : l.slice(0, 74) + '\r\n ' + doblar(l.slice(74));
  const lineas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LGMP//Eventos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:evento-${ev.id}@lageneracionmejorpreparada.com`,
    // Fija (la de creación del evento) para que el archivo no cambie cada día.
    `DTSTAMP:${aUtc(new Date(ev.creado_en || ev.fecha))}`,
    ...(t ? [`DTSTART:${aUtc(t.inicio)}`, `DTEND:${aUtc(t.fin)}`]
          : [`DTSTART;VALUE=DATE:${ev.fecha.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${diaSiguiente(ev.fecha).replace(/-/g, '')}`]),
    `SUMMARY:${esc(ev.titulo)}`,
    `DESCRIPTION:${esc(url)}`,
    `LOCATION:${esc(dondeEs(ev))}`,
    `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR'];
  return lineas.map(doblar).join('\r\n') + '\r\n';
}

/* ---------------------------------------------------------------------
   Plantilla de una página individual
   --------------------------------------------------------------------- */

function pagina({ tipo, titulo, descripcion, url, kicker, meta, cuerpo, imagen, cta, arriba, apunte, galeria, cartel }) {
  const ld = tipo === 'evento'
    ? { '@type':'Event', name:titulo, description:descripcion,
        startDate: momento(meta.fecha, meta.hora, 0),
        endDate:   momento(meta.fecha, meta.hora, 1),
        eventStatus:'https://schema.org/EventScheduled',
        eventAttendanceMode: meta.online ? 'https://schema.org/OnlineEventAttendanceMode'
                                         : 'https://schema.org/OfflineEventAttendanceMode',
        location: meta.online
          ? { '@type':'VirtualLocation', url }
          : { '@type':'Place', name: meta.lugar || 'Murcia',
              address:{ '@type':'PostalAddress', addressLocality:'Murcia',
                        addressRegion:'Región de Murcia', addressCountry:'ES' } },
        image: [ absoluta(imagen) || BASE + '/assets/og.jpg' ],
        // Google no sigue el @id hasta la portada: el nombre tiene que ir aquí.
        organizer: ORGANIZACION, performer: ORGANIZACION,
        // Todos los eventos son gratuitos.
        offers:{ '@type':'Offer', price:0, priceCurrency:'EUR',
                 availability:'https://schema.org/InStock',
                 url: meta.inscripcion || (meta.nota ? url : url + '#apuntarme'),
                 ...(meta.creado ? { validFrom: meta.creado } : {}) },
        url }
    : { '@type':'NewsArticle', headline:titulo, description:descripcion,
        datePublished:meta.fecha, inLanguage:'es-ES',
        author:{ '@type': meta.autor ? 'Person' : 'Organization',
                 name: meta.autor || 'Asociación La Generación Mejor Preparada' },
        publisher:{ '@id': BASE + '/#organizacion' },
        mainEntityOfPage: url, ...(imagen ? { image: absoluta(imagen) } : {}) };
  const imagenOg = absoluta(imagen) || BASE + '/assets/og.jpg';

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(/generaci[oó]n mejor preparada/i.test(titulo) ? titulo : titulo + ' · La Generación Mejor Preparada')}</title>
<meta name="description" content="${e(descripcion)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Asociacion La Generacion Mejor Preparada">
<meta property="og:locale" content="es_ES">
<meta property="og:title" content="${e(titulo)}">
<meta property="og:description" content="${e(descripcion)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${e(imagenOg)}">${imagen ? `
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${e(titulo)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(titulo)}">
<meta name="twitter:description" content="${e(descripcion)}">
<meta name="twitter:image" content="${e(imagenOg)}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<meta name="theme-color" content="#1E2A4A">
<script type="application/ld+json">${JSON.stringify({ '@context':'https://schema.org', ...ld })}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Nunito+Sans:ital,wght@0,400;0,600;0,700;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/legal.css">
<link rel="stylesheet" href="/carrusel.css">
<script defer src="/carrusel.js"></script>
<style>
  .art{max-width:760px;margin:0 auto;padding:56px 28px 0}
  .art .kicker{font-family:'Nunito',sans-serif;font-weight:800;font-size:13px;letter-spacing:.14em;
               text-transform:uppercase;color:#F0503C;margin:0 0 14px}
  .art h1{font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(30px,4.6vw,44px);line-height:1.15;margin:0}
  html{scroll-behavior:smooth}
  .art .meta{font-size:14.5px;color:rgba(30,42,74,.6);margin:18px 0 0}
  .art .nota{font-size:15px;line-height:1.6;color:#1E2A4A;background:#F4F6FA;border-left:3px solid #F0503C;
             border-radius:0 12px 12px 0;padding:14px 18px;margin:20px 0 0}
  .art .arriba{margin:26px 0 0}
  .apunte{scroll-margin-top:16px}
  .art .portada{width:100%;border-radius:20px;margin:32px 0 0;display:block}
  /* El cartel es vertical: a lo ancho de la columna dejaria el texto a dos
     pantallas de distancia, asi que se queda en una franja centrada. */
  .art .cartel{display:block;width:100%;max-width:420px;margin:30px auto 0;border-radius:18px;
               border:1px solid rgba(30,42,74,.08)}
  .art .hecho{display:inline-block;margin-left:10px;vertical-align:2px;background:#1E2A4A;color:#ffffff;
              border-radius:999px;padding:4px 12px;font-size:11px;letter-spacing:.12em}

  /* ---- Fotos y vídeo del evento ---- */
  .media{max-width:760px;margin:30px auto 0;padding:0 28px}
  .media .fila{display:grid;grid-template-columns:minmax(0,290px) minmax(0,1fr);gap:16px;align-items:start}
  .media video{width:100%;display:block;border-radius:16px;background:#000;aspect-ratio:9/16}
  .media .fotos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
  .media .fila .fotos{align-content:start}
  .media .fotos a{display:block;border-radius:14px;overflow:hidden;aspect-ratio:3/4;background:#E6EAF2}
  .media .fotos img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s}
  .media .fotos a:hover img{transform:scale(1.05)}
  /* Fotos apaisadas ("apaisadas": true en ficha.json): la primera, vertical,
     va junto al vídeo y el resto debajo sin recortarlas. */
  .media.apaisadas .fila{grid-template-columns:minmax(0,290px) minmax(0,1fr);align-items:stretch}
  .media.apaisadas .fila .fotos{grid-template-columns:1fr}
  .media.apaisadas .fila .fotos a{aspect-ratio:auto;height:100%}
  .media.apaisadas .resto{margin-top:16px}
  .media.apaisadas .resto a{aspect-ratio:4/3}
  .media .pie{font-size:13.5px;line-height:1.5;color:rgba(30,42,74,.6);margin:14px 0 0}
  .charlas{max-width:760px;margin:34px auto 0;padding:0 28px}
  .charlas h2{font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(22px,3vw,27px);margin:0 0 6px}
  .charlas .sub{font-size:15.5px;line-height:1.6;color:rgba(30,42,74,.72);margin:0 0 22px}
  .charla{margin:0 0 30px}
  .charla video{width:100%;display:block;border-radius:16px;background:#000;aspect-ratio:16/9}
  .charla h3{font-family:'Nunito',sans-serif;font-weight:800;font-size:19px;color:#1E2A4A;margin:14px 0 2px}
  .charla p{font-size:14.5px;color:rgba(30,42,74,.65);margin:0}
  .cuerpo{max-width:760px;margin:0 auto;padding:28px 28px 0;font-size:17px;line-height:1.75;color:rgba(30,42,74,.85)}
  .cuerpo h2{font-family:'Nunito',sans-serif;font-weight:900;font-size:24px;color:#1E2A4A;margin:36px 0 12px}
  .cuerpo h3{font-family:'Nunito',sans-serif;font-weight:800;font-size:19px;color:#1E2A4A;margin:28px 0 10px}
  .cuerpo p{margin:0 0 18px}
  .cuerpo ul,.cuerpo ol{margin:0 0 18px;padding-left:24px}
  .cuerpo li{margin-bottom:8px}
  .cuerpo blockquote{margin:0 0 18px;padding:4px 0 4px 18px;border-left:3px solid #F0503C;
                     color:rgba(30,42,74,.75);font-style:italic}
  .cierre{max-width:760px;margin:0 auto;padding:14px 28px 0;display:flex;gap:14px;flex-wrap:wrap;align-items:center}
  .volver{font-family:'Nunito',sans-serif;font-weight:700;font-size:15px}
  .apuntarse{background:#F0503C;color:#ffffff;font-family:'Nunito',sans-serif;font-weight:800;font-size:16px;
             padding:14px 32px;border-radius:999px;box-shadow:0 8px 24px rgba(240,80,60,.4);
             transition:transform .2s;display:inline-block;text-decoration:none}
  .apuntarse:hover{transform:translateY(-3px);color:#ffffff}

  /* ---- Formulario de inscripción ---- */
  .apunte{max-width:760px;margin:44px auto 0;padding:0 28px}
  .apunte .caja{background:#ffffff;border:1px solid rgba(30,42,74,.08);border-radius:24px;padding:clamp(26px,4.5vw,40px)}
  .apunte h2{font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(22px,3vw,27px);margin:0 0 8px}
  .apunte .sub{font-size:16px;line-height:1.6;color:rgba(30,42,74,.72);margin:0 0 26px}
  .apunte .fila{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px}
  .apunte .campo{display:flex;flex-direction:column;gap:7px;margin-bottom:16px}
  .apunte .fila .campo{margin-bottom:0}
  .apunte label{font-family:'Nunito',sans-serif;font-weight:700;font-size:14.5px;color:#1E2A4A}
  .apunte label .opt{font-weight:400;color:rgba(30,42,74,.5)}
  .apunte input[type=text],.apunte input[type=email],.apunte input[type=tel]{
    background:#F4F6FA;border:1px solid rgba(30,42,74,.1);border-radius:12px;padding:14px 16px;
    font-family:'Nunito Sans',sans-serif;font-size:15.5px;color:#1E2A4A;outline:none;width:100%;
    transition:border-color .2s,background .2s}
  .apunte select,.apunte textarea{
    background:#F4F6FA;border:1px solid rgba(30,42,74,.1);border-radius:12px;padding:14px 16px;
    font-family:'Nunito Sans',sans-serif;font-size:15.5px;color:#1E2A4A;outline:none;width:100%;
    transition:border-color .2s,background .2s}
  .apunte select{appearance:none;cursor:pointer;padding-right:44px;
    background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%231E2A4A' stroke-width='2' fill='none'/%3E%3C/svg%3E");
    background-repeat:no-repeat;background-position:right 18px center}
  .apunte textarea{min-height:110px;resize:vertical;line-height:1.55}
  .apunte .pista{font-size:13.5px;color:rgba(30,42,74,.55);margin:0}
  .apunte .plazas{display:inline-block;background:rgba(240,80,60,.1);color:#F0503C;font-family:'Nunito',sans-serif;font-weight:800;font-size:14.5px;border-radius:999px;padding:7px 16px;margin:0 0 22px}
  .apunte input:focus,.apunte select:focus,.apunte textarea:focus{border-color:#F0503C;background-color:#ffffff}
  .apunte .calendario{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:22px 0 4px}
  .apunte .calendario a{font-family:'Nunito',sans-serif;font-weight:800;font-size:14.5px;padding:11px 22px;
    border-radius:999px;border:2px solid #1E2A4A;color:#1E2A4A;text-decoration:none;transition:transform .2s}
  .apunte .calendario a:first-child{background:#F0503C;border-color:#F0503C;color:#ffffff;box-shadow:0 8px 24px rgba(240,80,60,.3)}
  .apunte .calendario a:hover{transform:translateY(-3px)}
  .apunte input::placeholder{color:rgba(30,42,74,.42)}
  .apunte .check{display:flex;align-items:flex-start;gap:12px;font-size:14px;line-height:1.55;
                 color:rgba(30,42,74,.75);cursor:pointer;margin:16px 0 0}
  .apunte .check input{width:18px;height:18px;flex:none;margin-top:1px;accent-color:#F0503C;cursor:pointer}
  .apunte .btn{background:#F0503C;color:#ffffff;border:none;cursor:pointer;margin-top:24px;
               font-family:'Nunito',sans-serif;font-weight:800;font-size:17px;padding:16px 42px;
               border-radius:999px;box-shadow:0 8px 24px rgba(240,80,60,.4);transition:transform .2s}
  .apunte .btn:hover{transform:translateY(-3px)}
  .apunte .btn:disabled{opacity:.6;cursor:wait;transform:none}
  .apunte .error{color:#C4341F;font-size:14.5px;font-weight:600;margin:16px 0 0}
  .apunte .exito{text-align:center;padding:14px 0}
  .apunte .exito h2{margin-bottom:12px}
  .apunte .exito p{font-size:16.5px;line-height:1.65;color:rgba(30,42,74,.75);margin:0 auto;max-width:440px}
  .oculto{display:none !important}
  @media (max-width:760px){
    .media.apaisadas .fila{grid-template-columns:1fr} .media.apaisadas .fila .fotos{display:none}
    .media .fotos a.solo-carrusel img{object-position:50% 30%}
  }
  @media (max-width:640px){
    .apunte .fila{grid-template-columns:1fr;gap:0;margin-bottom:0} .apunte .fila .campo{margin-bottom:16px}
    .cab{padding:16px 0} .cab .cont{padding:0 20px} .cab img{height:40px}
    .art{padding:36px 20px 0} .cuerpo{padding:20px 20px 0;font-size:16px} .cierre{padding:14px 20px 0}
    /* El vídeo es vertical: a lo ancho del móvil empuja las fotos fuera de la vista. */
    .media{padding:0 20px} .media .fila{grid-template-columns:1fr;gap:14px}
    .media .fila>div{min-width:0}
    .charlas{padding:0 20px}
    .media video{max-width:300px;margin:0 auto}
    .cuerpo h2{font-size:21px;margin-top:30px} .cuerpo h3{font-size:17.5px}
    .apunte{padding:0 12px;margin-top:32px} .apunte .caja{border-radius:20px;padding:24px 18px}
    .art .arriba .apuntarse,.apunte .btn{display:block;width:100%;text-align:center}
    .apunte .calendario a{flex:1 1 100%;text-align:center}
    .apunte input[type=text],.apunte input[type=email],.apunte input[type=tel],.apunte select,.apunte textarea{font-size:16px}
    footer .cont{padding:0 20px}
  }
  @media (prefers-reduced-motion: reduce){ html{scroll-behavior:auto} }
  @media (prefers-reduced-motion: reduce){ .apuntarse:hover,.apunte .btn:hover,.apunte .calendario a:hover{transform:none} }
</style>
</head>
<body>

<header class="cab">
  <div class="cont">
    <a href="/"><img src="/assets/logo-dark.webp" alt="Asociación La Generación Mejor Preparada"></a>
    <a class="volver" href="/actividades/" style="color:rgba(255,255,255,.75)">← Actividades</a>
  </div>
</header>

<main>
  <article>
    <div class="art">
      <p class="kicker">${e(kicker)}${meta.realizado ? '<span class="hecho">REALIZADO</span>' : ''}</p>
      <h1>${e(titulo)}</h1>
      <p class="meta">${e(meta.linea)}</p>
      ${meta.nota ? `<p class="nota">${e(meta.nota)}</p>` : ''}
      ${arriba ? `<div class="arriba">${arriba}</div>` : ''}
      ${imagen && tipo !== 'evento' ? `<img class="portada" src="${e(imagen)}" alt="${e(titulo)}">` : ''}
      ${cartel ? `<img class="cartel" src="${e(cartel)}" alt="Cartel de ${e(titulo)}" decoding="async">` : ''}
    </div>
    ${galeria ? medios(galeria, titulo) : ''}
    <div class="cuerpo">${cuerpo || `<p>${e(descripcion)}</p>`}</div>
    <div class="cierre">
      ${cta || ''}
      <a class="volver" href="/actividades/">← Volver a Actividades</a>
    </div>
    ${apunte ? formulario(apunte) : ''}
  </article>
</main>

<footer>
  <div class="cont">
    <span>© ${new Date().getFullYear()} Asociación La Generación Mejor Preparada · Región de Murcia</span>
    <nav>
      <a href="/aviso-legal/">Aviso legal</a>
      <a href="/privacidad/">Política de privacidad</a>
      <a href="/cookies/">Política de cookies</a>
    </nav>
  </div>
</footer>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "d88a51df730a44f1a2560b013dcca904"}'></script>
</body>
</html>
`;
}

/* ---------------------------------------------------------------------
   Formulario de inscripción

   Va dentro de la propia página del evento: quien llega buscando el evento
   se apunta sin cambiar de página.

   · Presencial: nombre, correo y teléfono opcional (para WhatsApp).
   · Online: nombre, correo, situación, estudios y una pregunta opcional
     para los ponentes. Sin teléfono: el enlace va por correo.

   Escribe en `inscripciones_evento` a través de la Edge Function, igual que
   el resto de formularios de la web. `evento_id` sirve para no admitir el
   mismo correo dos veces y para los recordatorios; `evento` viaja como texto
   para que en el panel se lea a qué evento corresponde cada inscripción.
   Al terminar, la función manda un correo de confirmación.
   --------------------------------------------------------------------- */
const SITUACIONES = ['Estudiante', 'Recién graduado/a', '1-3 años de experiencia', 'Otro'];
// Presenciales: las mismas que tenía el formulario de la presentación. Se
// guardan en `perfil` y viajan a MailerLite (campo «perfil») para segmentar.
const PERFILES = ['Estudiante de la UMU', 'Estudiante de otra universidad', 'Recién graduado/a', 'Otro'];

const desplegablePerfil = opciones => `
          <div class="campo">
            <label for="perfil">¿En qué momento estás?</label>
            <select id="perfil" name="perfil" required>
              <option value="">Elige una opción</option>
              ${opciones.map(x => `<option>${e(x)}</option>`).join('\n              ')}
            </select>
          </div>`;

// Eventos con acompañantes (eventos.acompanantes_max > 0): se pregunta si es
// socio y con cuántos amigos viene. Con aforo, la página enseña las plazas
// que quedan y la Edge Function no deja pasarse.
function camposAcompanantes(max) {
  const opciones = [`<option value="0">Vengo solo/a</option>`];
  for (let i = 1; i <= max; i++) opciones.push(`<option value="${i}">Con ${i} amigo${i > 1 ? 's' : ''}</option>`);
  return `
          <div class="fila">
            <div class="campo">
              <label for="es_socio">¿Eres socio/a?</label>
              <select id="es_socio" name="es_socio" required>
                <option value="">Elige una opción</option>
                <option>Sí</option>
                <option>No</option>
                <option>Aún no, pero quiero serlo</option>
              </select>
            </div>
            <div class="campo">
              <label for="acompanantes">¿Vienes con amigos?</label>
              <select id="acompanantes" name="acompanantes">
                ${opciones.join('\n                ')}
              </select>
            </div>
          </div>

          <div class="campo oculto" id="campoAmigos">
            <label for="acompanantes_nombres">Nombre y apellidos de tus amigos</label>
            <input type="text" id="acompanantes_nombres" name="acompanantes_nombres" maxlength="300" placeholder="Ej.: Ana López, Luis Pérez">
            <p class="pista">Para tenerlos en la lista. No hace falta que se apunten ellos.</p>
          </div>`;
}

function formulario({ id, evento, online, google, ics, acompanantesMax = 0, aforo = null }) {
  const camposOnline = `${desplegablePerfil(SITUACIONES)}

          <div class="campo">
            <label for="sector">¿Qué estudias o estudiaste? <span class="opt">(opcional)</span></label>
            <input type="text" id="sector" name="sector" placeholder="Ej.: ADE, Derecho, Enfermería, FP de Marketing…">
          </div>

          <div class="campo">
            <label for="comentario">Tu pregunta para los ponentes <span class="opt">(opcional)</span></label>
            <textarea id="comentario" name="comentario" maxlength="1000" placeholder="Si quieres que respondan algo en concreto, escríbelo aquí."></textarea>
            <p class="pista">Se la pasamos a los ponentes con tu nombre, sin tu correo.</p>
          </div>`;

  const camposPresencial = `
          <div class="fila">
            <div class="campo">
              <label for="email">Correo electrónico</label>
              <input type="email" id="email" name="email" autocomplete="email" required>
            </div>
            <div class="campo">
              <label for="telefono">Teléfono <span class="opt">(opcional)</span></label>
              <input type="tel" id="telefono" name="telefono" autocomplete="tel" placeholder="Para el recordatorio por WhatsApp">
            </div>
          </div>
${desplegablePerfil(PERFILES)}${acompanantesMax ? camposAcompanantes(acompanantesMax) : ''}`;

  return `
    <section class="apunte" id="apuntarme">
      <div class="caja">
        <div id="exito" class="exito oculto">
          <h2 id="exitoTitulo">¡Estás dentro!</h2>
          <p id="exitoTexto">${online
            ? 'Te hemos mandado un correo con el enlace para entrar. Si no lo ves, mira en spam.'
            : 'Te hemos mandado un correo con los detalles.'}</p>
          <div class="calendario">
            <a href="${e(google)}" target="_blank" rel="noopener">Añadir a Google Calendar</a>
            <a href="${e(ics)}" download>Outlook o Apple (.ics)</a>
          </div>
        </div>

        <div id="completo" class="exito oculto">
          <h2>Ya no quedan plazas</h2>
          <p>Hemos llenado el aforo. Si se libera alguna, la verás aquí. Para cualquier duda, escríbenos a <a href="mailto:hola@lageneracionmejorpreparada.com">hola@lageneracionmejorpreparada.com</a>.</p>
        </div>

        <form id="formEvento" novalidate>
          <h2>Apúntate</h2>
          <p class="sub">${online
            ? 'Es gratis y online. Al apuntarte te mandamos por correo el enlace para entrar.'
            : acompanantesMax
              ? 'Apuntarse es gratis. Si vienes con amigos, apúntalos aquí también.'
              : 'Es gratis. Déjanos tu correo y te avisamos unos días antes.'}</p>
${aforo ? `          <p id="plazas" class="plazas oculto"></p>
` : ''}
          <input type="text" name="trampa" class="oculto" tabindex="-1" autocomplete="off" aria-hidden="true">

          <div class="campo">
            <label for="nombre">Nombre y apellidos</label>
            <input type="text" id="nombre" name="nombre" autocomplete="name" required>
          </div>
${online ? `
          <div class="campo">
            <label for="email">Correo electrónico</label>
            <input type="email" id="email" name="email" autocomplete="email" required>
          </div>
${camposOnline}` : camposPresencial}

          <label class="check">
            <input type="checkbox" id="rgpd" required>
            <span>He leído y acepto la <a href="/privacidad/" target="_blank" rel="noopener">Política de Privacidad</a> y el tratamiento de mis datos para gestionar mi inscripción.</span>
          </label>

          <label class="check">
            <input type="checkbox" id="marketing">
            <span>${online
              ? 'Quiero recibir novedades de la asociación.'
              : 'Quiero recibir información sobre la Asociación, sus actividades y cómo asociarme.'}</span>
          </label>

          <p id="error" class="error oculto"></p>
          <button type="submit" id="enviar" class="btn">Apuntarme</button>
        </form>
      </div>
    </section>

<script src="/lgmp-datos.js"></script>
<script>
(function(){
  var form  = document.getElementById('formEvento');
  var exito = document.getElementById('exito');
  var error = document.getElementById('error');
  var boton = document.getElementById('enviar');
  var online = ${online ? 'true' : 'false'};
  var aforo = ${aforo ? Number(aforo) : 'null'};
  var amigos = form.acompanantes;

  // Con amigos, se piden sus nombres.
  if (amigos) amigos.addEventListener('change', function(){
    document.getElementById('campoAmigos').classList.toggle('oculto', amigos.value === '0');
  });

  // Plazas que quedan. Si no responde, el formulario sigue igual: la
  // Edge Function es la que de verdad no deja pasarse del aforo.
  if (aforo && window.LGMP && window.LGMP.plazasOcupadas) {
    window.LGMP.plazasOcupadas(${Number(id)}).then(function(n){
      if (n === null) return;
      var libres = aforo - n;
      if (libres <= 0) {
        form.classList.add('oculto');
        document.getElementById('completo').classList.remove('oculto');
        return;
      }
      var p = document.getElementById('plazas');
      p.textContent = libres === 1 ? 'Queda 1 plaza' : 'Quedan ' + libres + ' plazas';
      p.classList.remove('oculto');
      // No se ofrecen más amigos de los que caben.
      if (amigos) Array.prototype.forEach.call(amigos.options, function(o){
        if (Number(o.value) > libres - 1) o.disabled = true;
      });
    });
  }

  function fallo(msg){
    error.textContent = msg;
    error.classList.remove('oculto');
    boton.disabled = false;
    boton.textContent = 'Apuntarme';
  }

  form.addEventListener('submit', function(ev){
    ev.preventDefault();
    error.classList.add('oculto');

    var tel = form.telefono ? form.telefono.value.trim() : '';

    if (!form.nombre.value.trim())
      return fallo('Escribe tu nombre y apellidos.');
    // Ojo: esto va dentro de una plantilla de texto de JavaScript, así que
    // las barras invertidas van dobles para que lleguen a la página.
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(form.email.value.trim()))
      return fallo('Escribe un correo electrónico válido.');
    // El teléfono es opcional, pero si lo escribe que sea uno de verdad.
    if (tel && tel.replace(/\\D/g,'').length < 9)
      return fallo('Ese teléfono no parece válido. Déjalo en blanco si prefieres.');
    if (!form.perfil.value)
      return fallo('Dinos en qué momento estás.');
    if (form.es_socio && !form.es_socio.value)
      return fallo('Dinos si eres socio/a.');
    if (amigos && amigos.value !== '0' && !form.acompanantes_nombres.value.trim())
      return fallo('Escribe el nombre de los amigos que vienen contigo.');
    if (!document.getElementById('rgpd').checked)
      return fallo('Debes aceptar la Política de Privacidad para continuar.');

    boton.disabled = true;
    boton.textContent = 'Apuntándote…';

    var datos = {
      evento_id: ${Number(id)},
      evento:    ${JSON.stringify(evento)},
      nombre:    form.nombre.value,
      email:     form.email.value,
      perfil:    form.perfil.value,
      acepta_comunicaciones: document.getElementById('marketing').checked
    };
    if (online) {
      datos.sector = form.sector.value;
      datos.comentario = form.comentario.value;
    } else {
      datos.telefono = tel;
    }
    if (form.es_socio) datos.es_socio = form.es_socio.value;
    if (amigos) {
      datos.acompanantes = Number(amigos.value);
      datos.acompanantes_nombres = amigos.value === '0' ? '' : form.acompanantes_nombres.value;
    }

    window.LGMP.llamar('inscripcion-evento', datos, form.trampa.value)
    .then(function(r){
      if (r && r.ya_inscrito) {
        document.getElementById('exitoTitulo').textContent = 'Ya estabas en la lista';
        document.getElementById('exitoTexto').textContent =
          'Este correo ya está inscrito, no hace falta que te apuntes otra vez. ' +
          'Si no encuentras el correo de confirmación, mira en spam o escríbenos a ' + window.LGMP.correo + '.';
      }
      form.classList.add('oculto');
      exito.classList.remove('oculto');
      exito.scrollIntoView({ behavior: 'smooth', block: 'center' });
    })
    .catch(function(err){ fallo(err.message); });
  });
})();
</script>`;
}

/* ---------------------------------------------------------------------
   Fotos y vídeo de un evento

   No hay que tocar la base de datos para añadirlos: basta con dejar los
   archivos en `assets/eventos/<slug>/`.

     resumen.mp4   el vídeo (opcional)
     resumen.jpg   su primer fotograma, para que no salga un hueco negro
     foto-01.webp  las fotos, por orden de nombre
     ficha.json    datos para la tarjeta de la portada (opcional):
                   { "miniatura": "foto-02.webp", "texto": "…",
                     "asistentes": "Más de 60 asistentes", "apaisadas": true }

   El generador lee la carpeta en cada pasada, así que el día que la junta
   suba fotos de otro evento aparecen solas.
   --------------------------------------------------------------------- */

const IMAGENES = /\.(webp|jpe?g|png)$/i;

async function leerFicha(slug) {
  const ruta = join(RAIZ, 'assets', 'eventos', slug, 'ficha.json');
  return existsSync(ruta) ? JSON.parse(await readFile(ruta, 'utf8')) : {};
}

async function leerGaleria(slug) {
  const carpeta = join(RAIZ, 'assets', 'eventos', slug);
  if (!existsSync(carpeta)) return null;
  const archivos = (await readdir(carpeta)).sort();
  const fotos = archivos.filter(f => f.startsWith('foto-') && IMAGENES.test(f));
  const video = archivos.includes('resumen.mp4');
  const base = `/assets/eventos/${slug}/`;
  // charlas.json: [{ "archivo": "charla-sandra.mp4", "titulo": "…", "ponente": "…" }]
  // Cada charla puede llevar su cartel con el mismo nombre en .jpg.
  let charlas = [];
  if (archivos.includes('charlas.json')) {
    const lista = JSON.parse(await readFile(join(carpeta, 'charlas.json'), 'utf8'));
    charlas = lista.filter(c => archivos.includes(c.archivo)).map(c => {
      const cartel = c.archivo.replace(/\.mp4$/i, '.jpg');
      return { ...c, video: base + c.archivo, cartel: archivos.includes(cartel) ? base + cartel : null };
    });
  }
  if (!fotos.length && !video && !charlas.length) return null;
  return {
    charlas,
    apaisadas: !!(await leerFicha(slug)).apaisadas,
    video:  video ? base + 'resumen.mp4' : null,
    cartel: archivos.includes('resumen.jpg') ? base + 'resumen.jpg' : null,
    fotos:  fotos.map(f => base + f),
  };
}

/* Charlas completas en horizontal (webinars). Van antes de fotos y resumen. */
function bloqueCharlas(charlas) {
  if (!charlas.length) return '';
  return `
    <section class="charlas" id="charlas">
      <h2>${charlas.length > 1 ? 'Las charlas completas' : 'La charla completa'}</h2>
      <p class="sub">Por si no pudiste venir, o quieres volver a verlas.</p>
      ${charlas.map(c => `
      <div class="charla">
        <video controls preload="none" playsinline${c.cartel ? ` poster="${e(c.cartel)}"` : ''}>
          <source src="${e(c.video)}" type="video/mp4">
          Tu navegador no puede reproducir el vídeo. <a href="${e(c.video)}">Descárgalo aquí</a>.
        </video>
        <h3>${e(c.titulo)}</h3>
        ${c.ponente ? `<p>${e(c.ponente)}</p>` : ''}
      </div>`).join('')}
    </section>`;
}

function medios({ video, cartel, fotos, charlas = [], apaisadas }, titulo) {
  if (!video && !fotos.length) return bloqueCharlas(charlas);
  const separadas = apaisadas && video && fotos.length > 1;
  // Con fotos apaisadas la primera va junto al vídeo; en móvil esa se oculta y
  // se repite al principio del carrusel, para que estén todas en el mismo sitio.
  const rejilla = (lista, clase) => lista.length
    ? `<div class="${clase}">${lista.map(([f, i]) => `
          <a${separadas && i === 0 && clase.includes('carrusel') ? ' class="solo-carrusel"' : ''} href="${e(f)}" target="_blank" rel="noopener" aria-label="Foto ${i + 1} del evento, a tamaño completo">
            <img src="${e(f)}" alt="${e(titulo)} · foto ${i + 1}" decoding="async"${i < 2 ? '' : ' loading="lazy"'}>
          </a>`).join('')}
        </div>` : '';
  const todas = fotos.map((f, i) => [f, i]);
  const carrusel = clase => puntos(fotos.length, 'la foto') + rejilla(todas, clase + ' carrusel');
  const galeriaFotos = separadas ? rejilla(todas.slice(0, 1), 'fotos')
    : video ? `<div>${carrusel('fotos')}</div>` : carrusel('fotos');
  const resto = separadas ? carrusel('fotos resto') : '';

  const reproductor = video
    ? `<video controls preload="none" playsinline${cartel ? ` poster="${e(cartel)}"` : ''}>
          <source src="${e(video)}" type="video/mp4">
          Tu navegador no puede reproducir el vídeo. <a href="${e(video)}">Descárgalo aquí</a>.
        </video>` : '';

  const dentro = video && fotos.length
    ? `<div class="fila">${reproductor}${galeriaFotos}</div>`
    : reproductor + galeriaFotos;

  return bloqueCharlas(charlas) + `
    <section class="media${separadas ? ' apaisadas' : ''}">
      ${dentro}${resto}
      <p class="pie">Fotos y vídeo del evento. Pulsa una foto para verla a tamaño completo.</p>
    </section>`;
}

/* Puntitos del carrusel de móvil: van justo antes de su `.carrusel`. */
const puntos = (n, que, color = '#1E2A4A') => n < 2 ? '' : `<div class="puntos" style="color:${color}">${Array.from({ length: n }, (_, i) =>
  `<button type="button" aria-label="Ver ${que} ${i + 1} de ${n}"${i ? '' : ' class="activo" aria-current="true"'}></button>`).join('')}</div>`;

/* ---------------------------------------------------------------------
   Tarjeta del proximo evento en la portada

   Se genera sola para que no se quede nunca anunciando algo que ya paso.
   Coge el **siguiente** evento, no el de hoy: el dia que un evento se
   celebra ya no hay nada que planear, y lo util es ver el siguiente.
   Si no hubiera ninguno por delante, se queda con el mas cercano antes
   que dejar el hueco vacio.
   --------------------------------------------------------------------- */

function proximoEvento(eventos) {
  const porFecha = [...eventos].filter(x => x.slug).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  return porFecha.find(x => String(x.fecha) > HOY)
      || porFecha.find(x => String(x.fecha) >= HOY)
      || null;
}

function tarjetaPortada(ev) {
  if (!ev) return `
        <div style="position:relative;max-width:820px;margin:0 auto;text-align:center">
          <p style="font-family:'Nunito',sans-serif;font-weight:800;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#F0503C;margin:0 0 16px">Actividades</p>
          <h2 style="font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(28px,4vw,44px);line-height:1.1;color:#ffffff;margin:0">Estamos preparando lo siguiente</h2>
          <div style="display:flex;justify-content:center;margin-top:30px">
            <a href="/actividades/" style="background:#F0503C;color:#ffffff;font-family:'Nunito',sans-serif;font-weight:800;font-size:17px;padding:16px 44px;border-radius:999px;box-shadow:0 8px 24px rgba(240,80,60,.4);transition:transform .2s" style-hover="color:#ffffff;transform:translateY(-3px)">Ver las actividades</a>
          </div>
        </div>`;

  const p = partes(ev.fecha);
  const ruta = `/eventos/${e(ev.slug)}/`;
  const online = ev.modalidad === 'online';
  const cuando = `${DIAS[diaSemana(ev.fecha)]} ${p.dia} de ${p.mesLargo}${ev.hora ? ' \u00b7 ' + e(ev.hora) + ' h' : ''}`;
  const donde = ev.lugar || (online ? 'Online' : 'Murcia');

  // Sin inscripcion propia no hay boton de apuntarse: seria mentir.
  const principal = ev.aviso_inscripcion
    ? `<a href="${ruta}" style="background:#F0503C;color:#ffffff;font-family:'Nunito',sans-serif;font-weight:800;font-size:17px;padding:16px 44px;border-radius:999px;box-shadow:0 8px 24px rgba(240,80,60,.4);transition:transform .2s" style-hover="color:#ffffff;transform:translateY(-3px)">Ver el evento</a>`
    : `<a href="${ev.url_inscripcion ? e(ev.url_inscripcion) : ruta + '#apuntarme'}" style="background:#F0503C;color:#ffffff;font-family:'Nunito',sans-serif;font-weight:800;font-size:17px;padding:16px 44px;border-radius:999px;box-shadow:0 8px 24px rgba(240,80,60,.4);transition:transform .2s" style-hover="color:#ffffff;transform:translateY(-3px)">Ap\u00fantate</a>`;

  const secundario = ev.aviso_inscripcion
    ? `<a href="/actividades/" style="color:rgba(255,255,255,.8);font-family:'Nunito',sans-serif;font-weight:700;font-size:15.5px" style-hover="color:#ffffff">Todas las actividades \u2192</a>`
    : `<a href="${ruta}" style="color:rgba(255,255,255,.8);font-family:'Nunito',sans-serif;font-weight:700;font-size:15.5px" style-hover="color:#ffffff">Ver el programa \u2192</a>`;

  const cartel = ev.cartel_url ? `
          <a href="${ruta}" style="display:block;border-radius:16px;overflow:hidden;box-shadow:0 18px 44px rgba(0,0,0,.35);transition:transform .25s" style-hover="transform:translateY(-4px)">
            <img src="${e(ev.cartel_url)}" alt="Cartel de ${e(ev.titulo)}" style="width:100%;height:auto;display:block">
          </a>` : '';

  return `
        <div class="lg-evento" style="position:relative;max-width:1040px;margin:0 auto;display:grid;grid-template-columns:${cartel ? 'minmax(0,290px) minmax(0,1fr)' : 'minmax(0,1fr)'};gap:clamp(26px,4vw,54px);align-items:center;text-align:left">${cartel}
          <div>
            <p style="font-family:'Nunito',sans-serif;font-weight:800;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#F0503C;margin:0 0 14px">Pr\u00f3ximo evento \u00b7 ${p.dia} de ${p.mesLargo}${online ? ' \u00b7 Online' : ''}</p>
            <h2 style="font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(30px,4.4vw,50px);line-height:1.08;color:#ffffff;margin:0">${e(ev.titulo)}</h2>
            <p style="font-size:clamp(16px,1.7vw,18.5px);line-height:1.6;color:rgba(255,255,255,.78);margin:20px 0 0">${e(ev.descripcion || resumir(ev.cuerpo, 220) || '')}</p>
            <p style="font-family:'Nunito',sans-serif;font-weight:700;font-size:15px;line-height:1.55;color:#ffffff;margin:22px 0 0">${cuando}<br><span style="font-weight:400;color:rgba(255,255,255,.7)">${e(donde)}</span></p>
            <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-top:30px">
              ${principal}
              ${secundario}
            </div>${ev.aviso_inscripcion ? `
            <p style="font-size:13.5px;line-height:1.5;color:rgba(255,255,255,.55);margin:26px 0 0">${e(ev.aviso_inscripcion)}</p>` : ''}
          </div>
        </div>
      `;
}

/* ---------------------------------------------------------------------
   Eventos ya celebrados en la portada, del más reciente al más antiguo.

   Salen los del último año con eventos celebrados. La foto, el texto y los
   asistentes vienen de assets/eventos/<slug>/ficha.json. Si falta algo se
   usa lo que haya en el evento, y sin cifra de asistentes no se pone nada.
   --------------------------------------------------------------------- */

async function tarjetasHechos(eventos, siguiente) {
  const hechos = eventos.filter(x => x.slug && String(x.fecha) < HOY)
    .sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  if (!hechos.length) return '';
  const anio = partes(hechos[0].fecha).anio;
  const tarjetas = [];
  for (const ev of hechos.filter(x => partes(x.fecha).anio === anio)) {
    const ficha = await leerFicha(ev.slug);
    const galeria = await leerGaleria(ev.slug);
    const foto = ficha.miniatura ? `/assets/eventos/${ev.slug}/${ficha.miniatura}`
      : galeria?.fotos[0] || ev.imagen_url || '/assets/og.jpg';
    const mes = partes(ev.fecha).mesLargo;
    tarjetas.push(`
            <a href="/eventos/${e(ev.slug)}/" style="display:flex;flex-direction:column;border-radius:20px;overflow:hidden;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#ffffff;transition:transform .25s,background .25s" style-hover="transform:translateY(-6px);background:rgba(255,255,255,.1);color:#ffffff">
              <img src="${e(foto)}" alt="${e(ev.titulo)}" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block">
              <div style="padding:20px 22px 24px;display:flex;flex-direction:column;gap:8px;flex:1">
                <p style="font-family:'Nunito',sans-serif;font-weight:800;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#F0503C;margin:0">${mes}</p>
                <h3 style="font-family:'Nunito',sans-serif;font-weight:800;font-size:20px;line-height:1.25;color:#ffffff;margin:0">${e(ficha.titulo || ev.titulo)}</h3>
                <p style="font-size:15px;line-height:1.6;color:rgba(255,255,255,.75);margin:0">${e(ficha.texto || ev.lugar || '')}</p>${ficha.asistentes ? `
                <p style="font-family:'Nunito',sans-serif;font-weight:800;font-size:15px;color:#ffffff;margin:auto 0 0;padding-top:6px">${e(ficha.asistentes)}</p>` : ''}
              </div>
            </a>`);
  }
  return `
        <div style="position:relative;text-align:left${siguiente ? ';margin-top:clamp(48px,6vw,72px);padding-top:clamp(40px,5vw,56px);border-top:1px solid rgba(255,255,255,.14)' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:14px 24px;flex-wrap:wrap;margin-bottom:32px">
            <h2 style="font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(28px,4vw,44px);line-height:1.1;color:#ffffff;margin:0">Eventos de ${anio}</h2>
            <a href="/actividades/" style="color:rgba(255,255,255,.8);font-family:'Nunito',sans-serif;font-weight:700;font-size:15.5px" style-hover="color:#ffffff">Todas las actividades \u2192</a>
          </div>
          ${puntos(tarjetas.length, 'el evento', '#fff')}
          <div class="lg-hechos carrusel" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px">${tarjetas.join('')}
          </div>
        </div>`;
}

/* ---------------------------------------------------------------------
   Tarjetas de los listados
   --------------------------------------------------------------------- */

function tarjetaEvento(ev) {
  const p = partes(ev.fecha);
  const detalle = [ev.lugar, ev.hora].filter(Boolean).join(' · ');
  const hecho = String(ev.fecha) < HOY;
  return `
        <a href="/eventos/${e(ev.slug)}/" data-reveal="true" style="background:#ffffff;border:1px solid rgba(30,42,74,.07);border-radius:20px;padding:28px 32px;display:flex;align-items:center;gap:28px;flex-wrap:wrap;transition:transform .25s,box-shadow .25s;color:#1E2A4A" style-hover="transform:translateY(-4px);box-shadow:0 16px 34px rgba(30,42,74,.12);color:#1E2A4A">
          <div style="flex:none;width:84px;height:84px;border-radius:16px;background:${hecho ? 'rgba(30,42,74,.55)' : '#1E2A4A'};color:#ffffff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Nunito',sans-serif">
            <span style="font-weight:900;font-size:28px;line-height:1">${p.dia}</span>
            <span style="font-weight:700;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.7)">${p.mes}</span>
          </div>
          <div style="flex:1;min-width:240px">
            <h3 style="font-family:'Nunito',sans-serif;font-weight:800;font-size:20px;color:#1E2A4A;margin:0 0 6px">${e(ev.titulo)}${hecho ? '<span style="margin-left:10px;vertical-align:2px;background:rgba(30,42,74,.08);color:rgba(30,42,74,.65);border-radius:999px;padding:4px 11px;font-size:11px;font-weight:800;letter-spacing:.1em">REALIZADO</span>' : ''}</h3>
            <p style="font-size:15px;line-height:1.6;color:rgba(30,42,74,.72);margin:0">${detalle ? e(detalle) + ' · ' : ''}${e(ev.descripcion || '')}</p>
          </div>
          <span style="flex:none;background:${hecho ? '#1E2A4A' : '#F0503C'};color:#ffffff;font-family:'Nunito',sans-serif;font-weight:800;font-size:15px;padding:12px 24px;border-radius:999px;box-shadow:0 6px 18px ${hecho ? 'rgba(30,42,74,.25)' : 'rgba(240,80,60,.35)'}">${hecho ? 'Ver cómo fue' : 'Ver más'}</span>
        </a>`;
}

function tarjetaNoticia(n) {
  const p = partes(n.fecha);
  return `
          <a href="/noticias/${e(n.slug)}/" data-reveal="true" style="background:#ffffff;border:1px solid rgba(30,42,74,.07);border-radius:20px;padding:28px;display:flex;flex-direction:column;gap:10px;transition:transform .25s,box-shadow .25s;color:#1E2A4A" style-hover="transform:translateY(-6px);box-shadow:0 18px 40px rgba(30,42,74,.14);color:#1E2A4A">
            <span style="font-family:'Nunito',sans-serif;font-weight:700;font-size:12.5px;letter-spacing:.1em;text-transform:uppercase;color:#F0503C">${p.dia} ${p.mes} ${p.anio}${n.categoria ? ' · ' + e(n.categoria) : ''}</span>
            <h3 style="font-family:'Nunito',sans-serif;font-weight:800;font-size:19px;line-height:1.3;color:#1E2A4A;margin:0">${e(n.titulo)}</h3>
            <p style="font-size:15px;line-height:1.6;color:rgba(30,42,74,.72);margin:0">${e(n.resumen || resumir(n.cuerpo, 120))}</p>
            <span style="font-family:'Nunito',sans-serif;font-weight:800;font-size:14.5px;color:#F0503C;margin-top:4px">Leer más →</span>
          </a>`;
}

function seccionNoticias(noticias) {
  if (!noticias.length) return '';
  return `
  <section class="lg-sec" id="noticias" style="background:#ffffff;padding:96px 0">
    <div class="lg-cont" style="max-width:1400px;margin:0 auto;padding:0 48px">
      <div data-reveal="true" style="text-align:left;margin-bottom:48px">
        <h2 style="font-family:'Nunito',sans-serif;font-weight:900;font-size:clamp(28px,3.4vw,42px);line-height:1.12;color:#1E2A4A;margin:0">Noticias</h2>
      </div>
      <div class="lg-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px">${noticias.map(tarjetaNoticia).join('')}
      </div>
    </div>
  </section>
`;
}

/* ---------------------------------------------------------------------
   Utilidades de escritura
   --------------------------------------------------------------------- */

function entreMarcas(html, marca, contenido) {
  const ini = `<!--LGMP:${marca}:INICIO-->`, fin = `<!--LGMP:${marca}:FIN-->`;
  const a = html.indexOf(ini), b = html.indexOf(fin);
  if (a < 0 || b < 0) throw new Error(`Faltan las marcas ${marca}`);
  return html.slice(0, a + ini.length) + contenido + html.slice(b);
}

async function limpiarCarpeta(carpeta, slugsVivos) {
  const ruta = join(RAIZ, carpeta);
  if (!existsSync(ruta)) return [];
  const borrados = [];
  for (const d of await readdir(ruta, { withFileTypes: true })) {
    if (d.isDirectory() && !slugsVivos.has(d.name)) {
      await rm(join(ruta, d.name), { recursive: true, force: true });
      borrados.push(`${carpeta}/${d.name}`);
    }
  }
  return borrados;
}

/* --------------------------------------------------------------------- */

async function main() {
  const eventos  = await traer('eventos',  'fecha.desc', COLS_EVENTOS);
  const noticias = await traer('noticias', 'fecha.desc');
  console.log(`Publicados: ${eventos.length} eventos, ${noticias.length} noticias`);

  const escritas = [];

  for (const ev of eventos) {
    if (!ev.slug) { console.warn(`  evento ${ev.id} sin slug, se salta`); continue; }
    const url = `${BASE}/eventos/${ev.slug}/`;
    const desc = ev.descripcion || resumir(ev.cuerpo) || ev.titulo;
    const online = ev.modalidad === 'online';
    const detalle = [fechaLarga(ev.fecha), ev.hora, ev.lugar || (online ? 'Online' : '')]
                    .filter(Boolean).join(' · ');
    // Si el evento ya ha pasado, o lo organiza otro y lleva aviso en lugar de
    // inscripción, no se puede uno apuntar: ni botón ni formulario.
    const abierto = String(ev.fecha) >= HOY && !ev.aviso_inscripcion;
    // `url_inscripcion` gana: sirve para eventos que se gestionan fuera
    // (los de Alumni, por ejemplo). Si no hay, el botón baja al formulario.
    const cta = !abierto ? ''
      : ev.url_inscripcion
        ? `<a class="apuntarse" href="${e(ev.url_inscripcion)}">Apúntate</a>`
        : `<a class="apuntarse" href="#apuntarme">Apúntate</a>`;
    // Con formulario propio, el botón va arriba (baja hasta el formulario) y
    // no se repite abajo, justo encima del propio formulario.
    const arriba = (abierto && !ev.url_inscripcion) ? cta : '';
    const apunte = (abierto && !ev.url_inscripcion)
      ? { id: ev.id, evento: `${ev.titulo} · ${fechaLarga(ev.fecha)}`, online,
          google: urlGoogle(ev, url), ics: `/eventos/${ev.slug}/evento.ics`,
          acompanantesMax: online ? 0 : Number(ev.acompanantes_max) || 0,
          aforo: Number(ev.aforo) || null } : null;
    const galeria = await leerGaleria(ev.slug);
    await mkdir(join(RAIZ, 'eventos', ev.slug), { recursive: true });
    // Archivo de calendario (lo enlazan la página y el correo de confirmación)
    await writeFile(join(RAIZ, 'eventos', ev.slug, 'evento.ics'), ics(ev, url));
    await writeFile(join(RAIZ, 'eventos', ev.slug, 'index.html'),
      pagina({ tipo:'evento', titulo:ev.titulo, descripcion:desc, url,
               kicker: online ? 'Evento online · Gratis' : 'Evento',
               meta:{ linea:detalle, fecha:ev.fecha, hora:ev.hora, lugar:ev.lugar, online,
                      creado:ev.creado_en, inscripcion:ev.url_inscripcion,
                      realizado: String(ev.fecha) < HOY,
                      nota: ev.aviso_inscripcion || null },
               cuerpo:aHtml(ev.cuerpo), imagen:ev.imagen_url,
               // Con fotos del evento manda la galer\u00eda: el cartel ya no aporta.
               cartel: galeria ? null : ev.cartel_url,
               cta: arriba ? '' : cta, arriba, apunte, galeria }));
    escritas.push(`/eventos/${ev.slug}/`);
  }

  for (const n of noticias) {
    if (!n.slug) { console.warn(`  noticia ${n.id} sin slug, se salta`); continue; }
    const url = `${BASE}/noticias/${n.slug}/`;
    const desc = n.resumen || resumir(n.cuerpo) || n.titulo;
    const linea = [fechaLarga(n.fecha), n.categoria, n.autor].filter(Boolean).join(' · ');
    const cta = n.url
      ? `<a class="apuntarse" href="${e(n.url)}" target="_blank" rel="noopener">Leer la noticia original</a>` : '';
    await mkdir(join(RAIZ, 'noticias', n.slug), { recursive: true });
    await writeFile(join(RAIZ, 'noticias', n.slug, 'index.html'),
      pagina({ tipo:'noticia', titulo:n.titulo, descripcion:desc, url,
               kicker: n.categoria || 'Noticia',
               meta:{ linea, fecha:n.fecha, autor:n.autor },
               cuerpo:aHtml(n.cuerpo), imagen:n.imagen_url, cta }));
    escritas.push(`/noticias/${n.slug}/`);
  }

  // Fuera las páginas de lo que se haya despublicado o borrado
  const borradas = [
    ...await limpiarCarpeta('eventos',  new Set(eventos.map(x => x.slug))),
    ...await limpiarCarpeta('noticias', new Set(noticias.map(x => x.slug)))
  ];

  // Listados de /actividades/
  const act = join(RAIZ, 'actividades', 'index.html');
  let html = await readFile(act, 'utf8');
  html = entreMarcas(html, 'EVENTOS',
    eventos.length ? `
        ${puntos(eventos.length, 'el evento')}
        <div class="carrusel" style="display:flex;flex-direction:column;gap:18px">${eventos.map(tarjetaEvento).join('')}
        </div>
      `
                   : '\n        <p style="font-size:16px;color:rgba(30,42,74,.7);margin:0">Estamos preparando las próximas actividades. Te las contamos en cuanto haya fecha.</p>\n      ');
  html = entreMarcas(html, 'NOTICIAS', seccionNoticias(noticias));
  await writeFile(act, html);

  // Portada: próximo evento (si lo hay) y tarjetas de los ya celebrados
  const portada = join(RAIZ, 'index.html');
  const siguiente = proximoEvento(eventos);
  const hechos = await tarjetasHechos(eventos, siguiente);
  await writeFile(portada,
    entreMarcas(await readFile(portada, 'utf8'), 'PORTADA',
      (siguiente || !hechos ? tarjetaPortada(siguiente) : '') + hechos));
  console.log(`Portada: ${siguiente ? siguiente.titulo + ' (' + siguiente.fecha + ')' : 'sin evento'}`);

  // Página de socios. Si la consulta viniera vacía (fallo o nadie marcado),
  // se deja la página como está para no publicar una lista en blanco.
  const socios = await traerSocios();
  if (socios.length) {
    const rutaSocios = join(RAIZ, 'socios', 'index.html');
    const htmlSocios = entreMarcas(await readFile(rutaSocios, 'utf8'), 'SOCIOS',
      '\n' + socios.map(tarjetaSocio).join('').replace(/^\n/, '') + '\n');
    await writeFile(rutaSocios, htmlSocios);
  } else {
    console.warn('No hay socios marcados para la web: /socios/ se deja como estaba.');
  }

  // Sitemap
  const FIJAS = ['/', '/actividades/', '/socios/', '/podcast/', '/hazte-socio/', '/contacto/',
                 '/aviso-legal/',
                 '/privacidad/', '/cookies/'];
  const PRIORIDAD = { '/':'1.0', '/hazte-socio/':'0.9',
                      '/actividades/':'0.8', '/podcast/':'0.8', '/socios/':'0.7', '/contacto/':'0.7' };
  // Episodios del podcast: los escribe scripts/podcast.mjs, aquí solo se recogen.
  const episodios = (await readdir(join(RAIZ, 'podcast'), { withFileTypes: true }))
    .filter(d => d.isDirectory() && existsSync(join(RAIZ, 'podcast', d.name, 'index.html')))
    .map(d => `/podcast/${d.name}/`).sort();
  const hoy = new Date().toISOString().slice(0, 10);
  const url = r => `  <url>\n    <loc>${BASE}${r}</loc>\n    <lastmod>${hoy}</lastmod>\n    <priority>${PRIORIDAD[r] || (r.startsWith('/noticias/') || r.startsWith('/eventos/') || r.startsWith('/podcast/') ? '0.6' : '0.4')}</priority>\n  </url>`;
  await writeFile(join(RAIZ, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + FIJAS.concat(escritas, episodios).map(url).join('\n') + '\n</urlset>\n');

  console.log(`Páginas escritas: ${escritas.length}`);
  escritas.forEach(r => console.log('  +', r));
  borradas.forEach(r => console.log('  -', r, '(ya no está publicado)'));
  console.log(`Sitemap: ${FIJAS.length + escritas.length + episodios.length} URLs`);
}

main().catch(err => { console.error('ERROR:', err.message); process.exit(1); });
