"""Imprime título, descripción, capítulos y transcripción de un episodio.
Uso: python scripts/podcast-leer.py <id> [parte]   (parte 1 o 2: mitad de la transcripción)"""
import json,sys,os
d=json.load(open(os.path.join(os.path.dirname(__file__),'podcast',sys.argv[1]+'.yt.json'),encoding='utf-8'))
parte=int(sys.argv[2]) if len(sys.argv)>2 else 0
tr=d.get('transcript') or []
if parte in (0,1):
    print('TITULO:',d['title'],'| FECHA',d['upload_date'],'| DURACION',d['duration'],'s')
    print('DESCRIPCION:',d['description'])
    print('CAPITULOS:',[(int(c['start_time']),c['title']) for c in (d.get('chapters') or [])])
if parte:
    m=len(tr)//2; tr=tr[:m] if parte==1 else tr[m:]
print('TRANSCRIPCION:' if tr else 'SIN TRANSCRIPCION',' '.join(x['text'].replace('\n',' ') for x in tr))
