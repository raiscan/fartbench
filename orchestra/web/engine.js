// FartBench synthesis engine, lifted verbatim from Claude Opus 5.5's FartBench v1 entry (sample 1, 90.8/100).
// Lines 177-453 of runs/anthropic__claude-opus-5.5--s1/index.html; only this header and the export block below are new.
(function(){
'use strict';
/* ====================================================================
   0. Utilities
   ==================================================================== */
const TAU=Math.PI*2;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const sstep=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const F32=n=>new Float32Array(n);
function mulberry(a){a>>>=0;return function(){a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function hashSeed(s){let h=Math.imul((s>>>0)^0x9E3779B9,0x85EBCA6B);h^=h>>>13;h=Math.imul(h,0xC2B2AE35);h^=h>>>16;return h>>>0;}
const NOTE_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const midiHz=m=>440*Math.pow(2,(m-69)/12);
const midiName=m=>NOTE_NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1);
function hzName(f){if(!(f>0))return '—';const m=69+12*Math.log2(f/440);const r=Math.round(m);const c=Math.round((m-r)*100);return midiName(r)+(c>=0?' +':' −')+Math.abs(c)+'¢';}

class BQ{constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.x1=0;this.x2=0;this.y1=0;this.y2=0;}
 set(type,f,Q,sr){const w=TAU*Math.min(Math.max(f,5),sr*0.45)/sr,c=Math.cos(w),s=Math.sin(w),al=s/(2*Q);let b0,b1,b2;
  if(type==='lp'){b0=(1-c)/2;b1=1-c;b2=b0;}else if(type==='hp'){b0=(1+c)/2;b1=-(1+c);b2=b0;}else{b0=al;b1=0;b2=-al;}
  const a0=1+al;this.b0=b0/a0;this.b1=b1/a0;this.b2=b2/a0;this.a1=-2*c/a0;this.a2=(1-al)/a0;return this;}
 p(x){const y=this.b0*x+this.b1*this.x1+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;return y;}}
function VN(R,rate){return{R,rate,ph:1,a:0,b:R()*2-1};}
function vn(o,dt){o.ph+=o.rate*dt;if(o.ph>=1){o.ph-=Math.floor(o.ph);o.a=o.b;o.b=o.R()*2-1;}const s=o.ph*o.ph*(3-2*o.ph);return o.a+(o.b-o.a)*s;}

/* ====================================================================
   1. Parameters & presets
   ==================================================================== */
const SURFACES=['Open air (standing)','Oak church pew','Leather Chesterfield','Mesh office chair','Bathwater'];
const PARAMS=[
 {id:'pressure',label:'Pressure',min:0,max:1,default:0.6,unit:'',step:0.01,desc:'Driving gas pressure (0–5 kPa). Consult a physician above 0.9.'},
 {id:'tension',label:'Tension',min:0,max:1,default:0.5,unit:'',step:0.01,desc:'Sphincter tension. Higher is higher. That is the whole lesson.'},
 {id:'wetness',label:'Wetness',min:0,max:1,default:0.25,unit:'',step:0.01,desc:'Moisture: sputter, turbulence, bubbles. Proceed with caution beyond 0.7.'},
 {id:'flutter',label:'Flutter',min:0,max:1,default:0.3,unit:'',step:0.01,desc:'Aperture instability: irregular pitch and amplitude wobble.'},
 {id:'duration',label:'Duration',min:0.1,max:10,default:1.5,unit:'s',step:0.05,desc:'Length of the event. Social length may vary.'},
 {id:'pitch',label:'Pitch',min:20,max:2000,default:null,unit:'Hz',nullable:true,desc:'Pin the fundamental to a note. “auto” derives it from tension.'},
 {id:'seed',label:'Seed',min:0,max:999999,default:1,unit:'',step:1,integer:true,desc:'Same seed, same specimen. New seed, new take, same identity.'},
 {id:'cheeks',label:'Cheek resonance',min:0,max:1,default:0.5,unit:'',step:0.01,desc:'Gluteal cavity resonance. Bigger cheeks, lower and richer formant.'},
 {id:'surface',label:'Seating surface',min:0,max:4,default:0,unit:'',step:1,integer:true,options:SURFACES,desc:'Acoustic coupling to the furniture. The furniture remembers.'},
 {id:'breath',label:'Breathiness',min:0,max:1,default:0,unit:'',step:0.01,desc:'Unvoiced leak through a held-open valve. Pure air at 1.'},
 {id:'clench',label:'Clench',min:0,max:1,default:0,unit:'',step:0.01,desc:'Suppression effort. Above 0.4, containment fails at 78% of duration.'},
 {id:'burst',label:'Burst rate',min:0,max:20,default:0,unit:'Hz',step:0.1,desc:'Valve gating rate. 0 = continuous; 6–12 = motorboat or machine gun.'},
 {id:'duty',label:'Burst duty',min:0.1,max:1,default:0.5,unit:'',step:0.01,desc:'Fraction of each gate cycle the valve is allowed open.'},
 {id:'bend',label:'Inflection',min:-24,max:24,default:0,unit:'st',step:0.5,desc:'Pitch bend over the event, in semitones. Positive asks a question.'},
 {id:'bendAt',label:'Inflection onset',min:0,max:1,default:0.5,unit:'',step:0.01,desc:'Where in the event the inflection begins.'},
 {id:'decay',label:'Deflation',min:0,max:1,default:0.15,unit:'',step:0.01,desc:'Reservoir depletion over the event.'},
 {id:'stealth',label:'Stealth',min:0,max:1,default:0,unit:'',step:0.01,desc:'Laminar-flow mode. Inaudible. Not undetectable.'},
 {id:'room',label:'Room',min:0,max:1,default:0.2,unit:'',step:0.01,desc:'Reverberant enclosure. 1 = cathedral, regrettably.'},
 {id:'potency',label:'Potency (CH₄)',min:0,max:1,default:0.5,unit:'',step:0.01,desc:'Methane fraction. Lighter gas, faster sound: formants rise, like helium.'}
];
const PMAP={};PARAMS.forEach(p=>PMAP[p.id]=p);
const AUTO_IDS=['pressure','tension','wetness','flutter','pitch','breath','stealth','clench'];

const PRESETS=[
 {id:'squeaker',name:'The Church Pew Squeak',category:'squeaker',params:{pressure:.5,tension:.93,wetness:.04,flutter:.3,duration:.45,cheeks:.3,surface:1,decay:.3,room:.45},blurb:'Narrow-aperture whistle near 600 Hz, amplified by 130 years of oak and congregational silence.'},
 {id:'balloon',name:'Balloon Neck Soprano',category:'squeaker',params:{pressure:.62,tension:1,wetness:0,flutter:.45,duration:.7,cheeks:.2,bend:-3,bendAt:.3,decay:.2},blurb:'Maximum tension. Reaches pitches previously reserved for kettles.'},
 {id:'reveille',name:'Reveille',category:'trumpet',params:{pressure:.85,tension:.56,wetness:.05,flutter:.12,duration:1.3,cheeks:.65,decay:.1,room:.3},blurb:'Brassy, confident, harmonically rich. Wakes the barracks; dismays the sergeant.'},
 {id:'chesterfield',name:'Chesterfield Concerto',category:'trumpet',params:{pressure:.8,tension:.62,wetness:.1,flutter:.2,duration:1.6,surface:2,cheeks:.5,room:.25},blurb:'Mid-range blast with a leather-buttoned comb filter. The sofa joins in, uninvited.'},
 {id:'basso',name:'Basso Profundo',category:'tuba',params:{pressure:.78,tension:.1,wetness:.15,flutter:.22,duration:2.2,cheeks:.95,decay:.25,room:.3},blurb:'Fundamental near 55 Hz. Felt in the sternum before it is heard.'},
 {id:'alibi',name:'Office Chair Alibi',category:'tuba',params:{pressure:.72,tension:.18,wetness:.2,flutter:.35,duration:1.6,surface:3,cheeks:.75},blurb:'Low rumble through ergonomic mesh. “It was the chair.” It was not the chair.'},
 {id:'gamble',name:'The Gamble',category:'wet',params:{pressure:.72,tension:.32,wetness:1,flutter:.75,duration:1.4,cheeks:.5,decay:.3},blurb:'Maximum moisture, maximum stakes. Sputter, bubble, regret.'},
 {id:'second',name:'The Second Opinion',category:'wet',params:{pressure:.7,tension:.4,wetness:.85,flutter:.9,burst:4,duty:.7,duration:1.8,cheeks:.55},blurb:'Irregular wet bursts. The specialist has follow-up questions.'},
 {id:'morse',name:'Morse Code, Urgent',category:'machinegun',params:{pressure:.75,tension:.45,wetness:.15,flutter:.3,duration:1.5,burst:9,duty:.38,room:.05,cheeks:.5},blurb:'Nine discrete bursts per second. Decodes, roughly, to “…—…”.'},
 {id:'outboard',name:'Outboard Motor, Idling',category:'motorboat',params:{pressure:.68,tension:.04,wetness:.2,flutter:.25,duration:2.6,burst:7.5,duty:.72,cheeks:.85,room:.1},blurb:'43 Hz flap under 7.5 Hz amplitude modulation. Life jackets are under your seat.'},
 {id:'puncture',name:'Slow Puncture',category:'deflate',params:{pressure:.68,tension:.52,wetness:.1,flutter:.55,duration:4,bend:-14,bendAt:0,decay:.65,breath:.12,cheeks:.4},blurb:'Four seconds of steadily descending pitch, pressure and dignity.'},
 {id:'jacuzzi',name:'Jacuzzi Diplomacy',category:'bathtub',params:{pressure:.62,tension:.3,wetness:.65,flutter:.45,duration:2.2,surface:4,cheeks:.6,room:.35},blurb:'Underwater release: Minnaert bubble resonances, muffled by 30 cm of plausible deniability.'},
 {id:'interview',name:'The Job Interview',category:'stifled',params:{pressure:.5,tension:.82,wetness:.2,flutter:.6,duration:2.4,clench:.88,cheeks:.4},blurb:'Maximum clench, intermittent leakage. Containment fails at 78% of duration, as it always does.'},
 {id:'sbd',name:'Silent But Deadly',category:'sbd',params:{pressure:.45,tension:.15,wetness:.3,flutter:.2,duration:3,stealth:1,breath:.6,potency:1,cheeks:.5},blurb:'Laminar flow, no acoustic output, full olfactory payload. Watch the plume, not the meter.'},
 {id:'wasthatyou',name:'…Was That You?',category:'question',params:{pressure:.6,tension:.42,wetness:.05,flutter:.12,duration:1.3,bend:10,bendAt:.55,decay:0,cheeks:.55},blurb:'Ends on a rising inflection. It is asking. It already knows.'},
 {id:'valve',name:'Bicycle Valve',category:'pfft',params:{pressure:.55,tension:.3,wetness:.05,flutter:.15,duration:.35,breath:.95,decay:.85,cheeks:.3},blurb:'Unvoiced, breathy, brief. Mostly air. Mostly innocent.'}
];
const NOTE_IDS=['c','cs','d','ds','e','f','fs','g','gs','a','as','b'];
const NOTE_QUIPS={60:'Middle C(heek)',62:'D, for Deniable',65:'F, for Flatus',67:'G, as in “Gosh”',69:'Concert A (the oboe is furious)',71:'B, for Blameless',72:'Top C(heek)'};
for(let m=60;m<=72;m++){
 const hz=midiHz(m);const oct=Math.floor(m/12)-1;
 PRESETS.push({id:'note-'+NOTE_IDS[m%12]+oct,name:midiName(m)+' · '+(NOTE_QUIPS[m]||(hz.toFixed(1)+' Hz')),category:'note',
  params:{pitch:+hz.toFixed(3),tension:+clamp(Math.log2(hz/38)/4.4,0,1).toFixed(3),pressure:.72,wetness:.1,flutter:.12,duration:1,cheeks:.6,decay:.05,room:.25},
  blurb:'Tuned to '+hz.toFixed(2)+' Hz, equal temperament. Suitable for recitals, weddings and grievous misjudgement.'});
}
const PRESET_MAP={};PRESETS.forEach(p=>PRESET_MAP[p.id]=p);

/* ====================================================================
   2. Spec resolution
   ==================================================================== */
function autoVal(pts,t){if(t<=pts[0][0])return pts[0][1];const n=pts.length;if(t>=pts[n-1][0])return pts[n-1][1];
 for(let k=1;k<n;k++){if(t<=pts[k][0]){const a=pts[k-1],b=pts[k];const d=b[0]-a[0];return d>0?a[1]+(b[1]-a[1])*(t-a[0])/d:b[1];}}return pts[n-1][1];}
function resolveSpec(spec){
 spec=(spec&&typeof spec==='object')?spec:{};
 const pr=spec.preset!=null?PRESET_MAP[spec.preset]:null;
 const v={};PARAMS.forEach(p=>v[p.id]=p.default);
 if(pr)for(const k in pr.params)v[k]=pr.params[k];
 PARAMS.forEach(p=>{if(spec[p.id]!==undefined)v[p.id]=spec[p.id];});
 PARAMS.forEach(p=>{
  if(p.id==='pitch'){const x=v.pitch;v.pitch=(x===null||x===undefined||x===''||!isFinite(+x)||+x<=0)?null:clamp(+x,p.min,p.max);return;}
  if(p.id==='seed'){let s=Math.floor(+v.seed);if(!isFinite(s))s=1;v.seed=s>>>0;return;}
  let x=+v[p.id];if(!isFinite(x))x=p.default;x=clamp(x,p.min,p.max);if(p.integer)x=Math.round(x);v[p.id]=x;
 });
 const auto={};const src=Object.assign({},(pr&&pr.automation)||{},(spec.automation&&typeof spec.automation==='object')?spec.automation:{});
 for(const id in src){const p=PMAP[id];if(!p||AUTO_IDS.indexOf(id)<0||!Array.isArray(src[id]))continue;
  const pts=src[id].filter(q=>Array.isArray(q)&&isFinite(+q[0])&&isFinite(+q[1])&&(id!=='pitch'||+q[1]>0))
   .map(q=>[+q[0],id==='pitch'?clamp(+q[1],20,4000):clamp(+q[1],p.min,p.max)]).sort((a,b)=>a[0]-b[0]);
  if(pts.length)auto[id]=pts;}
 return {v,auto,preset:pr,pmul:1,tail:null};
}

/* ====================================================================
   3. The voice: lumped aeroacoustic model of a pressure-driven slit valve
   ==================================================================== */
function synthVoice(S,sr){
 const v=S.v,au=S.auto;
 const dur=v.duration,nMain=Math.max(1,Math.round(dur*sr));
 const tail=S.tail!=null?S.tail:Math.min(0.25,0.1*dur+0.005);
 const N=nMain+Math.max(1,Math.round(tail*sr));
 const out=F32(N);
 const B=256,nb=Math.ceil(N/B);
 const T={B,sr,n:nb,ap:F32(nb),apPk:F32(nb),P:F32(nb),flow:F32(nb),f0:F32(nb),level:F32(nb),voice:F32(nb),bub:F32(nb),fail:F32(nb)};
 const R=mulberry(hashSeed(v.seed));
 const pmul=S.pmul==null?1:S.pmul;
 const pitchSet=v.pitch!=null||!!au.pitch;
 const att=clamp(dur*0.12,0.004,0.03),rel=clamp(dur*0.18,0.012,0.08);
 const ks=1-Math.exp(-1/(0.006*sr)),kc=1-Math.exp(-1/(0.007*sr)),kp=1-Math.exp(-1/(0.002*sr));
 const pot=v.potency,cg=1+0.3*pot,rho=1.2*(1-0.4*pot);
 const ch=v.cheeks,surf=Math.round(v.surface),bend=v.bend,bAt=v.bendAt,decay=v.decay,burst=v.burst,duty=v.duty;
 const water=surf===4;
 // filters
 const hp=new BQ().set('hp',22,0.707,sr);
 const f1=new BQ().set('bp',(110+280*(1-ch))*cg,2+5*ch,sr);
 const f2=new BQ().set('bp',(650+500*(1-ch))*cg,3,sr);
 const tb1=new BQ().set('bp',700*cg,0.8,sr),tb2=new BQ().set('bp',2300*cg,0.7,sr);
 const pw1=new BQ().set('bp',190,10,sr),pw2=new BQ().set('bp',1150,14,sr);
 const mlp=new BQ().set('lp',1900,0.707,sr);
 const wl1=new BQ().set('lp',380,0.707,sr),wl2=new BQ().set('lp',380,0.707,sr),blp=new BQ().set('lp',1500,0.707,sr);
 const cbN=Math.max(2,Math.round(sr*0.0019)),cbuf=F32(cbN);let ci=0;
 // control state
 let Pt,Tt,Wt,Ft,Bt,St,Ct,Lt;
 const setT=t=>{
  Pt=au.pressure?autoVal(au.pressure,t):v.pressure;Tt=au.tension?autoVal(au.tension,t):v.tension;
  Wt=au.wetness?autoVal(au.wetness,t):v.wetness;Ft=au.flutter?autoVal(au.flutter,t):v.flutter;
  Bt=au.breath?autoVal(au.breath,t):v.breath;St=au.stealth?autoVal(au.stealth,t):v.stealth;Ct=au.clench?autoVal(au.clench,t):v.clench;
  Lt=pitchSet?Math.log2(au.pitch?autoVal(au.pitch,t):v.pitch):0;};
 setT(0);
 let Pc=Pt,Tc=Tt,Wc=Wt,Fc=Ft,Bc=Bt,Sc=St,Cc=Ct,Lc=Lt;
 const lfoA=VN(R,6),lfoP=VN(R,4),lfoW=VN(R,1.3);
 let ph=0,cycJ=0,cycA=1,pb=0,bAmp=1,bRate=1;
 let clOpen=true,clT=0,clG=1,spOn=false,spT=0.04,spG=1;
 const bubs=[];let prevFn=0;
 // Orchestra extension (S.squeak 0..1, off by default so the bench voice is unchanged): the stiff-valve
 // regime of a tight sphincter. Effective tension is what the pitch demands (inverse of the auto pitch law).
 const SQ=S.squeak||0;
 // Orchestra extension (S.clarity 0..1, off by default): once a note settles (after ~60–160 ms, and not in its
 // last ~90 ms) the valve holds a firmer seal, so breath leak, wet turbulence and sputter fall; attacks, releases
 // and short notes keep all their air.
 const CL=S.clarity||0;let sqStick=0,sqClick=0,sqHop=0,sqHopT=0.05+0.3*R(),sqHopK=1;const sqHp=new BQ().set('hp',2500,0.707,sr),sqRes=new BQ().set('bp',3000,6,sr);
 let accF=0,accL=0,apPk=0,nbub=0,accV=0;
 const dt=1/sr;
 const bcurve=u=>bAt>=0.999?0:sstep((u-bAt)/(1-bAt));
 for(let i=0;i<N;i++){
  const t=i*dt;
  if((i&31)===0&&i<nMain)setT(t);
  Pc+=(Pt-Pc)*ks;Tc+=(Tt-Tc)*ks;Wc+=(Wt-Wc)*ks;Fc+=(Ft-Fc)*ks;Bc+=(Bt-Bc)*ks;Sc+=(St-Sc)*ks;Cc+=(Ct-Cc)*ks;Lc+=(Lt-Lc)*ks;
  const u=t/dur,uc=u>1?1:u;
  const settle=CL>0&&i<nMain?CL*sstep((t-0.06)/0.1)*sstep((dur-t-0.03)/0.06):0;
  const Bx=Bc*(1-0.7*settle),Wx=Wc*(1-0.6*settle);
  const env=i<nMain?sstep(t/att)*sstep((dur-t)/rel):0;
  let failB=1,failQ=0;
  if(Cc>0.4){failQ=sstep((uc-0.78)/0.05);failB=1+0.55*failQ;}
  const Pk=Pc*env*(1-0.85*decay*Math.pow(uc,0.8))*failB*pmul;
  // clench: telegraph process of valve closure
  let gC=1;
  if(Cc>0.01){clT-=dt;if(clT<=0){clOpen=!clOpen;clT=-Math.log(1-R()+1e-9)*(clOpen?(0.025+0.09*(1-Cc)):(0.03+0.28*Cc));}
   const tg=failQ>0.5?1:(clOpen?1:0.04);clG+=(tg-clG)*kc;const ce=Cc*1.2>1?1:Cc*1.2;gC=1-ce*(1-clG);}
  // wet sputter: brief collapses of the vibrating seal
  if(Wc>0.2){spT-=dt;if(spT<=0){spOn=!spOn;spT=-Math.log(1-R()+1e-9)*(spOn?(0.005+0.02*Wc):(0.02+0.12*(1-Wc)));}
   const tg=spOn?1-0.85*Wx*(pitchSet?0.4:1)*(1-0.6*(SQ>0&&pitchSet?sstep((Math.log2(Math.max(20,Math.pow(2,Lc))/38)/4.4-0.78)/0.25)*SQ:0)):1;spG+=(tg-spG)*kp;}else spG+=(1-spG)*kp;   // a tight seal sputters less
  // burst gating
  let gB=1;
  if(burst>0.05){pb+=burst*bRate*dt;if(pb>=1){pb-=Math.floor(pb);bAmp=0.65+0.7*R();bRate=1+(R()-0.5)*0.3*(0.3+Fc);}
   const xg=pb/duty;if(xg<1){const s=Math.sin(Math.PI*xg);gB=s*s*(3-2*s)*bAmp;}else gB=0;}
  // fundamental
  lfoA.rate=4+12*Fc;lfoP.rate=3+7*Fc;
  const nA=vn(lfoA,dt),nP=vn(lfoP,dt),nW=vn(lfoW,dt);
  let f0;
  if(pitchSet)f0=Math.pow(2,Lc+Fc*(14*nP+5*Math.sin(TAU*5.3*t))/1200);
  else f0=38*Math.pow(2,Tc*4.4+Fc*(2.2*nP+1.6*nW)/12)*(1+0.12*(Pc-0.5))*(1+0.35*Cc*(1-clG));
  if(bend!==0)f0*=Math.pow(2,bend*bcurve(uc)/12);
  // squeak regime
  let sq=0;
  if(SQ>0){const Te=pitchSet?Math.log2(Math.max(20,f0)/38)/4.4:Tc;sq=SQ*sstep((Math.max(Te,Tc*(pitchSet?0.9:1))-0.78)/0.25);
   if(sq>0.01){
    // onset: the stretched seal chirps up to pitch as pressure builds (membrane tension rises with strain)
    f0*=Math.pow(2,-3.5*sq*Math.exp(-t/0.035)/12);
    // register hops: a stiff valve near threshold briefly locks to the octave above or below (Herzel 1994)
    sqHopT-=dt;if(sqHopT<=0){if(sqHop>0){sqHop=0;sqHopT=-Math.log(1-R()+1e-9)/(0.6+2.2*sq*(0.5+Fc));}
     else{sqHop=1;sqHopK=R()<0.7?2:0.5;sqHopT=0.006+0.014*R();}}
    if(sqHop&&t>0.05)f0*=sqHopK;}}
  f0*=1+cycJ;if(f0<12)f0=12;else if(f0>0.42*sr)f0=0.42*sr;
  ph+=f0*dt;if(ph>=1){ph-=Math.floor(ph);cycJ=(R()-0.5)*Fc*(pitchSet?0.006:0.06);cycA=1+(R()-0.5)*Fc*0.6;}
  // aperture: Rosenberg-shaped slit opening per cycle
  const OQ=clamp(0.82-0.42*Tc+0.08*(1-Pc)-0.3*sq,0.22,0.92),tp=(0.62+0.25*sq)*OQ;   // stiff valve: short open phase, closing snaps shut
  const pulse=ph<tp?0.5-0.5*Math.cos(Math.PI*ph/tp):ph<OQ?Math.cos(0.5*Math.PI*(ph-tp)/(OQ-tp)):0;
  let am=1+0.85*Fc*nA;if(am<0.05)am=0.05;
  let stick=1;
  if(sq>0.01){const tStick=(0.004+0.01*sq)*(1.4-0.6*Math.min(1,Pc));
   if(t<tStick)stick=0;else if(sqStick===0){sqStick=1;sqClick=1;}}
  const voicing=(1-Bx)*(1-Sc)*stick,G=gB*gC;
  const wv=pulse*cycA*am*G*spG*voicing;
  const wl=(0.04+0.35*Bx+0.6*Sc)*G;
  const Pe=Pk>1.4?1.4:Pk;
  const Tg=Tc+(1-Tc)*sq*0.9;
  const wmax=(1.2+6.5*Pe)*(1-0.45*Tg)*(1-0.35*sq);  // mm, gap width (a squeak is a narrow slit)
  const gap=(wv+wl)*wmax;                         // mm
  const L=(6+10*Pe)*(1-0.3*Tg);                   // mm, slit length
  const vel=Math.sqrt(2*Pk*5000/rho);             // m/s (Bernoulli)
  const Q=0.62*gap*L*1e-6*vel*1000;               // L/s
  const fn=Q*0.2;
  const dfn=(fn-prevFn)*sr/(TAU*f0);prevFn=fn;
  // monopole radiation + cheek resonators
  let vs=(fn+0.32*dfn)*(1+0.5*Tc);
  const chE=ch*(1-0.75*sq);   // the cheek cavities resonate far below a squeak's f0: they stop helping
  vs=vs+chE*(1.4*f1.p(vs)+0.5*f2.p(vs));
  if(sq>0.01){vs+=sq*1.6*sqRes.p(vs);   // jet edge tone at the narrow slit (~3 kHz), the "ee" in a squeak
   if(sqClick>0.002){vs+=sqHp.p((R()*2-1)*sqClick)*Pk*2.5*sq;sqClick*=Math.exp(-dt/0.0015);}}
  const wn=R()*2-1;
  const turb=tb1.p(wn*fn*(0.08+0.9*Wx*(pitchSet?0.5:1)*(1-0.7*sq)))+1.3*tb2.p(wn*fn*(0.1+1.6*Bx+1.2*Sc));
  let x=vs+turb;
  if(surf===1)x+=0.7*(pw1.p(x)*1.3+pw2.p(x)*0.7);
  else if(surf===2){const d=cbuf[ci];const y=x+0.55*d;cbuf[ci]=y;ci=(ci+1)%cbN;x=0.6*x+0.45*y;}
  else if(surf===3)x=0.9*mlp.p(x);
  else if(water)x=0.55*wl2.p(wl1.p(x));
  // bubbles (Minnaert)
  const lam=water?(4+26*Pk+30*Wc)*G:75*Wx*Wx*(pitchSet?0.35:1)*Math.min(1,fn*5);
  if(i<nMain&&env>0.05&&bubs.length<32&&R()<lam*dt){
   const b={age:0,ph:0,e:1};
   if(water){b.f=110+520*Math.pow(R(),2);b.tau=0.02+0.05*R();b.a=(0.12+0.25*R())*Math.sqrt(Pk+0.05);b.ch=0.3+0.9*R();}
   else{b.f=350+1500*R();b.tau=0.004+0.012*R();b.a=(0.05+0.12*R())*Wx*Math.sqrt(Pk);b.ch=0.2+0.5*R();}
   b.dm=Math.exp(-dt/b.tau);bubs.push(b);nbub++;}
  let bs=0;
  for(let k=bubs.length-1;k>=0;k--){const b=bubs[k];b.age+=dt;b.ph+=b.f*(1+b.ch*0.15*b.age/b.tau)*dt;if(b.ph>1)b.ph-=1;
   const a=b.age<0.0015?sstep(b.age/0.0015):1;b.e*=b.dm;bs+=b.a*a*b.e*Math.sin(TAU*b.ph);
   if(b.e<0.002){bubs[k]=bubs[bubs.length-1];bubs.pop();}}
  if(water)bs=blp.p(bs);
  let y=hp.p(x+bs);
  accL+=y*y;
  y*=1-0.996*Sc;
  out[i]=y;
  // trace
  accF+=Q;if(gap>apPk)apPk=gap;accV+=voicing*G*env;
  if(((i+1)%B)===0||i===N-1){const b=(i/B)|0,n=(i%B)+1;
   T.ap[b]=gap;T.apPk[b]=apPk;T.P[b]=Pk*5;T.flow[b]=accF/n;T.f0[b]=(accV/n>0.05)?f0:0;T.level[b]=Math.sqrt(accL/n);
   T.voice[b]=accV/n;T.bub[b]=nbub;T.fail[b]=failQ;accF=0;accL=0;apPk=0;nbub=0;accV=0;}
 }
 return {buf:out,trace:T};
}

/* master bus: room, limiter, fades, sanitation */
function master(x,sr,room){
 const N=x.length;
 if(room>0.002){
  const sc=sr/44100;const cd=[1116,1188,1277,1356,1422].map(d=>Math.max(2,Math.round(d*sc))),ad=[556,441].map(d=>Math.max(2,Math.round(d*sc)));
  const cb=cd.map(d=>F32(d)),cix=cd.map(()=>0),cf=cd.map(()=>0),ab=ad.map(d=>F32(d)),aix=[0,0];
  const fb=0.72+0.2*room,damp=0.35,wet=0.32*room;
  for(let i=0;i<N;i++){const inp=x[i]*0.25;let s=0;
   for(let c=0;c<5;c++){const buf=cb[c],j=cix[c];const yv=buf[j];cf[c]=yv*(1-damp)+cf[c]*damp;buf[j]=inp+cf[c]*fb;cix[c]=j+1>=cd[c]?0:j+1;s+=yv;}
   for(let a=0;a<2;a++){const buf=ab[a],j=aix[a];const bo=buf[j];const yv=-s+bo;buf[j]=s+bo*0.5;aix[a]=j+1>=ad[a]?0:j+1;s=yv;}
   x[i]+=wet*s;}
 }
 for(let i=0;i<N;i++){let y=x[i];if(!(y===y)||!isFinite(y))y=0;const a=Math.abs(y);if(a>0.8)y=(y<0?-1:1)*(0.8+0.19*Math.tanh((a-0.8)/0.19));x[i]=y;}
 const fi=Math.min(N,Math.round(0.002*sr)),fo=Math.min(N,Math.round(0.012*sr));
 for(let i=0;i<fi;i++)x[i]*=i/fi;
 for(let i=0;i<fo;i++)x[N-1-i]*=i/fo;
 return x;
}
function renderFull(spec,sr){const S=resolveSpec(spec);const r=synthVoice(S,sr);master(r.buf,sr,S.v.room);return {buf:r.buf,trace:r.trace,sr,S,v:S.v};}

/* mix many voices with a merged simulation trace (loudest voice wins the plate) */
function mixVoices(voices,sr,room,tailSec){
 let end=0.1;voices.forEach(vc=>{vc.t=Math.max(0,+vc.t||0);end=Math.max(end,vc.t+vc.S.v.duration);});
 const N=Math.ceil((end+tailSec)*sr)+1;const mix=F32(N);const B=256,nb=Math.ceil(N/B);
 const M={B,sr,n:nb,ap:F32(nb),apPk:F32(nb),P:F32(nb),flow:F32(nb),f0:F32(nb),level:F32(nb),voice:F32(nb),bub:F32(nb),fail:F32(nb)};
 const W=F32(nb);
 for(const vc of voices){
  const r=synthVoice(vc.S,sr);const off=Math.round(vc.t*sr);const b=r.buf;const lim=Math.min(b.length,N-off);
  for(let j=0;j<lim;j++)mix[off+j]+=b[j];
  const ob=Math.floor(off/B),tr=r.trace;
  for(let k=0;k<tr.n&&ob+k<nb;k++){const w=tr.level[k]+1e-4*tr.flow[k]+1e-5*tr.P[k];M.bub[ob+k]+=tr.bub[k];
   if(w>W[ob+k]){W[ob+k]=w;M.ap[ob+k]=tr.ap[k];M.apPk[ob+k]=tr.apPk[k];M.P[ob+k]=tr.P[k];M.flow[ob+k]=tr.flow[k];M.f0[ob+k]=tr.f0[k];M.level[ob+k]=tr.level[k];M.voice[ob+k]=tr.voice[k];M.fail[ob+k]=tr.fail[k];}}
 }
 master(mix,sr,room);
 return {buf:mix,trace:M,sr};
}

/* perform a caller-supplied score */
function performFull(score,sr){
 score=(score&&typeof score==='object')?score:{};
 const base=(score.base&&typeof score.base==='object')?score.base:{};
 const notes=(Array.isArray(score.notes)?score.notes:[]).filter(n=>n&&isFinite(+n.t)&&isFinite(+n.dur)&&+n.dur>0&&isFinite(+n.pitch)&&+n.pitch>0);
 const baseS=resolveSpec(base);
 const voices=notes.map((n,i)=>{
  const sp=Object.assign({},base);
  const au=Object.assign({},(base.automation&&typeof base.automation==='object')?base.automation:{});delete au.pitch;
  sp.automation=au;sp.pitch=clamp(+n.pitch,20,2000);sp.bend=0;sp.duration=clamp(+n.dur,0.1,10);
  const S=resolveSpec(sp);S.v.duration=clamp(+n.dur,0.03,10);S.v.pitch=clamp(+n.pitch,20,4000);
  S.v.seed=(S.v.seed+i*7919)>>>0;const vel=n.velocity==null||!isFinite(+n.velocity)?0.85:clamp(+n.velocity,0,1);
  S.pmul=0.35+0.65*vel;S.tail=0.15;return {t:+n.t,S};});
 const r=mixVoices(voices,sr,baseS.v.room,0.4);r.v=baseS.v;return r;
}

window.FartEngine={PARAMS,PRESETS,PRESET_MAP,resolveSpec,synthVoice,master,renderFull,mixVoices,performFull,midiHz,midiName,clamp,F32};
})();
