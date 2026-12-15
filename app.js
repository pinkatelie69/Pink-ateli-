const SHIPPING_FEE = null; // valor do frete; null = a definir
let step = "bag";
let loginNext = "co";
const BAG_SVG = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 11h20l1.2 17H4.8z"/><path d="M11 11V9a5 5 0 0 1 10 0v2"/></svg>';
/* ===== Supabase: login, produtos, estoque e pedidos =====
   A chave abaixo é a chave PÚBLICA (anon): ela pode ficar no código. A segurança vem das regras (RLS) do banco.
   As chaves secretas da InfinitePay ficam só nos segredos das Edge Functions, dentro do Supabase. */
const SUPABASE_URL = "https://vodygkfhccmshxebrohi.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZvZHlna2ZoY2Ntc2h4ZWJyb2hpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzMxOTQsImV4cCI6MjExMjQwOTE5NH0.bQAHyM5hrp-fB_mWHsU64PYTyy8EkOr-iCfWgM5jn_k";
const SITE_URL = location.origin + "/";
let sb;
try {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
} catch(e) {
  // Sem Supabase (bloqueado ou sem internet): o site continua abrindo, só sem contas e sem o banco de dados.
  console.error("Supabase indisponível neste ambiente:", e);
  const off = () => Promise.resolve({data:null, error:{message:"offline", code:"network"}});
  const chain = () => { const c = {}; ["select","insert","update","delete","eq","order","limit"].forEach(m => { c[m] = () => c; }); c.maybeSingle = off; c.then = (a, b) => off().then(a, b); return c; };
  sb = { auth:{ onAuthStateChange(cb){ setTimeout(() => cb("INITIAL_SESSION", null), 0); return {data:{subscription:{unsubscribe(){}}}}; }, signOut:off, signUp:off, signInWithPassword:off, resetPasswordForEmail:off, updateUser:off },
    from:() => chain(), rpc:off, functions:{invoke:off}, storage:{from:() => ({upload:off, getPublicUrl:() => ({data:{publicUrl:""}})})} };
}
const rpcMsg = (err, d) => (err && (err.code === "P0001" || err.local)) ? err.message : d;
const E = () => [5,5,5,5]; // estoque de exemplo: P, M, G, GG
const DEFAULTS = [
  {id:"ombreira", name:"Ombreira interestelar", price:349.9, cat:"macrame", img:"@ombreira", cores:[{n:"Preto e prata", h:"#2A2A2A", e:E()}]},
  {id:"aurora", name:"Vestido Aurora", price:289.9, cores:[{n:"Rosé", h:"#D9B5A8", e:E()}, {n:"Preto", h:"#2A2A2A", e:E()}, {n:"Verde", h:"#6B7A3A", e:E()}]},
  {id:"linho", name:"Blusa de linho", price:149.9, cores:[{n:"Areia", h:"#E8D3C6", e:E()}, {n:"Branco", h:"#F4F1EC", e:E()}, {n:"Terracota", h:"#B98577", e:E()}]},
  {id:"plisse", name:"Saia plissada", price:179.9, cores:[{n:"Terracota", h:"#B98577", e:E()}, {n:"Preto", h:"#2A2A2A", e:E()}]},
  {id:"alfaiataria", name:"Conjunto alfaiataria", price:419.9, cores:[{n:"Bege", h:"#CDB8B0", e:E()}, {n:"Preto", h:"#2A2A2A", e:E()}]},
  {id:"cetim", name:"Camisa de cetim", price:199.9, cores:[{n:"Cacau", h:"#A87F72", e:E()}, {n:"Rosé", h:"#EAC9C1", e:E()}, {n:"Branco", h:"#F4F1EC", e:E()}]},
  {id:"pantalona", name:"Calça pantalona", price:229.9, cores:[{n:"Rosé", h:"#EAC9C1", e:E()}, {n:"Preto", h:"#2A2A2A", e:E()}]}
];
const mem = {};
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e) { return k in mem ? mem[k] : d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) { mem[k] = v; } };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
let PRODUCTS = [];
let catalogLoaded = false, usingExamples = false;
const withImg = p => ({...p, img: p.img === "@ombreira" ? window.FOTO_OMBREIRA : p.img});
const catKey = label => Object.keys(CATS).find(k => CATS[k] === label) || "costura";
async function loadCatalog(){
  try {
    const [pr, co, va] = await Promise.all([
      sb.from("products").select("*").order("created_at", {ascending:false}),
      sb.from("product_colors").select("*").order("sort_order"),
      sb.from("product_variants").select("*")
    ]);
    const bad = pr.error || co.error || va.error; if (bad) throw bad;
    if (!pr.data.length) { PRODUCTS = DEFAULTS.map(withImg); usingExamples = true; }
    else {
      const stock = new Map(va.data.map(v => [v.product_id + "|" + v.color + "|" + v.size, v.stock_quantity]));
      PRODUCTS = pr.data.map(r => {
        const cores = co.data.filter(c => c.product_id === r.id).map(c => ({n:c.color, h:c.hex || "#C08B7E", fotos:c.photos || [], e:SIZES.map(s => stock.get(r.id + "|" + c.color + "|" + s) || 0)}));
        if (!cores.length) cores.push({n:"Única", h:"#C08B7E", fotos:[], e:[0,0,0,0]});
        return {id:r.id, name:r.name, desc:r.description || "", price:Number(r.price), cat:catKey(r.category), active:r.active, img:r.image_url || "", cores};
      });
      usingExamples = false;
    }
  } catch(e) { console.error(e); PRODUCTS = DEFAULTS.map(withImg); usingExamples = true; }
  const base = cart.length ? cart : savedCart;
  cart = base.filter(c => find(c.id) && SIZES.includes(c.size) && c.qty > 0).map(c => {
    const p = find(c.id), cor = p.cores.some(x => x.n === c.cor) ? c.cor : p.cores[0].n, co = p.cores.find(x => x.n === cor);
    return {...c, cor, qty:Math.min(c.qty, (co.e || [])[SIZES.indexOf(c.size)] || 0)};
  }).filter(c => c.qty > 0);
  catalogLoaded = true; drawGrid(); render();
}
const SIZES = ["P","M","G","GG"];
const brl = n => n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
let cart = [], savedCart = [];
try { savedCart = JSON.parse(localStorage.getItem("nosso-atelie-cart") || "[]"); } catch(e) { savedCart = []; }
if (!Array.isArray(savedCart)) savedCart = [];
const $ = id => document.getElementById(id);
const find = id => PRODUCTS.find(p => p.id === id);

function save(){ if (!catalogLoaded) return; try { localStorage.setItem("nosso-atelie-cart", JSON.stringify(cart)); } catch(e) {} }

function totalStock(p){ return p.cores.reduce((t,c) => t + (c.e || []).reduce((a,b) => a + (+b || 0), 0), 0); }
const picsOf = (p, ci) => { const c = p.cores[ci] || p.cores[0]; return c.fotos && c.fotos.length ? c.fotos : (p.img ? [p.img] : []); };
const colorOut = (p, ci) => SIZES.every(s => avail(p, ci, s) <= 0);
function cartPic(p, name){ const i = Math.max(0, p.cores.findIndex(x => x.n === name)); return picsOf(p, i)[0] || ""; }
const PEN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
let isAdm = false, slidesReady = false;
let catFilter = "";
const CATS = {costura:"Costura", croche:"Crochê", macrame:"Macramê", abada:"Customização de abadá"};
const catOf = p => p.cat || "costura";
function drawGrid(){
  if (slidesReady) drawSlides();
  const shown = PRODUCTS.filter(p => p.active !== false || isAdm), list = catFilter ? shown.filter(p => catOf(p) === catFilter) : shown;
  $("gtitle").textContent = catFilter ? "As peças · " + CATS[catFilter] : "As peças";
  $("gall").hidden = !catFilter;
  $("grid").innerHTML = list.length ? list.map(p => { const out = totalStock(p) <= 0, pic = picsOf(p, 0)[0]; return '<div class="iw"><button class="item' + (out ? ' out' : '') + '" type="button" data-open="' + esc(p.id) + '">' + '<span class="pw">' + (pic ? '<img class="swatch" alt="" src="' + pic + '">' : '<span class="swatch" style="background:' + esc(p.cores[0].h) + '"></span>') + '</span>' + '<span class="nm">' + esc(p.name) + '</span><span class="price">' + brl(p.price) + (out ? ' · <b class="so">Sem estoque</b>' : '') + '</span></button>' + (isAdm ? '<button class="pen" type="button" data-pen="' + esc(p.id) + '" aria-label="Editar ' + esc(p.name) + '">' + PEN_SVG + '</button>' : '') + '</div>'; }).join("") : '<p class="note">' + (catalogLoaded ? "Em breve, novas peças desta categoria." : "Carregando as peças…") + '</p>';
}
drawGrid();

const WHATSAPP = "5581984422869"; // número da loja com DDI e DDD, só dígitos
// link: endereço público da foto do modelo (ex.: https://seudominio.com.br/abadas/modelo-1.jpg). Quando preenchido, vai na mensagem do WhatsApp.
const ABADAS = [
  {nome:"Modelo 1", foto:"", cor:"#FFAE1F"},
  {nome:"Modelo 2", foto:"", cor:"#DC1440"},
  {nome:"Modelo 3", foto:"", cor:"#2A8BF2"},
  {nome:"Modelo 4", foto:"", cor:"#FF2D55"},
  {nome:"Modelo 5", foto:"", cor:"#FFAE1F"}
];
let abSel = -1;
const waLink = msg => "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg);
function paintAbada(){
  [...$("abgrid").children].forEach((b, i) => b.setAttribute("aria-pressed", i === abSel));
  const go = $("abgo");
  if (abSel < 0) { go.setAttribute("aria-disabled", "true"); go.textContent = "Escolha um modelo"; go.href = "#"; }
  else { go.setAttribute("aria-disabled", "false"); go.textContent = "Quero o " + ABADAS[abSel].nome + " · WhatsApp"; go.href = waLink("Olá, vim pelo site e gostaria de finalizar minha compra.\n\nModelo escolhido: " + ABADAS[abSel].nome + (ABADAS[abSel].link ? "\nFoto do modelo: " + ABADAS[abSel].link : "")); }
}
$("abgrid").innerHTML = ABADAS.map((m, i) => '<button class="mod" type="button" data-m="' + i + '" aria-pressed="false"><span class="ph2" style="background-color:' + m.cor + (m.foto ? ';background-image:url(' + m.foto + ')' : '') + '">' + (m.foto ? '' : 'Foto em breve') + '</span><span class="nm2">' + m.nome + '</span></button>').join("");
$("abgrid").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; abSel = abSel === +b.dataset.m ? -1 : +b.dataset.m; paintAbada(); });
$("abgo").addEventListener("click", e => { if (abSel < 0) e.preventDefault(); });
$("abalt").href = waLink("Olá, vim pelo site e gostaria de finalizar minha compra.\n\nQuero a customização de um abadá e gostaria de explicar minha ideia.");
function openAbada(){
  abSel = -1; paintAbada();
  if (window.FOTO_ABADA) { $("abcover").src = window.FOTO_ABADA; $("abcover").hidden = false; }
  $("abov").hidden = false; $("abov").scrollTop = 0; $("abclose").focus();
}
function closeAbada(){ $("abov").hidden = true; }
$("abclose").addEventListener("click", closeAbada);
$("mabada").addEventListener("click", () => { closeMenu(); openAbada(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("abov").hidden) closeAbada(); });
paintAbada();
function openMenu(){ $("mwa").hidden = true; $("mov").hidden = false; $("mclose").focus(); }
function closeMenu(){ $("mov").hidden = true; }
function showCat(c){ catFilter = c; drawGrid(); closeMenu(); $("colecao").scrollIntoView({behavior:"smooth"}); }
$("menubtn").addEventListener("click", openMenu);
$("mclose").addEventListener("click", closeMenu);
$("mov").addEventListener("click", e => { if (e.target === $("mov")) { closeMenu(); return; } const b = e.target.closest("[data-cat]"); if (b) showCat(b.dataset.cat); });
$("gall").addEventListener("click", () => { catFilter = ""; drawGrid(); });

document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("mov").hidden) closeMenu(); });

function addToCart(id, size, cor, q){
  const hit = cart.find(c => c.id === id && c.size === size && c.cor === cor);
  if (hit) hit.qty += q; else cart.push({id, size, cor, qty:q});
  render();
}
function avail(p, ci, size){
  const st = (p.cores[ci].e || [])[SIZES.indexOf(size)] || 0;
  const inBag = cart.filter(c => c.id === p.id && c.cor === p.cores[ci].n && c.size === size).reduce((t,c) => t + c.qty, 0);
  return Math.max(0, st - inBag);
}
let sel = null;
function paintSheet(){
  const p = find(sel.id), c = p.cores[sel.cor];
  $("scn").textContent = c.n;
  const pics = picsOf(p, sel.cor);
  if (sel.gc !== sel.cor) {
    sel.gc = sel.cor;
    $("gtrack").innerHTML = pics.length ? pics.map(f => '<img class="gslide" alt="' + esc(p.name) + '" src="' + f + '">').join("") : '<div class="gslide" style="background:' + esc(c.h) + '"></div>';
    $("gtrack").scrollLeft = 0; $("pcount").textContent = "1/" + Math.max(1, pics.length); $("pcount").hidden = pics.length < 2;
  }
  [...$("scores").children].forEach((b,i) => { b.setAttribute("aria-pressed", i === sel.cor); b.classList.toggle("out", colorOut(p, i)); });
  if (sel.size && avail(p, sel.cor, sel.size) <= 0) sel.size = "";
  [...$("ssizes").children].forEach(b => { const none = avail(p, sel.cor, b.dataset.s) <= 0; b.disabled = none; b.classList.toggle("out", none); b.setAttribute("aria-pressed", b.dataset.s === sel.size); });
  const any = SIZES.some(s => avail(p, sel.cor, s) > 0);
  $("snostock").hidden = any; $("pgal").classList.toggle("out", !any); $("sadd").disabled = !any; $("sbuy").disabled = !any;
  if (sel.size) sel.q = Math.min(sel.q, avail(p, sel.cor, sel.size));
  $("sqty").textContent = sel.q;
  $("stot").textContent = "Total: " + brl(p.price * sel.q);
}
function openSheet(id){
  const p = find(id); if (!p) return;
  sel = {id, cor:0, pic:0, gc:-1, size:"", q:1};
  $("sname").textContent = p.name; $("sdesc").textContent = p.desc || ""; $("sdesc").hidden = !p.desc; $("sprice").textContent = brl(p.price);
  $("scores").innerHTML = p.cores.map((c,i) => { const ph = picsOf(p, i)[0]; return '<button type="button" class="xo' + (ph ? ' cph' : '') + '" data-c="' + i + '" aria-label="' + esc(c.n) + '" style="background:' + (ph ? 'url(' + ph + ') center/cover, ' : '') + c.h + '"></button>'; }).join("");
  $("ssizes").innerHTML = SIZES.map(s => '<button class="chip xo" type="button" data-s="' + s + '">' + s + '</button>').join("");
  $("serr").hidden = true; $("spen").hidden = !isAdm; $("spen").innerHTML = PEN_SVG; $("spen").dataset.pen = id; $("saddt").textContent = "Sacola";
  $("schat").href = waLink("Olá, vim pelo site e tenho uma dúvida sobre: " + p.name);
  if (typeof reviewsFor === "function") reviewsFor(id);
  paintSheet(); $("sov").hidden = false; $("sclose").focus();
}
function closeSheet(){ $("sov").hidden = true; }
function sheetItem(){
  if (!sel.size) { $("serr").hidden = false; return false; }
  const p = find(sel.id);
  addToCart(sel.id, sel.size, p.cores[sel.cor].n, sel.q);
  return true;
}
document.addEventListener("click", e => { const pen = e.target.closest("[data-pen]"); if (pen) { editPiece(pen.dataset.pen); return; } const b = e.target.closest("[data-open]"); if (b) openSheet(b.dataset.open); });
$("scores").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) { sel.cor = +b.dataset.c; sel.pic = 0; paintSheet(); } });

$("ssizes").addEventListener("click", e => { const b = e.target.closest("[data-s]"); if (b) { sel.size = b.dataset.s; $("serr").hidden = true; paintSheet(); } });
$("sminus").addEventListener("click", () => { sel.q = Math.max(1, sel.q - 1); paintSheet(); });
$("splus").addEventListener("click", () => { const p = find(sel.id); const mx = sel.size ? avail(p, sel.cor, sel.size) : 10; sel.q = Math.max(1, Math.min(10, mx, sel.q + 1)); paintSheet(); });
$("sadd").addEventListener("click", () => { if (sheetItem()) { $("saddt").textContent = "Adicionado ✓"; setTimeout(closeSheet, 700); } });
$("sbuy").addEventListener("click", () => {
  if (!sheetItem()) return;
  closeSheet(); openCart();
  if (user) { fillCheckout(); setStep("co"); } else { loginNext = "co"; setStep("login"); }
});
$("sclose").addEventListener("click", closeSheet);
$("sbag").addEventListener("click", () => { closeSheet(); openCart(); });
$("gtrack").addEventListener("scroll", () => { const t = $("gtrack"), n = t.children.length; if (n > 1) $("pcount").textContent = (Math.round(t.scrollLeft / t.clientWidth) + 1) + "/" + n; });
$("sov").addEventListener("click", e => { if (e.target === $("sov")) closeSheet(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sov").hidden) closeSheet(); });

function total(){ return cart.reduce((t,c) => t + find(c.id).price * c.qty, 0); }
function count(){ return cart.reduce((t,c) => t + c.qty, 0); }

function render(){
  cart = cart.filter(c => { const p = find(c.id); return p && p.cores.some(x => x.n === c.cor); });
  save();
  const n = count();
  $("cnt").textContent = n; $("scnt").textContent = n; $("open").setAttribute("aria-label", "Abrir sacola, " + n + (n === 1 ? " item" : " itens"));
  $("bar").hidden = n === 0 || !$("ov").hidden; document.body.classList.toggle("hasbar", !$("bar").hidden);
  $("barn").innerHTML = BAG_SVG + "<span class=\"bn\">" + n + "</span>"; $("bar").setAttribute("aria-label", "Abrir sacola, " + n + (n === 1 ? " item" : " itens") + ", total " + brl(total()));
  $("bart").textContent = brl(total());
  $("items").innerHTML = cart.length ? cart.map((c,i) => {
    const p = find(c.id);
    return `<div class="ci">${cartPic(p, c.cor) ? `<img class="cth" alt="" src="${cartPic(p, c.cor)}">` : `<span class="cth" style="background:${p.cores.find(x => x.n === c.cor).h}"></span>`}
      <div class="cm"><span class="cn">${esc(p.name)}</span><span class="cv">${esc(c.cor)}, ${c.size}</span>
      <div class="cb"><span class="cp">${brl(p.price * c.qty)}</span><div class="qty"><button type="button" data-q="${i}" data-d="-1" aria-label="Diminuir">−</button><span>${c.qty}</span><button type="button" data-q="${i}" data-d="1" aria-label="Aumentar">+</button></div></div>
      ${c.qty > 1 ? `<small>${brl(p.price)} cada</small>` : ""}<button class="rm" type="button" data-r="${i}">Remover</button></div></div>`;
  }).join("") : "<p class=\"note\">Sua sacola está vazia. Escolha uma peça para começar.</p>";
  if (!cart.length && (step === "co" || step === "login")) step = "bag";
  $("items").hidden = step !== "bag";
  $("form").hidden = step !== "bag" || cart.length === 0;
  $("co").hidden = step !== "co";
  $("login").hidden = step !== "login";
  $("perfil").hidden = step !== "perfil";
  $("recup").hidden = step !== "recup";
  $("nova").hidden = step !== "nova";
  $("admin").hidden = step !== "admin";
  $("ped").hidden = step !== "ped";
  $("ct").textContent = {bag:"Sua sacola", login:"Entrar", co:"Finalizar pedido", perfil:"Minha conta", recup:"Recuperar senha", admin:"Administração", ped:"Meus pedidos", nova:"Nova senha"}[step];
  $("sub").textContent = brl(total());
  $("sub2").textContent = brl(total());
  $("frete").textContent = SHIPPING_FEE === null ? "A definir" : brl(SHIPPING_FEE);
}

$("items").addEventListener("click", e => {
  const q = e.target.closest("[data-q]"), r = e.target.closest("[data-r]");
  if (q) { const c = cart[+q.dataset.q], p = find(c.id), ci = p.cores.findIndex(x => x.n === c.cor), st = ci < 0 ? 0 : ((p.cores[ci].e || [])[SIZES.indexOf(c.size)] || 0); c.qty = Math.min(st, c.qty + +q.dataset.d); if (c.qty < 1) cart.splice(+q.dataset.q, 1); }
  if (r) cart.splice(+r.dataset.r, 1);
  render();
});
const digits = s => s.replace(/\D/g,"");
function maskCpf(s){ const v = digits(s).slice(0,11); let o = v.slice(0,3); if (v.length > 3) o += "." + v.slice(3,6); if (v.length > 6) o += "." + v.slice(6,9); if (v.length > 9) o += "-" + v.slice(9); return o; }

const NOTES = {
  pix: "Depois que o frete for informado, você paga por Pix na página segura da InfinitePay.",
  credito: "Depois que o frete for informado, você paga com cartão de crédito na página segura da InfinitePay e escolhe o parcelamento lá.",
  debito: "Depois que o frete for informado, você paga com cartão de débito na página segura da InfinitePay."
};
function payNote(){ $("pgnote").textContent = NOTES[document.querySelector('input[name="pg"]:checked').value]; }
document.querySelectorAll('input[name="pg"]').forEach(r => r.addEventListener("change", payNote));
payNote();
function setStep(s){ if (s === "admin" && !isAdmin()) s = "bag"; step = s; $("err").hidden = true; render(); document.querySelector(".panel").scrollTop = 0; }
$("go").addEventListener("click", () => { if (user) { fillCheckout(); setStep("co"); } else { loginNext = "co"; setStep("login"); } });
$("back").addEventListener("click", () => setStep("bag"));
$("pay").addEventListener("click", async () => {
  if (!user) return setStep("login");
  const fail = (id, m) => { const err = $("err"); err.textContent = m; err.hidden = false; $(id).focus(); };
  if (!user.cep || !user.rua || !user.num) return fail("chg", "Complete seu endereço de entrega.");
  if (!cart.length) return;
  $("pay").disabled = true;
  let o;
  try { o = await createOrder(); } catch(err) { console.error(err); $("pay").disabled = false; if (err && err.code === "P0001") loadCatalog(); return fail("pay", rpcMsg(err, "Não foi possível enviar o pedido. Tente de novo.")); }
  $("pay").disabled = false;
  cart = []; render(); openOrder(o);
});

function openCart(){ $("ov").hidden = false; $("bar").hidden = true; $("close").focus(); }
function closeCart(){ $("ov").hidden = true; render(); }
$("open").addEventListener("click", openCart);
$("bar").addEventListener("click", openCart);
$("close").addEventListener("click", closeCart);
$("ov").addEventListener("click", e => { if (e.target === $("ov")) closeCart(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("ov").hidden) closeCart(); });

/* Conta da cliente: Supabase Auth + tabela "profiles". */
let user = null, signingUp = false, returnHandled = false;
const P2U = r => ({nome:r.full_name || "", foto:r.photo || "", cpf:r.cpf || "", tel:r.phone || "", cep:r.cep || "", rua:r.street || "", num:r.number || "", comp:r.complement || "", bairro:r.neighborhood || "", cidade:r.city || "", uf:r.state || "", pontos:r.points || 0, role:r.role || "customer"});
async function saveUser(u){
  if (!u || !u.uid) return false;
  const {error} = await sb.from("profiles").update({full_name:u.nome, photo:u.foto || "", cpf:u.cpf || "", phone:u.tel || "", cep:u.cep || "", street:u.rua || "", number:u.num || "", complement:u.comp || "", neighborhood:u.bairro || "", city:u.cidade || "", state:(u.uf || "").toUpperCase().slice(0, 2)}).eq("id", u.uid);
  if (error) console.error(error);
  return !error;
}
async function loadProfile(su){
  let u = null;
  try { const {data, error} = await sb.from("profiles").select("*").eq("id", su.id).maybeSingle(); if (error) throw error; if (data) u = P2U(data); } catch(e) { console.error(e); }
  if (!u) u = {nome:"", foto:"", cpf:"", tel:"", cep:"", rua:"", num:"", comp:"", bairro:"", cidade:"", uf:"", pontos:0, role:"customer"};
  return {...u, uid:su.id, email:su.email, verified:!!su.email_confirmed_at};
}
const authMsg = err => {
  const c = String((err && err.code) || ""), m = String((err && err.message) || "").toLowerCase();
  if (c === "user_already_exists" || m.includes("already registered")) return "Já existe uma conta com este e-mail. Use a aba Entrar.";
  if (c === "invalid_credentials" || m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (c === "email_not_confirmed" || m.includes("not confirmed")) return "Confirme seu e-mail pelo link que enviamos e depois entre.";
  if (c === "weak_password" || m.includes("password should")) return "Escolha uma senha mais forte (mínimo 6 caracteres).";
  if (c.includes("rate_limit") || m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Tente de novo em alguns minutos.";
  if (c === "validation_failed" || m.includes("invalid email")) return "Digite um e-mail válido.";
  if (c === "network" || m.includes("fetch") || m.includes("network")) return "Sem conexão. Tente de novo.";
  return "Não foi possível concluir. Tente de novo.";
};
sb.auth.onAuthStateChange((ev, session) => {
  // não chamar o Supabase direto aqui dentro: adiar evita travar a biblioteca
  setTimeout(async () => {
    if (signingUp) return;
    user = session ? await loadProfile(session.user) : null;
    paintUser();
    if (ev === "PASSWORD_RECOVERY") { openCart(); setStep("nova"); }
    else if (ev === "INITIAL_SESSION") maybeOpenReturn();
  }, 0);
});
$("ngo").addEventListener("click", async () => {
  const p1 = $("nsenha").value, p2 = $("nsenha2").value;
  const bad = m => { $("nerr").textContent = m; $("nerr").hidden = false; };
  if (p1.length < 6) return bad("A senha precisa ter no mínimo 6 caracteres.");
  if (p1 !== p2) return bad("As senhas não são iguais.");
  $("ngo").disabled = true;
  const {error} = await sb.auth.updateUser({password:p1});
  $("ngo").disabled = false;
  if (error) return bad(authMsg(error));
  $("nerr").hidden = true; $("nsenha").value = ""; $("nsenha2").value = "";
  if (user) openProfile(); else setStep("bag");
});
function setAvatar(el, u){
  const ok = u.foto && u.foto.startsWith("data:image/jpeg;base64,");
  el.style.backgroundImage = ok ? 'url("' + u.foto + '")' : "";
  el.textContent = ok ? "" : (u.nome || "?").trim().charAt(0).toUpperCase();
}
function paintUser(){
  isAdm = isAdmin(); drawGrid();
  $("aic").hidden = !!user; $("hav").hidden = !user;
  $("acct").setAttribute("aria-label", user ? "Minha conta" : "Entrar");
  if (user) setAvatar($("hav"), user);
}
const CK = ["cpf","tel","cep","rua","num","comp","bairro","cidade","uf"];
function fillCheckout(){
  if (!user) return;
  $("hello").textContent = "Olá, " + user.nome.split(" ")[0] + " · " + (user.pontos || 0) + " pontos";
  $("addr").textContent = [user.rua + ", " + user.num + (user.comp ? " – " + user.comp : ""), user.bairro, user.cidade + "/" + user.uf, "CEP " + user.cep].join(" · ");
}
const PF = [["nome","Nome completo"],["cpf","CPF"],["tel","Celular"],["cep","CEP"],["rua","Rua"],["num","Número"],["comp","Complemento"],["bairro","Bairro"],["cidade","Cidade"],["uf","UF"]];
$("pfields").innerHTML = PF.map(([k,l]) => '<label for="p' + k + '">' + l + '</label><input id="p' + k + '">').join("");
$("lextra").innerHTML = '<h3 class="serif sec">Dados para entrega</h3>' + PF.slice(1).map(([k,l]) => '<label for="l' + k + '">' + l + '</label><input id="l' + k + '"' + (k === "uf" ? ' maxlength="2"' : "") + '>').join("");
$("lcpf").addEventListener("input", e => { e.target.value = maskCpf(e.target.value); });
$("lcep").addEventListener("input", e => { let v = digits(e.target.value).slice(0,8); if (v.length > 5) v = v.slice(0,5) + "-" + v.slice(5); e.target.value = v; });
$("pcpf").addEventListener("input", e => { e.target.value = maskCpf(e.target.value); });
$("pcep").addEventListener("input", e => { let v = digits(e.target.value).slice(0,8); if (v.length > 5) v = v.slice(0,5) + "-" + v.slice(5); e.target.value = v; });
$("puf").maxLength = 2;
function openProfile(){
  PF.forEach(([k]) => { $("p" + k).value = user[k] || ""; });
  $("pemail").value = user.email; $("ppts").textContent = user.pontos || 0; setAvatar($("pav"), user); $("pmsg").hidden = true; $("padm").hidden = !isAdmin();
  if (user.email === ADMIN_EMAIL && user.role !== "admin") { $("pmsg").textContent = "Para liberar o painel admin, confirme seu e-mail pelo link que enviamos e depois entre de novo."; $("pmsg").hidden = false; }
  setStep("perfil");
}
$("acct").addEventListener("click", () => { openCart(); if (user) openProfile(); else { loginNext = "perfil"; setStep("login"); } });
$("pback").addEventListener("click", () => setStep("bag"));
$("chg").addEventListener("click", () => { if (user) openProfile(); });
$("lback").addEventListener("click", () => setStep("bag"));
$("psave").addEventListener("click", async () => {
  const nome = $("pnome").value.trim();
  if (!nome) { $("pnome").focus(); return; }
  PF.forEach(([k]) => { user[k] = $(`p${k}`).value.trim(); });
  const ok = await saveUser(user); paintUser(); fillCheckout();
  $("pmsg").textContent = ok ? "Dados salvos." : "Não foi possível salvar. Tente de novo."; $("pmsg").hidden = false;
});
$("psair").addEventListener("click", () => { sb.auth.signOut().catch(e => console.error(e)); user = null; paintUser(); setStep("bag"); });
$("pfile").addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f || !f.type.startsWith("image/")) return;
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const s = 160, c = document.createElement("canvas"); c.width = c.height = s;
      const m = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      user.foto = c.toDataURL("image/jpeg", 0.82); saveUser(user); setAvatar($("pav"), user); paintUser();
    };
    img.src = r.result;
  };
  r.readAsDataURL(f);
});
let mode = "in";
function setMode(m){
  mode = m;
  $("tin").setAttribute("aria-pressed", m === "in"); $("tup").setAttribute("aria-pressed", m === "up");
  $("lnome-w").hidden = m === "in"; $("lextra").hidden = m === "in"; $("forgot").hidden = m !== "in";
  $("lgo").textContent = m === "in" ? "Entrar" : "Criar conta";
  $("lsenha").autocomplete = m === "in" ? "current-password" : "new-password";
  $("lnote").textContent = m === "up" ? "Use no mínimo 6 caracteres na senha." : "";
  $("lerr").hidden = true;
}
const ADMIN_EMAIL = "pinkatelie69@gmail.com";
function isAdmin(){ return !!user && user.role === "admin"; }
let draft = null;
function admList(){
  $("admin").innerHTML = '<button class="rm" id="aback" type="button">← Voltar</button>'
    + '<p class="note">' + (usingExamples ? "Estas são peças de exemplo. Importe-as para o banco de dados ou crie uma peça nova; quando existir uma peça salva, só as salvas aparecem para as clientes." : "As peças e o estoque ficam salvos no banco de dados e valem para todas as clientes.") + '</p>'
    + '<button class="btn" id="anew" type="button">Nova peça</button><button class="btn ghost" id="aord" type="button" style="margin-top:8px">Pedidos</button>'
    + (usingExamples ? '<button class="btn ghost" id="aseed" type="button" style="margin-top:8px">Importar peças de exemplo</button>' : '')
    + PRODUCTS.map(p => '<div class="ci" style="align-items:center"><div class="cm"><span class="cn">' + esc(p.name) + '</span><span class="cv">' + brl(p.price) + ' · estoque: ' + totalStock(p) + (p.active === false ? ' · oculta' : '') + '</span></div><button class="rm" data-ed="' + esc(p.id) + '" type="button">Editar</button></div>').join("");
}
function galHtml(c, i){
  const f = c.fotos || [];
  return '<div class="gal">' + f.map((x, k) => '<div class="gth" style="background-image:url(' + x + ')"><button class="gx" data-rf="' + i + '-' + k + '" type="button" aria-label="Remover foto ' + (k + 1) + '">×</button></div>').join("")
    + (f.length < 4 ? '<label class="gadd" aria-label="Adicionar foto"><input type="file" accept="image/*" multiple hidden data-af="' + i + '">+</label>' : '') + '</div>';
}
function admForm(){
  const d = draft;
  $("admin").innerHTML = '<button class="rm" id="acancel" type="button">← Voltar para a lista</button>'
    + '<h3 class="serif sec">' + (d.isNew ? "Nova peça" : "Editar peça") + '</h3>'
    + '<label for="anome">Nome da peça</label><input id="anome" value="' + esc(d.name) + '">'
    + '<label for="adesc">Descrição</label><textarea id="adesc" rows="3" maxlength="600">' + esc(d.desc || "") + '</textarea>'
    + '<label for="acat">Categoria</label><select id="acat">' + Object.keys(CATS).map(k => '<option value="' + k + '"' + (catOf(d) === k ? ' selected' : '') + '>' + CATS[k] + '</option>').join("") + '</select>'
    + '<label for="apreco">Preço (R$)</label><input id="apreco" inputmode="decimal" value="' + (d.price ? String(d.price).replace(".", ",") : "") + '">'
    + '<label class="opt" style="margin-top:12px"><input type="checkbox" id="aativo"' + (d.active !== false ? ' checked' : '') + '> Mostrar esta peça na loja</label>'
    + '<h3 class="serif sec">Cores e estoque</h3>'
    + d.cores.map((c,i) => '<div class="acor"><div class="arow" style="margin:6px 0"><input data-cn="' + i + '" value="' + esc(c.n) + '" aria-label="Nome da cor ' + (i + 1) + '" placeholder="Nome da cor"><input type="color" data-ch="' + i + '" value="' + esc(c.h) + '" aria-label="Cor ' + (i + 1) + '" style="width:52px;padding:2px;flex:none"><button class="rm" data-rc="' + i + '" type="button">Remover</button></div><p class="lab" style="margin:8px 0 6px">Fotos desta cor</p>' + galHtml(c, i) + '<div class="four">' + SIZES.map((s,j) => '<div><label>' + s + '</label><input data-e="' + i + '-' + j + '" inputmode="numeric" value="' + (c.e[j] || 0) + '"></div>').join("") + '</div></div>').join("")
    + '<button class="rm" id="acadd" type="button">+ Adicionar cor</button>'
    + '<p class="note" id="aup" hidden>Enviando foto…</p>'
    + '<p class="err" id="aerr" hidden></p>'
    + '<button class="btn" id="asave" type="button" style="margin-top:14px">Salvar peça</button>'
    + (d.isNew ? "" : '<button class="rm" id="adel" type="button" style="margin-top:14px">Excluir peça</button>');
}
function readDraft(){
  draft.name = $("anome").value.trim(); draft.desc = $("adesc").value.trim(); draft.active = $("aativo").checked; draft.cat = $("acat").value;
  const s = $("apreco").value.trim();
  draft.price = parseFloat(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s) || 0;
  document.querySelectorAll("[data-cn]").forEach(i => { draft.cores[+i.dataset.cn].n = i.value.trim(); });
  document.querySelectorAll("[data-ch]").forEach(i => { draft.cores[+i.dataset.ch].h = i.value; });
  document.querySelectorAll("[data-e]").forEach(i => { const [a, b] = i.dataset.e.split("-"); draft.cores[+a].e[+b] = Math.max(0, Math.min(9999, parseInt(i.value, 10) || 0)); });
}
function editPiece(id){
  if (!isAdmin()) return;
  const p = find(id); if (!p) return;
  draft = JSON.parse(JSON.stringify(p)); draft.isNew = false;
  draft.cores.forEach(c => { if (!c.fotos) c.fotos = []; });
  if (draft.img && !draft.cores.some(c => c.fotos.length)) draft.cores[0].fotos = [draft.img];
  draft.img = "";
  closeSheet(); openCart(); admForm(); setStep("admin");
}
$("padm").addEventListener("click", () => { if (!isAdmin()) return; admList(); setStep("admin"); });
$("admin").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b || !isAdmin()) return;
  if (b.id === "aback") return openProfile();
  if (b.id === "anew") { draft = {id:null, isNew:true, cat:"costura", name:"", desc:"", active:true, price:0, img:"", cores:[{n:"", h:"#C08B7E", e:[0,0,0,0], fotos:[]}]}; return admForm(); }
  if (b.dataset.ed) { const p = find(b.dataset.ed); if (!p) return; draft = JSON.parse(JSON.stringify(p)); draft.isNew = false;
    draft.cores.forEach(c => { if (!c.fotos) c.fotos = []; });
    if (draft.img && !draft.cores.some(c => c.fotos.length)) draft.cores[0].fotos = [draft.img];
    draft.img = ""; return admForm(); }
  if (b.id === "acancel") return admList();
  if (b.id === "acadd") { readDraft(); draft.cores.push({n:"", h:"#C08B7E", e:[0,0,0,0], fotos:[]}); return admForm(); }
  if (b.dataset.rc) { readDraft(); if (draft.cores.length > 1) draft.cores.splice(+b.dataset.rc, 1); return admForm(); }
  if (b.dataset.rf) { readDraft(); const [ci, pi] = b.dataset.rf.split("-").map(Number); draft.cores[ci].fotos.splice(pi, 1); return admForm(); }
  if (b.id === "adel") {
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tem certeza? Toque de novo para excluir"; return; }
    const {data, error} = await sb.from("products").delete().eq("id", draft.id).select("id");
    if (error || !data || !data.length) { console.error(error); b.textContent = "Não foi possível excluir. Confira o login do administrador."; return; }
    await loadCatalog(); return admList();
  }
  if (b.id === "aseed") {
    b.disabled = true; b.textContent = "Importando…";
    try {
      for (const p of [...DEFAULTS].reverse()) {
        const q = withImg(p);
        let foto0 = "";
        if (q.img) { foto0 = await putBlob(await (await fetch(q.img)).blob()); }
        const colors = q.cores.map((c, k) => ({color:c.n, hex:c.h, photos:(k === 0 && foto0) ? [foto0] : [], stock:Object.fromEntries(SIZES.map((s, j) => [s, c.e[j]]))}));
        const {error} = await sb.rpc("admin_save_product", {p:{name:q.name, description:"", price:q.price, category:CATS[q.cat || "costura"], active:true, colors}});
        if (error) throw error;
      }
    } catch(err) { console.error(err); b.disabled = false; b.textContent = "Não foi possível importar. Confira o login do administrador."; return; }
    await loadCatalog(); return admList();
  }
  if (b.id === "asave") {
    readDraft();
    const afail = m => { $("aerr").textContent = m; $("aerr").hidden = false; };
    if (!draft.name) return afail("Digite o nome da peça.");
    if (!(draft.price > 0)) return afail("Digite o preço.");
    const names = draft.cores.map(c => c.n.toLowerCase());
    if (names.some(n => !n) || new Set(names).size !== names.length) return afail("Cada cor precisa de um nome diferente.");
    const payload = {name:draft.name, description:draft.desc || "", price:draft.price, category:CATS[draft.cat] || "Costura", active:draft.active !== false,
      colors:draft.cores.map(c => ({color:c.n, hex:c.h, photos:c.fotos || [], stock:Object.fromEntries(SIZES.map((s, j) => [s, c.e[j] || 0]))}))};
    if (!draft.isNew && draft.id) payload.id = draft.id;
    $("asave").disabled = true;
    const {error} = await sb.rpc("admin_save_product", {p:payload});
    if (error) { console.error(error); $("asave").disabled = false; return afail(rpcMsg(error, "Não foi possível salvar. Entre com a conta do administrador.")); }
    await loadCatalog(); admList();
  }
});
async function putBlob(blob){
  const path = "products/" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
  const {error} = await sb.storage.from("product-images").upload(path, blob, {contentType:"image/jpeg", cacheControl:"31536000"});
  if (error) throw error;
  return sb.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
function uploadPhoto(file){
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = rej;
    r.onload = () => {
      const img = new Image();
      img.onerror = rej;
      img.onload = () => {
        const W = 800, H = 1000, c = document.createElement("canvas"); c.width = W; c.height = H;
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
        const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
        x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        c.toBlob(b => b ? putBlob(b).then(res, rej) : rej(new Error("imagem")), "image/jpeg", 0.82);
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
$("admin").addEventListener("change", async e => {
  const inp = e.target; if (inp.dataset.af === undefined || !isAdmin()) return;
  const ci = +inp.dataset.af, files = [...inp.files].filter(f => f.type.startsWith("image/"));
  inp.value = "";
  if (!files.length) return;
  readDraft();
  const room = 4 - draft.cores[ci].fotos.length; if (room <= 0) return;
  $("aup").hidden = false;
  let falhou = false;
  for (const f of files.slice(0, room)) {
    try { draft.cores[ci].fotos.push(await uploadPhoto(f)); } catch(err) { console.error(err); falhou = true; }
  }
  readDraft(); admForm();
  if (falhou) { $("aerr").textContent = "Não foi possível enviar uma das fotos. Confira o login do administrador."; $("aerr").hidden = false; }
});
$("forgot").addEventListener("click", () => { $("remail").value = $("lemail").value.trim(); $("rerr").hidden = true; $("rok").hidden = true; setStep("recup"); });
$("rback").addEventListener("click", () => setStep("login"));
$("rgo").addEventListener("click", async () => {
  const e = $("remail").value.trim().toLowerCase();
  const bad = m => { $("rerr").textContent = m; $("rerr").hidden = false; $("rok").hidden = true; };
  if (!/^\S+@\S+\.\S+$/.test(e)) { bad("Digite um e-mail válido."); $("remail").focus(); return; }
  $("rgo").disabled = true;
  try { const {error} = await sb.auth.resetPasswordForEmail(e, {redirectTo:SITE_URL}); if (error) throw error; }
  catch(err) { const m = authMsg(err); if (m.startsWith("Sem conexão") || m.startsWith("Muitas")) { $("rgo").disabled = false; return bad(m); } }
  $("rgo").disabled = false; $("rerr").hidden = true;
  $("rok").textContent = "Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira também a caixa de spam."; $("rok").hidden = false;
});
$("tin").addEventListener("click", () => setMode("in"));
$("tup").addEventListener("click", () => setMode("up"));
$("lgo").addEventListener("click", async () => {
  const fail = m => { $("lerr").textContent = m; $("lerr").hidden = false; };
  const e = $("lemail").value.trim().toLowerCase(), pw = $("lsenha").value;
  if (!/^\S+@\S+\.\S+$/.test(e)) return fail("Digite um e-mail válido.");
  if (pw.length < 6) return fail("A senha precisa ter no mínimo 6 caracteres.");
  let nome = "", a = {};
  if (mode === "up") {
    nome = $("lnome").value.trim();
    if (!nome) return fail("Digite seu nome completo.");
    PF.slice(1).forEach(([k]) => { a[k] = $("l" + k).value.trim(); }); a.uf = a.uf.toUpperCase();
    if (digits(a.cpf).length !== 11) return fail("Digite o CPF com 11 números.");
    const t = digits(a.tel).length; if (t < 10 || t > 11) return fail("Digite o celular com DDD.");
    if (digits(a.cep).length !== 8) return fail("Digite o CEP com 8 números.");
    if (!a.rua) return fail("Digite a rua.");
    if (!a.num) return fail("Digite o número.");
    if (!a.bairro) return fail("Digite o bairro.");
    if (!a.cidade) return fail("Digite a cidade.");
    if (a.uf.length !== 2) return fail("Digite a sigla do estado, por exemplo SP.");
  }
  $("lerr").hidden = true; $("lgo").disabled = true;
  try {
    if (mode === "up") {
      signingUp = true;
      const {data, error} = await sb.auth.signUp({email:e, password:pw, options:{emailRedirectTo:SITE_URL, data:{full_name:nome, cpf:a.cpf, phone:a.tel, cep:a.cep, street:a.rua, number:a.num, complement:a.comp || "", neighborhood:a.bairro, city:a.cidade, state:a.uf}}});
      if (error) throw error;
      if (data.user && data.user.identities && data.user.identities.length === 0) throw {code:"user_already_exists"};
      if (!data.session) {
        signingUp = false; $("lgo").disabled = false; setMode("in"); $("lemail").value = e; $("lsenha").value = "";
        $("lnote").textContent = "Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme e depois entre aqui.";
        return;
      }
      user = await loadProfile(data.user);
    } else {
      const {data, error} = await sb.auth.signInWithPassword({email:e, password:pw});
      if (error) throw error;
      user = await loadProfile(data.user);
    }
  } catch(err) { console.error(err); signingUp = false; $("lgo").disabled = false; return fail(authMsg(err)); }
  signingUp = false; $("lgo").disabled = false;
  $("lsenha").value = "";
  paintUser(); fillCheckout(); if (loginNext === "perfil") openProfile(); else setStep("co");
});
paintUser();
const SLIDES = [
  {name:"Ombreira interestelar", prod:"ombreira", foto:"o"},
  {name:"Destaque 2", color:"#D9B5A8"},
  {name:"Destaque 3", color:"#E8D3C6"},
  {name:"Destaque 4", color:"#CDB8B0"},
  {name:"Destaque 5", color:"#EAC9C1"}
];
function slideProd(s){ const q = s.prod ? PRODUCTS.find(p => p.id === s.prod || p.name === s.name) : null; return q ? q.id : ""; }
function slideImg(s){
  if (s.foto !== "o") return "";
  const q = PRODUCTS.find(p => p.id === slideProd(s));
  return (q && !usingExamples && q.cores[0].fotos[0]) || window.FOTO_OMBREIRA || "";
}
const track = $("track"), dots = $("dots");
function drawSlides(){ track.innerHTML = SLIDES.map((s,i) => '<figure class="slide" aria-label="' + (i + 1) + ' de ' + SLIDES.length + '">' + (slideImg(s) ? '<button class="slidebtn" type="button" data-open="' + esc(slideProd(s)) + '" aria-label="Ver ' + s.name + '"><img class="pic" alt="' + s.name + '" src="' + slideImg(s) + '"></button>' : '<div class="ph" style="background:' + s.color + '">Foto em breve</div>') + (isAdm && slideProd(s) ? '<button class="pen" type="button" data-pen="' + esc(slideProd(s)) + '" aria-label="Editar ' + s.name + '">' + PEN_SVG + '</button>' : '') + '<figcaption><b class="serif">' + s.name + '</b><span>Destaque</span></figcaption></figure>').join(""); track.scrollLeft = cur * track.clientWidth; }
dots.innerHTML = SLIDES.map((s,i) => '<button type="button" data-i="' + i + '" aria-label="Ir para ' + s.name + '"></button>').join("");
let cur = 0, hold = false, holdT;
slidesReady = true; drawSlides();
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function goTo(i){ cur = (i + SLIDES.length) % SLIDES.length; track.scrollTo({left: cur * track.clientWidth, behavior: reduce ? "auto" : "smooth"}); }
function paintDots(){ [...dots.children].forEach((b,i) => b.setAttribute("aria-current", i === cur)); }
function pause(){ hold = true; clearTimeout(holdT); holdT = setTimeout(() => { hold = false; }, 8000); }
track.addEventListener("scroll", () => { cur = Math.round(track.scrollLeft / track.clientWidth); paintDots(); });
dots.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { goTo(+b.dataset.i); pause(); } });
["pointerdown","touchstart","focusin"].forEach(ev => track.addEventListener(ev, pause));
track.addEventListener("mouseenter", () => { hold = true; clearTimeout(holdT); });
track.addEventListener("mouseleave", () => { hold = false; });
if (!reduce) setInterval(() => { if (!hold && !document.hidden) goTo(cur + 1); }, 3000);
/* ===== Pedidos: Pagar > Preparando > A caminho > Finalizado ===== */
const ORIGEM = "Recife, PE";
const ST = ["pagar","preparando","caminho","finalizado"];
const STN = {pagar:"Pagar", preparando:"Preparando", caminho:"A caminho", finalizado:"Finalizado", cancelado:"Cancelado"};
const PGMAP = {pix:"pix", credito:"credit_card", debito:"debit_card"};
const PGN = {pix:"Pix", credit_card:"Cartão de crédito", debit_card:"Cartão de débito"};
const PSN = {pending:"Aguardando pagamento", paid:"Pago", canceled:"Cancelado"};
let ordersCache = [], curOrder = null;
const fmtData = ms => new Date(ms).toLocaleString("pt-BR", {day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit"});
const oNum = o => "#" + o.id.slice(-6).toUpperCase();
const stepper = st => st === "cancelado" ? '<p class="err">Pedido cancelado</p>' : '<ul class="stp">' + ST.map((s, i) => '<li class="' + (i <= ST.indexOf(st) ? "on" : "") + '"><i></i>' + STN[s] + '</li>').join("") + '</ul>';
const itensHtml = o => o.itens.map(i => '<div class="cv" style="display:block;margin:4px 0">' + i.q + 'x ' + esc(i.nome) + ' · ' + esc(i.cor) + ', ' + esc(i.tam) + ' · ' + brl(i.preco * i.q) + '</div>').join("");
const endHtml = o => esc(o.end.rua) + ', ' + esc(o.end.num) + (o.end.comp ? ' – ' + esc(o.end.comp) : '') + ' · ' + esc(o.end.bairro) + ' · ' + esc(o.end.cidade) + '/' + esc(o.end.uf) + ' · CEP ' + esc(o.end.cep);
const evHtml = o => o.eventos.slice().reverse().map(e => '<div class="ev"><b>' + esc(e.txt) + '</b><small>' + fmtData(e.t) + '</small></div>').join("");
const zap = (o, t) => '<a class="btn ghost" target="_blank" rel="noopener" href="' + waLink("Olá, sobre o pedido " + oNum(o) + " do site: " + t) + '">Falar no WhatsApp</a>';
const ts = v => v ? Date.parse(v) : null;
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ""));

function mapOrder(r){
  const a = r.shipping_address || {};
  return {id:r.id, nome:r.customer_name || "", email:r.customer_email || "", tel:r.customer_phone || "",
    end:{cep:a.cep || "", rua:a.street || "", num:a.number || "", comp:a.complement || "", bairro:a.neighborhood || "", cidade:a.city || "", uf:a.state || ""},
    itens:(r.items || []).map(i => ({id:i.product_id, nome:i.name, cor:i.color, tam:i.size, q:Number(i.qty), preco:Number(i.unit_price)})),
    subtotal:Number(r.subtotal), frete:(r.shipping_cost === null || r.shipping_cost === undefined) ? null : Number(r.shipping_cost), total:Number(r.total),
    pagamento:r.payment_method, pstatus:r.payment_status, status:r.fulfillment_status,
    criado:ts(r.created_at), expira:ts(r.payment_expires_at), pago:ts(r.paid_at), enviado:ts(r.shipped_at), entregue:ts(r.delivered_at),
    transportadora:r.carrier || "", codigo:r.tracking_code || "", eventos:Array.isArray(r.events) ? r.events : [], recibo:r.receipt_url || ""};
}
async function createOrder(){
  if (usingExamples) throw Object.assign(new Error("A loja ainda está montando o catálogo. Volte em breve!"), {local:true});
  const pg = PGMAP[document.querySelector('input[name="pg"]:checked').value] || "pix";
  const itens = cart.map(c => ({product_id:c.id, color:c.cor, size:c.size, qty:c.qty}));
  const {data, error} = await sb.rpc("create_order", {p_items:itens, p_payment_method:pg});
  if (error) throw error;
  return mapOrder(data);
}
function openOrder(o){ setStep("ped"); drawOrder(o); }

function pagarHtml(o){
  if (o.frete === null) return '<div class="od"><b>Aguardando o frete</b><p class="note">Estamos calculando o frete para o CEP ' + esc(o.end.cep) + '. Assim que ele for informado, você terá <b>24 horas</b> para pagar.</p>' + zap(o, "gostaria de saber o frete.") + '</div>';
  if (Date.now() > o.expira) return '<div class="od"><b>Prazo de pagamento encerrado</b><p class="note">O pedido não foi pago em 24 horas. Faça um novo pedido ou fale com a gente.</p>' + zap(o, "o prazo de pagamento acabou.") + '</div>';
  return '<div class="od"><b>Pague até ' + fmtData(o.expira) + '</b> <small>(24 horas)</small><p>Total: <b>' + brl(o.total) + '</b> <small>(frete ' + brl(o.frete) + ')</small></p>'
    + '<p class="note">Você vai para a página segura da InfinitePay e escolhe ali Pix, cartão de crédito ou débito.</p>'
    + (o.aguardando ? '<p class="note">Se você já pagou, a confirmação pode levar alguns segundos. Esta tela atualiza sozinha.</p>' : '')
    + '<button class="btn" data-pay="' + esc(o.id) + '" type="button">Pagar agora</button><p class="err" id="payerr" hidden></p>' + zap(o, "tenho uma dúvida sobre o pagamento.") + '</div>';
}
const preparandoHtml = o => '<div class="od"><b>Estamos preparando seu pedido</b><p class="note">Pagamento confirmado' + (o.pago ? ' em ' + fmtData(o.pago) : '') + '. A loja está fazendo a embalagem e vai entregar o pedido à transportadora. Quando ele sair, você acompanha aqui.</p>' + (o.recibo ? '<a class="rm" target="_blank" rel="noopener" href="' + esc(o.recibo) + '">Ver comprovante</a>' : '') + '</div>';
function caminhoHtml(o){
  const dest = o.end.cidade + ", " + o.end.uf, fill = Math.min(90, 15 + 20 * Math.max(0, o.eventos.length - 2));
  return '<div class="od"><b>Seu pedido está a caminho</b><div class="rota"><b>' + esc(ORIGEM) + '</b><span class="lin"><i style="width:' + fill + '%"></i></span><b>' + esc(dest) + '</b></div>'
    + (o.codigo ? '<p class="note">' + esc(o.transportadora) + ' · rastreio: <b>' + esc(o.codigo) + '</b> <button class="rm" data-cp="' + esc(o.codigo) + '" type="button">Copiar</button></p>' : '') + evHtml(o) + '</div>';
}
async function reviewsHtml(o){
  const done = {};
  try { const {data, error} = await sb.from("reviews").select("*").eq("order_id", o.id); if (error) throw error; (data || []).forEach(r => { done[r.product_id] = r; }); } catch(err) { console.error(err); }
  const seen = new Set();
  return '<h3 class="serif sec">Avalie suas peças</h3>' + o.itens.filter(i => !seen.has(i.id) && seen.add(i.id)).map(i => {
    const d = done[i.id];
    if (d) return '<div class="od"><b>' + esc(i.nome) + '</b><div>' + "★".repeat(d.rating) + "☆".repeat(5 - d.rating) + '</div><small>' + esc(d.comment || "") + '</small></div>';
    return '<div class="od" data-pid="' + esc(i.id) + '"><b>' + esc(i.nome) + '</b><div class="stars">' + [1,2,3,4,5].map(n => '<button type="button" data-star="' + n + '" aria-label="' + n + ' estrelas">★</button>').join("") + '</div><textarea rows="2" maxlength="300" placeholder="Conte como foi (opcional)"></textarea><button class="btn sm ghost" data-rv="' + esc(i.id) + '" type="button">Enviar avaliação</button></div>';
  }).join("");
}
async function drawOrder(o){
  curOrder = o;
  const body = o.status === "pagar" ? pagarHtml(o) : o.status === "preparando" ? preparandoHtml(o) : o.status === "caminho" ? caminhoHtml(o)
    : o.status === "finalizado" ? '<div class="od"><b>Pedido entregue</b>' + (o.entregue ? ' <small>em ' + fmtData(o.entregue) + '</small>' : '') + '</div>' : '';
  $("ped").innerHTML = '<button class="rm" data-act="olist" type="button">← Meus pedidos</button><h3 class="serif sec">Pedido ' + oNum(o) + '</h3>' + stepper(o.status) + body
    + '<div class="od">' + itensHtml(o) + '<div class="tot" style="border:0;padding:8px 0 0"><span>Total</span><span>' + brl(o.total) + '</span></div><small>' + (o.frete === null ? 'Frete a definir · ' : '') + 'Entrega: ' + endHtml(o) + '</small></div>';
  if (o.status === "finalizado") { const rv = await reviewsHtml(o); if (curOrder === o && step === "ped") $("ped").insertAdjacentHTML("beforeend", rv); }
}
async function openOrders(){
  const top = '<button class="rm" data-act="oback" type="button">← Minha conta</button>';
  setStep("ped"); $("ped").innerHTML = top + '<p class="note">Carregando…</p>';
  try {
    const {data, error} = await sb.from("orders").select("*").eq("user_id", user.uid).order("created_at", {ascending:false});
    if (error) throw error;
    ordersCache = data.map(mapOrder);
  } catch(err) { console.error(err); $("ped").innerHTML = top + '<p class="err">Não foi possível carregar seus pedidos. Tente de novo.</p>'; return; }
  $("ped").innerHTML = top + (ordersCache.length ? ordersCache.map(o => '<button class="od" data-o="' + esc(o.id) + '" type="button"><b>Pedido ' + oNum(o) + '</b> · ' + STN[o.status] + '<br><small>' + fmtData(o.criado) + ' · ' + brl(o.total) + '</small></button>').join("") : '<p class="note">Você ainda não fez nenhum pedido.</p>');
}
async function fnMsg(error, data){
  try { if (error && error.context && typeof error.context.json === "function") { const j = await error.context.json(); if (j && j.error) return j.error; } } catch(e) {}
  if (data && data.error) return data.error;
  return "Não foi possível abrir o pagamento. Tente de novo.";
}
$("pped").addEventListener("click", () => { if (user) openOrders(); });
$("ped").addEventListener("click", async e => {
  const b = e.target.closest("[data-act],[data-o],[data-cp],[data-star],[data-rv],[data-pay]"); if (!b) return;
  if (b.dataset.act === "oback") return openProfile();
  if (b.dataset.act === "olist") return openOrders();
  if (b.dataset.o) { const o = ordersCache.find(x => x.id === b.dataset.o); if (o) drawOrder(o); return; }
  if (b.dataset.cp) { try { await navigator.clipboard.writeText(b.dataset.cp); b.textContent = "Copiado"; } catch(err) { b.textContent = b.dataset.cp; } return; }
  if (b.dataset.pay) {
    b.disabled = true; b.textContent = "Abrindo o pagamento…";
    const {data, error} = await sb.functions.invoke("create-checkout", {body:{order_id:b.dataset.pay}});
    if (error || !data || !data.url) {
      const m = await fnMsg(error, data); console.error(error || data);
      b.disabled = false; b.textContent = "Pagar agora";
      const pe = $("payerr"); if (pe) { pe.textContent = m; pe.hidden = false; }
      return;
    }
    location.href = data.url; return;
  }
  const od = b.closest("[data-pid]");
  if (b.dataset.star && od) { od.dataset.nota = b.dataset.star; [...od.querySelectorAll("[data-star]")].forEach(x => x.classList.toggle("on", +x.dataset.star <= +b.dataset.star)); return; }
  if (b.dataset.rv && od) {
    const nota = +od.dataset.nota; if (!nota) { b.textContent = "Escolha as estrelas"; return; }
    b.disabled = true;
    const {error} = await sb.from("reviews").insert({order_id:curOrder.id, product_id:b.dataset.rv, user_id:user.uid, author_name:(user.nome || "").split(" ")[0], rating:nota, comment:od.querySelector("textarea").value.trim().slice(0, 300)});
    if (error) { console.error(error); b.disabled = false; b.textContent = "Não foi possível enviar. Tente de novo."; return; }
    drawOrder(curOrder);
  }
});

/* ----- Volta da página de pagamento da InfinitePay (?pedido=...) ----- */
function maybeOpenReturn(){
  if (returnHandled || !user) return;
  const id = new URLSearchParams(location.search).get("pedido");
  if (!isUuid(id)) return;
  returnHandled = true;
  history.replaceState(null, "", location.pathname);
  openCart(); showOrderById(id, 0);
}
async function showOrderById(id, tries){
  setStep("ped");
  if (!tries) $("ped").innerHTML = '<p class="note">Confirmando seu pedido…</p>';
  const {data, error} = await sb.from("orders").select("*").eq("id", id).maybeSingle();
  if (error || !data) return openOrders();
  const o = mapOrder(data);
  const espera = o.status === "pagar" && o.frete !== null && tries < 8;
  o.aguardando = tries > 0 && espera;
  await drawOrder(o);
  if (espera) setTimeout(() => { if (curOrder && curOrder.id === id && step === "ped") showOrderById(id, tries + 1); }, 4000);
}

/* ----- Avaliações na página da peça ----- */
async function reviewsFor(pid){
  const box = $("srev"); box.hidden = true; box.innerHTML = "";
  if (!isUuid(pid)) return;
  let rows = [];
  try { const {data, error} = await sb.from("reviews").select("*").eq("product_id", pid).order("created_at", {ascending:false}); if (error) throw error; rows = data; } catch(err) { return; }
  if (!rows.length || !sel || sel.id !== pid) return;
  const media = rows.reduce((t, r) => t + r.rating, 0) / rows.length;
  box.innerHTML = '<div class="rhead"><b>' + media.toFixed(1).replace(".", ",") + '</b> <span class="star">★</span> Avaliações do produto (' + rows.length + ')</div>'
    + rows.slice(0, 5).map(r => '<div class="rv"><b>' + esc(r.author_name) + '</b> <span class="star">' + "★".repeat(r.rating) + "☆".repeat(5 - r.rating) + '</span>' + (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') + '</div>').join("");
  box.hidden = false;
}

/* ----- Administração dos pedidos ----- */
async function admOrders(){
  const top = '<button class="rm" id="aoback" type="button">← Voltar</button>';
  $("admin").innerHTML = top + '<p class="note">Carregando pedidos…</p>';
  try {
    const {data, error} = await sb.from("orders").select("*").order("created_at", {ascending:false}).limit(50);
    if (error) throw error;
    ordersCache = data.map(mapOrder);
  } catch(err) { console.error(err); $("admin").innerHTML = top + '<p class="err">Não foi possível carregar os pedidos. Confira o login do administrador.</p>'; return; }
  $("admin").innerHTML = top + (ordersCache.length ? ordersCache.map(o => '<button class="od" data-ao="' + esc(o.id) + '" type="button"><b>' + esc(o.nome) + '</b> · ' + oNum(o) + '<br><small>' + STN[o.status] + ' · ' + (PSN[o.pstatus] || "") + ' · ' + fmtData(o.criado) + ' · ' + brl(o.total) + '</small></button>').join("") : '<p class="note">Nenhum pedido ainda.</p>');
}
const num = v => { const s = String(v).trim(); const n = parseFloat(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s); return n; };
function admOrder(o){
  curOrder = o;
  const mt = ' type="button" style="margin-top:8px"';
  let acts = "";
  if (o.status === "pagar") acts = '<label for="ofrete">Frete (R$)</label><input id="ofrete" inputmode="decimal" value="' + (o.frete === null ? "" : String(o.frete).replace(".", ",")) + '"><button class="btn" data-aa="frete"' + mt + '>Definir frete e abrir 24 h para pagar</button>' + (o.frete !== null ? '<button class="btn ghost" data-aa="pago"' + mt + '>Confirmar pagamento (recebi por fora)</button>' : "");
  if (o.status === "preparando") acts = '<label for="otransp">Transportadora</label><input id="otransp" value="Correios"><label for="ocod">Código de rastreio</label><input id="ocod"><button class="btn" data-aa="enviar"' + mt + '>Marcar como enviado</button>';
  if (o.status === "caminho") acts = '<label for="oevt">Atualização (ex.: Em trânsito – Campinas, SP)</label><input id="oevt"><button class="btn ghost" data-aa="evento"' + mt + '>Adicionar atualização</button><button class="btn" data-aa="entregue"' + mt + '>Marcar como entregue</button>';
  if (o.status === "pagar" || o.status === "preparando") acts += '<button class="rm" data-aa="cancelar" type="button" style="margin-top:12px">Cancelar pedido</button>';
  $("admin").innerHTML = '<button class="rm" id="aodback" type="button">← Pedidos</button><h3 class="serif sec">Pedido ' + oNum(o) + ' · ' + STN[o.status] + '</h3>'
    + '<div class="od"><b>' + esc(o.nome) + '</b><br><small>' + esc(o.email) + ' · ' + esc(o.tel) + '</small><br><small>' + endHtml(o) + '</small></div>'
    + '<div class="od">' + itensHtml(o) + '<div class="tot" style="border:0;padding:8px 0 0"><span>Total</span><span>' + brl(o.total) + '</span></div><small>Pagamento: ' + (PSN[o.pstatus] || "") + ' · ' + esc(PGN[o.pagamento] || o.pagamento) + ' · frete: ' + (o.frete === null ? "a definir" : brl(o.frete)) + '</small>'
    + (o.recibo ? '<br><a class="rm" target="_blank" rel="noopener" href="' + esc(o.recibo) + '">Ver comprovante</a>' : '') + '</div>'
    + evHtml(o) + '<p class="note" id="aomsg"></p>' + acts;
}
$("admin").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "aord") return admOrders();
  if (b.id === "aoback") return admList();
  if (b.id === "aodback") return admOrders();
  if (b.dataset.ao) { const x = ordersCache.find(y => y.id === b.dataset.ao); if (x) admOrder(x); return; }
  const a = b.dataset.aa; if (!a || !curOrder || !isAdmin()) return;
  const o = curOrder, msg = t => { $("aomsg").textContent = t; };
  let data = {};
  if (a === "frete") { const v = num($("ofrete").value); if (!(v >= 0)) return msg("Digite o valor do frete."); data = {cost:v}; }
  if (a === "pago") { if (o.frete === null) return; if (!confirm("Confirmar que o pagamento deste pedido foi recebido? O estoque será baixado.")) return; }
  if (a === "enviar") data = {carrier:$("otransp").value.trim() || "Correios", code:$("ocod").value.trim()};
  if (a === "evento") { const t = $("oevt").value.trim(); if (!t) return msg("Escreva a atualização."); data = {text:t}; }
  if (a === "cancelar" && !confirm(o.pstatus === "paid" ? "Cancelar este pedido já pago? O estoque volta, mas o reembolso é por sua conta." : "Cancelar este pedido?")) return;
  b.disabled = true;
  const {data:row, error} = await sb.rpc("admin_order_action", {p_order_id:o.id, p_action:a, p_data:data});
  if (error) { console.error(error); b.disabled = false; return msg(rpcMsg(error, "Não foi possível salvar. Confira o login do administrador.")); }
  Object.assign(o, mapOrder(row)); admOrder(o);
  if (a === "pago" || a === "cancelar") loadCatalog();
});

/* ----- Fotos do site antigo (vindas da cópia de segurança no GitHub, guardadas no aparelho) ----- */
const LEGACY_URL = "https://raw.githubusercontent.com/pinkatelie69/Pink-ateli-/989e419fc7fd24faea93c45fb14f401948dd397a/index.html";
async function loadLegacyPhotos(){
  let ck = lsGet("pa-legacy-v1", null);
  if (!ck || !ck.o || !ck.a) {
    try {
      const t = await (await fetch(LEGACY_URL)).text();
      const o = (t.match(/window\.FOTO_OMBREIRA="(data:image\/jpeg;base64,[^"]+)"/) || [])[1] || "";
      const a = (t.match(/window\.FOTO_ABADA="(data:image\/jpeg;base64,[^"]+)"/) || [])[1] || "";
      ck = {o, a};
      if (o && a) lsSet("pa-legacy-v1", ck);
    } catch(err) { console.error(err); return; }
  }
  if (ck.o) window.FOTO_OMBREIRA = ck.o;
  if (ck.a) window.FOTO_ABADA = ck.a;
  if (usingExamples) PRODUCTS = DEFAULTS.map(withImg);
  drawSlides(); drawGrid();
}


paintDots();
render();
loadCatalog();
loadLegacyPhotos();
