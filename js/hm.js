(function(){
var d=document,h=d.documentElement,w=window;
h.setAttribute('data-motion','1');
var reduce=w.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var fine=w.matchMedia&&matchMedia('(pointer:fine)').matches;
function qs(s,r){return(r||d).querySelector(s)}
function qsa(s,r){return Array.prototype.slice.call((r||d).querySelectorAll(s))}
/* header */
var hx=qs('.hx'),bg=qs('.hx-burger'),dr=qs('.hx-drawer');
if(bg&&dr){bg.addEventListener('click',function(){var o=dr.classList.toggle('open');bg.setAttribute('aria-expanded',o?'true':'false');d.body.style.overflow=o?'hidden':''});
 qsa('a',dr).forEach(function(a){a.addEventListener('click',function(){dr.classList.remove('open');bg.setAttribute('aria-expanded','false');d.body.style.overflow=''})});
 w.addEventListener('resize',function(){if(w.innerWidth>1180){dr.classList.remove('open');bg.setAttribute('aria-expanded','false');d.body.style.overflow=''}})}
qsa('.hx-nav .dd').forEach(function(dd){var b=qs('button',dd);
 b.addEventListener('click',function(e){e.stopPropagation();var o=dd.classList.toggle('open');b.setAttribute('aria-expanded',o?'true':'false')});
 d.addEventListener('click',function(e){if(!dd.contains(e.target)){dd.classList.remove('open');b.setAttribute('aria-expanded','false')}});
 dd.addEventListener('keydown',function(e){if(e.key==='Escape'){dd.classList.remove('open');b.setAttribute('aria-expanded','false');b.focus()}})});
/* active section link */
var secs=['work','services','about','faq'].map(function(i){return d.getElementById(i)}).filter(Boolean);
/* carousel */
var cr=qs('.cr');
if(cr){
 var cards=qsa('.pj',cr),dots=qs('.cr-dots'),prog=qs('.cr-bar i'),idx=0,timer=0,paused=false,DUR=4800,t0=0,raf=0;
 function per(){var cw=cards[0].getBoundingClientRect().width,gap=22;return Math.max(1,Math.round((cr.clientWidth+gap)/(cw+gap)))}
 function pages(){return Math.max(1,Math.ceil(cards.length/per()))}
 function build(){dots.innerHTML='';for(var i=0;i<pages();i++){(function(i){var b=d.createElement('button');b.type='button';b.setAttribute('aria-label','Go to slide '+(i+1));b.addEventListener('click',function(){go(i,true)});dots.appendChild(b)})(i)}mark()}
 function mark(){qsa('button',dots).forEach(function(b,i){b.classList.toggle('on',i===idx)})}
 function go(i,user){var n=pages();idx=(i+n)%n;var c=cards[Math.min(idx*per(),cards.length-1)];cr.scrollTo({left:c.offsetLeft-cards[0].offsetLeft,behavior:reduce?'auto':'smooth'});mark();t0=0;if(user)paused=false}
 function tick(ts){if(!t0)t0=ts;if(!paused&&!reduce){var p=Math.min((ts-t0)/DUR,1);if(prog)prog.style.width=(p*100)+'%';if(p>=1){go(idx+1);t0=ts}}else{t0=ts-(prog?parseFloat(prog.style.width||0)/100*DUR:0)}raf=requestAnimationFrame(tick)}
 qs('.cr-prev').addEventListener('click',function(){go(idx-1,true)});
 qs('.cr-next').addEventListener('click',function(){go(idx+1,true)});
 var wrap=qs('.cr-wrap');
 wrap.addEventListener('mouseenter',function(){paused=true});wrap.addEventListener('mouseleave',function(){paused=false});
 wrap.addEventListener('focusin',function(){paused=true});wrap.addEventListener('focusout',function(){paused=false});
 wrap.addEventListener('touchstart',function(){paused=true},{passive:true});wrap.addEventListener('touchend',function(){setTimeout(function(){paused=false},2500)},{passive:true});
 var st=0;cr.addEventListener('scroll',function(){clearTimeout(st);st=setTimeout(function(){var best=0,bd=1e9;cards.forEach(function(c,i){var dd=Math.abs(c.offsetLeft-cards[0].offsetLeft-cr.scrollLeft);if(dd<bd){bd=dd;best=i}});var n=Math.floor(best/per());if(n!==idx&&Math.abs(cr.scrollLeft-(cards[Math.min(idx*per(),cards.length-1)].offsetLeft-cards[0].offsetLeft))>20){idx=Math.min(n,pages()-1);mark()}},120)},{passive:true});
 w.addEventListener('resize',function(){build();go(0)});
 build();
 var vis=true;if('IntersectionObserver' in w){new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(vis&&!raf)raf=requestAnimationFrame(tick);if(!vis){cancelAnimationFrame(raf);raf=0}}).observe(wrap)}else raf=requestAnimationFrame(tick);
}
/* 3D tilt on cards */
if(fine&&!reduce){
 qsa('[data-tilt]').forEach(function(el){var r;
  el.addEventListener('pointerenter',function(){r=el.getBoundingClientRect();el.style.transition='transform .12s ease-out'});
  el.addEventListener('pointermove',function(e){if(!r)r=el.getBoundingClientRect();var x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.style.transform='perspective(900px) rotateX('+(-y*7).toFixed(2)+'deg) rotateY('+(x*9).toFixed(2)+'deg) translateY(-6px)'});
  el.addEventListener('pointerleave',function(){el.style.transition='transform .5s cubic-bezier(.2,.7,.2,1)';el.style.transform='';r=null})});
}
/* 3D hero scene: starts when idle, pauses off-screen */
var sc=qs('.scene');
if(sc&&!reduce){
 var rig=qs('.rig',sc),tx=-16,ty=6,cx=-16,cy=6,run=false,on=false;
 function loop(){if(!on)return;cx+=(tx-cx)*.08;cy+=(ty-cy)*.08;rig.style.setProperty('--ry',cx.toFixed(2)+'deg');rig.style.setProperty('--rx',cy.toFixed(2)+'deg');requestAnimationFrame(loop)}
 function start(){if(run)return;run=true;sc.classList.add('live');
  if(fine){w.addEventListener('pointermove',function(e){var r=sc.getBoundingClientRect();if(e.clientY>r.bottom+300)return;var x=(e.clientX/w.innerWidth-.5),y=(e.clientY/w.innerHeight-.5);tx=-16+x*22;ty=6-y*12},{passive:true})}
  else{var a=0;setInterval(function(){a+=.04;tx=-16+Math.sin(a)*10;ty=6+Math.cos(a)*4},60)}
  if('IntersectionObserver' in w){new IntersectionObserver(function(es){on=es[0].isIntersecting;if(on)requestAnimationFrame(loop)}).observe(sc)}else{on=true;loop()}}
 (w.requestIdleCallback||function(f){setTimeout(f,900)})(start,{timeout:2000});
}
/* year */
var y=qs('#yr');if(y)y.textContent=new Date().getFullYear();

/* open lead popup form (#lp) on all LetsConnect / Book-a-free-call / Get-a-free-demo CTAs */
(function(){
 var lp=qs('#lp'); if(!lp) return;
 function openLp(){
  if(dr&&dr.classList.contains('open')){dr.classList.remove('open');if(bg)bg.setAttribute('aria-expanded','false')}
  lp.hidden=false;
  requestAnimationFrame(function(){lp.classList.add('on')});
  d.body.style.overflow='hidden';
  var inp=qs('input[name="name"]',lp); if(inp) setTimeout(function(){try{inp.focus()}catch(e){}},80);
 }
 function closeLp(){
  lp.classList.remove('on');
  setTimeout(function(){lp.hidden=true;d.body.style.overflow=''},260);
 }
 qsa('[data-close]',lp).forEach(function(el){el.addEventListener('click',closeLp)});
 d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!lp.hidden)closeLp()});
 d.addEventListener('click',function(e){
  var a=e.target&&e.target.closest?e.target.closest('a,button'):null;
  if(!a||a.closest('#lp')||a.classList.contains('wa-float')) return;
  var href=(a.getAttribute('href')||'').toLowerCase();
  var txt=(a.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
  var isLets=href.indexOf('letsconnect.iamanmolgupta.com')!==-1;
  var isCta=a.classList.contains('btn')&&(/book a free|free demo|free call|book a call|free 15-min/.test(txt));
  if(isLets||isCta){e.preventDefault();openLp()}
 },true);
})();
})();
