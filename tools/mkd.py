import json,os,sys
src=sys.argv[1]; out=sys.argv[2]; B=[{} for _ in range(128)]
for f in os.listdir(src):
    if not f.endswith('.json') or f=='package.json': continue
    ch=f[:-5]
    if len(ch)!=1: continue
    B[ord(ch)%128][ch]=json.load(open(os.path.join(src,f)))
for i,b in enumerate(B): json.dump(b,open(f'{out}/{i}.json','w'),ensure_ascii=False,separators=(',',':'))
print(sum(map(len,B)))
