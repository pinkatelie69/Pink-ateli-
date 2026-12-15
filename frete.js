/* Frete e rastreio pelo Melhor Envio. Carrega depois do app.js.
   Se algo aqui falhar (ou o Melhor Envio ainda não estiver configurado), o site segue com o frete manual de sempre. */
(function () {
  "use strict";
  try {
    const FN = "melhor-envio";
    const call = body => sb.functions.invoke(FN, { body });
    async function feMsg(error, data) {
      try { if (error && error.context && typeof error.context.json === "function") { const j = await error.context.json(); if (j && j.error) return j.error; } } catch (e) {}
      if (data && data.error) return data.error;
      return "Não foi possível falar com o Melhor Envio. Tente de novo.";
    }

    /* ----- Frete na hora de fazer o pedido ----- */
    const FQ = { state: "idle", options: [], sel: null, tok: 0, p: null };
    const NOTES_OLD = Object.assign({}, NOTES);
    const NOTES_AUTO = {
      pix: "Depois do pedido, você paga por Pix na página segura da InfinitePay.",
      credito: "Depois do pedido, você paga com cartão de crédito na página segura da InfinitePay e escolhe o parcelamento lá.",
      debito: "Depois do pedido, você paga com cartão de débito na página segura da InfinitePay."
    };
    const optHtml = o => '<label class="opt"><input type="radio" name="fr" value="' + o.id + '"' + (FQ.sel && FQ.sel.id === o.id ? " checked" : "") + '><span>' + esc((o.company + " " + o.name).trim())
      + '<small style="display:block;color:var(--muted)">' + (o.days ? "chega em até " + o.days + (o.days === 1 ? " dia útil" : " dias úteis") : "") + '</small></span><b style="margin-left:auto">' + brl(o.price) + '</b></label>';

    function ensureBox() {
      if ($("fq")) return;
      const sub = $("sub2").parentElement;
      sub.insertAdjacentHTML("beforebegin", '<div id="fq" hidden><h3 class="serif sec">Frete</h3><div id="fqo"></div></div>');
      $("frete").parentElement.insertAdjacentHTML("afterend", '<div class="tot" id="fqtot" style="border-top:0;padding-top:0" hidden><span>Total</span><span id="fqt"></span></div>');
      const n = [...$("co").querySelectorAll("p.note")].find(x => x.textContent.trim().startsWith("Depois do pedido, informamos"));
      if (n) n.id = "fnote";
      $("fqo").addEventListener("change", e => {
        const r = e.target.closest("input[name=fr]"); if (!r) return;
        FQ.sel = FQ.options.find(o => String(o.id) === r.value) || null;
        paintFrete();
      });
    }
    function paintFrete() {
      const s = FQ.state === "ok" && FQ.sel;
      if (s && $("frete")) $("frete").textContent = brl(s.price);
      const t = $("fqtot");
      if (t) { t.hidden = !s; if (s) $("fqt").textContent = brl(total() + s.price); }
    }
    function paintFQ() {
      ensureBox();
      const auto = FQ.state === "ok" && FQ.options.length > 0;
      $("fq").hidden = !(FQ.state === "loading" || FQ.state === "ok");
      if (FQ.state === "loading") $("fqo").innerHTML = '<p class="note">Calculando o frete para o seu CEP…</p>';
      else if (FQ.state === "ok") $("fqo").innerHTML = auto ? FQ.options.slice(0, 5).map(optHtml).join("") : '<p class="note">Não encontramos frete automático para o seu CEP. Faça o pedido e a loja informa o frete em seguida.</p>';
      Object.assign(NOTES, auto ? NOTES_AUTO : NOTES_OLD);
      payNote();
      const n = $("fnote");
      if (n) n.textContent = auto ? "Você terá 24 horas para pagar depois de fazer o pedido." : "Depois do pedido, informamos o frete e você terá 24 horas para pagar.";
      paintFrete();
    }
    function loadQuotes() {
      if (!cart.length || !user || !user.cep) { FQ.state = "idle"; FQ.sel = null; paintFQ(); return; }
      const tok = ++FQ.tok;
      FQ.state = "loading"; FQ.sel = null; paintFQ();
      FQ.p = (async () => {
        try {
          const { data, error } = await call({ action: "quote", items: cart.map(c => ({ product_id: c.id, qty: c.qty })) });
          if (error || !data || !Array.isArray(data.options)) throw error || new Error("sem resposta");
          if (tok !== FQ.tok) return;
          FQ.options = data.options; FQ.sel = data.options[0] || null; FQ.state = "ok";
        } catch (e) {
          if (tok !== FQ.tok) return;
          console.error("Frete automático indisponível:", e);
          FQ.state = "off"; FQ.options = []; FQ.sel = null;
        }
        paintFQ();
      })();
    }

    const _fill = window.fillCheckout;
    window.fillCheckout = function () { _fill.apply(this, arguments); try { loadQuotes(); } catch (e) { console.error(e); } };

    const _render = window.render;
    window.render = function () { _render.apply(this, arguments); try { paintFrete(); } catch (e) {} };

    const _map = window.mapOrder;
    window.mapOrder = function (r) {
      const o = _map(r);
      o.meId = r.me_order_id || ""; o.servico = r.shipping_service || ""; o.dias = r.shipping_days || null;
      return o;
    };

    const _create = window.createOrder;
    window.createOrder = async function () {
      if (FQ.p) { try { await FQ.p; } catch (e) {} }
      const o = await _create.apply(this, arguments);
      if (FQ.state === "ok" && FQ.sel) {
        try {
          const { data, error } = await call({ action: "select", order_id: o.id, service_id: FQ.sel.id });
          if (error || !data || !data.order) throw error || new Error("sem resposta");
          return window.mapOrder(data.order);
        } catch (e) { console.error("Não consegui gravar o frete automático; a loja informa o frete.", e); }
      }
      return o;
    };

    /* ----- Rastreio para a cliente ----- */
    const _draw = window.drawOrder;
    window.drawOrder = async function (o) {
      await _draw(o);
      try {
        if (o.status === "caminho" && o.codigo) {
          const b = $("ped").querySelector("[data-cp]");
          if (b && !$("ped").querySelector(".frlink")) b.insertAdjacentHTML("afterend", ' <a class="rm frlink" target="_blank" rel="noopener" href="https://melhorrastreio.com.br/rastreio/' + encodeURIComponent(o.codigo) + '">Acompanhar</a>');
        }
        if (o.meId && (o.status === "preparando" || o.status === "caminho") && !o._sync) {
          o._sync = true;
          const { data, error } = await call({ action: "tracking", order_id: o.id });
          if (error || !data || !data.order) return;
          const n = window.mapOrder(data.order); n._sync = true;
          if ((n.status !== o.status || n.codigo !== o.codigo || n.eventos.length !== o.eventos.length) && curOrder === o && step === "ped") await window.drawOrder(n);
        }
      } catch (e) { console.error(e); }
    };

    /* ----- Painel da administradora: etiqueta e rastreio ----- */
    const _adm = window.admOrder;
    window.admOrder = function (o) {
      _adm(o);
      try {
        if (!$("aomsg")) return;
        let h = "";
        if (o.servico) h += '<p class="note"><b>Frete escolhido pela cliente:</b> ' + esc(o.servico) + (o.frete !== null ? " · " + brl(o.frete) : "") + "</p>";
        if (o.meId) {
          h += '<p class="note"><b>Melhor Envio:</b> etiqueta criada' + (o.codigo ? " · rastreio <b>" + esc(o.codigo) + "</b>" : " · aguardando o código de rastreio") + '</p><div id="felink"></div>'
            + '<button class="btn ghost" data-me="print" type="button">Imprimir etiqueta</button>'
            + '<button class="btn ghost" data-me="tracking" type="button" style="margin-top:8px">Atualizar rastreio</button>';
        } else if (o.servico && o.status === "preparando") {
          h += '<button class="btn" data-me="label" type="button">Gerar etiqueta no Melhor Envio</button><p class="note">Compra a etiqueta com o saldo da sua conta do Melhor Envio.</p>';
        }
        $("aomsg").insertAdjacentHTML("afterend", h);
      } catch (e) { console.error(e); }
    };
    $("admin").addEventListener("click", async e => {
      const b = e.target.closest("[data-me]"); if (!b || !isAdmin() || !curOrder) return;
      const act = b.dataset.me, o = curOrder, say = t => { const m = $("aomsg"); if (m) m.textContent = t; };
      const old = b.textContent; b.disabled = true; b.textContent = "Aguarde…";
      const { data, error } = await call({ action: act, order_id: o.id, force: true });
      if (error || !data || data.error) { b.disabled = false; b.textContent = old; return say(await feMsg(error, data)); }
      if (act === "print") {
        b.disabled = false; b.textContent = old;
        const l = $("felink"); if (l) l.innerHTML = '<a class="btn" target="_blank" rel="noopener" href="' + esc(data.url) + '">Abrir etiqueta (PDF)</a>';
        return;
      }
      Object.assign(o, window.mapOrder(data.order)); window.admOrder(o);
      say(act === "label" ? "Etiqueta gerada. Imprima e leve o pacote à agência ou ponto de coleta." : "Rastreio atualizado.");
    });

    /* Ao abrir a lista de pedidos, atualiza o rastreio dos que estão em andamento */
    const _list = window.admOrders;
    window.admOrders = async function () {
      await _list();
      try {
        const pend = ordersCache.filter(o => o.meId && (o.status === "preparando" || o.status === "caminho"));
        let changed = false;
        for (const o of pend) {
          const { data } = await call({ action: "tracking", order_id: o.id });
          if (data && data.order) { const n = window.mapOrder(data.order); if (n.status !== o.status || n.codigo !== o.codigo) changed = true; }
        }
        if (changed && step === "admin" && $("aoback")) await _list();
      } catch (e) { console.error(e); }
    };
  } catch (e) { console.error("frete.js não carregou; o site segue com o frete manual.", e); }
})();
