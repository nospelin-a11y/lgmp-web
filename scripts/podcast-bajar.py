"""LGMP · Baja de YouTube los datos de los episodios del podcast.

Escribe scripts/podcast/<id>.yt.json (título, descripción, fecha, duración,
capítulos y transcripción). Lo editorial va aparte, en <id>.json.

Uso:
  pip install yt-dlp youtube-transcript-api
  python scripts/podcast-bajar.py              # episodios nuevos del canal
  python scripts/podcast-bajar.py --faltan     # reintenta los que no tienen transcripción
Luego:  node scripts/podcast.mjs  y  node scripts/generar.mjs

YouTube bloquea la IP un rato si se piden muchas transcripciones seguidas
("Too Many Requests"): si pasa, esperar unas horas y repetir con --faltan.
"""
import json, os, subprocess, sys, time
from youtube_transcript_api import YouTubeTranscriptApi

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'podcast')
CANAL = 'https://www.youtube.com/@LaGeneracionMejorPreparada/videos'
api = YouTubeTranscriptApi()

def transcripcion(vid):
    try:
        return [{'start': s.start, 'text': s.text} for s in api.fetch(vid, languages=['es'])]
    except Exception as e:
        print('   sin transcripción:', str(e).splitlines()[0][:120])
        return None

def nuevo(vid):
    out = subprocess.run([sys.executable, '-m', 'yt_dlp', '-J', '--skip-download',
                          '--add-header', 'Accept-Language:es-ES,es;q=0.9',
                          'https://www.youtube.com/watch?v=' + vid],
                         capture_output=True, text=True, encoding='utf-8').stdout
    meta = json.loads(out or '{}')
    d = {k: meta.get(k) for k in ['id', 'title', 'description', 'upload_date', 'duration',
                                  'thumbnail', 'view_count', 'chapters', 'tags']}
    d['transcript'] = transcripcion(vid)
    return d

def guardar(d):
    with open(os.path.join(DIR, d['id'] + '.yt.json'), 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False)
    print('OK', d['id'], d['title'], '(con transcripción)' if d['transcript'] else '(SIN transcripción)')

if '--faltan' in sys.argv:
    for f in sorted(os.listdir(DIR)):
        if not f.endswith('.yt.json'): continue
        ruta = os.path.join(DIR, f)
        d = json.load(open(ruta, encoding='utf-8'))
        if d.get('transcript'): continue
        d['transcript'] = transcripcion(d['id'])
        if d['transcript']: guardar(d)
        time.sleep(15)
else:
    ids = subprocess.run([sys.executable, '-m', 'yt_dlp', '--flat-playlist', '--print', '%(id)s', CANAL],
                         capture_output=True, text=True).stdout.split()
    for vid in ids:
        if not os.path.exists(os.path.join(DIR, vid + '.yt.json')):
            guardar(nuevo(vid))
            time.sleep(10)
