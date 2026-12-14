"""Build a one-hour freeway detector trend from official one-minute observations."""
import collections
import datetime as dt
import gzip
import io
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

TZ = dt.timezone(dt.timedelta(hours=8))
BASE = 'https://tisvcloud.freeway.gov.tw/history/motc20/'
LIMIT = 16_000_000

def parse_time(s):
    stamp = dt.datetime.fromisoformat(s)
    if stamp.tzinfo is None:
        raise ValueError('no timezone')
    return int(stamp.timestamp())

def readings(content):
    root = ET.fromstring(content)
    for element in root.iter():
        element.tag = element.tag.split('}')[-1]
    result = {}
    for detector in root.findall('./VDLives/VDLive'):
        key = detector.findtext('VDID') or ''
        if detector.findtext('Status') != '0' or '-M-' not in key:
            continue
        stamp = detector.findtext('DataCollectTime')
        try:
            parse_time(stamp)
        except (ValueError, TypeError):
            continue
        weighted = volume = 0
        for lane in detector.findall('.//Lane'):
            try:
                speed = int(lane.findtext('Speed','-1'))
                counts = [int(x.text) for x in lane.findall('.//Volume')]
            except (ValueError,TypeError):
                continue
            if counts and min(counts) >= 0 and 0 < speed <= 180:
                volume += sum(counts)
                weighted += speed * sum(counts)
        if volume:
            result[key] = [round(weighted/volume),volume,stamp]
    return result

def slot(stamp,live=False):
    when = dt.datetime.fromtimestamp(stamp,TZ)
    url = BASE + when.strftime('VD/%Y%m%d/VDLive_%H%M.xml.gz')
    if live:
        url = BASE + 'VDLive.xml'
        with urllib.request.urlopen(url,timeout=25) as res:
            return decode(res.read(LIMIT+1),stamp)
    with urllib.request.urlopen(url,timeout=20) as res:
        data = res.read(2_000_001)
    if len(data)>2_000_000:
        raise ValueError('archive too large')
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as gz:
        content = gz.read(LIMIT+1)
    return decode(content,stamp)

def decode(content,stamp):
    if len(content)>LIMIT:
        raise ValueError('XML too large')
    rows = readings(content)
    if len(rows)<100:
        raise ValueError('insufficient data')
    ts = collections.Counter(parse_time(r[2]) for r in rows.values()).most_common(1)[0][0]
    if ts>stamp+120 or ts<stamp-480:
        raise ValueError('unexpected observation time')
    values = {k:v[:2] for k,v in rows.items() if parse_time(v[2])==ts}
    if len(values)<100:
        raise ValueError('insufficient concurrent readings')
    return {'ts':ts,'values':values}

def build(previous=None,now=None):
    now = now or int(dt.datetime.now(TZ).timestamp())
    end = (now-240)//60*60
    old = {v['ts']:v for v in (previous or {}).get('samples',[]) if v.get('values')}
    result = {}
    def load(stamp):
        if stamp-60 in old:
            return old[stamp-60]
        try:
            return slot(stamp)
        except Exception as error:
            print('unavailable',stamp,str(error),file=sys.stderr)
    # Use the newest archive and six ten-minute landmarks, omitting near-duplicates.
    times = [end]+[(end-180)//600*600-i*600 for i in range(6)]
    with ThreadPoolExecutor(3) as pool:
        for sample in pool.map(load,times):
            if sample:result[sample['ts']] = sample
    if not result or max(result)<now-480:
        try:
            sample=slot(now,live=True)
            result[sample['ts']]=sample
        except Exception as error:
            print('Latest VD unavailable',error,file=sys.stderr)
    if not result or max(result)<now-900 or (old and max(result)<max(old)):
        raise RuntimeError('no recent snapshot, retaining prior data')
    for ts,prior in old.items():
        if max(result)-3600<=ts<max(result) and not any(abs(ts-t)<300 for t in result):
            result[ts]=prior
    return {'samples':[result[t] for t in sorted(result)[-7:]]}

def refresh(path, scheduled=False):
    previous = json.loads(path.read_text('utf8')) if path.exists() else None
    if scheduled and previous and previous.get('samples'):
        age = dt.datetime.now(TZ).timestamp() - previous['samples'][-1]['ts']
        if 0 <= age < 540 and not previous.get('unavailable'):
            print('Recent verified observations already present, skipping fetch')
            return previous
    try:
        snapshot = build(previous)
    except RuntimeError:
        if not scheduled or not previous or not previous.get('samples'):
            raise
        print('::warning::Official source unavailable. Retaining the last verified observations.')
        snapshot = dict(previous, unavailable=True)
    if scheduled:
        import os
        status = 'Source unavailable. No new observations. Last retained' if snapshot.get('unavailable') else 'Latest observation'
        last = dt.datetime.fromtimestamp(snapshot['samples'][-1]['ts'],TZ)
        if os.getenv('GITHUB_STEP_SUMMARY'):
            with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as report:
                print(status, last.isoformat(),file=report)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(snapshot,separators=(',',':')),'utf8')
    tmp.replace(path)
    return snapshot

if __name__=='__main__':
    for row in refresh(Path(sys.argv[1]), "--scheduled" in sys.argv)['samples']:
        print(dt.datetime.fromtimestamp(row['ts'],TZ).isoformat(),len(row['values']))
