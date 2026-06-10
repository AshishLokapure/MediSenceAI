import { useState, useRef, useEffect, useCallback } from "react";

/* ─── Palette & tokens ──────────────────────────────────────────────────── */
const T = {
  bg:        "#080B10",
  surface:   "#0E1219",
  panel:     "#111620",
  border:    "rgba(255,255,255,0.07)",
  teal:      "#1CE8A0",
  tealDim:   "rgba(28,232,160,0.15)",
  tealGlow:  "rgba(28,232,160,0.35)",
  red:       "#F05454",
  amber:     "#F0A840",
  text:      "#E6EAF2",
  muted:     "rgba(230,234,242,0.45)",
  faint:     "rgba(230,234,242,0.18)",
};

/* ─── Helpers ───────────────────────────────────────────────────────────── */
function hexToRgb(hex) {
  const c = hex.replace("#","");
  const n = parseInt(c.length===3 ? c.split("").map(x=>x+x).join("") : c, 16);
  return [(n>>16)&255,(n>>8)&255,n&255];
}
function roundRect(ctx,x,y,w,h,r){
  const rs=Array.isArray(r)?r:[r,r,r,r];
  ctx.beginPath();
  ctx.moveTo(x+rs[0],y);
  ctx.lineTo(x+w-rs[1],y); ctx.quadraticCurveTo(x+w,y,x+w,y+rs[1]);
  ctx.lineTo(x+w,y+h-rs[2]); ctx.quadraticCurveTo(x+w,y+h,x+w-rs[2],y+h);
  ctx.lineTo(x+rs[3],y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-rs[3]);
  ctx.lineTo(x,y+rs[0]); ctx.quadraticCurveTo(x,y,x+rs[0],y);
  ctx.closePath();
}
function wrapText(text, max) {
  const words=text.split(" "); const lines=[]; let cur="";
  for(const w of words){ if((cur+" "+w).trim().length>max){if(cur)lines.push(cur);cur=w;}else{cur=(cur+" "+w).trim();}}
  if(cur)lines.push(cur); return lines;
}
function severityColor(s){ return s==="high"?T.red:s==="moderate"?T.amber:T.teal; }

/* ─── Demo regions (replace with toHeatmapRegions() in production) ──────── */
const DEMO_REGIONS = [
  { id:"abcde-B", label:"B — Border Irregularity", confidence:91, severity:"high",   color:T.red,   region:{x:48,y:8,w:38,h:30},  explanation:"The edge of the lesion is ragged and poorly defined — a key warning sign.", type:"abcde" },
  { id:"abcde-A", label:"A — Asymmetry",            confidence:84, severity:"high",   color:T.red,   region:{x:14,y:14,w:72,h:68}, explanation:"The two halves of the lesion don't mirror each other in shape.", type:"abcde" },
  { id:"sub-C-bw",label:"Blue-black zone",          confidence:77, severity:"high",   color:T.red,   region:{x:28,y:42,w:22,h:18}, explanation:"A blue-black area — one of the highest-risk color signals in dermoscopy.", type:"sub_finding", parentKey:"C" },
  { id:"abcde-C", label:"C — Color Variation",      confidence:73, severity:"moderate",color:T.amber, region:{x:18,y:18,w:64,h:60}, explanation:"Multiple distinct shades are visible across the lesion, including red and brown.", type:"abcde" },
  { id:"abcde-D", label:"D — Diameter",             confidence:66, severity:"moderate",color:T.amber, region:{x:14,y:14,w:72,h:68}, explanation:"The lesion appears larger than 6mm, the clinical size threshold.", type:"abcde" },
  { id:"derm-1",  label:"Atypical pigment network", confidence:61, severity:"moderate",color:T.amber, region:{x:22,y:25,w:50,h:40}, explanation:"An irregular network of lines that suggests abnormal pigment distribution.", type:"dermoscopic" },
  { id:"abcde-E", label:"E — Evolution signs",      confidence:38, severity:"low",    color:T.teal,  region:{x:52,y:55,w:28,h:22}, explanation:"Some minor surface texture change, but no clear signs of rapid evolution.", type:"abcde" },
];

/* ─── Canvas Renderer Class ─────────────────────────────────────────────── */
class HeatmapRenderer {
  constructor(baseCanvas, heatCanvas, annoCanvas, W, H) {
    this.W=W; this.H=H;
    this.c1=baseCanvas; this.c2=heatCanvas; this.c3=annoCanvas;
    this.x1=baseCanvas.getContext("2d");
    this.x2=heatCanvas.getContext("2d");
    this.x3=annoCanvas.getContext("2d");
    this._img=null; this._regions=[]; this._prog=[];
    this._hovIdx=-1; this._scanDone=false;
    this._zoom={active:false,cx:.5,cy:.5,f:1};
    this._raf=null;
  }

  loadImage(src){ return new Promise((res,rej)=>{ const i=new Image(); i.crossOrigin="anonymous"; i.onload=()=>{this._img=i;this._drawBase();res();};i.onerror=rej;i.src=src; }); }

  setRegions(regions){ this._regions=regions||[]; this._prog=new Array(this._regions.length).fill(0); this._scanDone=false; this._hovIdx=-1; }

  fitRect(){
    if(!this._img)return{dx:0,dy:0,dw:this.W,dh:this.H};
    const ar=this._img.naturalWidth/this._img.naturalHeight, ca=this.W/this.H;
    let dw,dh;
    if(ar>ca){dw=this.W;dh=this.W/ar;}else{dh=this.H;dw=this.H*ar;}
    return{dx:(this.W-dw)/2,dy:(this.H-dh)/2,dw,dh};
  }

  applyZoom(ctx){
    if(!this._zoom.active||this._zoom.f<=1)return;
    const cx=this._zoom.cx*this.W, cy=this._zoom.cy*this.H;
    ctx.translate(cx,cy); ctx.scale(this._zoom.f,this._zoom.f); ctx.translate(-cx,-cy);
  }

  pct(r){ return{x:(r.x/100)*this.W,y:(r.y/100)*this.H,w:(r.w/100)*this.W,h:(r.h/100)*this.H}; }

  _drawBase(){
    const ctx=this.x1; ctx.clearRect(0,0,this.W,this.H);
    ctx.fillStyle="#080B10"; ctx.fillRect(0,0,this.W,this.H);
    ctx.save(); this.applyZoom(ctx);
    if(this._img){ const {dx,dy,dw,dh}=this.fitRect(); ctx.drawImage(this._img,dx,dy,dw,dh); }
    ctx.restore();
    // grid
    ctx.save(); ctx.strokeStyle="rgba(255,255,255,0.03)"; ctx.lineWidth=.5;
    for(let x=0;x<this.W;x+=22){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,this.H);ctx.stroke();}
    for(let y=0;y<this.H;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(this.W,y);ctx.stroke();}
    ctx.restore();
    // corners
    const sz=14,pad=10,col="rgba(28,232,160,.6)";
    [[pad,pad,sz,0,0,sz],[this.W-pad,pad,-sz,0,0,sz],[pad,this.H-pad,sz,0,0,-sz],[this.W-pad,this.H-pad,-sz,0,0,-sz]].forEach(([x,y,dx1,dy1,dx2,dy2])=>{
      ctx.save();ctx.strokeStyle=col;ctx.lineWidth=1.8;ctx.lineCap="square";
      ctx.beginPath();ctx.moveTo(x+dx1,y+dy1);ctx.lineTo(x,y);ctx.lineTo(x+dx2,y+dy2);ctx.stroke();ctx.restore();
    });
    // watermark
    ctx.save();ctx.fillStyle="rgba(28,232,160,.12)";ctx.font="9px 'Courier New',monospace";ctx.fillText("MEDISENSE·AI·DIAGNOSTIC·v3.2",12,16);ctx.restore();
  }

  _drawBlob(ctx, region, progress){
    const{x,y,w,h}=this.pct(region.region);
    const cx=x+w/2, cy=y+h/2;
    const rx=w/2*progress, ry=h/2*progress;
    const radius=Math.max(rx,ry); if(radius<2)return;
    const[r,g,b]=hexToRgb(region.color);
    const alpha=region.type==="sub_finding"?0.38:0.52;
    const a=alpha*Math.min(1,progress);
    const grad=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
    grad.addColorStop(0,   `rgba(${r},${g},${b},${a.toFixed(3)})`);
    grad.addColorStop(0.3, `rgba(${r},${g},${b},${(a*.75).toFixed(3)})`);
    grad.addColorStop(0.7, `rgba(${r},${g},${b},${(a*.22).toFixed(3)})`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
    ctx.save();
    ctx.translate(cx,cy); ctx.scale(rx/radius,ry/radius); ctx.translate(-cx,-cy);
    ctx.beginPath(); ctx.arc(cx,cy,radius,0,Math.PI*2);
    ctx.fillStyle=grad; ctx.fill(); ctx.restore();
    // glow ring for high-confidence
    if(region.confidence>75&&progress>.85){
      const ga=((region.confidence-75)/25)*.35*progress;
      ctx.save(); ctx.globalAlpha=ga; ctx.strokeStyle=region.color;
      ctx.lineWidth=1.5; ctx.shadowColor=region.color; ctx.shadowBlur=14;
      ctx.setLineDash([4,3]);
      ctx.beginPath(); ctx.ellipse(cx,cy,rx+7,ry+7,0,0,Math.PI*2);
      ctx.stroke(); ctx.restore();
    }
  }

  _drawHeatmap(){
    const ctx=this.x2; ctx.clearRect(0,0,this.W,this.H);
    ctx.save(); this.applyZoom(ctx);
    const order=[...this._regions.keys()].sort((a,b)=>this._regions[a].confidence-this._regions[b].confidence);
    for(const i of order){ const p=this._prog[i]||0; if(p>0)this._drawBlob(ctx,this._regions[i],p); }
    ctx.restore();
  }

  _drawAnnotations(final=false){
    const ctx=this.x3; ctx.clearRect(0,0,this.W,this.H);
    ctx.save(); this.applyZoom(ctx);
    this._regions.forEach((region,i)=>{
      const p=this._prog[i]||0; if(p<0.55)return;
      const la=Math.min(1,(p-0.55)/0.45);
      const hov=i===this._hovIdx;
      if(region.type!=="sub_finding"||hov) this._drawOutlineAndBadge(ctx,region,la,hov);
    });
    if(this._hovIdx>=0&&this._hovIdx<this._regions.length)
      this._drawCallout(ctx,this._regions[this._hovIdx]);
    ctx.restore();
  }

  _drawOutlineAndBadge(ctx,region,alpha,hov){
    const{x,y,w,h}=this.pct(region.region);
    const cx=x+w/2, cy=y+h/2;
    const[r,g,b]=hexToRgb(region.color);
    // outline ellipse
    ctx.save(); ctx.globalAlpha=alpha*(hov?1:.55);
    ctx.strokeStyle=`rgba(${r},${g},${b},1)`; ctx.lineWidth=hov?2:1.2;
    ctx.setLineDash([5,4]); ctx.shadowColor=region.color; ctx.shadowBlur=hov?10:4;
    ctx.beginPath(); ctx.ellipse(cx,cy,w/2+5,h/2+5,0,0,Math.PI*2); ctx.stroke();
    ctx.restore();
    // badge
    ctx.save(); ctx.globalAlpha=alpha;
    ctx.font=`${hov?"600":"500"} 11px 'DM Mono',monospace`;
    const key=region.id?.replace("abcde-","")?.split("-")[0]??"";
    const short=key?`${key} · ${region.confidence}%`:`${region.confidence}%`;
    const tw=ctx.measureText(short).width;
    const bw=tw+12, bh=19;
    const bx=cx-bw/2, by=y-bh-7;
    ctx.fillStyle=`rgba(${r},${g},${b},${hov?.92:.78})`;
    roundRect(ctx,bx,by,bw,bh,5); ctx.fill();
    ctx.fillStyle="#fff"; ctx.textBaseline="middle";
    ctx.fillText(short,bx+6,by+bh/2);
    ctx.restore();
  }

  _drawCallout(ctx,region){
    const{x,y,w,h}=this.pct(region.region);
    const[r,g,b]=hexToRgb(region.color);
    const lines=["",`Confidence: ${region.confidence}% ± ${region.confidence>75?6:10}%`,`Severity: ${(region.severity||"").toUpperCase()}`,...wrapText(region.explanation||"",34)];
    lines[0]=region.label;
    const lineH=17, pad=12, boxW=225, boxH=lines.length*lineH+pad*2;
    let bx=x+w/2+14, by=y+h/2-boxH/2;
    if(bx+boxW>this.W-8)bx=x+w/2-boxW-14;
    if(by<8)by=8; if(by+boxH>this.H-8)by=this.H-boxH-8;
    ctx.save();
    ctx.shadowColor="rgba(0,0,0,.6)"; ctx.shadowBlur=24;
    ctx.fillStyle="rgba(8,11,16,.95)"; roundRect(ctx,bx,by,boxW,boxH,10); ctx.fill();
    ctx.fillStyle=`rgba(${r},${g},${b},.9)`; roundRect(ctx,bx,by,3,boxH,[10,0,0,10]); ctx.fill();
    ctx.strokeStyle=`rgba(${r},${g},${b},.3)`; ctx.lineWidth=.5; ctx.setLineDash([]);
    roundRect(ctx,bx,by,boxW,boxH,10); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.textBaseline="top";
    lines.forEach((line,i)=>{
      ctx.font=i===0?"600 12px 'DM Mono',monospace":i===1?`500 11px 'DM Mono',monospace`:"11px 'DM Mono',monospace";
      ctx.fillStyle=i===0?"#fff":i===1?`rgba(${r},${g},${b},.95)`:"rgba(230,234,242,.5)";
      ctx.fillText(line,bx+pad+5,by+pad+i*lineH);
    });
    ctx.restore();
    // connector
    ctx.save(); ctx.strokeStyle=`rgba(${r},${g},${b},.3)`; ctx.lineWidth=1; ctx.setLineDash([3,3]);
    ctx.beginPath();
    const fromX=bx<x?bx+boxW:bx;
    ctx.moveTo(fromX,by+boxH/2); ctx.lineTo(x+w/2,y+h/2); ctx.stroke(); ctx.restore();
  }

  hitTest(px,py){
    if(this._zoom.active&&this._zoom.f>1){
      const cx=this._zoom.cx*this.W, cy=this._zoom.cy*this.H;
      px=(px-cx)/this._zoom.f+cx; py=(py-cy)/this._zoom.f+cy;
    }
    for(let i=this._regions.length-1;i>=0;i--){
      const r=this._regions[i]; if((this._prog[i]||0)<0.4)continue;
      const{x,y,w,h}=this.pct(r.region);
      const cx=x+w/2,cy=y+h/2,rx=w/2+8,ry=h/2+8;
      const dx=(px-cx)/rx,dy=(py-cy)/ry;
      if(dx*dx+dy*dy<=1)return i;
    }
    return -1;
  }

  startScan(onProgress, onComplete){
    if(this._raf)cancelAnimationFrame(this._raf);
    this._scanDone=false; this._prog.fill(0);
    const t0=performance.now();
    const dur=4800;
    const frame=(now)=>{
      const gp=Math.min((now-t0)/dur,1);
      this._regions.forEach((_,i)=>{
        const r=this._regions[i].region;
        const topY=r.y/100, midY=(r.y+r.h/2)/100;
        const s=topY, e=Math.min(1,midY+.06);
        const rp=Math.max(0,Math.min(1,(gp-s)/(e-s+.001)));
        this._prog[i]=rp;
      });
      this._drawHeatmap(); this._drawAnnotations(false);
      if(onProgress)onProgress(Math.round(gp*100));
      if(gp<1){this._raf=requestAnimationFrame(frame);}
      else{
        this._prog.fill(1); this._scanDone=true;
        this._drawHeatmap(); this._drawAnnotations(true);
        if(onComplete)onComplete();
      }
    };
    this._raf=requestAnimationFrame(frame);
  }

  stopScan(){ if(this._raf){cancelAnimationFrame(this._raf);this._raf=null;} }

  reset(){
    this.stopScan(); this._scanDone=false; this._prog.fill(0); this._hovIdx=-1;
    this._zoom={active:false,cx:.5,cy:.5,f:1};
    this.x2.clearRect(0,0,this.W,this.H); this.x3.clearRect(0,0,this.W,this.H);
    this._drawBase();
  }

  zoomTo(idx){
    if(idx<0){this._zoom={active:false,cx:.5,cy:.5,f:1};this._drawBase();this._drawHeatmap();this._drawAnnotations(true);return;}
    const r=this._regions[idx].region;
    this._zoom={active:true,cx:(r.x+r.w/2)/100,cy:(r.y+r.h/2)/100,f:2.4};
    this._drawBase(); this._drawHeatmap(); this._drawAnnotations(true);
  }

  exportPNG(){
    const m=document.createElement("canvas"); m.width=this.W; m.height=this.H;
    const c=m.getContext("2d");
    c.drawImage(this.c1,0,0); c.drawImage(this.c2,0,0); c.drawImage(this.c3,0,0);
    return m.toDataURL("image/png");
  }
}

/* ─── Severity badge ────────────────────────────────────────────────────── */
function SeverityChip({s}){
  const colors={high:`${T.red}22`,moderate:`${T.amber}22`,low:`${T.teal}22`};
  const text={high:T.red,moderate:T.amber,low:T.teal};
  return(
    <span style={{fontSize:10,fontWeight:600,letterSpacing:".07em",textTransform:"uppercase",padding:"2px 7px",borderRadius:4,background:colors[s]||colors.low,color:text[s]||T.teal,fontFamily:"'DM Mono',monospace"}}>
      {s}
    </span>
  );
}

/* ─── Finding row in sidebar ─────────────────────────────────────────────── */
function FindingRow({region,idx,active,onHover,onClick}){
  const key=region.id?.replace("abcde-","")?.split("-")[0]??"·";
  const isAbcde=region.type==="abcde";
  return(
    <div
      onMouseEnter={()=>onHover(idx)}
      onMouseLeave={()=>onHover(-1)}
      onClick={()=>onClick(idx)}
      style={{
        padding:"9px 12px",borderRadius:8,cursor:"pointer",
        background:active?"rgba(255,255,255,0.045)":"transparent",
        border:`0.5px solid ${active?region.color+"55":T.border}`,
        transition:"all .15s",marginBottom:5,
        boxShadow:active?`0 0 0 1px ${region.color}22`:"none",
      }}
    >
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:3}}>
        <div style={{width:8,height:8,borderRadius:"50%",background:region.color,boxShadow:`0 0 6px ${region.color}`,flexShrink:0}}/>
        <span style={{fontSize:12,fontWeight:600,color:T.text,fontFamily:"'DM Mono',monospace",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
          {isAbcde?<><span style={{color:region.color}}>{key}</span>{" — "}{region.label.split("— ")[1]}</>:region.label}
        </span>
        <SeverityChip s={region.severity}/>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:6,paddingLeft:16}}>
        <div style={{flex:1,height:3,borderRadius:2,background:"rgba(255,255,255,0.07)",overflow:"hidden"}}>
          <div style={{height:"100%",width:`${region.confidence}%`,background:region.color,borderRadius:2,transition:"width .4s ease",boxShadow:`0 0 6px ${region.color}`}}/>
        </div>
        <span style={{fontSize:11,color:region.color,fontWeight:600,fontFamily:"'DM Mono',monospace",minWidth:32,textAlign:"right"}}>{region.confidence}%</span>
      </div>
    </div>
  );
}

/* ─── Main Component ─────────────────────────────────────────────────────── */
export default function MediSenseHeatmapUI() {
  const W=680, H=500;

  // Canvas refs
  const baseRef = useRef(null);
  const heatRef = useRef(null);
  const annoRef = useRef(null);
  const rendRef = useRef(null);
  const fileRef = useRef(null);
  const scanLineRef = useRef(null);

  // UI state
  const [opacity,      setOpacity]      = useState(85);
  const [showHeatmap,  setShowHeatmap]  = useState(true);
  const [showAnno,     setShowAnno]     = useState(true);
  const [scanning,     setScanning]     = useState(false);
  const [scanPct,      setScanPct]      = useState(0);
  const [scanDone,     setScanDone]     = useState(false);
  const [hoveredIdx,   setHoveredIdx]   = useState(-1);
  const [activeIdx,    setActiveIdx]    = useState(-1);
  const [imageLoaded,  setImageLoaded]  = useState(false);
  const [imageLabel,   setImageLabel]   = useState(null);
  const [mode,         setMode]         = useState("plain"); // "plain"|"medical"
  const [risk,         setRisk]         = useState(null);
  const [zoomedIdx,    setZoomedIdx]    = useState(-1);

  // Demo image — a neutral placeholder skin tone circle (no real medical image needed for demo)
  const DEMO_SRC = "data:image/svg+xml;base64," + btoa(`
    <svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
      <rect width="800" height="800" fill="#1a1008"/>
      <radialGradient id="skin" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#8B5A3C"/>
        <stop offset="40%" stop-color="#7A4F35"/>
        <stop offset="100%" stop-color="#3D1F0A"/>
      </radialGradient>
      <ellipse cx="400" cy="400" rx="260" ry="240" fill="url(#skin)"/>
      <ellipse cx="400" cy="400" rx="200" ry="185" fill="#6B4030" opacity=".8"/>
      <ellipse cx="370" cy="375" rx="150" ry="140" fill="#5A3525" opacity=".7"/>
      <ellipse cx="385" cy="360" rx="90"  ry="85"  fill="#3D2015" opacity=".9"/>
      <ellipse cx="430" cy="330" rx="55"  ry="48"  fill="#281408" opacity=".85"/>
      <ellipse cx="355" cy="415" rx="35"  ry="28"  fill="#1E0E06" opacity=".7"/>
      <circle  cx="445" cy="345" r="18"            fill="#1A0A04" opacity=".6"/>
    </svg>
  `);

  /* Init renderer */
  useEffect(() => {
    if (!baseRef.current) return;
    const r = new HeatmapRenderer(baseRef.current, heatRef.current, annoRef.current, W, H);
    rendRef.current = r;
    r.loadImage(DEMO_SRC).then(() => {
      r.setRegions(DEMO_REGIONS);
      setImageLoaded(true);
      setImageLabel("demo_lesion_04_12_2026.png");
    });
    return () => r.stopScan();
  }, []);

  /* Opacity sync */
  useEffect(() => {
    if (heatRef.current) heatRef.current.style.opacity = showHeatmap ? opacity / 100 : 0;
  }, [opacity, showHeatmap]);

  /* Annotation layer visibility */
  useEffect(() => {
    if (annoRef.current) annoRef.current.style.opacity = showAnno ? 1 : 0;
  }, [showAnno]);

  /* Hover sync renderer ↔ React */
  const syncHover = useCallback((idx) => {
    const r = rendRef.current; if (!r) return;
    r._hovIdx = idx;
    if (r._scanDone) r._drawAnnotations(true);
    setHoveredIdx(idx);
  }, []);

  /* Click: zoom + set active */
  const handleFindingClick = useCallback((idx) => {
    const r = rendRef.current; if (!r) return;
    const same = idx === zoomedIdx;
    setActiveIdx(idx);
    if (same) { r.zoomTo(-1); setZoomedIdx(-1); }
    else       { r.zoomTo(idx); setZoomedIdx(idx); }
  }, [zoomedIdx]);

  /* Canvas mouse events */
  const onCanvasMouseMove = useCallback((e) => {
    const r = rendRef.current; if (!r || !r._scanDone) return;
    const rect = annoRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const py = (e.clientY - rect.top)  * (H / rect.height);
    const idx = r.hitTest(px, py);
    if (idx !== r._hovIdx) { r._hovIdx = idx; r._drawAnnotations(true); setHoveredIdx(idx); annoRef.current.style.cursor = idx >= 0 ? "pointer" : "crosshair"; }
  }, []);

  const onCanvasClick = useCallback((e) => {
    const r = rendRef.current; if (!r || !r._scanDone) return;
    const rect = annoRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const py = (e.clientY - rect.top)  * (H / rect.height);
    const idx = r.hitTest(px, py);
    if (idx >= 0) handleFindingClick(idx);
    else { r.zoomTo(-1); setZoomedIdx(-1); setActiveIdx(-1); }
  }, [handleFindingClick]);

  /* Start scan */
  const startScan = useCallback(() => {
    const r = rendRef.current; if (!r || scanning) return;
    setScanning(true); setScanDone(false); setScanPct(0); setRisk(null);
    setHoveredIdx(-1); setActiveIdx(-1); setZoomedIdx(-1);
    if (scanLineRef.current) { scanLineRef.current.style.display = "block"; scanLineRef.current.style.top = "0px"; }

    let lineAnim;
    const t0 = performance.now(); const dur = 4800;
    const moveLine = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      if (scanLineRef.current) scanLineRef.current.style.top = Math.round(p * H) + "px";
      if (p < 1) lineAnim = requestAnimationFrame(moveLine);
      else if (scanLineRef.current) scanLineRef.current.style.display = "none";
    };
    lineAnim = requestAnimationFrame(moveLine);

    r.startScan(
      (pct) => setScanPct(pct),
      () => {
        setScanning(false); setScanDone(true);
        setRisk({ score: 74, label: "High", urgency: "urgent" });
        cancelAnimationFrame(lineAnim);
        if (scanLineRef.current) scanLineRef.current.style.display = "none";
      }
    );
  }, [scanning]);

  const handleReset = useCallback(() => {
    rendRef.current?.reset();
    setScanDone(false); setScanPct(0); setScanning(false);
    setHoveredIdx(-1); setActiveIdx(-1); setZoomedIdx(-1); setRisk(null);
    if (scanLineRef.current) scanLineRef.current.style.display = "none";
  }, []);

  const handleUpload = useCallback((e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const url = URL.createObjectURL(file);
    rendRef.current?.loadImage(url).then(() => {
      rendRef.current.setRegions(DEMO_REGIONS);
      setImageLoaded(true); setImageLabel(file.name);
      setScanDone(false); setScanPct(0); setScanning(false);
      setHoveredIdx(-1); setActiveIdx(-1); setRisk(null);
    });
  }, []);

  const handleExport = useCallback(() => {
    const url = rendRef.current?.exportPNG(); if (!url) return;
    const a = document.createElement("a"); a.href = url; a.download = "medisense_analysis.png"; a.click();
  }, []);

  const hoveredRegion = hoveredIdx >= 0 ? DEMO_REGIONS[hoveredIdx] : null;

  /* ─── Render ─────────────────────────────────────────────────────────── */
  return (
    <div style={{ background: T.bg, minHeight: "100vh", padding: "0", fontFamily: "'DM Mono',monospace", color: T.text }}>

      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500;600&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 2px; }
        input[type=range] { -webkit-appearance:none; height:3px; border-radius:2px; background:rgba(255,255,255,.1); outline:none; cursor:pointer; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:14px; height:14px; border-radius:50%; background:${T.teal}; box-shadow:0 0 8px ${T.tealGlow}; }
      `}</style>

      {/* Top bar */}
      <div style={{ background: T.surface, borderBottom: `0.5px solid ${T.border}`, padding: "10px 20px", display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 28, height: 28, borderRadius: 8, background: T.teal, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M2 7.5C2 4.5 4.5 2 7.5 2S13 4.5 13 7.5 10.5 13 7.5 13 2 10.5 2 7.5z" stroke="#080B10" strokeWidth="1.4"/><path d="M5 7.5l2 2 3.5-3.5" stroke="#080B10" strokeWidth="1.4" strokeLinecap="round"/></svg>
        </div>
        <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>MediSense AI</span>
        <span style={{ fontSize: 11, color: T.muted }}>/ AI Diagnostics / Skin Lesion Heatmap</span>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          {scanning && <span style={{ fontSize: 11, color: T.teal, animation: "pulse 1.2s infinite" }}>● SCANNING</span>}
          {scanDone  && <span style={{ fontSize: 11, color: T.teal }}>✓ ANALYSIS COMPLETE</span>}
          {imageLabel && <span style={{ fontSize: 10, color: T.faint, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{imageLabel}</span>}
        </div>
      </div>

      {/* Body */}
      <div style={{ display: "grid", gridTemplateColumns: `${W}px 1fr`, gap: 0, maxWidth: 1080, margin: "0 auto", padding: "20px 20px 0" }}>

        {/* LEFT: Canvas stack */}
        <div>
          {/* Canvas wrapper */}
          <div style={{ position: "relative", width: W, height: H, borderRadius: 12, overflow: "hidden", border: `0.5px solid ${T.border}`, background: T.bg, boxShadow: `0 0 0 1px rgba(28,232,160,.06), 0 24px 48px rgba(0,0,0,.6)` }}>
            {/* Layer 1 — base */}
            <canvas ref={baseRef} width={W} height={H} style={{ position: "absolute", top: 0, left: 0, zIndex: 1, display: "block" }} />
            {/* Layer 2 — heatmap */}
            <canvas ref={heatRef} width={W} height={H} style={{ position: "absolute", top: 0, left: 0, zIndex: 2, display: "block", opacity: opacity / 100, transition: "opacity .2s" }} />
            {/* Layer 3 — annotations */}
            <canvas ref={annoRef} width={W} height={H} style={{ position: "absolute", top: 0, left: 0, zIndex: 3, display: "block", cursor: "crosshair" }}
              onMouseMove={onCanvasMouseMove}
              onMouseLeave={() => syncHover(-1)}
              onClick={onCanvasClick}
            />
            {/* Scan line */}
            <div ref={scanLineRef} style={{ position: "absolute", left: 0, right: 0, height: 2, background: T.teal, boxShadow: `0 0 16px 4px ${T.tealGlow}`, display: "none", zIndex: 10, pointerEvents: "none", transition: "top .04s linear" }} />

            {/* Empty state */}
            {!imageLoaded && (
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, zIndex: 20 }}>
                <svg width="36" height="36" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="8" fill={T.tealDim}/><path d="M9 27l7-9 5 6 3-4 5 7H9z" stroke={T.teal} strokeWidth="1.4" strokeLinejoin="round"/><circle cx="25" cy="13" r="3" stroke={T.teal} strokeWidth="1.4"/></svg>
                <span style={{ fontSize: 12, color: T.muted }}>Upload a scan or run the demo</span>
              </div>
            )}

            {/* Scan progress overlay */}
            {scanning && (
              <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 3, zIndex: 15, background: "rgba(0,0,0,.5)" }}>
                <div style={{ height: "100%", width: `${scanPct}%`, background: T.teal, boxShadow: `0 0 8px ${T.tealGlow}`, transition: "width .1s" }} />
              </div>
            )}

            {/* Zoom indicator */}
            {zoomedIdx >= 0 && (
              <div style={{ position: "absolute", top: 10, right: 10, zIndex: 20, background: "rgba(8,11,16,.85)", border: `0.5px solid ${T.border}`, borderRadius: 6, padding: "4px 10px", fontSize: 10, color: T.teal }}>
                2.4× ZOOM · click to reset
              </div>
            )}
          </div>

          {/* Controls bar */}
          <div style={{ marginTop: 12, background: T.panel, border: `0.5px solid ${T.border}`, borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>

            {/* Opacity */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 140 }}>
              <span style={{ fontSize: 10, color: T.muted, whiteSpace: "nowrap" }}>HEAT OPACITY</span>
              <input type="range" min={0} max={100} value={opacity}
                onChange={e => setOpacity(Number(e.target.value))}
                style={{ flex: 1, accentColor: T.teal }}
              />
              <span style={{ fontSize: 11, color: T.teal, minWidth: 30, textAlign: "right" }}>{opacity}%</span>
            </div>

            {/* Toggles */}
            <ToggleBtn active={showHeatmap} onClick={() => setShowHeatmap(v=>!v)} label="Heatmap" />
            <ToggleBtn active={showAnno}    onClick={() => setShowAnno(v=>!v)}    label="Labels"  />

            <div style={{ width: 1, height: 24, background: T.border }} />

            {/* Action buttons */}
            <button onClick={() => fileRef.current?.click()} style={ghostBtn}>Upload</button>
            <input ref={fileRef} type="file" accept="image/*,.dcm" style={{ display: "none" }} onChange={handleUpload} />

            <button onClick={handleReset} style={ghostBtn} disabled={scanning}>Reset</button>
            <button onClick={handleExport} style={ghostBtn} disabled={!scanDone}>Export PNG</button>

            <button onClick={startScan} disabled={scanning || !imageLoaded} style={{
              padding: "6px 16px", borderRadius: 7, border: "none", fontSize: 11, fontWeight: 600,
              background: scanning ? "rgba(28,232,160,.2)" : T.teal,
              color: scanning ? T.teal : "#080B10",
              cursor: scanning ? "not-allowed" : "pointer",
              fontFamily: "'DM Mono',monospace",
              boxShadow: scanning ? "none" : `0 0 12px ${T.tealGlow}`,
              transition: "all .2s",
            }}>
              {scanning ? `Scanning ${scanPct}%` : "▶ Run Scan"}
            </button>
          </div>

          {/* Hover tooltip (below canvas on mobile, purely informational) */}
          {hoveredRegion && (
            <div style={{ marginTop: 8, background: T.panel, border: `0.5px solid ${hoveredRegion.color}44`, borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: hoveredRegion.color, boxShadow: `0 0 6px ${hoveredRegion.color}`, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>{hoveredRegion.label} <span style={{ color: hoveredRegion.color }}>{hoveredRegion.confidence}%</span></div>
                <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{hoveredRegion.explanation}</div>
              </div>
              <SeverityChip s={hoveredRegion.severity} />
            </div>
          )}
        </div>

        {/* RIGHT: Sidebar */}
        <div style={{ paddingLeft: 16, display: "flex", flexDirection: "column", gap: 12, maxHeight: H + 80, overflowY: "auto" }}>

          {/* Risk summary */}
          {risk && (
            <div style={{ background: T.panel, border: `0.5px solid ${T.red}44`, borderRadius: 10, padding: "14px 16px" }}>
              <div style={{ fontSize: 10, color: T.muted, marginBottom: 8 }}>OVERALL RISK</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 36, fontWeight: 600, color: T.red, lineHeight: 1 }}>{risk.score}%</span>
                <span style={{ fontSize: 13, color: T.red }}>{risk.label}</span>
              </div>
              <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,.07)", marginTop: 8, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${risk.score}%`, background: `linear-gradient(90deg,${T.amber},${T.red})`, borderRadius: 2 }} />
              </div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 6 }}>Recommend urgent dermatologist referral within 2 weeks.</div>
            </div>
          )}

          {/* Mode toggle */}
          <div style={{ background: T.panel, border: `0.5px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ display: "flex", gap: 4, background: "rgba(255,255,255,.04)", borderRadius: 6, padding: 3 }}>
              {["plain","medical"].map(m => (
                <button key={m} onClick={() => setMode(m)} style={{
                  flex: 1, padding: "5px 0", borderRadius: 5, border: "none", fontSize: 11, fontWeight: 600,
                  background: mode === m ? "rgba(28,232,160,.15)" : "transparent",
                  color: mode === m ? T.teal : T.muted, cursor: "pointer",
                  fontFamily: "'DM Mono',monospace",
                  borderBottom: mode === m ? `1.5px solid ${T.teal}` : "1.5px solid transparent",
                  transition: "all .15s",
                }}>{m === "plain" ? "Plain English" : "Medical"}</button>
              ))}
            </div>
          </div>

          {/* Findings list */}
          <div style={{ background: T.panel, border: `0.5px solid ${T.border}`, borderRadius: 10, padding: "12px" }}>
            <div style={{ fontSize: 10, color: T.muted, marginBottom: 10 }}>DETECTED REGIONS · {DEMO_REGIONS.length}</div>
            {DEMO_REGIONS.map((region, idx) => (
              <FindingRow key={region.id} region={region} idx={idx}
                active={idx === hoveredIdx || idx === activeIdx}
                onHover={syncHover}
                onClick={handleFindingClick}
              />
            ))}
          </div>

          {/* Legend */}
          <div style={{ background: T.panel, border: `0.5px solid ${T.border}`, borderRadius: 10, padding: "12px" }}>
            <div style={{ fontSize: 10, color: T.muted, marginBottom: 8 }}>HEATMAP LEGEND</div>
            {[
              { color: T.red,   label: "High risk", sub: "Confidence > 75%" },
              { color: T.amber, label: "Moderate",  sub: "Confidence 40–75%" },
              { color: T.teal,  label: "Low risk",  sub: "Confidence < 40%" },
            ].map(({ color, label, sub }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                <div style={{ width: 28, height: 8, borderRadius: 2, background: `linear-gradient(90deg,${color},${color}00)` }} />
                <div>
                  <div style={{ fontSize: 12, color: T.text }}>{label}</div>
                  <div style={{ fontSize: 10, color: T.faint }}>{sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Disclaimer */}
          <div style={{ padding: "10px 12px", borderRadius: 8, border: `0.5px solid rgba(240,84,84,.25)`, background: "rgba(240,84,84,.06)", fontSize: 10, color: "rgba(240,84,84,.7)", lineHeight: 1.6 }}>
            ⚠ AI screening aid only — not a clinical diagnosis. Always consult a licensed dermatologist before making any medical decisions.
          </div>
        </div>
      </div>

      {/* Pulse keyframe */}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}`}</style>
    </div>
  );
}

/* ─── Micro components ──────────────────────────────────────────────────── */
function ToggleBtn({ active, onClick, label }) {
  return (
    <button onClick={onClick} style={{
      padding: "5px 11px", borderRadius: 6, border: `0.5px solid ${active ? T.teal + "55" : T.border}`,
      background: active ? T.tealDim : "transparent",
      color: active ? T.teal : T.muted, fontSize: 11, fontWeight: 500,
      cursor: "pointer", fontFamily: "'DM Mono',monospace", transition: "all .15s",
    }}>
      {active ? "✓ " : ""}{label}
    </button>
  );
}

const ghostBtn = {
  padding: "5px 11px", borderRadius: 6, border: `0.5px solid ${T.border}`,
  background: "transparent", color: T.muted, fontSize: 11, fontWeight: 500,
  cursor: "pointer", fontFamily: "'DM Mono',monospace", transition: "all .15s",
};
