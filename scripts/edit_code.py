"""Edits that ignore how code is laid out: whitespace in the text to find matches any whitespace.
Nothing is written unless every edit in the run fits exactly once. Usage: PYTHONPATH=scripts, then: from edit_code import edit, save"""
import re
_out={}
def edit(p,pairs):
    s=_out.get(p) or open(p,encoding='utf8').read()
    for a,b in pairs:
        pat=r'\s*'.join(re.escape(t) for t in re.findall(r'\w+|[^\w\s]',a))
        n=len(re.findall(pat,s))
        if n!=1: raise SystemExit(f'{p}: found {n} times: {a[:100]!r}')
        s=re.sub(pat,lambda m:b,s)
    _out[p]=s
def save():
    for p,s in _out.items(): open(p,'w',encoding='utf8',newline='\n').write(s)
