/* ===============================
   Party with Colors — script.js
   - Sorteador normal (URL save)
   - Party com Firebase/Firestore (cores não repetem)
   - Paleta até 45 cores
================================ */

(() => {
  /* ---------- Helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const esc = (s) => (s || "").replace(/[&<>"']/g, (m) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
  }[m]));
  const normalizeCode = (v) => (v || "").replace(/\D/g, "").slice(0, 6);
  const randomPick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const copyToClipboard = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { return false; }
  };

  function hexToRgb(hex){
    const h = (hex || "").replace("#","").trim();
    if (h.length !== 6) return { r: 0, g: 0, b: 0 };
    const r = parseInt(h.slice(0,2), 16);
    const g = parseInt(h.slice(2,4), 16);
    const b = parseInt(h.slice(4,6), 16);
    return { r, g, b };
  }

  function rgbToHex(r,g,b){
    const to = (x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2,"0");
    return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
  }

  

  // HSL -> Hex (cores bonitas e bem distribuídas)
  function hslToHex(h, s, l){
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;

    const c = (1 - Math.abs(2*l - 1)) * s;
    const x = c * (1 - Math.abs(((h/60) % 2) - 1));
    const m = l - c/2;

    let r1=0, g1=0, b1=0;
    if (h < 60) { r1=c; g1=x; b1=0; }
    else if (h < 120) { r1=x; g1=c; b1=0; }
    else if (h < 180) { r1=0; g1=c; b1=x; }
    else if (h < 240) { r1=0; g1=x; b1=c; }
    else if (h < 300) { r1=x; g1=0; b1=c; }
    else { r1=c; g1=0; b1=x; }

    const r = (r1 + m) * 255;
    const g = (g1 + m) * 255;
    const b = (b1 + m) * 255;

    return rgbToHex(r,g,b);
  }

  // Paleta até 45 (bem espaçada). Você pode mudar s/l se quiser.
  function generatePalette(max = 45){
    const n = clamp(max, 1, 45);
    const out = [];

    // “golden angle” para distribuir tons
    const golden = 137.50776405003785;

    // alterna luminosidade para dar variedade (sem ficar pastel demais)
    const lightLevels = [52, 46, 58];
    const satLevels = [78, 86, 72];

    for (let i=0; i<n; i++){
      const h = (i * golden) % 360;
      const l = lightLevels[i % lightLevels.length];
      const s = satLevels[i % satLevels.length];

      const hex = hslToHex(h, s, l);
      const id = `c${String(i+1).padStart(2,"0")}`;
      const name = `Cor ${String(i+1).padStart(2,"0")}`;
      out.push({ id, name, hex });
    }

    // garante unicidade (por segurança)
    const seen = new Set();
    return out.filter(c => {
      if (seen.has(c.hex)) return false;
      seen.add(c.hex);
      return true;
    });
  }

  function shuffle(arr){
    const a = [...arr];
    for (let i=a.length-1; i>0; i--){
      const j = Math.floor(Math.random() * (i+1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Escolhe nome de cor “humano” (simples)
  function prettyColorName(hex){
    // Se quiser melhorar depois: classificar por hue/sat/lum e dar nomes reais.
    // Por agora: retorna o hex como identidade + “Cor”
    return `Cor ${hex.toUpperCase()}`;
  }

  // Determinístico a partir dos nomes (para o sorteador normal fora da party)
  // (não precisa ser crypto forte, só estável)
  function hashString(str){
    let h = 2166136261;
    for (let i=0; i<str.length; i++){
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }

  function pickColorFromNames(names, palette){
    const base = names.join("|").toLowerCase().trim();
    const h = hashString(base);
    return palette[h % palette.length];
  }

  function buildDisplayName(mode, names){
    if (mode === "individual") return names[0] || "Participante";
    if (mode === "dupla") return `${names[0] || "Pessoa"} + ${names[1] || "Pessoa"}`;
    return `Casal: ${names[0] || "Pessoa"} ❤️ ${names[1] || "Pessoa"}`;
  }

  function validateNames(mode, names){
    if (mode === "individual") return (names[0] || "").length >= 2;
    return (names[0] || "").length >= 2 && (names[1] || "").length >= 2;
  }

  function buildShareLink(params){
    const url = new URL(window.location.href);
    Object.entries(params).forEach(([k,v]) => url.searchParams.set(k, v));
    return url.toString();
  }

  /* ---------- Lucide init ---------- */
  function initIcons(){
    if (window.lucide && typeof window.lucide.createIcons === "function"){
      window.lucide.createIcons();
    }
  }

  /* ==========================================================
     1) Sorteador NORMAL (fora da Party)
  ========================================================== */

  const normalUI = {
    segBtns: document.querySelectorAll(".seg-btn[data-mode]"),
    fieldsWrap: $("fields"),
    btnGenerate: $("btnGenerate"),
    btnReset: $("btnReset"),

    resultWrap: $("resultWrap"),
    swatch: $("swatch"),
    hexText: $("hexText"),
    colorName: $("colorName"),
    colorFor: $("colorFor"),

    btnSave: $("btnSave"),
    btnCopy: $("btnCopy"),
    linkBox: $("linkBox"),
    shareLink: $("shareLink"),
    hint: $("hint"),
  };

  let normalMode = "individual";
  const NORMAL_PALETTE = generatePalette(45); // até 45 também no normal

  function normalFieldDefs(mode){
    if (mode === "individual") return [{ id:"name1", label:"Nome", placeholder:"Ex.: Cesar" }];
    return [
      { id:"name1", label:"Nome 1", placeholder:"Ex.: Cesar" },
      { id:"name2", label:"Nome 2", placeholder:"Ex.: Ana" }
    ];
  }

  function renderNormalFields(){
    if (!normalUI.fieldsWrap) return;
    const defs = normalFieldDefs(normalMode);
    normalUI.fieldsWrap.innerHTML = "";

    defs.forEach(d => {
      const div = document.createElement("div");
      div.className = "field";

      const label = document.createElement("label");
      label.setAttribute("for", d.id);
      label.textContent = d.label;

      const input = document.createElement("input");
      input.type = "text";
      input.id = d.id;
      input.placeholder = d.placeholder;

      div.appendChild(label);
      div.appendChild(input);
      normalUI.fieldsWrap.appendChild(div);
    });
  }

  function setNormalMode(mode){
    normalMode = mode;
    normalUI.segBtns?.forEach(btn => {
      const isActive = btn.dataset.mode === mode;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
    renderNormalFields();
  }

  function readNormalNames(){
    const defs = normalFieldDefs(normalMode);
    return defs.map(d => ($(d.id)?.value || "").trim()).filter(Boolean);
  }

  function showNormalResult(color, displayName){
    if (!normalUI.resultWrap) return;

    normalUI.resultWrap.hidden = false;

    if (normalUI.swatch) normalUI.swatch.style.background = color.hex;
    if (normalUI.hexText) normalUI.hexText.textContent = color.hex;

    const cname = (color.name && color.name.startsWith("Cor ")) ? prettyColorName(color.hex) : (color.name || prettyColorName(color.hex));
    if (normalUI.colorName) normalUI.colorName.textContent = cname;
    if (normalUI.colorFor) normalUI.colorFor.textContent = displayName;

    // reset share area
    if (normalUI.linkBox) normalUI.linkBox.hidden = true;
    if (normalUI.btnCopy) normalUI.btnCopy.disabled = true;
    if (normalUI.shareLink) normalUI.shareLink.value = "";
  }

  function generateNormal(){
    const names = readNormalNames();
    if (!validateNames(normalMode, names)){
      alert("Preencha o(s) nome(s) corretamente.");
      return;
    }
    const displayName = buildDisplayName(normalMode, names);

    // determinístico (não repete dentro do normal, mas não é regra)
    const picked = pickColorFromNames(names, NORMAL_PALETTE);
    showNormalResult(picked, displayName);
  }

  function resetNormal(){
    renderNormalFields();
    if (normalUI.resultWrap) normalUI.resultWrap.hidden = true;
    if (normalUI.linkBox) normalUI.linkBox.hidden = true;
    if (normalUI.btnCopy) normalUI.btnCopy.disabled = true;
    if (normalUI.shareLink) normalUI.shareLink.value = "";
  }

  function saveNormalLink(){
    const names = readNormalNames();
    if (!validateNames(normalMode, names)){
      alert("Preencha o(s) nome(s) corretamente.");
      return;
    }

    // pega o que está exibido
    const hex = normalUI.hexText?.textContent?.trim() || "";
    const cname = normalUI.colorName?.textContent?.trim() || "";
    if (!hex || !hex.startsWith("#")){
      alert("Gere uma cor antes de salvar.");
      return;
    }

    const params = {
      mode: normalMode,
      n1: names[0] || "",
      n2: names[1] || "",
      hex,
      cname
    };
    const link = buildShareLink(params);

    if (normalUI.shareLink) normalUI.shareLink.value = link;
    if (normalUI.linkBox) normalUI.linkBox.hidden = false;
    if (normalUI.btnCopy) normalUI.btnCopy.disabled = false;
  }

  async function copyNormalLink(){
    const link = normalUI.shareLink?.value?.trim();
    if (!link) return;
    const ok = await copyToClipboard(link);
    if (normalUI.hint) normalUI.hint.textContent = ok ? "Copiado ✅" : "Não deu pra copiar, copie manualmente.";
  }

  function hydrateNormalFromURL(){
    const url = new URL(window.location.href);
    const mode = url.searchParams.get("mode");
    if (mode === "individual" || mode === "dupla" || mode === "casal"){
      setNormalMode(mode);
    } else {
      setNormalMode("individual");
    }

    const n1 = url.searchParams.get("n1") || "";
    const n2 = url.searchParams.get("n2") || "";
    const hex = url.searchParams.get("hex") || "";
    const cname = url.searchParams.get("cname") || "";

    // preenche inputs se existirem
    if ($("name1")) $("name1").value = n1;
    if ($("name2")) $("name2").value = n2;

    // se veio cor na URL, mostra resultado
    if (hex && hex.startsWith("#")){
      const displayName = buildDisplayName(normalMode, [n1, n2].filter(Boolean));
      showNormalResult({ id:"url", name: cname || prettyColorName(hex), hex }, displayName);
      // mostra link pronto
      if (normalUI.shareLink) normalUI.shareLink.value = window.location.href;
      if (normalUI.linkBox) normalUI.linkBox.hidden = false;
      if (normalUI.btnCopy) normalUI.btnCopy.disabled = false;
    }
  }

  /* ==========================================================
     2) Party (Firebase/Firestore) — cores não repetem
  ========================================================== */

  const partyUI = {
    // create/join
    btnCreate: $("btnCreateParty"),
    partySize: $("partySize"),
    createdCodeBox: $("createdCodeBox"),
    createdCode: $("createdCode"),
    btnCopyCode: $("btnCopyPartyCode"),

    createdLinkBox: $("createdLinkBox"),
    createdLink: $("createdPartyLink"),
    btnCopyCreatedLink: $("btnCopyCreatedLink"),

    codeInput: $("partyCodeInput"),
    btnJoin: $("btnJoinParty"),
    status: $("partyStatus"),

    // room
    room: $("partyRoom"),
    activeCode: $("activePartyCode"),

    partyLinkBox: $("partyLinkBox"),
    partyShareLink: $("partyShareLink"),
    btnCopyPartyLink: $("btnCopyPartyLink"),

    // inside draw
    partyFields: $("partyFields"),
    partyModeBtns: document.querySelectorAll("[data-party-mode]"),
    btnDraw: $("btnDrawPartyColor"),
    btnLeave: $("btnLeaveParty"),

    // list/result
    list: $("partyList"),
    remainingInfo: $("remainingInfo"),
    swatch: $("partySwatch"),
    hex: $("partyHex"),
    colorName: $("partyColorName"),
  };

  let partyUnsub = null;
  let activePartyCode = localStorage.getItem("partyCode") || "";
  let partyMode = "individual";

  const PARTY_MAX_COLORS = 45;
  const PARTY_PALETTE_ALL = generatePalette(PARTY_MAX_COLORS);

  function setPartyStatus(msg){
    if (partyUI.status) partyUI.status.textContent = msg;
  }

  function partyFieldDefs(mode){
    if (mode === "individual") return [{ id:"pname1", label:"Nome", placeholder:"Ex.: Cesar" }];
    return [
      { id:"pname1", label:"Nome 1", placeholder:"Ex.: Cesar" },
      { id:"pname2", label:"Nome 2", placeholder:"Ex.: Ana" }
    ];
  }

  function renderPartyFields(){
    if (!partyUI.partyFields) return;
    const defs = partyFieldDefs(partyMode);
    partyUI.partyFields.innerHTML = "";

    defs.forEach(d => {
      const div = document.createElement("div");
      div.className = "field";

      const label = document.createElement("label");
      label.setAttribute("for", d.id);
      label.textContent = d.label;

      const input = document.createElement("input");
      input.type = "text";
      input.id = d.id;
      input.placeholder = d.placeholder;

      div.appendChild(label);
      div.appendChild(input);
      partyUI.partyFields.appendChild(div);
    });
  }

  function setPartyMode(mode){
    partyMode = mode;
    partyUI.partyModeBtns?.forEach(btn => {
      const active = btn.dataset.partyMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    renderPartyFields();
  }

  function readPartyNames(){
    const defs = partyFieldDefs(partyMode);
    return defs.map(d => ($(d.id)?.value || "").trim()).filter(Boolean);
  }

  function buildPartyLink(code){
    const url = new URL(window.location.href);
    url.searchParams.set("party", code);
    return url.toString();
  }

  function showPartyLink(code){
    const link = buildPartyLink(code);
    if (partyUI.partyShareLink) partyUI.partyShareLink.value = link;
    if (partyUI.partyLinkBox) partyUI.partyLinkBox.hidden = false;
  }

  function showCreatedLink(code){
    const link = buildPartyLink(code);
    if (partyUI.createdLink) partyUI.createdLink.value = link;
    if (partyUI.createdLinkBox) partyUI.createdLinkBox.hidden = false;
  }

  function renderPartyList(items){
    if (!partyUI.list) return;
    partyUI.list.innerHTML = "";

    if (!items.length){
      partyUI.list.innerHTML = `<div class="muted" style="font-size:13px;">Ninguém ainda pegou cor.</div>`;
      return;
    }

    items.forEach(it => {
      const div = document.createElement("div");
      div.className = "party-item";
      div.innerHTML = `
        <div class="party-left">
          <span class="party-dot" style="background:${esc(it.colorHex)}"></span>
          <span class="party-name">${esc(it.displayName || "Participante")}</span>
        </div>
        <div class="party-right">${esc(it.colorName)} • ${esc(it.colorHex)}</div>
      `;
      partyUI.list.appendChild(div);
    });
  }

  async function ensureFirebaseReady(){
    if (!window.__fb) throw new Error("Firebase não carregou (window.__fb vazio).");
    return window.__fb;
  }

  function digits6(){
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async function createParty(){
    const { db, doc, getDoc, setDoc, serverTimestamp } = await ensureFirebaseReady();

    // tamanho escolhido (2..45)
    const requested = Number(partyUI.partySize?.value || 6);
    const maxParticipants = clamp(requested, 2, PARTY_PALETTE_ALL.length);

    // seleciona N cores aleatórias do pool total
    const remainingColors = shuffle(PARTY_PALETTE_ALL).slice(0, maxParticipants);

    // gera um código que não exista
    let code = "";
    for (let i=0; i<10; i++){
      const tryCode = digits6();
      const ref = doc(db, "parties", tryCode);
      const snap = await getDoc(ref);
      if (!snap.exists()){ code = tryCode; break; }
    }
    if (!code) throw new Error("Não consegui gerar um código. Tenta de novo.");

    await setDoc(doc(db, "parties", code), {
      createdAt: serverTimestamp(),
      maxParticipants,
      remainingColors
    });

    // UI: mostra código + link
    if (partyUI.createdCode) partyUI.createdCode.textContent = code;
    if (partyUI.createdCodeBox) partyUI.createdCodeBox.hidden = false;
    showCreatedLink(code);

    await joinParty(code);
  }

  async function joinParty(code){
    code = normalizeCode(code);
    if (code.length !== 6){
      setPartyStatus("Código inválido (precisa ter 6 dígitos).");
      return;
    }

    const { db, doc, getDoc, auth, setDoc, serverTimestamp, onSnapshot, collection, query, orderBy } = await ensureFirebaseReady();

    const partyRef = doc(db, "parties", code);
    const partySnap = await getDoc(partyRef);
    if (!partySnap.exists()){
      setPartyStatus("Essa festa não existe (confere o código).");
      return;
    }

    const pdata = partySnap.data();
    const maxP = pdata?.maxParticipants || PARTY_PALETTE_ALL.length;
    const rem = (pdata?.remainingColors || []).length;

    // se não tem mais cor, está cheia (porque cada cor = 1 participante)
    if (rem <= 0){
      setPartyStatus("Essa festa já atingiu o limite (sem cores disponíveis).");
      return;
    }

    activePartyCode = code;
    localStorage.setItem("partyCode", code);

    const uid = auth.currentUser.uid;
    await setDoc(doc(db, "parties", code, "members", uid), {
      updatedAt: serverTimestamp()
    }, { merge: true });

    // UI
    if (partyUI.activeCode) partyUI.activeCode.textContent = code;
    if (partyUI.room) partyUI.room.hidden = false;
    showPartyLink(code);
    setPartyStatus(`Ativo: festa ${code}`);

    // listeners realtime
    if (partyUnsub) partyUnsub();

    const unsubParty = onSnapshot(partyRef, (snap) => {
      const data = snap.data();
      const max = data?.maxParticipants || PARTY_PALETTE_ALL.length;
      const remaining = (data?.remainingColors || []).length;
      const used = max - remaining;
      if (partyUI.remainingInfo){
        partyUI.remainingInfo.textContent = `Participantes: ${used}/${max} • Cores restantes: ${remaining}`;
      }
    });

    const membersQ = query(collection(db, "parties", code, "members"), orderBy("updatedAt", "desc"));
    const unsubMembers = onSnapshot(membersQ, (qs) => {
      const list = [];
      qs.forEach(d => {
        const m = d.data();
        if (m.colorHex && m.colorName) list.push(m);
      });
      renderPartyList(list);
    });

    partyUnsub = () => { unsubParty?.(); unsubMembers?.(); };

    // pinta meu card se já tinha cor
    const meRef = doc(db, "parties", code, "members", uid);
    const meSnap = await getDoc(meRef);
    const me = meSnap.data();

    if (me?.colorHex){
      if (partyUI.swatch) partyUI.swatch.style.background = me.colorHex;
      if (partyUI.hex) partyUI.hex.textContent = me.colorHex;
      if (partyUI.colorName) partyUI.colorName.textContent = me.colorName;
    } else {
      if (partyUI.swatch) partyUI.swatch.style.background = "#E9ECF6";
      if (partyUI.hex) partyUI.hex.textContent = "#------";
      if (partyUI.colorName) partyUI.colorName.textContent = "Ainda sem cor";
    }
  }

  async function drawPartyColor(){
    if (!activePartyCode){
      setPartyStatus("Você não está em nenhuma festa.");
      return;
    }

    const names = readPartyNames();
    if (!validateNames(partyMode, names)){
      setPartyStatus("Preencha o(s) nome(s) corretamente antes de sortear.");
      return;
    }

    const displayName = buildDisplayName(partyMode, names);

    const { db, doc, auth, runTransaction, getDoc, serverTimestamp } = await ensureFirebaseReady();

    const code = activePartyCode;
    const uid = auth.currentUser.uid;

    const partyRef = doc(db, "parties", code);
    const memberRef = doc(db, "parties", code, "members", uid);

    await runTransaction(db, async (tx) => {
      const partySnap = await tx.get(partyRef);
      const memberSnap = await tx.get(memberRef);

      if (!partySnap.exists()) throw new Error("Festa não existe mais.");

      const partyData = partySnap.data();
      const remaining = partyData.remainingColors || [];
      const maxP = partyData.maxParticipants || PARTY_PALETTE_ALL.length;

      const memberData = memberSnap.exists() ? memberSnap.data() : {};

      // se já tem cor, só atualiza o nome/mode e sai
      if (memberData?.colorHex){
        tx.set(memberRef, {
          displayName,
          mode: partyMode,
          names,
          updatedAt: serverTimestamp()
        }, { merge: true });
        return;
      }

      // se acabou cor, não deixa
      if (!remaining.length){
        throw new Error(`Acabaram as cores disponíveis (limite ${maxP} participantes).`);
      }

      // escolhe uma cor disponível e remove do pool
      const chosen = randomPick(remaining);
      const nextRemaining = remaining.filter(c => c.id !== chosen.id);

      tx.update(partyRef, { remainingColors: nextRemaining });

      tx.set(memberRef, {
        displayName,
        mode: partyMode,
        names,
        colorId: chosen.id,
        colorName: chosen.name || prettyColorName(chosen.hex),
        colorHex: chosen.hex,
        updatedAt: serverTimestamp()
      }, { merge: true });
    });

    // pinta meu card
    const meSnap = await getDoc(memberRef);
    const me = meSnap.data();
    if (me?.colorHex){
      if (partyUI.swatch) partyUI.swatch.style.background = me.colorHex;
      if (partyUI.hex) partyUI.hex.textContent = me.colorHex;
      if (partyUI.colorName) partyUI.colorName.textContent = me.colorName;
      setPartyStatus("Cor gerada ✅");
    }
  }

  function leaveParty(){
    if (partyUnsub) partyUnsub();
    partyUnsub = null;
    activePartyCode = "";
    localStorage.removeItem("partyCode");
    if (partyUI.room) partyUI.room.hidden = true;
    setPartyStatus("Nenhuma festa ativa.");
  }

  /* ==========================================================
     Bind events
  ========================================================== */

  function bindNormal(){
    // modo
    normalUI.segBtns?.forEach(btn => {
      btn.addEventListener("click", () => setNormalMode(btn.dataset.mode));
    });

    normalUI.btnGenerate?.addEventListener("click", generateNormal);
    normalUI.btnReset?.addEventListener("click", resetNormal);
    normalUI.btnSave?.addEventListener("click", saveNormalLink);
    normalUI.btnCopy?.addEventListener("click", copyNormalLink);
  }

  function bindParty(){
    partyUI.codeInput?.addEventListener("input", () => {
      partyUI.codeInput.value = normalizeCode(partyUI.codeInput.value);
    });

    partyUI.btnCreate?.addEventListener("click", async () => {
      try { await createParty(); }
      catch (e) { setPartyStatus(e?.message || "Erro ao criar festa."); }
    });

    partyUI.btnJoin?.addEventListener("click", async () => {
      try { await joinParty(partyUI.codeInput.value); }
      catch (e) { setPartyStatus(e?.message || "Erro ao entrar na festa."); }
    });

    partyUI.btnDraw?.addEventListener("click", async () => {
      try { await drawPartyColor(); }
      catch (e) { setPartyStatus(e?.message || "Erro ao sortear cor."); }
    });

    partyUI.btnLeave?.addEventListener("click", () => leaveParty());

    partyUI.partyModeBtns?.forEach(btn => {
      btn.addEventListener("click", () => setPartyMode(btn.dataset.partyMode));
    });

    partyUI.btnCopyPartyLink?.addEventListener("click", async () => {
      const link = partyUI.partyShareLink?.value?.trim();
      if (!link) return;
      const ok = await copyToClipboard(link);
      setPartyStatus(ok ? "Link copiado ✅" : "Não deu pra copiar. Copie manualmente.");
    });

    partyUI.btnCopyCreatedLink?.addEventListener("click", async () => {
      const link = partyUI.createdLink?.value?.trim();
      if (!link) return;
      const ok = await copyToClipboard(link);
      setPartyStatus(ok ? "Link copiado ✅" : "Não deu pra copiar. Copie manualmente.");
    });

    partyUI.btnCopyCode?.addEventListener("click", async () => {
      const code = partyUI.createdCode?.textContent?.trim();
      if (!code) return;
      const ok = await copyToClipboard(code);
      setPartyStatus(ok ? "Código copiado ✅" : "Não deu pra copiar. Copie manualmente.");
    });
  }
  async function waitForFirebaseReady(timeoutMs = 8000){
  const start = Date.now();

  while (!window.__fb){
    if (Date.now() - start > timeoutMs) throw new Error("Firebase não carregou a tempo.");
    await new Promise(r => setTimeout(r, 60));
  }

  // garante que tem usuário anônimo (auth pronto)
  const { auth } = window.__fb;
  if (auth?.currentUser) return window.__fb;

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Auth não carregou a tempo.")), timeoutMs);
    const unsub = auth.onAuthStateChanged((u) => {
      if (u){
        clearTimeout(t);
        unsub();
        resolve();
      }
    }, (err) => {
      clearTimeout(t);
      unsub();
      reject(err);
    });
  });

  return window.__fb;
}


 async function hydratePartyFromURLorStorage(){
  // init fields default
  setPartyMode("individual");

  const url = new URL(window.location.href);
  const partyFromLink = normalizeCode(url.searchParams.get("party"));
  const fallback = activePartyCode;

  const codeToJoin =
    (partyFromLink && partyFromLink.length === 6) ? partyFromLink :
    (fallback && fallback.length === 6) ? fallback :
    "";

  if (!codeToJoin) return;

  try{
    await waitForFirebaseReady();   // ✅ espera firebase + auth
    await joinParty(codeToJoin);    // ✅ agora entra certo
  } catch (e){
    console.error("Auto-join party falhou:", e);
    setPartyStatus("Não consegui entrar automaticamente. Tente clicar em Entrar.");
  }
}


  /* ==========================================================
     GSAP (opcional): você pode ligar depois
     (deixei neutro pra não quebrar)
  ========================================================== */
  function initGSAP(){
    // Se você quiser, a gente anima depois.
    // Mantive vazio pra evitar conflitos.
  }

  function fillPartySizeSelect(){
  const sel = document.getElementById("partySize");
  if (!sel) return;

  sel.innerHTML = "";

  const defaultValue = 12;

  for (let n = 2; n <= PARTY_MAX_COLORS; n++){
    const opt = document.createElement("option");
    opt.value = String(n);
    opt.textContent = String(n);
    if (n === defaultValue) opt.selected = true;
    sel.appendChild(opt);
  }
}

  
  /* ==========================================================
     Init
  ========================================================== */

 function init(){
  initIcons();

  fillPartySizeSelect(); // 👈 AQUI

  // normal
  if (normalUI.fieldsWrap){
    bindNormal();
    hydrateNormalFromURL();
  }

  // party
  if (partyUI.btnCreate || partyUI.btnJoin){
    bindParty();
    hydratePartyFromURLorStorage();
  }

  initGSAP();
  initIcons();
}


  // roda quando DOM pronto
  if (document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();

