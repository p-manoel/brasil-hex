import sys,os,shutil,numpy as np,geopandas as gpd,pyproj,shapely
from remotezip import RemoteZip
S=sys.argv[1]; O=S+'/check/lc/'
U='https://geoftp.ibge.gov.br/informacoes_ambientais/cobertura_e_uso_da_terra/monitoramento/grade_estatistica/serie_revisada_2022/vetores_compactados/Brasil/Cobertura_uso_terra_Brasil_serie_revisada.zip'
f=O+'br.dbf'
if not os.path.exists(f):
    with RemoteZip(U) as z:
        i=[i for i in z.infolist() if i.filename.lower().endswith('.dbf')][0]; print(i.filename,i.compress_size,i.file_size)
        with z.open(i) as a,open(f+'.p','wb') as b: shutil.copyfileobj(a,b,1<<22)
    os.rename(f+'.p',f)
h=open(f,'rb').read(8192); n=int.from_bytes(h[4:8],'little'); hl=int.from_bytes(h[8:10],'little'); rl=int.from_bytes(h[10:12],'little')
F=[];p=32;o=1
while h[p]!=13: nm=h[p:p+11].split(b'\0')[0].decode(); F.append((nm,o,h[p+16],chr(h[p+11]))); o+=h[p+16]; p+=32
print(n,rl,F)
mm=np.memmap(f,np.uint8,'r',offset=hl,shape=(n,rl))
def col(nm):
    _,o,l,_=[x for x in F if x[0].upper().startswith(nm)][0]; return np.frombuffer(np.ascontiguousarray(mm[:,o:o+l]).tobytes(),f'S{l}')
gid=[x[0] for x in F if x[0].upper().startswith(('INDICE','ID','NOME'))][0]; ids=col(gid.upper()); uso=np.char.strip(col('USO2020')); u0=np.char.strip(col('USO2000'))
s=np.char.decode(ids,'latin1'); a=np.char.partition(np.char.replace(np.char.strip(s),'1KME',''),'N'); E=a[:,0].astype(float)*1000+500;N=a[:,2].astype(float)*1000+500
c=np.where(uso==b'',b'0',uso).astype(float).astype(int); c0=np.where(u0==b'',b'0',u0).astype(float).astype(int)
A='+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m'; P='+proj=laea +lat_0=-13 +lon_0=-54 +ellps=GRS80 +units=m'
x,y=pyproj.Transformer.from_crs(A,P,always_xy=True).transform(E,N)
R=25e3/np.sqrt(3)
def key(x,y):
    q=(np.sqrt(3)/3*x-y/3)/R;r=(2/3*y)/R;t=-q-r;a,b,d=np.round(q),np.round(r),np.round(t);da,db,dd=abs(a-q),abs(b-r),abs(d-t)
    m1=(da>db)&(da>dd);m2=~m1&(db>dd);a=np.where(m1,-b-d,a);b=np.where(m2,-a-d,b);return ((a+1000)*4000+b+1000).astype(np.int64)
k=key(x,y); uk,inv=np.unique(k,return_inverse=True); cnt=np.zeros((len(uk),15),int); np.add.at(cnt,(inv,np.clip(c,0,14)),1)
cnt0=np.zeros((len(uk),15),int); np.add.at(cnt0,(inv,np.clip(c0,0,14)),1)
print('codes',np.bincount(c)); 
br=gpd.read_file(S+'/3_geo/dl/ne50/ne_50m_admin_0_countries.shp'); 
bio=gpd.read_file([os.path.join(d,q) for d,_,fs in os.walk(S+'/3_geo/dl') for q in fs if q.lower().endswith('.shp') and '250' in q and 'iom' in q.lower()][0]).to_crs(P); print(bio.Bioma.tolist())
aa=uk//4000-1000; bb=uk%4000-1000; cx=np.sqrt(3)*R*(aa+bb/2); cy=1.5*R*bb
land=cnt.sum(1)-cnt[:,12]-cnt[:,13]; L=land>=270; print('hexes >=50% land cells',L.sum())
bi=np.full(len(uk),-1); g=bio.geometry.simplify(500)
for i,gg in enumerate(g): shapely.prepare(gg); bi[shapely.contains_xy(gg,cx,cy)]=i
mi=np.where((bi<0)&L)[0]
if len(mi): D=np.array([shapely.distance(gg,shapely.points(cx[mi],cy[mi])) for gg in g]); bi[mi]=D.argmin(0)
sh=cnt/np.maximum(land,1)[:,None]
G={'urban':[1],'crops':[2],'pasture':[3],'mosaic':[4,11],'plantation':[5],'forest':[6],'wetland':[9],'open_natural':[10],'bare':[14]}
names=list(G); M=np.stack([sh[:,v].sum(1) for v in G.values()],1); top=np.where(sh[:,1]>=.3,0,1+M[:,1:].argmax(1))
B=bio.Bioma.tolist()
print('biome x leading cover (hexes)'); print(' '*16,*[f'{n[:9]:>9}' for n in names])
for i,b in enumerate(B): print(f'{b[:16]:16}',*[f'{((bi==i)&L&(top==j)).sum():9}' for j in range(len(names))],((bi==i)&L).sum())
print('urban >=30/20/10%:',[(sh[L,1]>=t).sum() for t in(.3,.2,.1)])
nat=[6,9,10]; loss=(cnt0[:,nat].sum(1)-cnt[:,nat].sum(1))/np.maximum(land,1); print('natural loss 2000-2020 >=25pts',(loss[L]>=.25).sum(),'>=10',(loss[L]>=.1).sum())
# relief
z=np.load(S+'/3_geo/etopo_br.npy').astype(float); ny,nx=z.shape; LO,LA=np.meshgrid(-76+(np.arange(nx)+.5)/60,8-(np.arange(ny)+.5)/60)
X,Y=pyproj.Transformer.from_crs(4674,P,always_xy=True).transform(LO.ravel(),LA.ravel()); K=key(X,Y); zz=z.ravel(); LK=uk[L]; ok=np.isin(K,LK); K=K[ok];zz=zz[ok];o=np.lexsort((zz,K));K=K[o];zz=zz[o]
st=np.r_[0,np.where(np.diff(K))[0]+1];en=np.r_[st[1:],len(K)]; q=lambda p:zz[(st+(en-st-1)*p).round().astype(int)]
rng=q(.95)-q(.05); mx=zz[en-1]; mt=(rng>=600)|(mx>=2000); hi=~mt&(rng>=180); print('relief flat/hills/mount/peaks',(~mt&~hi).sum(),hi.sum(),mt.sum(),(mx>=2000).sum())
# population
import pyogrio
d=pyogrio.read_dataframe(S+'/check/g5/BR5KM.shp',read_geometry=False); m=d.nome_5KM.str.extract(r'E(\d+)N(\d+)').astype(float); px,py=pyproj.Transformer.from_crs(A,P,always_xy=True).transform((m[0]*1000+2500).values,(m[1]*1000+2500).values); pk=key(px,py); w=np.isin(pk,LK); print('pop in land hexes',d.TOTAL[w].sum()/d.TOTAL.sum())
pp=np.zeros(len(LK)); np.add.at(pp,np.searchsorted(LK,pk[w]),d.TOTAL[w]); print('zero-pop hexes',(pp==0).sum(),'pop density pctl',np.percentile(pp/541.27,[5,25,50,75,95,99.9]).round(2),'max',(pp/541.27).max().round())
def at(lo,la): X,Y=pyproj.Transformer.from_crs(4674,P,always_xy=True).transform(lo,la); return int(key(np.array([X]),np.array([Y]))[0])
RK=dict(zip(K[st],zip(rng,mx,mt,hi)))
for n,lo,la in[('Sao Paulo',-46.63,-23.55),('Rio',-43.2,-22.91),('Brasilia',-47.88,-15.79),('Manaus',-60.02,-3.1),('Sorriso',-55.71,-12.54),('Lencois',-43.1,-2.55),('Pantanal',-57,-17.5),('Pampa Bage',-54.1,-31.33),('Itatiaia',-44.66,-22.38),('Petrolina',-40.5,-9.39),('Altamira',-52.2,-3.2)]:
    kk=at(lo,la); j=np.searchsorted(uk,kk)
    if j<len(uk) and uk[j]==kk: print(f'{n:11}',B[bi[j]] if bi[j]>=0 else None,names[top[j]],{names[t]:round(M[j,t],2) for t in np.argsort(-M[j])[:3]},'land' if L[j] else 'not land',[(round(float(v))) for v in RK.get(kk,(0,0,0,0))],'pop',int(pp[np.searchsorted(LK,kk)]) if L[j] else None)
