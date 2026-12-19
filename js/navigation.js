/* V0.23 — navegação por teclado e apresentação dos HUDs */
(()=>{
const hint=h=>{const d=document.createElement('div');d.className='nav-hint';d.innerHTML=h;return d};
const _dec=decorateModes;decorateModes=function(){
 _dec();const m=$('modal');m.querySelectorAll('.nav-hint').forEach(e=>e.remove());
 if(!['play','training','online'].includes($('overlay').dataset.screen))return;
 const h=hint('<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> selecionar</span>'),footer=m.querySelector('.menu-footer');if(footer)m.insertBefore(h,footer);else m.append(h);
 const f=$('modeButtons').querySelector('.menu-card');if(f)f.focus({preventScroll:true});
};
const _fs=fighterStage;fighterStage=function(i,m,loading=false){
 const el=_fs(i,m,loading);const o=document.createElement('i');o.className='fighter-orn';el.prepend(o);return el;
};
const _csp=characterSelectPage;characterSelectPage=function(){
 _csp();const m=$('modal');m.querySelectorAll('.nav-hint').forEach(e=>e.remove());
 const h=hint('<span><kbd>←</kbd><kbd>→</kbd> trocar lutador</span><span><kbd>Tab</kbd> próximo jogador</span><span><kbd>Enter</kbd> iniciar</span>'),footer=m.querySelector('.menu-footer');if(footer)m.insertBefore(h,footer);else m.append(h);
};
const _ssm=startSelectedMatch;startSelectedMatch=function(){
 _ssm();const l=$('loading'),s=l.querySelector('.match-heading small');if(s)s.textContent='CARREGANDO';
};
document.addEventListener('keydown',e=>{
 const ov=$('overlay');if(ov.hidden||matchLoading)return;const scr=ov.dataset.screen,k=e.key;
 if(['play','training','online'].includes(scr)&&k.startsWith('Arrow')){
  const c=[...$('modeButtons').querySelectorAll('.menu-card')];if(!c.length)return;
  let i=c.indexOf(document.activeElement);if(i<0)i=0;
  const cols=getComputedStyle($('modeButtons')).gridTemplateColumns.split(' ').length||1;
  i+=k==='ArrowRight'?1:k==='ArrowLeft'?-1:k==='ArrowDown'?cols:-cols;
  c[Math.max(0,Math.min(c.length-1,i))].focus();e.preventDefault();e.stopPropagation();
 }else if(scr==='select'){
  const n=matchCount(selectedMode),L=palette.length;
  if(k==='ArrowRight'||k==='ArrowLeft'){selectedFighters[selectingPlayer]=(selectedFighters[selectingPlayer]+(k==='ArrowRight'?1:L-1))%L;characterSelectPage()}
  else if(k==='Tab'){selectingPlayer=(selectingPlayer+(e.shiftKey?n-1:1))%n;characterSelectPage()}
  else if(k==='Enter'){startSelectedMatch()}else return;
  e.preventDefault();e.stopPropagation();
 }
},true);
})();
