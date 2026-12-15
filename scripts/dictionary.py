"""Build a read-only English/Chinese dictionary from ECDICT (build time only)."""
import csv
import sqlite3
import sys
import re
from pathlib import Path
target=Path('resources/dictionary.sqlite')
with sqlite3.connect(target) as db:
    db.executescript('PRAGMA synchronous=OFF; DROP TABLE IF EXISTS dictionary; CREATE TABLE dictionary(word TEXT PRIMARY KEY, ipa TEXT, pos TEXT, meaning TEXT) WITHOUT ROWID;')
    def entries():
        with open(sys.argv[1], encoding='utf8') as src:
            for row in csv.DictReader(src):
                word=row['word'].lower()
                meaning=row['translation'].replace('\\n','\n').strip()
                if not meaning or not re.fullmatch(r"[a-z][a-z '\-]{0,40}",word):
                    continue
                if ' ' in word and not row['tag'] and not row['collins'] and not row['oxford']:
                    continue
                pos=re.findall(r'(?m)^(?:n|v|a|adj|adv|vt|vi|prep|art|pron|num|conj|int|pl|aux)\.',meaning)
                yield word,row['phonetic'],' '.join(dict.fromkeys(pos)),meaning[:800]
    db.executemany('INSERT OR IGNORE INTO dictionary VALUES (?,?,?,?)',entries())
    print(db.execute('SELECT count(*) FROM dictionary').fetchone()[0])
