/* KAÉM · Motor común de los catálogos: conexión con el servidor, sonidos, imágenes, cinta, categorías y utilidades.
   Un solo lugar para la URL del servidor y las reglas de envío del área metropolitana. */
(function(){
  'use strict';
  var KC = window.KC = {};
  KC.API_URL = "https://kaem-api.kaembeautyhouse.workers.dev";
  var $ = KC.$ = function(id){ return document.getElementById(id); };
  KC.cop = function(n){ return '$' + Math.round(n||0).toLocaleString('es-CO'); };
  var esc = KC.esc = function(v){ return String(v==null?'':v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  /* Nombre para mostrar: si viene TODO en mayúsculas (como se registra en la App) se escribe «Con Iniciales», igual que en Shopify. Uno ya escrito con minúsculas se respeta. */
  KC.titulo = function(n){
    var t = String(n==null?'':n).replace(/\s+/g,' ').trim();
    if(!/[A-ZÀ-Þ]/.test(t) || t !== t.toUpperCase()) return t;
    var MIN = {DE:1,DEL:1,LA:1,LAS:1,EL:1,LOS:1,Y:1,E:1,O:1,CON:1,SIN:1,PARA:1,POR:1,EN:1,A:1,AL:1,UN:1,UNA:1}, SIG = {SPF:1,BB:1,CC:1,HD:1,UV:1,LED:1,PH:1,SOS:1,DD:1,AHA:1,BHA:1,PDRN:1,USB:1,DIY:1}, U = {ML:'ml',G:'g',GR:'g',KG:'kg',MG:'mg',OZ:'oz',CM:'cm',MM:'mm',L:'L'};
    var primero = true, antesNum = false;
    return t.split(/(\s+|[-\/(),])/).map(function(tk){
      if(!/[A-Za-zÀ-ÿ0-9]/.test(tk)) return tk;
      var up = tk.toUpperCase(), m = /^(\d+(?:[.,]\d+)?)(ML|G|GR|KG|MG|OZ|CM|MM|L)$/.exec(up), s;
      if(m) s = m[1] + U[m[2]];
      else if(antesNum && /^(ML|G|GR|KG|MG|OZ|CM|MM)$/.test(up)) s = up === 'GR' ? 'g' : up.toLowerCase();
      else if(SIG[up]) s = up;
      else if(MIN[up] && !primero) s = tk.toLowerCase();
      else s = tk.toLowerCase().replace(/(^|['’])([a-zà-ÿ])/g, function(x,p,c){ return p + c.toUpperCase(); });
      primero = false; antesNum = /^\d+(?:[.,]\d+)?$/.test(up);
      return s;
    }).join('');
  };
  /* ——— Ofertas (Black Friday y otras): las configura KAÉM en la App; el servidor manda { nombre, pct, minimo, hasta, marcas:{MARCA:pct} } y vuelve a calcular todo al recibir el pedido ——— */
  var OF = null, OF_T = 0;
  var sinTil = function(t){ return String(t||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(); };
  var hoyISO = function(){ var d = new Date(), p = function(n){ return (n<10?'0':'') + n; }; return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };
  KC.ofFijar = function(o){
    var hay = o && ((o.pct > 0) || (o.marcas && Object.keys(o.marcas).some(function(k){ return o.marcas[k] > 0; })) || (o.reglas && o.reglas.some(function(r){ return r.p > 0; })));
    OF = (hay && !(o.hasta && hoyISO() > o.hasta) && !(o.desde && hoyISO() < o.desde)) ? o : null;
    return OF;
  };
  KC.ofActiva = function(){ return OF; };
  /* ref = { marca, sku, gid, tipo } (o solo el nombre de la marca). Gana lo más específico: tono > producto > categoría > marca > general. */
  KC.ofRef = function(g, v){ return { marca:g.marca, gid:g.id, tipo:g.tipo, sku:v && v.sku }; };
  KC.ofPct = function(ref){
    if(!OF) return 0;
    var r = (typeof ref === 'string') ? { marca:ref } : (ref || {}), R = OF.reglas || [], i, x;
    var buscar = function(t, ig){ for(i = 0; i < R.length; i++) if(R[i].t === t && ig(R[i].v)) return R[i].p; return null; };
    if(r.sku){ x = buscar('tono', function(v){ return String(v).trim().toUpperCase() === String(r.sku).trim().toUpperCase(); }); if(x !== null) return x; }
    if(r.gid){ x = buscar('prod', function(v){ return sinTil(v) === sinTil(r.gid); }); if(x !== null) return x; }
    if(r.tipo){ x = buscar('cat', function(v){ return sinTil(v) === sinTil(r.tipo); }); if(x !== null) return x; }
    var k = sinTil(r.marca), m = OF.marcas || {};
    for(var n in m) if(sinTil(n) === k) return m[n];
    return OF.pct || 0;
  };
  /* ¿El descuento se aplica a todo sin pedir compra mínima? Solo entonces el precio se muestra ya rebajado. */
  KC.ofSiempre = function(){ return !!OF && !(OF.minimo > 0); };
  KC.ofPrecio = function(precio, ref){ var p = KC.ofPct(ref); return (KC.ofSiempre() && p > 0) ? Math.round(precio*(100-p)/100) : precio; };
  /* Misma cuenta que el servidor: lineas = [{ marca, subtotal }] → { monto, pct, mixto }. Si todas llevan el mismo % se redondea sobre el total; si no, línea por línea. */
  KC.ofDescuento = function(lineas){
    var sub = 0; lineas.forEach(function(l){ sub += l.subtotal; });
    if(!OF || sub <= 0 || sub < (OF.minimo||0)) return { monto:0, pct:0, mixto:false };
    var ps = lineas.map(function(l){ return KC.ofPct(l.ref || l.marca); }), mixto = ps.some(function(p){ return p !== ps[0]; });
    if(!mixto) return { monto: Math.round(sub*ps[0]/100), pct: ps[0], mixto:false };
    var monto = 0; lineas.forEach(function(l,i){ monto += Math.round(l.subtotal*ps[i]/100); });
    return { monto: monto, pct: Math.round(monto*100/sub), mixto:true };
  };
  KC.ofEtq = function(ref){ var p = KC.ofPct(ref); return (KC.ofSiempre() && p > 0) ? '<span class="bf-etq" aria-label="'+p+'% de descuento">−'+p+'%</span>' : ''; };
  /* Tarjeta con varios tonos: el precio más bajo ya rebajado (con el suyo original), el mayor % y si cambia entre tonos */
  KC.ofGrupo = function(g){
    var mejor = null, pmax = 0, pmin = 100, precios = {};
    g.variantes.forEach(function(v){
      var p = KC.ofPct(KC.ofRef(g, v)), n = (KC.ofSiempre() && p > 0) ? Math.round(v.precio*(100-p)/100) : v.precio;
      if(KC.ofSiempre()){ if(p > pmax) pmax = p; if(p < pmin) pmin = p; }
      precios[n] = 1; if(!mejor || n < mejor.nuevo) mejor = { nuevo:n, viejo:v.precio };
    });
    mejor.pct = pmax; mejor.desde = Object.keys(precios).length > 1; mejor.varia = pmax !== pmin;
    return mejor;
  };
  KC.ofEtqG = function(g){ var r = KC.ofGrupo(g); return r.pct > 0 ? '<span class="bf-etq" aria-label="'+r.pct+'% de descuento">'+(r.varia?'hasta ':'')+'−'+r.pct+'%</span>' : ''; };
  /* Marcas con un % distinto al general (para el aviso) */
  KC.ofMarcasEspeciales = function(){ var r = []; if(!OF) return r; var m = OF.marcas || {}; Object.keys(m).forEach(function(n){ if(m[n] !== (OF.pct||0)) r.push({ marca:n, pct:m[n] }); }); (OF.reglas||[]).forEach(function(x){ if(x.t === 'cat' && x.p !== (OF.pct||0)) r.push({ marca:x.e || x.v, pct:x.p }); }); return r; };
  KC.ofFin = function(){ return (OF && OF.hasta) ? new Date(OF.hasta + 'T23:59:59').getTime() : 0; };
  var cuenta = function(ms){
    var s = Math.max(0, Math.floor(ms/1000)), d = Math.floor(s/86400), h = Math.floor(s%86400/3600), m = Math.floor(s%3600/60), x = s%60, p = function(n){ return (n<10?'0':'') + n; };
    return (d ? '<b>'+d+'</b><i>d</i> ' : '') + '<b>'+p(h)+'</b><i>h</i> <b>'+p(m)+'</b><i>m</i> <b>'+p(x)+'</b><i>s</i>';
  };
  /* Aviso de oferta: bloque firma KAÉM, sereno y en español. donde = id del contenedor. Sin oferta vigente se oculta. */
  KC.ofBanner = function(donde){
    var box = $(donde); if(!box) return;
    clearInterval(OF_T);
    if(!OF){ box.innerHTML = ''; box.hidden = true; return; }
    var esp = KC.ofMarcasEspeciales(), mayor = OF.pct || 0;
    if(!mayor){ esp.forEach(function(e){ if(e.pct > mayor) mayor = e.pct; }); (OF.reglas||[]).forEach(function(x){ if(x.p > mayor) mayor = x.p; }); }
    var chips = esp.map(function(e){ return '<span class="bf-chip'+(e.pct ? '' : ' sin')+'"><b>'+esc(KC.titulo(e.marca))+'</b> '+(e.pct ? '−'+e.pct+'%' : 'sin descuento')+'</span>'; }).join('');
    var sel = (OF.reglas||[]).filter(function(x){ return (x.t === 'prod' || x.t === 'tono') && x.p > 0; }).length;
    if(sel) chips += '<span class="bf-chip"><b>Productos seleccionados</b> con descuento especial</span>';
    var cond = OF.minimo > 0 ? 'en compras desde '+KC.cop(OF.minimo) : (OF.pct ? 'en todos los productos' : 'en marcas seleccionadas');
    box.hidden = false;
    box.innerHTML = '<div class="bf" role="note">'
      + '<div class="bf-izq"><span class="bf-tag">'+esc(OF.nombre||'Oferta')+'</span><div class="bf-big" aria-label="'+(OF.pct ? '' : 'Hasta ')+mayor+' % menos">'+(OF.pct ? '' : '<em>Hasta</em>')+'<b>'+mayor+'</b><sup>%</sup><span>menos</span></div></div>'
      + '<div class="bf-der"><p class="bf-t">'+(OF.pct ? 'Descuento ' : 'Descuentos ')+cond+'</p>'
      + (chips ? '<p class="bf-chips">'+(OF.pct ? 'Y además:' : 'Marcas:')+' '+chips+'</p>' : '')
      + (OF.hasta ? '<p class="bf-cd" id="bfCd" aria-live="off"><span>Termina en</span> <span id="bfCdN"></span></p>' : '<p class="bf-s">Por tiempo limitado · el descuento se ve en tu bolsa</p>')
      + '</div>'+(OF.letra === undefined ? '<p class="bf-letra">* Descuento válido únicamente para pagos de contado.</p>' : (OF.letra ? '<p class="bf-letra">'+esc(OF.letra)+'</p>' : ''))+'</div>';
    if(OF.hasta){
      var fin = KC.ofFin(), pintarCd = function(){
        var q = fin - Date.now(), n = $('bfCdN');
        if(q <= 0){ clearInterval(OF_T); KC.ofFijar(null); box.innerHTML = ''; box.hidden = true; if(KC.ofVencio) KC.ofVencio(); return; }
        if(n) n.innerHTML = cuenta(q);
      };
      pintarCd(); OF_T = setInterval(pintarCd, 1000);
    }
  };
  /* Iconos de trazo 1.8 px para formularios y pagos (reemplazan emojis de la interfaz) */
  var svgT = function(p){ return '<svg class="ico-t" viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>'; };
  KC.ICO = {
    caja: svgT('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
    tarjeta: svgT('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>'),
    pin: svgT('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>'),
    banco: svgT('<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
    billete: svgT('<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>'),
    casa: svgT('<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>'),
    camion: svgT('<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'),
    copiar: svgT('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    lupa: svgT('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>'),
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    info: svgT('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6"/>'),
    enlace: svgT('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>')
  };
  /* Botón × para borrar la búsqueda (44×44). Se muestra solo cuando hay texto. */
  KC.limpiadorBusqueda = function(inputId){
    var q = $(inputId); if(!q || q._conX) return; q._conX = true;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'q-x'; b.id = inputId + 'X'; b.setAttribute('aria-label', 'Borrar búsqueda'); b.hidden = !q.value; b.innerHTML = KC.ICO.x;
    q.parentNode.appendChild(b); q.style.paddingRight = '46px';
    q.addEventListener('input', function(){ b.hidden = !q.value; });
    b.addEventListener('click', function(e){ e.preventDefault(); q.value = ''; b.hidden = true; q.dispatchEvent(new Event('input', { bubbles:true })); q.focus(); });
  };
  /* Copiar texto al portapapeles (con respaldo si el navegador no deja) */
  KC.copiar = function(txt, btn, okTxt){
    var ok = function(){ SON.tono(); KC.vibrar(8); if(btn){
      // con dos toques seguidos se conserva el contenido ORIGINAL (no el «¡Copiado!») y solo corre un temporizador
      if(btn._kcHtml === undefined) btn._kcHtml = btn.innerHTML; clearTimeout(btn._kcT);
      btn.classList.add('ok'); btn.textContent = okTxt || '¡Copiado!';
      btn._kcT = setTimeout(function(){ btn.classList.remove('ok'); btn.innerHTML = btn._kcHtml; delete btn._kcHtml; }, 1600);
    } };
    try{ if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(txt).then(ok, function(){ window.prompt('Copia:', txt); }); return; } }catch(e){}
    window.prompt('Copia:', txt);
  };
  KC.guardar = function(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  KC.leer = function(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } };
  KC.vibrar = function(ms){ try{ if(navigator.vibrate) navigator.vibrate(ms); }catch(e){} };
  KC.sinTildes = function(t){ return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,''); };
  KC.pausa = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  KC.CLAVE = (new URLSearchParams(location.search).get('k') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  /* Enlace directo a un producto: ?k=CLAVE&p=SKU abre el catálogo en ese producto */
  KC.SKU_ENLACE = String(new URLSearchParams(location.search).get('p') || '').trim().slice(0, 60);
  KC.enlaceProducto = function(sku){ return location.origin + location.pathname + '?k=' + encodeURIComponent(KC.CLAVE) + '&p=' + encodeURIComponent(sku); };
  /* Una vez abierto el producto del enlace, se quita «p» de la dirección (al recargar no se vuelve a abrir solo) */
  KC.olvidarEnlace = function(){
    if(!KC.SKU_ENLACE) return; KC.SKU_ENLACE = '';
    try{ var u = new URL(location.href); u.searchParams.delete('p'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }catch(e){}
  };
  KC.botonEnlace = function(sku, clase){ return '<button type="button" class="'+(clase||'btn-enlace')+'" data-enlace="'+KC.esc(sku)+'" aria-label="Copiar el enlace directo a este producto">'+KC.ICO.enlace+'<span>Copiar enlace</span></button>'; };
  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-enlace]'); if(!b) return;
    e.preventDefault(); e.stopPropagation();
    KC.copiar(KC.enlaceProducto(b.getAttribute('data-enlace')), b.querySelector('span') || b, '¡Enlace copiado!');
  }, true);

  /* ——— Servidor (Apps Script): reintentos con espera; el pedido lleva llave para que NUNCA se duplique ——— */
  KC.api = function(action, data, idem){
    var intento = 0, enCurso = 0;
    function una(){
      intento++;
      var ctrl = window.AbortController ? new AbortController() : null, t = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 45000);
      return fetch(KC.API_URL, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, redirect:'follow', cache:'no-store',
        signal: ctrl ? ctrl.signal : undefined, body: JSON.stringify({ action:action, data:data, idem:idem||undefined }) })
        .then(function(r){ return r.text(); })
        .then(function(txt){ clearTimeout(t); var j; try{ j=JSON.parse(txt); }catch(e){ throw new Error('respuesta'); } return j; })
        .then(function(j){ if(j && j.enCurso && enCurso<8){ enCurso++; intento--; return KC.pausa(2500).then(una); } return j; })
        .catch(function(e){
          clearTimeout(t);
          var puede = intento < 3 && navigator.onLine !== false && (action !== 'enviarPedidoCatalogo' || !!idem);
          if(puede) return KC.pausa(900*intento + Math.floor(Math.random()*400)).then(una);
          throw e;
        });
    }
    return una();
  };

  /* ——— Avisos ——— */
  KC.aviso = function(msg, ms){ var a=$('aviso'); if(!a) return; a.textContent=msg; a.classList.add('on'); clearTimeout(a._t); a._t=setTimeout(function(){ a.classList.remove('on'); }, ms||Math.min(7000, 2400+msg.length*45)); };

  /* ——— Imágenes: tamaño justo desde la CDN de Shopify (?width=) → buena calidad y carga siempre rápida ——— */
  var esShopify = KC.esShopify = function(u){ return /^https:\/\/cdn\.shopify\.com\//.test(u||''); };
  var im = KC.im = function(u, w){ if(!u) return ''; if(!esShopify(u)) return u; return u + (u.indexOf('?')<0?'?':'&') + 'width=' + w; };
  KC.imgTag = function(u, alt, w, sizes, extra){
    return '<img src="'+esc(im(u,w))+'"'+(esShopify(u)?' srcset="'+[Math.round(w*.6),w,Math.round(w*1.5)].map(function(x){ return esc(im(u,x))+' '+x+'w'; }).join(', ')+'" sizes="'+(sizes||'50vw')+'"':'')+' data-o="'+esc(u)+'" alt="'+esc(alt)+'" decoding="async"'+(extra||'')+'>';
  };
  // Fundido al cargar; si una foto falla se prueba la original y, si tampoco, queda la marca
  document.addEventListener('load', function(e){ if(e.target.tagName==='IMG') e.target.classList.add('lista'); }, true);
  document.addEventListener('error', function(e){
    var t=e.target; if(!t || t.tagName!=='IMG') return;
    var o=t.getAttribute('data-o');
    if(o && !t.getAttribute('data-r')){ t.setAttribute('data-r','1'); t.removeAttribute('srcset'); t.src=o; return; }
    if(t.closest('.tono,.miniaturas,.it')){ t.remove(); return; }
    var box=t.closest('[data-mk]'); if(box){ var s=document.createElement('div'); s.className='vacio'; s.textContent=box.getAttribute('data-mk')||'KAÉM'; t.replaceWith(s); }
  }, true);

  /* ——— Área metropolitana de Bucaramanga (por palabra completa, igual que el servidor: "Gironella" no es Girón) ——— */
  KC.esAreaMetro = function(ciudad){
    var c=String(ciudad||'').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Z\s\/]/g,' ');
    return /\b(BUCARAMANGA|B\s*\/?\s*MANGA|FLORIDA\s*BLANCA|GIRON|PIE\s*DE\s*CUESTA)\b/.test(c);
  };
  KC.CIUDADES = ['Bucaramanga','Floridablanca','Girón','Piedecuesta','Bogotá','Medellín','Cali','Barranquilla','Cartagena','Cúcuta','Pereira','Manizales','Ibagué','Santa Marta','Villavicencio','Pasto','Neiva','Armenia','Montería','Sincelejo','Popayán','Valledupar','Tunja','Soacha','Bello','Itagüí','Envigado','Sabaneta','Soledad','Palmira','Buenaventura','Tuluá','Dosquebradas','Riohacha','Florencia','Yopal','Quibdó','San Gil','Barrancabermeja','Socorro','Málaga','Pamplona','Ocaña','Girardot','Chía','Zipaquirá','Facatativá','Rionegro','Apartadó','Turbo','Maicao','Duitama','Sogamoso','Cartago','Ipiales','Tumaco','Leticia','San Andrés'];
  KC.datalist = function(id){ return '<datalist id="'+id+'">'+KC.CIUDADES.map(function(x){ return '<option value="'+esc(x)+'">'; }).join('')+'</datalist>'; };

  /* ——— Logo: si no carga, se muestra la marca en texto ——— */
  KC.logoRespaldo = function(img){ img.onerror=null; var s=document.createElement('span'); s.className='wm'; s.innerHTML='KAÉM <i>Beauty House</i>'; if(img.parentNode) img.parentNode.replaceChild(s,img); };

  /* ——— Sonidos suaves (se activan con el primer toque; el botón de la cabecera los silencia) ——— */
  var SON = KC.SON = (function(){
    var ctx = null, on = true, ult = 0;
    try{ on = localStorage.getItem('kaem_cat_sonido') !== '0'; }catch(e){}
    function notas(lista, vol){
      if(!on) return;
      try{
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        if(ctx.state === 'suspended') ctx.resume();
        var t0 = ctx.currentTime;
        lista.forEach(function(n){
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.value = n[0];
          g.gain.setValueAtTime(0.0001, t0 + n[1]);
          g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + n[1] + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
          o.connect(g); g.connect(ctx.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.02);
        });
      }catch(e){}
    }
    function libre(ms){ var t = Date.now(); if(t - ult < ms) return false; ult = t; return true; }
    return {
      agregar: function(){ notas([[880,0,.07],[1320,.05,.09]]); },
      quitar:  function(){ notas([[560,0,.09]], .05); },
      tono:    function(){ notas([[1180,0,.05]], .04); },
      tic:     function(){ if(libre(70)) notas([[1500,0,.02]], .025); },
      abrir:   function(){ if(libre(160)) notas([[620,0,.05],[830,.04,.07]], .035); },
      cerrar:  function(){ if(libre(160)) notas([[760,0,.05],[540,.04,.07]], .03); },
      fav:     function(){ notas([[784,0,.06],[1175,.05,.12]], .05); },
      hito:    function(){ notas([[660,0,.1],[880,.09,.1],[1175,.18,.18]]); },
      enviado: function(){ notas([[523,0,.12],[659,.1,.12],[784,.2,.12],[1047,.3,.3]]); },
      error:   function(){ notas([[240,0,.16]], .06); },
      on: function(){ return on; },
      alternar: function(){ on = !on; try{ localStorage.setItem('kaem_cat_sonido', on?'1':'0'); }catch(e){} if(on) notas([[988,0,.08]]); return on; }
    };
  })();
  KC.pintarSonido = function(){
    var b = $('sonido'); if(!b) return;
    b.innerHTML = SON.on()
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
    b.setAttribute('aria-label', SON.on() ? 'Silenciar sonidos' : 'Activar sonidos');
  };

  /* ——— Cinta de beneficios: se arma con las reglas reales que manda el servidor ——— */
  KC.pintarCinta = function(CAT){
    var c = $('cinta'); if(!c || !CAT) return;
    var e = CAT.envio || {}, cop = KC.cop, p = [];
    if(CAT.minimo > 0) p.push('Pedido mínimo <b>'+cop(CAT.minimo)+'</b>'+(CAT.minPorRef>1?' · '+CAT.minPorRef+' un. por referencia':''));
    else p.push('<b>Sin pedido mínimo</b>');
    if(CAT.descuento && CAT.descuento.pct) p.push('<b>'+CAT.descuento.pct+'% de descuento</b>'+(CAT.descuento.minimo>0?' desde '+cop(CAT.descuento.minimo):''));
    if(e.siempreGratis) p.push('Envío gratis a todo el país');
    else {
      if(e.localGratisDesde != null) p.push('Envío gratis en Bucaramanga y área metropolitana desde <b>'+cop(e.localGratisDesde)+'</b>');
      else if(e.amGratis) p.push('Envío gratis en Bucaramanga y área metropolitana');
      p.push('A todo el país desde <b>'+cop(e.gratisDesde)+'</b>');
    }
    c.innerHTML = '✦ ' + p.join(' · ') + ' ✦';
  };

  /* ——— Barra de categorías: flechas en computador y arrastre con el mouse ——— */
  KC.flechasChips = function(){
    var w = document.querySelector('.chips-w'), c = $('chips'); if(!w || !c) return;
    var i = w.querySelector('.ch-f.i'), d = w.querySelector('.ch-f.d');
    function est(){ var max = c.scrollWidth - c.clientWidth; w.classList.toggle('mas-i', c.scrollLeft > 2); w.classList.toggle('mas-d', c.scrollLeft < max - 2); }
    if(!w._lista){
      w._lista = true;
      c.addEventListener('scroll', est, { passive:true }); window.addEventListener('resize', est);
      i.addEventListener('click', function(){ c.scrollBy({ left: -Math.max(160, c.clientWidth*0.7), behavior:'smooth' }); SON.tic(); });
      d.addEventListener('click', function(){ c.scrollBy({ left:  Math.max(160, c.clientWidth*0.7), behavior:'smooth' }); SON.tic(); });
      var x0 = 0, s0 = 0, arr = false, movio = false;
      c.addEventListener('pointerdown', function(e){ if(e.pointerType !== 'mouse') return; arr = true; movio = false; x0 = e.clientX; s0 = c.scrollLeft; });
      window.addEventListener('pointermove', function(e){ if(!arr) return; var dx = e.clientX - x0; if(Math.abs(dx) > 4) movio = true; c.scrollLeft = s0 - dx; });
      window.addEventListener('pointerup', function(){ arr = false; });
      c.addEventListener('click', function(e){ if(movio){ e.stopPropagation(); e.preventDefault(); movio = false; } }, true);
    }
    est(); setTimeout(est, 120);
  };

  /* ——— Bienvenida: una sola vista (logo, eslogan, 3 viñetas y un botón). Solo la primera vez (KC.bienvenida(esDetal, true) la vuelve a mostrar) ——— */
  KC.bienvenida = function(detal, forzar){
    var K = 'kaem_bienvenida_v1';
    try{ if(!forzar && localStorage.getItem(K)) return; }catch(e){}
    if(document.getElementById('bv')) return;
    var I = {
      ver:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
      bolsa:'<svg viewBox="0 0 24 24"><path d="M6 7h12l1.2 13H4.8z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/></svg>',
      enviar:'<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>'
    };
    var P = detal ? [
      ['ver', 'Elige lo que te encanta', 'Fotos, tonos y cómo se usa cada producto.'],
      ['bolsa', 'Agrégalo a tu bolsa', 'Escoge tu tono y la cantidad; puedes cambiarlo antes de enviar.'],
      ['enviar', 'Envía tu pedido', 'Te confirmamos todo por WhatsApp antes de cobrarte.']
    ] : [
      ['ver', 'Mira lo disponible hoy', 'Cada referencia con su foto, sus tonos y tu precio. Busca o filtra por marca.'],
      ['bolsa', 'Arma tu pedido', 'Tonos y cantidades, con carga rápida de 6 y 12 unidades.'],
      ['enviar', 'Envíalo y listo', 'Confirmamos disponibilidad y pago antes de despachar.']
    ];
    var d = document.createElement('div'); d.className = 'bv'; d.id = 'bv'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Te damos la bienvenida a KAÉM');
    d.innerHTML = '<div class="bv-c"><img class="bv-logo" src="logo.png" alt="KAÉM Beauty House" onerror="KC.logoRespaldo(this)"><p class="bv-esl">Donde la belleza inspira confianza.</p>'
      + '<ul class="bv-l">' + P.map(function(p){ return '<li>' + I[p[0]] + '<div><b class="bv-t">' + p[1] + '</b><span>' + p[2] + '</span></div></li>'; }).join('') + '</ul>'
      + '<button type="button" class="bv-b">Explorar catálogo</button></div>';
    document.body.appendChild(d); document.documentElement.classList.add('bv-abierta');
    function cerrar(){ try{ localStorage.setItem(K, '1'); }catch(e){} d.classList.remove('on'); document.documentElement.classList.remove('bv-abierta'); document.removeEventListener('keydown', tecla); setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, 280); }
    function tecla(e){ if(e.key === 'Escape') cerrar(); }
    d.querySelector('.bv-b').addEventListener('click', function(){ KC.vibrar(6); cerrar(); });
    d.addEventListener('click', function(e){ if(e.target === d) cerrar(); });
    document.addEventListener('keydown', tecla);
    requestAnimationFrame(function(){ d.classList.add('on'); var cc=d.querySelector('.bv-c'); cc.setAttribute('tabindex','-1'); cc.style.outline='none'; cc.focus({ preventScroll:true }); });
  };
})();
