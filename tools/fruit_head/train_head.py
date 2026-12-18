import json, numpy as np, time
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, accuracy_score
meta=json.load(open('shards/meta.json')); C=meta['classes']; K=len(C)
rows=[r for s in meta['shards'] for r in s['rows']]
X=np.concatenate([np.fromfile(f'feats/s{s["shard"]:04d}.f32',dtype=np.float32).reshape(-1,1280) for s in meta['shards']])
assert len(X)==len(rows),(len(X),len(rows))
y=np.array([r['y'] for r in rows]); sp=np.array([r['split'] for r in rows]); fo=np.array([str(r['meta']) for r in rows])
tr=sp=='train'
mu=X[tr].mean(0); sd=X[tr].std(0)+1e-6; Z=(X-mu)/sd
# C selection: hold out whole varieties (folders) from train -> generalisation to unseen varieties
rng=np.random.default_rng(0); folders=np.unique(fo[tr]); held=set(rng.choice(folders,size=len(folders)//5,replace=False))
vi=np.array([f in held for f in fo])&tr; ti=tr&~vi
print('train',ti.sum(),'val(unseen varieties)',vi.sum(),flush=True)
best=None
for c in (0.003,0.03,0.3):
    t=time.time(); m=LogisticRegression(C=c,class_weight='balanced',max_iter=300).fit(Z[ti],y[ti])
    # val classes: only score varieties whose class is present in training part
    acc=accuracy_score(y[vi],m.predict(Z[vi])); print(f'C={c} val acc (unseen varieties) {acc:.3f}  {time.time()-t:.0f}s',flush=True)
    if best is None or acc>best[0]: best=(acc,c)
c=best[1]; print('chosen C',c,flush=True)
m=LogisticRegression(C=c,class_weight='balanced',max_iter=500).fit(Z[tr],y[tr])
np.savez('head_model.npz',coef=m.coef_,intercept=m.intercept_,mu=mu,sd=sd,C=c,classes=m.classes_)
def ev(name,mask):
    P=m.predict_proba(Z[mask]); pred=m.classes_[P.argmax(1)]; conf=P.max(1); yt=y[mask]
    print(f'\n== {name}  n={mask.sum()}  top-1 acc {accuracy_score(yt,pred):.3f}')
    present=sorted(set(yt)|set(pred)); print(classification_report(yt,pred,labels=present,target_names=[C[i] for i in present],digits=3,zero_division=0))
    for t in (0.5,0.6,0.7,0.8,0.9):
        shown=(conf>=t)&(pred!=C.index('other')); sup=yt!=C.index('other')
        # among images of SUPPORTED fruits: how often is the right fruit shown / wrong fruit shown / nothing shown
        right=(shown&(pred==yt)&sup).sum(); wrong=(shown&(pred!=yt)&sup).sum(); none=((~shown)&sup).sum()
        fp=(shown&~sup).sum(); print(f'  thr {t}: supported-fruit images -> right {right/sup.sum():.1%} | wrong fruit {wrong/sup.sum():.1%} | nothing {none/sup.sum():.1%} || non-supported images wrongly given a fruit {fp/(~sup).sum():.1%}')
    return P,pred,conf,yt
ev('Fruits-360 Test (plain)',sp=='test'); ev('Fruits-360 Test (random backgrounds+lighting)',sp=='testcomp')
P,pred,conf,yt=ev('REAL photos (user\'s 66 labelled images, my labels)',sp=='real')
names=[r['meta'] for r in np.array(rows,dtype=object)[sp=='real']]
print('\nreal-photo mistakes:')
for n,p,cf,t in zip(names,pred,conf,yt):
    if p!=t: print(f'  {n:28s} true={C[t]:12s} pred={C[p]:12s} conf={cf:.2f}')
