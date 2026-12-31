(function(){
  var hdr=document.getElementById('hdr');
  function onScroll(){if(hdr)hdr.classList.toggle('solid',scrollY>40)}
  addEventListener('scroll',onScroll,{passive:true});onScroll();
  var pns=document.querySelectorAll('.pn');
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.25});
    pns.forEach(function(p){io.observe(p)});
  } else pns.forEach(function(p){p.classList.add('in')});
  var FILMS={
    drone:{src:'/media/v6/drone-ad-1080.mp4',sm:'/media/v6/drone-ad-720.mp4',poster:'/media/v6/drone-ad-poster.jpg',note:'NSKO Carrier · Concept film · 3D visualisation'},
    vigie:{src:'/media/v6/vigie-ad-1080.mp4',sm:'/media/v6/vigie-ad-720.mp4',poster:'/media/v6/vigie-ad-poster.jpg',note:'NSKO Vigie · Simulated data · Concept scenes'}
  };
  var dlg=document.getElementById('film'),v=document.getElementById('film-v'),note=document.getElementById('film-note');
  document.querySelectorAll('[data-film]').forEach(function(b){
    b.addEventListener('click',function(){
      var f=FILMS[b.getAttribute('data-film')];if(!f||!dlg)return;
      v.poster=f.poster;v.src=innerWidth<800?f.sm:f.src;note.textContent=f.note;
      if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
      var p=v.play();if(p&&p.catch)p.catch(function(){});
    });
  });
  function close(){v.pause();v.removeAttribute('src');v.load();if(dlg.close)dlg.close();else dlg.removeAttribute('open')}
  if(dlg){document.getElementById('film-x').addEventListener('click',close);dlg.addEventListener('cancel',function(e){e.preventDefault();close()});dlg.addEventListener('click',function(e){if(e.target===dlg)close()})}
})();
