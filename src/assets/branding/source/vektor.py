"""Рисованный знак для приложения (та же фигура и тот же ракурс, что у orvim-znak-2048.png) и значок уведомлений Android (та же фигура, свой ракурс). Числа считает geom.py, от руки ничего не рисуется.
python vektor.py  ->  ceramic-markup.js (замена функции ceramicMarkup в src/features/workspace/ceramic-brand.js) и ic_notification.xml"""
import math, os
import numpy as np, geom
H=os.path.dirname(os.path.abspath(__file__)); HOLE,WALL,LOW,GAP=.226,.88,.95,.42   # радиус отверстия, глубина тёмной части (у нижних граней ближе к краю, иначе от неё остаётся полоска), просвет между гранями в значке уведомлений
def aim(p,k):
    """ракурс, в котором считается всё дальше, и видимые в нём грани"""
    global R,K,Z,FACE
    R,K=geom.pose(*p),k; Z=(geom.N@R.T)[:,2]; C=geom.project(geom.N*geom.FACE_D,R,1,0,0,K)
    vis=[i for i in range(12) if Z[i]>.02]; front=max(vis,key=lambda i:Z[i]); rest=[i for i in vis if i!=front]; top=min(rest,key=lambda i:C[i][1])
    low=sorted(sorted(rest,key=lambda i:-C[i][1])[:2],key=lambda i:C[i][0]); side=sorted((i for i in rest if i!=top and i not in low),key=lambda i:C[i][0])
    FACE={'front':front,'top':top,'left':side[0],'right':side[1],'lowLeft':low[0],'lowRight':low[1]}
aim(geom.POSE,geom.K); ORDER=['lowLeft','lowRight','left','right','front','top']
def num(x,k): t=(f'%.{k}f'%x).rstrip('0').rstrip('.'); return '0' if t in('-0','') else t
def n1(x): return num(x,1)
def m2(x): return num(x,2)
def proj(X,f): return geom.project(X,R,*f,K)
def fit(size,cx,cy,use=None):
    """масштаб и центр: вершины фигуры (или только выбранные) занимают size и стоят по центру cx, cy"""
    P=geom.project(geom.V,R,1,0,0,K); P=P if use is None else P[use]; lo,hi=P.min(0),P.max(0); s=size/(hi-lo).max(); c=(lo+hi)/2; return s,cx-c[0]*s,cy-c[1]*s
def hull(P):
    P=sorted(map(tuple,P)); out=[]
    for seq in (P,P[::-1]):
        h=[]
        for p in seq:
            while len(h)>1 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(p[0]-h[-2][0])<=0: h.pop()
            h.append(p)
        out+=h[:-1]
    return np.array(out)
def rounded(P,r):
    """многоугольник со скруглёнными углами"""
    d='';n=len(P)
    for i in range(n):
        a,b,c=P[i-1],P[i],P[(i+1)%n]; u=(a-b)/np.linalg.norm(a-b); v=(c-b)/np.linalg.norm(c-b); q=min(r,.4*np.linalg.norm(a-b),.4*np.linalg.norm(c-b)); p,q=b+u*q,b+v*q
        d+=('M' if i==0 else 'L')+n1(p[0])+' '+n1(p[1])+'Q'+n1(b[0])+' '+n1(b[1])+' '+n1(q[0])+' '+n1(q[1])
    return d+'Z'
def poly(P): return 'M'+'L'.join(n1(x)+' '+n1(y) for x,y in P)+'Z'
def ell(i,depth,f):
    """отверстие грани i на глубине depth: центр, полуоси, наклон"""
    n=geom.N[i]; a=np.cross(n,[.3,.5,.8]); a/=np.linalg.norm(a); b=np.cross(n,a); t=np.linspace(0,2*math.pi,361)[:-1]
    P=proj(n*geom.FACE_D*depth+HOLE*(np.cos(t)[:,None]*a+np.sin(t)[:,None]*b),f); m=P.mean(0); x,y=(P-m).T
    A,B,G,D,E=np.linalg.lstsq(np.stack([x*x,x*y,y*y,x,y],1),np.ones(len(x)),rcond=None)[0]
    c=np.linalg.solve([[2*A,B],[B,2*G]],[-D,-E]); k=1+A*c[0]**2+B*c[0]*c[1]+G*c[1]**2; w,v=np.linalg.eigh(np.array([[A,B/2],[B/2,G]])/k)
    rx,ry=1/np.sqrt(w); g=math.degrees(math.atan2(v[1,0],v[0,0])); return m+c,rx,ry,(g+90)%180-90
def inset(P,d):
    """та же грань, все стороны сдвинуты внутрь на d"""
    a=sum(P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1] for i in range(len(P))); P=P if a>0 else P[::-1]; n=len(P); out=[]
    def ln(i): p,q=P[i],P[(i+1)%n]; u=(q-p)/np.linalg.norm(q-p); return p+np.array([-u[1],u[0]])*d,u
    for i in range(n):
        (p,u),(q,v)=ln(i-1),ln(i); out.append(p+u*np.linalg.solve(np.stack([u,-v],1),q-p)[0])
    return np.array(out)
def tag(e,fill=None):
    c,rx,ry,g=e; rot='' if abs(g)<.05 or abs(rx-ry)<.05 else f' transform="rotate({n1(g)} {n1(c[0])} {n1(c[1])})"'
    return f'<ellipse cx="{n1(c[0])}" cy="{n1(c[1])}" rx="{n1(rx)}" ry="{n1(ry)}"{rot}'+(f' fill="{fill}"' if fill else '')+'/>'
def arc(e,mid,half):
    """дуга блика по краю отверстия вокруг направления mid"""
    c,rx,ry,g=e; g=math.radians(g); M=np.array([[math.cos(g),-math.sin(g)],[math.sin(g),math.cos(g)]]); u=M.T@mid; t0=math.atan2(u[1]/ry,u[0]/rx)
    p=[c+M@np.array([rx*math.cos(t0+s*half),ry*math.sin(t0+s*half)]) for s in(-1,1)]
    return f'M{n1(p[0][0])} {n1(p[0][1])}A{n1(rx)} {n1(ry)} {n1(math.degrees(g))} 0 1 {n1(p[1][0])} {n1(p[1][1])}'
def build():
    f=fit(229,134,131); P=proj(geom.V,f); mid=np.array([134,131.]); env=rounded(hull(P),7)
    e2={}
    for nm,i in FACE.items():
        for a,b in zip(geom.F[i],geom.F[i][1:]+geom.F[i][:1]): e2.setdefault(frozenset((a,b)),[]).append(nm)
    def line(names):
        """рёбра между гранями одной ломаной"""
        E=[tuple(sorted(k)) for k,v in e2.items() if len(v)==2 and frozenset(v) in names]; adj={}
        for a,b in E: adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
        out=[]
        while any(adj.values()):
            s=next((k for k in sorted(adj,key=lambda k:P[k][0]) if len(adj[k])==1),next(k for k in adj if adj[k])); ch=[s]
            while adj[ch[-1]]:
                q=adj[ch[-1]].pop(0); adj[q].remove(ch[-1]); ch.append(q)
            out.append('M'+'L'.join(n1(P[k][0])+' '+n1(P[k][1]) for k in ch))
        return ''.join(out)
    fs=frozenset; t=line({fs(('top',x)) for x in('left','right','front')}); s=line({fs(('front',x)) for x in('left','right','lowLeft','lowRight')}); l=line({fs(('left','lowLeft')),fs(('right','lowRight')),fs(('lowLeft','lowRight'))})
    L=[f'<path d="{poly(inset(hull(P),2))}" fill="${{colors.bottom}}"/>']   # подложка под швы граней, до контура не доходит, чтобы не давать тёмной каймы
    for nm in ORDER: L.append(f'<path d="{poly(P[list(geom.F[FACE[nm]])])}" fill="${{fill("{nm}")}}"/>')
    L.append(f'<g fill="none" stroke="${{colors.glaze}}" stroke-linecap="round" stroke-linejoin="round">\n      <path d="{t}" stroke-width="2.4"/>\n      <path d="{s}" stroke-width="1.6" opacity=".7"/>\n      <path d="{l}" stroke-width="1.2" opacity=".4"/>\n    </g>')
    clips=[]
    for nm in('lowLeft','lowRight','left','right','top','front'):
        i=FACE[nm]; o=ell(i,1,f); d=o[0]-mid; d=d/np.linalg.norm(d); big=nm[:3]!='low'; deep=Z[i]>.15
        L.append(tag(o,'${fill("wall")}'))
        if deep:
            clips.append(f'<clipPath id="${{id}}-hole-{nm}">{tag(o)}</clipPath>')
            L.append(f'<g clip-path="url(#${{id}}-hole-{nm})">{tag(ell(i,WALL if big else LOW,f),"${fill("+chr(34)+"inside"+chr(34)+")}")}</g>')
        L.append(f'<path d="{arc(o,d,1.15)}" fill="none" stroke="${{colors.glaze}}" stroke-width="{1.6 if big else 1}" stroke-linecap="round"{"" if big else " opacity="+chr(34)+".5"+chr(34)}/>')
    return env,clips,L
env,clips,L=build(); nl='\n    '
js=f'''export function ceramicMarkup(colors, prefix = "ceramic") {{
  // Regular dodecahedron at the angle of the app icon. The points are calculated, not drawn: see src/assets/branding/README.md.
  // Namespace IDs because desktop and mobile SVGs share a document.
  const id = prefix.replace(/[^a-z0-9_-]/gi, "");
  const fill = (name) => `url(#${{id}}-${{name}})`;
  const gradient = (name, from, to, x1 = 0, y1 = 0, x2 = 1, y2 = 1) =>
    `<linearGradient id="${{id}}-${{name}}" x1="${{x1 * 100}}%" y1="${{y1 * 100}}%" x2="${{x2 * 100}}%" y2="${{y2 * 100}}%"><stop stop-color="${{from}}"/><stop offset="1" stop-color="${{to}}"/></linearGradient>`;
  const envelope =
    "{env}";
  return `<defs>
    <clipPath id="${{id}}-body"><path d="${{envelope}}"/></clipPath>
    {nl.join(clips)}
    ${{gradient("top", blend(colors.top, colors.glaze, 0.14), colors.top)}}
    ${{gradient("front", blend(colors.front, colors.glaze, 0.1), colors.front)}}
    ${{gradient("left", colors.left, blend(colors.left, colors.front, 0.16))}}
    ${{gradient("right", colors.right, blend(colors.right, colors.front, 0.12))}}
    ${{gradient("lowLeft", blend(colors.bottom, colors.front, 0.3), blend(colors.bottom, colors.front, 0.12))}}
    ${{gradient("lowRight", colors.bottom, blend(colors.bottom, colors.hole, 0.16))}}
    ${{gradient("wall", colors.rim, blend(colors.rim, colors.front, 0.35), 0, 0, 0, 1)}}
    ${{gradient("inside", colors.hole, blend(colors.hole, colors.rim, 0.12), 0, 0, 0, 1)}}
  </defs>
  <g clip-path="url(#${{id}}-body)">
    {nl.join(L)}
  </g>`;
}}
'''
open(os.path.join(H,'ceramic-markup.js'),'w',encoding='utf8',newline='\n').write(js)
# значок уведомлений: белый силуэт 24 на 24, грани разделены просветами, отверстия сквозные. Четыре грани без двух нижних и более крутой ракурс выбрал пользователь 26.12.2026: шесть граней в этом размере выглядят хуже
aim((17,-9,-7.7),.095)
BIG=('front','top','left','right'); f=fit(21.6,12,12,sorted({k for nm in BIG for k in geom.F[FACE[nm]]})); P=proj(geom.V,f); d=''
for nm in BIG:
    d+='M'+'L'.join(m2(x)+','+m2(y) for x,y in inset(P[list(geom.F[FACE[nm]])],GAP))+'Z'
    c,rx,ry,g=ell(FACE[nm],1,f); a=math.radians(g); u=np.array([math.cos(a),math.sin(a)])*rx; p,q=c-u,c+u; e=f'A{m2(rx)},{m2(ry)} {m2(g)} 1,0 '; d+=f'M{m2(p[0])},{m2(p[1])}{e}{m2(q[0])},{m2(q[1])}{e}{m2(p[0])},{m2(p[1])}Z'
open(os.path.join(H,'ic_notification.xml'),'w',encoding='utf8',newline='\n').write(f'<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n    <path android:fillColor="#FFFFFFFF" android:pathData="{d}" android:fillType="evenOdd" />\n</vector>\n')
print('готово: ceramic-markup.js, ic_notification.xml')
