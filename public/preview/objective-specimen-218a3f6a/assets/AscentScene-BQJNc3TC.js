import{r as G}from"./react-_jry8Q0D.js";import{a as $,b as Y}from"./textures-uR64anzd.js";import{u as N,a as tt,t as V,m as et,d as ot,l as S,e as B}from"./Site-B8STAyh7.js";import{G as K,w as E,i as Z,h as C,I as Q,v as U,V as u,Q as R,H as nt,M as z,l as at,J as st,D as rt,K as ct,t as it,X as lt,Y as ft,Z as j,_ as mt,$ as T,q as J,a0 as dt}from"./three-SUzPNc0R.js";import"./index-Bfq7dJAv.js";import"./scroll-XbcjbNs_.js";const ut=`
attribute vec4 aData; // atlas index, alpha, side (-1 / 1), spin
uniform float uPart;
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
void main(){
  vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
  // part: push clouds away from the centre line
  vec2 dir = normalize(wp.xy + vec2(aData.z * 0.001, 0.0001));
  wp.xy += dir * uPart * (6.0 + abs(wp.z) * 0.12);
  wp.x += sin(uTime * 0.05 + aData.w * 10.0) * 0.6;
  vec4 mv = viewMatrix * wp;
  vec2 sc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  float c = cos(aData.w), s = sin(aData.w);
  vec2 q = mat2(c,-s,s,c) * position.xy;
  mv.xy += q * sc;
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  float a = aData.y;
  a *= smoothstep(0.8, 6.0, depth);       // fade as we pass through
  a *= 1.0 - smoothstep(38.0, 60.0, depth); // fade in from the distance
  vAlpha = a;
  float idx = aData.x;
  vUv = (uv + vec2(mod(idx, 2.0), floor(idx / 2.0))) * 0.5;
}`,pt=`
uniform sampler2D uMap;
uniform vec3 uTint;
varying vec2 vUv;
varying float vAlpha;
void main(){
  vec4 c = texture2D(uMap, vUv);
  float lum = mix(0.62, 1.06, smoothstep(0.15, 0.85, fract(vUv.y * 2.0)));
  gl_FragColor = vec4(c.rgb * uTint * lum, min(1.0, c.a * vAlpha * 1.25));
  #include <colorspace_fragment>
}`;function H(i,l,a,s){const v=new u().subVectors(l,i),e=v.length(),n=new u().addVectors(i,l).multiplyScalar(.5),c=new R().setFromUnitVectors(new u(0,1,0),v.normalize());return s.compose(n,c,new u(a,e,a)),s}function wt(){const i=new K,l=[],a=(t,o,r)=>l.push(H(new u(...t),new u(...o),r,new U)),s=-62,v=V===0?8:11,e=9,n=9;for(let t=0;t<v;t++){const o=s-t*6;a([-e,0,o],[-e,n,o],.45),a([e,0,o],[e,n,o],.45),a([-e,n,o],[e,n,o],.22),a([-e,n,o],[0,n+3.2,o],.22),a([0,n+3.2,o],[e,n,o],.22);const r=8;for(let m=0;m<r;m++){const P=-e+m/r*2*e,_=-e+(m+1)/r*2*e,q=X=>n+3.2*(1-Math.abs(X)/e),O=m%2===0;a([P,O?n:q(P),o],[_,O?q(_):n,o],.1),a([_,n,o],[_,q(_),o],.08)}a([-e,n-2,o],[-e+2,n,o],.14),a([e,n-2,o],[e-2,n,o],.14)}const c=s-(v-1)*6;for(const t of[-e,-e/2,0,e/2,e]){const o=n+3.2*(1-Math.abs(t)/e);a([t,o,s],[t,o,c],.14)}a([-e,3.2,s],[-e,3.2,c],.12),a([e,3.2,s],[e,3.2,c],.12);for(const[t,o]of[[-4.5,s-14],[4.5,s-20],[-4.5,s-30]]){for(const r of[-1,1])for(const m of[-.6,.6])a([t+r,0,o+m],[t+r,4.2,o+m],.12);a([t-1,4.2,o-.6],[t+1,4.2,o-.6],.1),a([t-1,4.2,o+.6],[t+1,4.2,o+.6],.1),a([t-1.8,2.6,o],[t+1.8,2.6,o],.06)}const x=new ft(1,1,1),d=new j({color:"#050609",roughness:.55,metalness:.7}),p=new Q(x,d,l.length);l.forEach((t,o)=>p.setMatrixAt(o,t)),i.add(p);const y=new mt(.75,.75,.22,28);y.rotateZ(Math.PI/2);for(const[t,o]of[[-4.5,s-14],[4.5,s-20],[-4.5,s-30]])for(const r of[-1.45,1.45]){const m=new z(y,d);m.position.set(t+r,2.6,o),i.add(m)}const f=c-4,g=new z(new E(2*e+2,n+4),new T({color:new C("#E9EAEC").multiplyScalar(1.6),fog:!1}));g.position.set(0,(n+4)/2,f),i.add(g);const A=[];for(let t=-4;t<=4;t++)A.push(H(new u(t*2.25,0,f+.1),new u(t*2.25,n+4,f+.1),.18,new U));for(let t=1;t<5;t++)A.push(H(new u(-e-1,t*2.6,f+.1),new u(e+1,t*2.6,f+.1),.14,new U));const b=new Q(x,new T({color:"#050609"}),A.length);A.forEach((t,o)=>b.setMatrixAt(o,t)),i.add(b);const F=new z(new E(2*e+2,5),new T({color:new C("#2B3CFF").multiplyScalar(1.4),fog:!1,transparent:!0,opacity:.85}));F.position.set(0,n+4+1.5,f-.05),i.add(F);const M=new z(new E(2*e+4,90),new j({color:"#22252E",roughness:.85,metalness:.2}));M.rotation.x=-Math.PI/2,M.position.set(0,0,s-30),i.add(M);const w=new z(new E(14,60),new T({map:Y(),color:"#AAB2FF",transparent:!0,opacity:.09,blending:J,depthWrite:!1,fog:!1}));w.rotation.x=-Math.PI/2,w.rotation.z=Math.PI,w.position.set(0,.02,f+30),i.add(w);const D=new j({color:"#14161C",roughness:.9,metalness:.1}),h=new T({color:new C("#E9EAEC")}),k=(v-1)*6+8;for(const t of[-1,1]){const o=new z(new E(k,n+1),D);o.position.set(t*(e+.3),(n+1)/2,s-k/2+4),o.rotation.y=-t*Math.PI/2,i.add(o);for(let r=0;r<v-1;r++){const m=s-3-r*6,P=new z(new E(4.2,1.6),h);P.position.set(t*(e+.25),n-1.4,m),P.rotation.y=-t*Math.PI/2,i.add(P)}}const L=Y(),I=[],W=V===0?6:10;for(let t=0;t<W;t++){const o=t%2?1:-1,r=new z(new E(3.6,16),new T({map:L,color:"#E9EAEC",transparent:!0,opacity:.2,blending:J,depthWrite:!1,side:dt,fog:!1})),m=s-3-Math.floor(t/2)*12-t%2*6;r.position.set(o*(e-4.2),n-1.4-6.2,m),r.rotation.set(0,0,o*.62),i.add(r),I.push(r)}return{g:i,shafts:I,zEnd:c}}function At({progress:i}){const{scene:l,camera:a,gl:s}=N(),v=G.useRef(0),e=G.useMemo(()=>{const c=new K,x=V===0?40:V===1?56:80,d=et(3),p=new E(1,1),y=new Z({vertexShader:ut,fragmentShader:pt,transparent:!0,depthWrite:!1,uniforms:{uMap:{value:$()},uPart:{value:0},uTime:{value:0},uTint:{value:new C("#ffffff")}}}),f=new Q(p,y,x),g=new Float32Array(x*4),A=new U;for(let h=0;h<x;h++){const k=(x-1-h)/x,L=-2-k*52-d()*2,I=(d()-.5)*(14+k*30),W=-2.6+d()*3.2+(d()<.25?2.2:0),t=6+d()*9+k*6;A.compose(new u(I,W,L),new R,new u(t,t*.62,t)),f.setMatrixAt(h,A),g[h*4]=Math.floor(d()*4),g[h*4+1]=.55+d()*.45,g[h*4+2]=I>=0?1:-1,g[h*4+3]=(d()-.5)*.4}f.geometry.setAttribute("aData",new nt(g,4)),f.frustumCulled=!1,f.renderOrder=5,c.add(f);const b=new z(new at(160,32,16),new Z({side:st,depthWrite:!1,fog:!1,uniforms:{uMix:{value:1}},vertexShader:"varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",fragmentShader:`uniform float uMix; varying vec3 vP;
          void main(){
            float h = vP.y;
            vec3 top = vec3(0.078,0.125,0.902);   // cobalt
            vec3 mid = vec3(0.667,0.698,1.0);     // label periwinkle
            vec3 hor = vec3(0.914,0.918,0.925);   // bone
            vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h));
            c = mix(c, top, smoothstep(0.18, 0.75, h));
            c = mix(c, hor, smoothstep(0.0, -0.2, h));
            float sun = pow(max(dot(vP, normalize(vec3(0.0, 0.05, -1.0))), 0.0), 60.0);
            c += vec3(1.0) * sun * 0.6;
            vec3 hall = vec3(0.078,0.086,0.11);
            gl_FragColor = vec4(mix(hall, c, uMix), 1.0);
            #include <colorspace_fragment>
          }`}));b.renderOrder=-1,c.add(b);const F=wt();c.add(F.g);const M=new rt("#E9EAEC",1.2);M.position.set(0,10,-150),M.target.position.set(0,0,-40);const w=new ct("#AAB2FF","#050609",.35),D=new it("#2B3CFF",80,40,1.5);return D.position.set(0,12,-80),c.add(M,M.target,w,D),{root:c,clouds:f,mat:y,gym:F,sky:b}},[]);G.useEffect(()=>{l.add(e.root);const c=new lt("#22252E",10,75);return l.fog=c,()=>{l.remove(e.root),l.fog=null}},[l,e]);const n=G.useMemo(()=>({c:new C,a:new C("#AAB2FF"),b:new C("#14161C"),f:new C("#AAB2FF")}),[]);return tt((c,x)=>{const d=Math.min(x,.05);v.current=ot(v.current,i.current.p,4.5,d);const p=v.current,y=c.clock.elapsedTime;e.mat.uniforms.uTime.value=y;const f=B(p,0,.78),g=S(4,-54,f),A=B(p,.42,.8);e.mat.uniforms.uPart.value=A,e.gym.g.visible=p>.55;const b=B(p,.05,.4),F=S(3.4,.2,b)+S(0,2.6,B(p,.55,.95));a.position.set(Math.sin(y*.2)*.15,F,g);const M=new u(0,S(2.6,.3,b)+S(0,4.6,B(p,.55,1)),g-10);a.lookAt(M),a.rotation.z=Math.sin(y*.3)*.01;const w=1-B(p,.45,.82);n.c.copy(n.b).lerp(n.f,w),s.setClearColor(n.c,1),e.sky.material.uniforms.uMix.value=w,e.sky.position.copy(a.position),l.fog&&(l.fog.color.copy(n.c),l.fog.near=S(2,10,1-w),l.fog.far=S(30,80,1-w)),e.gym.shafts.forEach((D,h)=>D.material.opacity=(.2+.07*Math.sin(y*.4+h))*(1-w))}),null}export{At as default};
