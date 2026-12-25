(()=>{const B=window.Blob;const lin=c=>(c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4,g=c=>Math.round(255*Math.min(1,Math.max(0,c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055)))
const LAB=h=>{const[r,G,b]=[1,3,5].map(i=>lin(parseInt(h.slice(i,i+2),16)));const l=Math.cbrt(.4122214708*r+.5363325363*G+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*G+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*G+.6299787005*b);return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]}
const HEX=([L,a,b])=>{const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return'#'+[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(c=>g(c).toString(16).padStart(2,'0')).join('')}
const F=.62,FLOOR=.46
const ramp=L=>L>=F?L:FLOOR+Math.max(0,L-.25)*(F-FLOOR)/(F-.25)
const tint=(h,n)=>{const[L,a,b]=LAB(h),k=Math.min(1.15,n/L);return HEX([n,a*k,b*k])}
const RE=/<path d="([^"]*)" fill="(#[0-9a-f]{6})"/g,POT=/^M(152 362|216 362|142 340|218 340)H/
const night=t=>{if(!/viewBox="10 -18 /.test(t))return t
 const to={};let last=null
 for(const m of t.matchAll(RE)){if(POT.test(m[1]))continue;const c=m[2],L=LAB(c)[0];to[c]??=ramp(L)
  if(last&&last!==c){const l=LAB(last)[0];if(L<F+.05&&l<F+.05&&Math.abs(L-l)>.02){const[lo,hi]=L<l?[c,last]:[last,c];to[hi]=Math.max(to[hi],Math.min(.68,to[lo]+.045))}}last=c}
 return t.replace(RE,(m,d,c)=>POT.test(d)||Math.abs(to[c]-LAB(c)[0])<.001?m:m.slice(0,-8)+tint(c,to[c])+'"')}
window.Blob=class extends B{constructor(p,o){super(o?.type==='image/svg+xml'?p.map(x=>typeof x==='string'?night(x):x):p,o)}}})()
