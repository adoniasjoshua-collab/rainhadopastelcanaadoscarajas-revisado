// JS FUNCTIONS
(() => {
  const phone = (document.body.dataset.whatsapp || '').replace(/\D/g, '');

  // Order state (kept tiny; restores on reload)
  const state = {
    items: [], // {id,name,price,flavors:[], qty}
    delivery: { enabled: false, fee: 3 }
  };

  // Try restore from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem('rainha_order') || 'null');
    if (saved && Array.isArray(saved.items)) Object.assign(state, saved);
  } catch {}

  const $ = (sel, ctx=document) => ctx.querySelector(sel);
  const $$ = (sel, ctx=document) => Array.from(ctx.querySelectorAll(sel));
  const suggestionBox = $('#suggestion-box');
  const suggestionText = $('#suggestion-text');
  const suggestionBtn = $('#suggestion-action');
  const heroOrder = $('#hero-order');

  // Flavor selection per card (temp, not yet added)
  const tempFlavors = new Map(); // id -> Set()

  function formatBRL(v){
    return v.toLocaleString('pt-BR', { style:'currency', currency:'BRL' });
  }

  function persist(){
    try { localStorage.setItem('rainha_order', JSON.stringify(state)); } catch {}
  }

  function renderSummary(){
    const list = $('#summary-list');
    list.innerHTML = '';
    if (!state.items.length){
      list.innerHTML = '<div class="muted">Seu pedido está vazio. Adicione itens do cardápio.</div>';
    } else {
      state.items.forEach((it, idx) => {
        const row = document.createElement('div');
        row.className = 'summary-item';
        const hasFlavors = it.flavors && it.flavors.length;
        const flavorBadges = hasFlavors ? `<div class="flavor-badges">${it.flavors.map(fl => `<span class="flavor-badge">${fl}</span>`).join('')}</div>` : '';
        row.innerHTML = `
          <div class="summary-info">
            <div class="name">${it.name}</div>
            <div class="meta">${formatBRL(it.price)}</div>
            ${flavorBadges}
          </div>
          <div class="summary-actions-row">
            <div class="qty-control">
              <button type="button" class="qty" data-action="decrease">-</button>
              <span class="qty-count">${it.qty}</span>
              <button type="button" class="qty" data-action="increase">+</button>
            </div>
            <div class="line-total">${formatBRL(it.price * it.qty)}</div>
            <button class="remove" data-idx="${idx}">Remover</button>
          </div>`;
        list.appendChild(row);
        row.querySelectorAll('.qty').forEach((btn) => {
          btn.addEventListener('click', () => {
            const delta = btn.dataset.action === 'increase' ? 1 : -1;
            adjustQty(idx, delta);
          });
        });
        row.querySelector('.remove').addEventListener('click', () => {
          state.items.splice(idx,1);
          persist();
          renderSummary();
        });
      });
    }

    const subtotal = state.items.reduce((s, it) => s + it.price * it.qty, 0);
    const delivery = state.delivery.enabled ? Math.max(3, Number(state.delivery.fee||3)) : 0;
    $('#subtotal').textContent = formatBRL(subtotal);
    $('#delivery').textContent = formatBRL(delivery);
    $('#total').textContent = formatBRL(subtotal + delivery);
    $('#btn-whats').disabled = subtotal <= 0;
    updateSuggestion();
  }

  function adjustQty(idx, delta){
    const item = state.items[idx];
    if (!item) return;
    item.qty = Math.max(1, item.qty + delta);
    persist();
    renderSummary();
  }

  function addCardById(id){
    const card = document.querySelector(`.card[data-id="${id}"]`);
    if (!card) return;
    const btn = card.querySelector('.btn-add');
    if (btn) btn.click();
  }

  function updateSuggestion(){
    if (!suggestionBox || !suggestionText || !suggestionBtn) return;
    let text = '';
    let label = '';
    let target = '';
    if (!state.items.length){
      text = 'Comece selecionando um combo crocante.';
      label = 'Adicionar combo crocante';
      target = 'combo3';
    } else {
      const hasDrink = state.items.some(it => it.id.startsWith('bebida'));
      if (!hasDrink){
        text = 'Sua refeicao pede uma bebida gelada. Que tal um Guaranazinho?';
        label = 'Adicionar Guaranazinho';
        target = 'bebida1';
      } else {
        text = 'Bebida garantida! Que tal um pastel extra para acompanhar?';
        label = 'Adicionar Pastel Individual';
        target = 'pastel1';
      }
    }
    suggestionText.textContent = text;
    suggestionBtn.textContent = label;
    suggestionBtn.dataset.add = target;
    suggestionBtn.disabled = !target;
    suggestionBox.classList.toggle('is-muted', !state.items.length);
  }
  function buildMessage(){
    const parts = [];
    parts.push('👑 Olá! Gostaria de fazer um pedido:');
    state.items.forEach(it => {
      const flavors = it.flavors && it.flavors.length ? ` (${it.flavors.join(', ')})` : '';
      const line = `- ${it.name}${flavors} — ${formatBRL(it.price)} x ${it.qty} = ${formatBRL(it.price*it.qty)}`;
      parts.push(line);
    });
    const subtotal = state.items.reduce((s, it) => s + it.price * it.qty, 0);
    const fee = state.delivery.enabled ? Math.max(3, Number(state.delivery.fee||3)) : 0;
    if (state.delivery.enabled) parts.push(`Entrega (${formatBRL(fee)})`);
    parts.push(`Total = ${formatBRL(subtotal + fee)}`);
    return parts.join('\n');
  }

  function openWhatsApp(message){
    const text = encodeURIComponent(message);
    const url = `https://wa.me/${phone}?text=${text}`;
    window.open(url, '_blank');
  }

  // Toast helper
  const toastEl = document.getElementById('toast');
  function showToast(msg){
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(()=> toastEl.classList.remove('show'), 1800);
  }

  // Setup cards: flavor toggles, add to order
  $$('.card').forEach(card => {
    const id = card.dataset.id;
    const name = card.dataset.name;
    const price = Number(card.dataset.price);
    const max = Number(card.dataset.maxflavors||0);
    const statusEl = card.querySelector('[data-flavor-status]');
    if (max > 0) tempFlavors.set(id, new Set());
    const bag = tempFlavors.get(id);

    const updateHint = () => {
      if (!statusEl || !bag) return;
      const count = bag.size;
      statusEl.textContent = count ? `Selecionados ${count}/${max} sabores` : `Selecione ate ${max} sabores`;
    };

    const refreshChips = () => {
      if (!bag) return;
      const saturated = bag.size >= max;
      $$('.chip', card).forEach(chip => {
        const flavor = chip.dataset.flavor;
        chip.classList.toggle('disabled', saturated && !bag.has(flavor));
      });
    };

    $$('.chip', card).forEach(chip => {
      chip.addEventListener('click', () => {
        if (!bag) return;
        const flavor = chip.dataset.flavor;
        if (bag.has(flavor)){
          bag.delete(flavor);
          chip.classList.remove('active');
        } else {
          if (bag.size >= max){
            showToast(`Máximo ${max} sabores por combo.`);
            return;
          }
          bag.add(flavor);
          chip.classList.add('active');
        }
        updateHint();
        refreshChips();
      });
    });
    updateHint();
    refreshChips();

    $('.btn-add', card).addEventListener('click', () => {
      const qty = 1;
      let flavors = [];
      if (max > 0){
        if (!bag) return;
        if (bag.size < Math.min(1, max)){
          alert(`Selecione pelo menos 1 sabor (máx. ${max}).`);
          return;
        }
        flavors = Array.from(bag);
        bag.clear();
        $$('.chip', card).forEach(c => c.classList.remove('active'));
        updateHint();
        refreshChips();
      }
      state.items.push({ id, name, price, flavors, qty });
      persist();
      renderSummary();
      showToast('Pedido adicionado ao carrinho!');
    });
  });
  // Delivery toggle
  const toggle = $('#delivery-toggle');
  const feeInput = $('#delivery-fee');
  toggle.checked = !!state.delivery.enabled;
  feeInput.value = Number(state.delivery.fee||3);
  feeInput.disabled = !toggle.checked;
  toggle.addEventListener('change', () => {
    state.delivery.enabled = toggle.checked;
    feeInput.disabled = !toggle.checked;
    persist(); renderSummary();
  });
  feeInput.addEventListener('input', () => {
    const v = Math.max(3, Number(feeInput.value||3));
    state.delivery.fee = v; feeInput.value = v; persist(); renderSummary();
  });

  // WhatsApp order button
  $('#btn-whats').addEventListener('click', () => {
    const msg = buildMessage();
    openWhatsApp(msg);
  });

  if (suggestionBtn) suggestionBtn.addEventListener('click', () => {
    const target = suggestionBtn.dataset.add;
    if (target) addCardById(target);
  });

  if (heroOrder) heroOrder.addEventListener('click', () => {
    const message = 'Olá Rainha do Pastel! Gostaria de pedir o Combo Crocante do Dia com 3 pastéis e 2 sabores.';
    openWhatsApp(message);
  });

  // Floating avatar chat
  const chatFab = $('#chat-fab');
  const bubble = $('#chat-bubble');
  setTimeout(()=> bubble.classList.add('show'), 1200);
  window.addEventListener('scroll', () => { if (window.scrollY > 120) bubble.classList.remove('show'); }, {passive:true});
  bubble.addEventListener('click', () => bubble.classList.remove('show'));
  chatFab.addEventListener('mouseenter', () => bubble.classList.add('show'));
  chatFab.addEventListener('mouseleave', () => setTimeout(()=>bubble.classList.remove('show'), 1200));
  chatFab.addEventListener('click', () => {
    const message = '👑 Hello! I\'d like to order from Rainha do Pastel.';
    openWhatsApp(message);
  });

  // Initial paint
  renderSummary();

  // Images: show real by default; fallback to placeholder on error; support external fallback
  (function initImages(){
    const imgs = $$('img.card-img.real[data-img]');
    function usePlaceholder(img){
      const ph = img.previousElementSibling;
      if (ph && ph.classList.contains('ph')) ph.style.display = 'block';
      img.style.display = 'none';
    }
    function useReal(img){
      const ph = img.previousElementSibling;
      if (ph && ph.classList.contains('ph')) ph.style.display = 'none';
      img.style.display = 'block';
    }
    imgs.forEach(img => {
      let triedFallback = false;
      img.addEventListener('load', () => { if (img.naturalWidth > 0) useReal(img); else {
        // try external fallback if provided
        if (!triedFallback && img.dataset.fallback){ triedFallback = true; img.src = img.dataset.fallback; } else usePlaceholder(img);
      }});
      img.addEventListener('error', () => {
        if (!triedFallback && img.dataset.fallback){ triedFallback = true; img.src = img.dataset.fallback; }
        else usePlaceholder(img);
      });
      if (img.complete){
        if (img.naturalWidth > 0) useReal(img); else {
          if (!triedFallback && img.dataset.fallback){ triedFallback = true; img.src = img.dataset.fallback; }
          else usePlaceholder(img);
        }
      }
    });

    // Generic fallback for any image with data-fallback (e.g., avatar)
    $$('img[data-fallback]:not(.card-img)').forEach(img => {
      let tried = false;
      const swap = () => { if (!tried){ tried = true; img.src = img.dataset.fallback; } };
      img.addEventListener('error', swap);
      if (img.complete && img.naturalWidth === 0) swap();
    });
  })();
})();
