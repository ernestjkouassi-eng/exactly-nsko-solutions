import{r as A}from"./react-_jry8Q0D.js";import{b as te}from"./env-Cf8oxUUc.js";import{c as ne}from"./textures-uR64anzd.js";import{u as oe,t as p,i as se,a as ae,m as re,d as B}from"./Site-B8STAyh7.js";import{G as J,l as ie,k as S,h as ce,I as C,v as le,V as i,Q as K,_ as ue,m as me,n as G,i as pe,q as ve,o as he,D as de,t as fe,u as we}from"./three-SUzPNc0R.js";import"./index-Bfq7dJAv.js";import"./scroll-XbcjbNs_.js";const ge=`
attribute vec3 aOrigin;
attribute vec4 aSeed; // speed, glyph, size, phase
uniform float uTime;
uniform float uSpin;
uniform float uPx;
varying float vA;
varying float vGlyph;
varying float vTint;
void main(){
  float life = fract(uTime * aSeed.x + aSeed.w);
  float c = cos(uSpin), s = sin(uSpin);
  vec3 o = vec3(c*aOrigin.x + s*aOrigin.z, aOrigin.y, -s*aOrigin.x + c*aOrigin.z);
  vec3 outward = normalize(vec3(o.x, 0.0, o.z) + 0.0001);
  vec3 p = o + outward * life * (1.2 + aSeed.z * 1.5) + vec3(0.0, life * 0.9, 0.0);
  p.x += sin(life * 6.0 + aSeed.w * 20.0) * 0.12;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (0.6 + aSeed.z) * (1.0 - life * 0.5) / -mv.z;
  vA = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.55, 1.0, life));
  vGlyph = aSeed.y;
  vTint = fract(aSeed.w * 7.0);
}`,ye=`
uniform sampler2D uMap;
varying float vA;
varying float vGlyph;
varying float vTint;
void main(){
  vec2 uv = vec2((gl_PointCoord.x + vGlyph) * 0.5, 1.0 - gl_PointCoord.y);
  float a = texture2D(uMap, uv).a;
  vec3 col = vTint < 0.55 ? vec3(0.302,0.357,1.0) : (vTint < 0.85 ? vec3(0.667,0.698,1.0) : vec3(0.914,0.918,0.925));
  gl_FragColor = vec4(col * 1.4, a * vA * 0.85);
}`;function ze({progress:N,pointer:T}){const{scene:v,gl:P,camera:E,size:_}=oe(),F=A.useRef(0),l=A.useRef({x:0,y:0}),r=A.useMemo(()=>{const b=te(P,{cobalt:3}),h=new J,o=new J;h.add(o);const u=2.6,m=7.2,t=1.05,c=p===0?70:p===1?100:140,g=new ie(1,p===0?12:20,p===0?8:14),X=se?new S({color:"#4D5BFF",metalness:.2,roughness:.08,clearcoat:1,transparent:!0,opacity:.82,envMapIntensity:1.6}):new S({color:"#AAB2FF",metalness:0,roughness:.04,transmission:1,thickness:.35,ior:1.5,attenuationColor:new ce("#2B3CFF"),attenuationDistance:.6,clearcoat:1,envMapIntensity:1.5}),Y=new S({color:"#E9EAEC",metalness:1,roughness:.1,envMapIntensity:1.3}),Z=new S({color:"#1420E6",emissive:"#2B3CFF",emissiveIntensity:.9,roughness:.25,metalness:.4,clearcoat:1}),k=new C(g,X,c),O=new C(g,Y,c),z=new le,D=new K,I=[],d=re(9);for(let e=0;e<c;e++){const n=e/(c-1),s=n*Math.PI*2*u,f=(n-.5)*m,a=.105+.02*Math.sin(n*60),w=new i(Math.cos(s)*t,f,Math.sin(s)*t),x=new i(Math.cos(s+Math.PI)*t,f,Math.sin(s+Math.PI)*t);k.setMatrixAt(e,z.compose(w,D,new i(a,a,a))),O.setMatrixAt(e,z.compose(x,D,new i(a*.85,a*.85,a*.85))),I.push(w,x)}o.add(k,O);const V=Math.floor(c/4),$=new ue(.028,.028,1,8),q=new C($,Z,V);for(let e=0;e<V;e++){const n=(e*4+2)/(c-1),s=n*Math.PI*2*u,f=(n-.5)*m,a=new i(Math.cos(s)*t*.92,f,Math.sin(s)*t*.92),w=new i(Math.cos(s+Math.PI)*t*.92,f,Math.sin(s+Math.PI)*t*.92),x=a.clone().add(w).multiplyScalar(.5),H=w.clone().sub(a),ee=new K().setFromUnitVectors(new i(0,1,0),H.clone().normalize());q.setMatrixAt(e,z.compose(x,ee,new i(1,H.length(),1)))}o.add(q);const y=p===0?260:p===1?500:900,M=new me,R=new Float32Array(y*3),L=new Float32Array(y*4);for(let e=0;e<y;e++){const n=I[Math.floor(d()*I.length)];R.set([n.x,n.y,n.z],e*3),L.set([.05+d()*.12,d()<.5?0:1,d(),d()],e*4)}M.setAttribute("position",new G(new Float32Array(y*3),3)),M.setAttribute("aOrigin",new G(R,3)),M.setAttribute("aSeed",new G(L,4));const Q=new pe({vertexShader:ge,fragmentShader:ye,transparent:!0,depthWrite:!1,blending:ve,uniforms:{uTime:{value:0},uSpin:{value:0},uMap:{value:ne()},uPx:{value:90}}}),j=new he(M,Q);j.frustumCulled=!1,o.add(j);const U=new de("#E9EAEC",1.2);U.position.set(-4,6,6);const W=new fe("#2B3CFF",60,20,2);return W.position.set(2,0,-3),h.add(U,W,new we("#AAB2FF",.15)),{env:b,root:h,helix:o,pm:Q}},[P]);return A.useEffect(()=>(v.add(r.root),v.environment=r.env,()=>{v.remove(r.root),v.environment=null}),[v,r]),ae((b,h)=>{const o=Math.min(h,.05),u=b.clock.elapsedTime;F.current=B(F.current,N.current.p,5,o);const m=F.current;l.current.x=B(l.current.x,T.current.y*.25,3,o),l.current.y=B(l.current.y,T.current.x*.35,3,o);const t=u*.22+m*Math.PI*1.6;r.helix.rotation.set(l.current.x,t,-.32+l.current.y*.4),r.helix.position.y=Math.sin(u*.6)*.08,r.pm.uniforms.uTime.value=u,r.pm.uniforms.uPx.value=70*P.getPixelRatio();const g=(_.width/_.height<1?11.5:9.5)-m*1.6;E.position.set(0,(.5-m)*.8,g),E.lookAt(0,0,0)}),null}export{ze as default};
