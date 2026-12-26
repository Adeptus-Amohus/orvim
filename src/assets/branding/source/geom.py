"""Точная геометрия знака Orvim: правильный додекаэдр, один ракурс для всех картинок.
x вправо, y вверх, z к зрителю; радиус описанной сферы = 1. Углы граней считаются, а не рисуются."""
import itertools, math, numpy as np
G=(1+5**.5)/2
V=np.array([p for p in itertools.product((-1,1),repeat=3)]+[(0,a/G,b*G) for a in(-1,1) for b in(-1,1)]+[(a/G,b*G,0) for a in(-1,1) for b in(-1,1)]+[(a*G,0,b/G) for a in(-1,1) for b in(-1,1)],float)/3**.5
EDGE=2/G/3**.5; ADJ=abs(np.linalg.norm(V[:,None]-V[None],axis=2)-EDGE)<1e-6
def faces():
    """12 граней: номера вершин по кругу, снаружи против часовой стрелки"""
    F={}
    def go(p):
        if len(p)==5:
            if ADJ[p[-1],p[0]]:F.setdefault(frozenset(p),tuple(p))
            return
        for j in np.flatnonzero(ADJ[p[-1]]):
            if j not in p:go(p+[int(j)])
    for i in range(20):go([i])
    out=[]
    for f in F.values():
        c=V[list(f)].mean(0);n=np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[1]]);out.append(f if n@c>0 else f[::-1])
    assert len(out)==12
    return out
F=faces(); N=np.array([V[list(f)].mean(0) for f in F]); FACE_D=float(np.linalg.norm(N[0])); N=N/FACE_D; INR=float(np.linalg.norm((V[F[0][0]]+V[F[0][1]])/2-N[0]*FACE_D))
def rx(a):c,s=math.cos(math.radians(a)),math.sin(math.radians(a));return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=math.cos(math.radians(a)),math.sin(math.radians(a));return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=math.cos(math.radians(a)),math.sin(math.radians(a));return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def base():
    """передняя грань смотрит на зрителя, один её угол строго внизу"""
    z=N[0];v=V[F[0][0]]-N[0]*FACE_D;y=-v/np.linalg.norm(v);x=np.cross(y,z);return np.stack([x,y,z])
def pose(pitch,yaw,roll=0):return rz(roll)@rx(pitch)@ry(yaw)@base()
def project(X,R,s,cx,cy,k):
    Y=np.atleast_2d(X)@R.T;w=1-k*Y[:,2];return np.stack([cx+s*Y[:,0]/w,cy-s*Y[:,1]/w],1)
# ракурс и место на квадратном холсте (доли стороны): наклон вперёд, поворот, завал вправо; K - сила перспективы. Все шесть граней заметно раскрыты
POSE=(9,-6,-7.7); K=.05; KNOB,KNOB_AT=.071,.957; SIZE=.765   # SIZE: доля стороны холста, как у прежнего ceramic-native.png
def canvas(p=None):
    """масштаб и центр: рамка фигуры вместе с шариками занимает SIZE стороны и стоит посередине"""
    R=pose(*(p or POSE));P=project(V*KNOB_AT,R,1,0,0,K);r=KNOB/(1-K*(V*KNOB_AT@R.T)[:,2])
    lo=(P-r[:,None]).min(0);hi=(P+r[:,None]).max(0);s=SIZE/(hi-lo).max();c=(lo+hi)/2;return s,.5-c[0]*s,.5-c[1]*s
