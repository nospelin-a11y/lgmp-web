/* =====================================================================
   LGMP · Páginas de los episodios del podcast

   Una página por episodio en /podcast/<slug>/, pensada como entrada de
   blog: artículo escrito a partir de la conversación, el vídeo de YouTube,
   los capítulos y la transcripción completa. Todo va en el HTML que recibe
   Google, que es lo que posiciona.

   Lee de scripts/podcast/:
     <id>.yt.json   lo que viene de YouTube (título, fecha, duración,
                    capítulos y transcripción). Se baja con
                    scripts/podcast-bajar.py y no se toca a mano.
     <id>.json      lo editorial (slug, número, titular, artículo, FAQ).
                    Si no existe, el episodio no se publica.

   Escribe:
     /podcast/<slug>/index.html
     /podcast/index.html          (listado, entre las marcas LGMP:EPISODIOS)
     /index.html                  (los 3 últimos, entre las marcas LGMP:PODCAST)

   El sitemap lo hace generar.mjs, que recoge las carpetas de /podcast/.

   Uso:  node scripts/podcast.mjs
   ===================================================================== */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aHtml } from '../md.js';

const RAIZ  = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATOS = join(RAIZ, 'scripts', 'podcast');
const BASE  = 'https://lageneracionmejorpreparada.com';

const ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' };
const e = t => String(t ?? '').replace(/[&<>"]/g, c => ESC[c]);

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio',
               'agosto','septiembre','octubre','noviembre','diciembre'];
const iso = f => `${f.slice(0,4)}-${f.slice(4,6)}-${f.slice(6,8)}`;               // 20260405 → 2026-04-05
const fechaLarga = f => `${+f.slice(6,8)} de ${MESES[+f.slice(4,6)-1]} de ${f.slice(0,4)}`;
const minutos = s => Math.round(s / 60);
const durIso = s => `PT${Math.floor(s/3600) ? Math.floor(s/3600) + 'H' : ''}${Math.floor(s%3600/60)}M${Math.round(s%60)}S`;
const reloj = s => { s = Math.floor(s); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60;
  return (h ? h + ':' + String(m).padStart(2,'0') : m) + ':' + String(x).padStart(2,'0'); };
const miniatura = id => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

const ORGANIZACION = { '@type':'Organization', '@id': BASE + '/#organizacion',
  name:'Asociación La Generación Mejor Preparada', url: BASE + '/' };
const SERIE = { '@type':'PodcastSeries', name:'La Generación Mejor Preparada', url: BASE + '/podcast/' };

/* ---------------------------------------------------------------------
   Transcripción: los trocitos de YouTube (2-5 s) se juntan en párrafos de
   aproximadamente un minuto, cortando en final de frase, y se agrupan bajo
   los capítulos del vídeo cuando los hay.
   --------------------------------------------------------------------- */
function parrafos(trozos) {
  const salida = []; let actual = null;
  for (const t of trozos) {
    const texto = t.text.replace(/\s+/g, ' ').trim();
    if (!texto || /^\[.*\]$/.test(texto)) continue;
    if (!actual) actual = { start: t.start, text: '' };
    actual.text += (actual.text ? ' ' : '') + texto;
    if (t.start - actual.start > 50 && /[.?!]$/.test(texto)) { salida.push(actual); actual = null; }
  }
  if (actual) salida.push(actual);
  return salida;
}

function transcripcion(yt) {
  const ps = parrafos(yt.transcript || []);
  if (!ps.length) return '';
  const caps = (yt.chapters || []).filter(c => c.title);
  let html = '', ci = -1;
  for (const p of ps) {
    while (ci + 1 < caps.length && p.start >= caps[ci + 1].start_time - 2) {
      ci++; html += `<h3>${e(caps[ci].title)}</h3>`;
    }
    html += `<p><button type="button" class="t" data-t="${Math.floor(p.start)}">${reloj(p.start)}</button> ${e(p.text)}</p>`;
  }
  return html;
}

function capitulos(yt) {
  const caps = (yt.chapters || []).filter(c => c.title);
  if (caps.length < 2) return '';
  return `<ol class="caps">${caps.map(c =>
    `<li><button type="button" class="t" data-t="${Math.floor(c.start_time)}">${reloj(c.start_time)}</button> ${e(c.title)}</li>`).join('')}</ol>`;
}

/* ---------------------------------------------------------------------
   Episodios relacionados: los que comparten más palabras con este en el
   slug, el título y la descripción. Sirven de enlaces internos para que
   Google rastree e indexe los episodios, y para que la gente siga leyendo.
   --------------------------------------------------------------------- */
const VACIAS = new Set(('como para pero sobre desde hasta entre cuando donde porque mucho muchos todos todas este esta estos estas ' +
  'tiene tienen hacer hace sido puede pueden episodio podcast generacion mejor preparada juanfran cuenta cuentan nuestro nuestra ' +
  'trabajo trabajar despues antes otros otras cosas gente joven jovenes murcia').split(' '));
const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const palabras = ({ ep }) => new Set(sinTildes([ep.slug.replace(/-/g, ' '), ep.titulo, ep.descripcion].join(' '))
  .match(/[a-z0-9ñ]{4,}/g)?.filter(w => !VACIAS.has(w)) || []);

function relacionados(lista, i, cuantos = 3) {
  const mias = palabras(lista[i]);
  const vecinos = new Set([i - 1, i, i + 1]);
  return lista
    .map((x, j) => ({ x, j, n: [...palabras(x)].filter(w => mias.has(w)).length }))
    .filter(o => !vecinos.has(o.j))
    .sort((a, b) => b.n - a.n || b.j - a.j)
    .slice(0, cuantos).map(o => o.x);
}

function tarjetaMini({ ep, yt }) {
  return `<a href="/podcast/${ep.slug}/"><img src="https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180">` +
         `<span>${ep.numero ? 'Episodio ' + ep.numero : 'Especial'} · ${minutos(yt.duration)} min</span><strong>${e(ep.titulo)}</strong></a>`;
}

/* ---------------------------------------------------------------------
   Página de un episodio
   --------------------------------------------------------------------- */
function pagina(ep, yt, anterior, siguiente, parecidos = []) {
  const url = `${BASE}/podcast/${ep.slug}/`;
  const caps = (yt.chapters || []).filter(c => c.title);
  const video = {
    '@type':'VideoObject', '@id': url + '#video',
    name: yt.title, description: ep.descripcion,
    thumbnailUrl: [ miniatura(yt.id), `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg` ],
    uploadDate: iso(yt.upload_date) + 'T12:00:00+01:00',
    duration: durIso(yt.duration),
    embedUrl: `https://www.youtube.com/embed/${yt.id}`,
    url: `https://www.youtube.com/watch?v=${yt.id}`,
    inLanguage: 'es-ES', publisher: ORGANIZACION,
    ...(caps.length > 1 ? { hasPart: caps.map((c, i) => ({
      '@type':'Clip', name: c.title, startOffset: Math.floor(c.start_time),
      endOffset: Math.floor(caps[i+1]?.start_time ?? yt.duration),
      url: `https://www.youtube.com/watch?v=${yt.id}&t=${Math.floor(c.start_time)}s` })) } : {})
  };
  const grafo = [
    { '@type':'PodcastEpisode', '@id': url, url, name: ep.titulo, description: ep.descripcion,
      datePublished: iso(yt.upload_date), ...(ep.numero ? { episodeNumber: ep.numero } : {}),
      inLanguage:'es-ES', partOfSeries: SERIE, publisher: ORGANIZACION,
      timeRequired: durIso(yt.duration), associatedMedia: { '@id': url + '#video' },
      ...(ep.invitado ? { actor: { '@type':'Person', name: ep.invitado.nombre,
                                   ...(ep.invitado.rol ? { jobTitle: ep.invitado.rol } : {}),
                                   ...(ep.invitado.url ? { sameAs: ep.invitado.url } : {}) } } : {}),
      // "menciona": organizaciones de las que se habla (escuela, empresa del invitado…)
      ...(ep.menciona?.length ? { mentions: ep.menciona.map(m => ({ '@type':'Organization', name: m.nombre, url: m.url })) } : {}),
      image: miniatura(yt.id) },
    video,
    { '@type':'BreadcrumbList', itemListElement: [
      { '@type':'ListItem', position:1, name:'Inicio', item: BASE + '/' },
      { '@type':'ListItem', position:2, name:'Podcast', item: BASE + '/podcast/' },
      { '@type':'ListItem', position:3, name: ep.titulo, item: url } ] },
    ...(ep.faq?.length ? [{ '@type':'FAQPage', mainEntity: ep.faq.map(f => ({
      '@type':'Question', name: f.p, acceptedAnswer: { '@type':'Answer', text: f.r } })) }] : [])
  ];
  const tr = transcripcion(yt);
  const kicker = `Podcast${ep.numero ? ' · Episodio ' + ep.numero : ''}`;
  const linea = [fechaLarga(yt.upload_date), minutos(yt.duration) + ' min',
                 ep.invitado ? 'Con ' + ep.invitado.nombre + (ep.invitado.rol ? ', ' + ep.invitado.rol : '') : '']
                .filter(Boolean).join(' · ');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(ep.seo_titulo || ep.titulo)}</title>
<meta name="description" content="${e(ep.descripcion)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large, max-video-preview:-1">
<meta property="og:type" content="video.episode">
<meta property="og:site_name" content="Asociacion La Generacion Mejor Preparada">
<meta property="og:locale" content="es_ES">
<meta property="og:title" content="${e(ep.titulo)}">
<meta property="og:description" content="${e(ep.descripcion)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${miniatura(yt.id)}">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="720">
<meta property="og:video" content="https://www.youtube.com/embed/${yt.id}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(ep.titulo)}">
<meta name="twitter:description" content="${e(ep.descripcion)}">
<meta name="twitter:image" content="${miniatura(yt.id)}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<meta name="theme-color" content="#1E2A4A">
<script type="application/ld+json">${JSON.stringify({ '@context':'https://schema.org', '@graph': grafo }).replace(/</g, '\\u003c')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Nunito+Sans:ital,wght@0,400;0,600;0,700;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/legal.css">
<link rel="stylesheet" href="/podcast/episodio.css">
</head>
<body>

<header class="cab">
  <div class="cont">
    <a href="/"><img src="/assets/logo-dark.webp" alt="Asociación La Generación Mejor Preparada"></a>
    <a class="volver" href="/podcast/">← Podcast</a>
  </div>
</header>

<main>
  <article>
    <div class="art">
      <nav class="migas" aria-label="Estás en"><a href="/">Inicio</a> › <a href="/podcast/">Podcast</a> › <span>Episodio${ep.numero ? ' ' + ep.numero : ''}</span></nav>
      <p class="kicker">${e(kicker)}</p>
      <h1>${e(ep.titulo)}</h1>
      <p class="meta">${e(linea)}</p>
    </div>

    <div class="reproductor">
      <button type="button" class="video" id="video" data-id="${yt.id}" aria-label="Ver el episodio en vídeo">
        <img src="${miniatura(yt.id)}" alt="${e(yt.title)}" width="1280" height="720" fetchpriority="high">
        <span class="play" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="#ffffff"><path d="M8 5v14l11-7z"/></svg></span>
      </button>
      <p class="escuchar">¿Prefieres escucharlo? <a href="https://open.spotify.com/show/71loMrrju6KJBK8F6sTqEg" target="_blank" rel="noopener">Spotify</a> · <a href="https://www.youtube.com/watch?v=${yt.id}" target="_blank" rel="noopener">YouTube</a></p>
    </div>

    <div class="cuerpo">
      ${aHtml(ep.entradilla || '')}
      ${ep.claves?.length ? `<div class="claves"><p class="tit">Lo que te llevas de este episodio</p><ul>${ep.claves.map(c => `<li>${e(c)}</li>`).join('')}</ul></div>` : ''}
      ${aHtml(ep.cuerpo || '')}
      ${ep.frases?.length ? ep.frases.map(f => `<blockquote>«${e(f)}»</blockquote>`).join('') : ''}
      ${ep.faq?.length ? `<h2>Preguntas frecuentes</h2>${ep.faq.map(f => `<h3>${e(f.p)}</h3><p>${e(f.r)}</p>`).join('')}` : ''}
      ${capitulos(yt) ? `<h2>Capítulos del episodio</h2>${capitulos(yt)}` : ''}
    </div>

    ${tr ? `<details class="transcripcion">
      <summary>Transcripción completa del episodio</summary>
      <p class="aviso">Transcripción automática de YouTube. Puede tener alguna errata.</p>
      ${tr}
    </details>` : ''}

    <aside class="socio">
      <p class="kicker">Asociación LGMP</p>
      <h2>¿Estás dando el salto al mundo laboral?</h2>
      <p>En la asociación juntamos a jóvenes de la Región de Murcia que están en lo mismo que tú. Eventos, contactos y gente que ya ha pasado por ahí.</p>
      <a class="apuntarse" href="/hazte-socio/">Hazte socio</a>
    </aside>

    ${parecidos.length ? `<section class="parecidos" aria-label="Episodios relacionados">
      <h2>Te puede interesar</h2>
      <div class="rejilla">${parecidos.map(tarjetaMini).join('')}</div>
    </section>` : ''}

    <nav class="otros" aria-label="Más episodios">
      ${anterior ? `<a href="/podcast/${anterior.ep.slug}/"><span>← Episodio anterior</span>${e(anterior.ep.titulo)}</a>` : '<span></span>'}
      ${siguiente ? `<a class="sig" href="/podcast/${siguiente.ep.slug}/"><span>Siguiente episodio →</span>${e(siguiente.ep.titulo)}</a>` : '<span></span>'}
    </nav>
    <div class="cierre"><a class="volver" href="/podcast/">← Todos los episodios</a></div>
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
<script src="/podcast/episodio.js" defer></script>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "d88a51df730a44f1a2560b013dcca904"}'></script>
</body>
</html>
`;
}

/* ---------------------------------------------------------------------
   Tarjeta del listado de /podcast/
   --------------------------------------------------------------------- */
function tarjeta({ ep, yt }) {
  return `
        <a href="/podcast/${ep.slug}/" data-reveal="true" style="display:flex;flex-direction:column;border-radius:20px;overflow:hidden;background:#ffffff;border:1px solid rgba(30,42,74,.08);text-decoration:none;color:#1E2A4A;transition:transform .25s,box-shadow .25s" style-hover="transform:translateY(-6px);box-shadow:0 18px 40px rgba(30,42,74,.14)">
          <img src="https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg" alt="" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block">
          <div style="padding:18px 20px 22px">
            <p style="font-family:'Nunito',sans-serif;font-weight:800;font-size:12.5px;letter-spacing:.12em;text-transform:uppercase;color:#F0503C;margin:0 0 8px">${ep.numero ? 'Episodio ' + ep.numero : 'Especial'} · ${minutos(yt.duration)} min</p>
            <h3 style="font-family:'Nunito',sans-serif;font-weight:800;font-size:18px;line-height:1.3;margin:0">${e(ep.titulo)}</h3>
          </div>
        </a>`;
}

async function main() {
  const archivos = (await readdir(DATOS)).filter(f => /^[\w-]+\.json$/.test(f) && !f.endsWith('.yt.json'));
  const lista = [];
  for (const f of archivos) {
    const ep = JSON.parse(await readFile(join(DATOS, f), 'utf8'));
    const rutaYt = join(DATOS, f.replace(/\.json$/, '.yt.json'));
    if (!existsSync(rutaYt)) { console.warn('Sin datos de YouTube:', f); continue; }
    lista.push({ ep, yt: JSON.parse(await readFile(rutaYt, 'utf8')) });
  }
  // Del más antiguo al más nuevo para anterior/siguiente
  lista.sort((a, b) => a.yt.upload_date.localeCompare(b.yt.upload_date));

  for (let i = 0; i < lista.length; i++) {
    const { ep, yt } = lista[i];
    const dir = join(RAIZ, 'podcast', ep.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), pagina(ep, yt, lista[i-1], lista[i+1], relacionados(lista, i)));
    console.log('  + /podcast/' + ep.slug + '/');
  }

  // Listado en /podcast/, el más reciente primero
  const ruta = join(RAIZ, 'podcast', 'index.html');
  const html = await readFile(ruta, 'utf8');
  const ini = '<!--LGMP:EPISODIOS:INICIO-->', fin = '<!--LGMP:EPISODIOS:FIN-->';
  const a = html.indexOf(ini), b = html.indexOf(fin);
  if (a < 0 || b < 0) throw new Error('Faltan las marcas LGMP:EPISODIOS en podcast/index.html');
  const tarjetas = [...lista].reverse().map(tarjeta).join('') + '\n      ';
  await writeFile(ruta, html.slice(0, a + ini.length) + tarjetas + html.slice(b));
  // Portada: los tres últimos episodios
  const rutaPortada = join(RAIZ, 'index.html');
  const portada = await readFile(rutaPortada, 'utf8');
  const pi = '<!--LGMP:PODCAST:INICIO-->', pf = '<!--LGMP:PODCAST:FIN-->';
  const x = portada.indexOf(pi), y = portada.indexOf(pf);
  if (x < 0 || y < 0) throw new Error('Faltan las marcas LGMP:PODCAST en index.html');
  await writeFile(rutaPortada, portada.slice(0, x + pi.length)
    + [...lista].reverse().slice(0, 3).map(tarjeta).join('') + '\n      ' + portada.slice(y));

  console.log(`Episodios publicados: ${lista.length}`);
}

main().catch(err => { console.error('ERROR:', err.message); process.exit(1); });
