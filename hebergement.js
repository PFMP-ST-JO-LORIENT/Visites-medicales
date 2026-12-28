/* Visites médicales · version hébergée (GitHub Pages + Supabase)
   Relie l'application à sa base de données en ligne et gère les connexions.
   Seules les personnes invitées par l'administration peuvent entrer.
   Réglages : fichier config.js (adresse et clé publique du projet Supabase). */
(function () {
  'use strict';
  const CFG = Object.assign({}, window.VM_CONFIG || {});
  const TITRE = CFG.nom || 'Visites médicales';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const create = window.__SB_MOCK || (window.supabase && window.supabase.createClient);
  const sb = CFG.url && CFG.cle && create ? create(CFG.url, CFG.cle, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
  let session = null, membre = null, resolveReady;
  const ready = new Promise(r => { resolveReady = r; });

  /* ---------------- écran de connexion ---------------- */
  const css = `
  #hGate{position:fixed;inset:0;z-index:2147483000;background:#f4f6fb;overflow:auto;font:15px/1.5 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14213d}
  #hGate .hTop{background:#fff;padding:14px 20px;border-bottom:4px solid #0068b4;display:flex;align-items:center;gap:14px}
  #hGate .hTop img{height:56px}#hGate .hTop b{font-size:19px;color:#0068b4}#hGate .hTop small{display:block;color:#e6007e;letter-spacing:.12em;text-transform:uppercase;font-size:11px;font-weight:700}
  #hGate .hCard{max-width:440px;margin:28px auto;background:#fff;border:1px solid #dde3ee;border-radius:16px;padding:22px;box-shadow:0 8px 30px rgba(0,60,120,.08)}
  #hGate h2{margin:0 0 4px;font-size:20px}#hGate p{margin:6px 0}
  #hGate label{display:block;font-weight:600;margin-top:12px;font-size:14px}
  #hGate input{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:12px;border:1px solid #c9d2e3;border-radius:10px;font:inherit;font-size:16px}
  #hGate input:focus{outline:3px solid rgba(0,104,180,.25);border-color:#0068b4}
  #hGate .hBtn{display:block;width:100%;margin-top:16px;padding:13px;border:0;border-radius:10px;background:#0068b4;color:#fff;font:inherit;font-weight:700;font-size:16px;cursor:pointer}
  #hGate .hBtn[disabled]{opacity:.6;cursor:wait}
  #hGate .hLink{background:none;border:0;color:#0068b4;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-top:12px;display:inline-block}
  #hGate .hMsg{margin-top:12px;padding:10px 12px;border-radius:10px;display:none}
  #hGate .hMsg.err{display:block;background:#fdecea;color:#9b1c1c}#hGate .hMsg.ok{display:block;background:#e7f6ec;color:#1d6b35}
  #hGate .hSub{color:#5b6680;font-size:13.5px}
  #hBar{position:fixed;right:10px;bottom:10px;z-index:2147482000;display:flex;gap:6px;align-items:center;background:#fff;border:1px solid #dde3ee;border-radius:999px;padding:5px 6px 5px 12px;font:13px Inter,system-ui,sans-serif;color:#5b6680;box-shadow:0 4px 16px rgba(0,0,0,.08)}
  #hBar button{border:1px solid #dde3ee;background:#f7f9fd;border-radius:999px;padding:5px 10px;font:inherit;color:#14213d;cursor:pointer}
  @media print{#hBar{display:none}}`;
  let gate = null;
  function styler() { if (document.getElementById('hCss')) return; const st = document.createElement('style'); st.id = 'hCss'; st.textContent = css; document.head.appendChild(st); }
  function showGate(html) {
    if (!gate) {
      styler();
      gate = document.createElement('div'); gate.id = 'hGate'; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-modal', 'true');
      (document.body || document.documentElement).appendChild(gate);
    }
    gate.hidden = false;
    const logo = CFG.logo ? `<img src="${esc(CFG.logo)}" alt="">` : '';
    gate.innerHTML = `<div class="hTop">${logo}<div><b>${esc(TITRE)}</b><small>Accès réservé · données de santé</small></div></div><div class="hCard">${html}</div>`;
    const f = gate.querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
  }
  function hideGate() { if (gate) { gate.hidden = true; gate.innerHTML = ''; } }
  function msg(t, ok) { const m = gate && gate.querySelector('.hMsg'); if (m) { m.className = 'hMsg ' + (ok ? 'ok' : 'err'); m.textContent = t; } }
  function busy(f, on) { const b = f.querySelector('.hBtn'); if (b) b.disabled = on; }
  const data = f => Object.fromEntries(new FormData(f));
  const lien = () => location.origin + location.pathname;
  const MIN = 10;

  function ecranConnexion(info) {
    showGate(`<h2>Connexion</h2><p class="hSub">Application réservée aux personnes invitées : direction, médecins scolaires, infirmière.</p>
      <form id="hF" novalidate>
      <label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Mot de passe<input name="mdp" type="password" autocomplete="current-password" required></label>
      <button class="hBtn" type="submit">Se connecter</button><div class="hMsg" role="alert"></div></form>
      <button class="hLink" data-go="creer">Créer mon compte (sur invitation)</button><br><button class="hLink" data-go="oubli">Mot de passe oublié</button>`);
    if (info) msg(info, true);
    gate.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ({ creer: ecranCreer, oubli: ecranOubli })[b.dataset.go]());
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f), email = String(d.email || '').trim().toLowerCase();
      if (!email || !d.mdp) { msg('Entrez votre adresse et votre mot de passe.'); return; }
      busy(f, true); const { error } = await sb.auth.signInWithPassword({ email, password: d.mdp }); busy(f, false);
      if (error) msg(/confirm/i.test(error.message) ? 'Adresse pas encore confirmée : ouvrez le lien reçu par e-mail.' : 'Adresse ou mot de passe incorrect.');
      else await apresConnexion();
    };
  }
  function ecranCreer() {
    showGate(`<h2>Créer mon compte</h2><p class="hSub">Utilisez l’adresse e-mail à laquelle la direction vous a invité(e).</p>
      <form id="hF" novalidate>
      <label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Mot de passe (${MIN} caractères minimum)<input name="mdp" type="password" autocomplete="new-password" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Créer mon compte</button><div class="hMsg" role="alert"></div></form>
      <button class="hLink" data-go="x">Retour à la connexion</button>`);
    gate.querySelector('[data-go]').onclick = () => ecranConnexion();
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f), email = String(d.email || '').trim().toLowerCase();
      if (!email) { msg('Entrez votre adresse.'); return; }
      if (String(d.mdp || '').length < MIN) { msg(MIN + ' caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true);
      const inv = await sb.rpc('invitation_existe', { p_email: email });
      if (inv.error) { busy(f, false); msg('Base injoignable : ' + inv.error.message); return; }
      if (!inv.data) { busy(f, false); msg('Cette adresse n’a pas été invitée. Demandez à la direction de vous inviter.'); return; }
      const { data: r, error } = await sb.auth.signUp({ email, password: d.mdp, options: { emailRedirectTo: lien() } });
      busy(f, false);
      if (error) { msg(/registered|exists/i.test(error.message) ? 'Un compte existe déjà avec cette adresse : connectez-vous.' : 'Création impossible : ' + error.message); return; }
      if (r.session) await apresConnexion();
      else ecranConnexion('Compte créé. Ouvrez le lien de confirmation reçu par e-mail, puis connectez-vous.');
    };
  }
  function ecranOubli() {
    showGate(`<h2>Mot de passe oublié</h2><form id="hF" novalidate><label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
      <button class="hBtn" type="submit">Recevoir un lien</button><div class="hMsg" role="alert"></div></form><button class="hLink" data-go="x">Retour</button>`);
    gate.querySelector('[data-go]').onclick = () => ecranConnexion();
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, email = String(data(f).email || '').trim().toLowerCase(); if (!email) return;
      busy(f, true); await sb.auth.resetPasswordForEmail(email, { redirectTo: lien() }); busy(f, false);
      msg('Si cette adresse a un compte, un lien vient de lui être envoyé.', true);
    };
  }
  function ecranNouveauMdp() {
    showGate(`<h2>Nouveau mot de passe</h2><form id="hF" novalidate>
      <label>Nouveau mot de passe (${MIN} caractères minimum)<input name="mdp" type="password" autocomplete="new-password" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Enregistrer</button><div class="hMsg" role="alert"></div></form>`);
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f);
      if (String(d.mdp || '').length < MIN) { msg(MIN + ' caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true); const { error } = await sb.auth.updateUser({ password: d.mdp }); busy(f, false);
      if (error) msg(error.message); else { history.replaceState(null, '', location.pathname); await apresConnexion(); }
    };
  }
  function changerMdp() {
    showGate(`<h2>Changer mon mot de passe</h2><form id="hF" novalidate>
      <label>Nouveau mot de passe (${MIN} caractères minimum)<input name="mdp" type="password" autocomplete="new-password" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Enregistrer</button><div class="hMsg" role="alert"></div></form><button class="hLink" data-go="x">Annuler</button>`);
    gate.querySelector('[data-go]').onclick = hideGate;
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f);
      if (String(d.mdp || '').length < MIN) { msg(MIN + ' caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true); const { error } = await sb.auth.updateUser({ password: d.mdp }); busy(f, false);
      if (error) msg(error.message); else { msg('Mot de passe changé.', true); setTimeout(hideGate, 900); }
    };
  }
  function ecranSansConfig() {
    showGate(`<h2>Application pas encore reliée à sa base</h2><p>Le fichier <b>config.js</b> ne contient pas encore l’adresse et la clé publique du projet Supabase.</p><p class="hSub">Voir le guide d’installation, étape 4.</p>`);
  }
  function ecranRefus(email) {
    showGate(`<h2>Accès non autorisé</h2><p>Le compte <b>${esc(email)}</b> n’a pas (ou plus) accès à cette application.</p><p class="hSub">Demandez à la direction de vous inviter avec cette adresse.</p><button class="hBtn" data-go="x">Se déconnecter</button>`);
    gate.querySelector('[data-go]').onclick = sortir;
  }
  async function sortir() { try { await sb.auth.signOut(); } catch (e) {} location.replace(location.pathname); }

  function barre() {
    if (document.getElementById('hBar')) return;
    styler();
    const b = document.createElement('div'); b.id = 'hBar';
    b.innerHTML = `<span>${esc(membre.nom || session.user.email)}${membre.role === 'admin' && !/admin/i.test(membre.nom || '') ? ' · administration' : membre.role === 'lecture' ? ' · consultation seule' : ''}</span><button type="button" data-h="inst" hidden>📲 Installer l’application</button><button type="button" data-h="mdp">Mot de passe</button><button type="button" data-h="out">Se déconnecter</button>`;
    b.querySelector('[data-h=mdp]').onclick = changerMdp; b.querySelector('[data-h=out]').onclick = sortir;
    b.querySelector('[data-h=inst]').onclick = installer;
    document.body.appendChild(b); majInst();
  }
  /* ---------------- installation sur l'ordinateur ou la tablette ---------------- */
  let instEvt = null;
  const autonome = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|Edg|CriOS|EdgiOS/.test(navigator.userAgent);
  function majInst(fini) {
    const b = document.querySelector('#hBar [data-h=inst]'); if (!b) return;
    b.hidden = !!(fini || autonome() || !(instEvt || apple()));
  }
  async function installer() {
    if (instEvt) { instEvt.prompt(); const r = await instEvt.userChoice.catch(() => null); instEvt = null; majInst(r && r.outcome === 'accepted'); return; }
    alert('Pour installer l’application :\n• Sur iPhone ou iPad (Safari) : bouton Partager, puis « Sur l’écran d’accueil ».\n• Sur Mac (Safari) : menu Fichier, puis « Ajouter au Dock ».\n• Sur PC (Edge ou Chrome) : icône d’installation à droite de la barre d’adresse.');
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; majInst(); });
  window.addEventListener('appinstalled', () => majInst(true));
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  async function apresConnexion() {
    const s = await sb.auth.getSession(); session = s.data.session;
    if (!session) { ecranConnexion(); return; }
    const j = await sb.rpc('rejoindre');
    if (j.error || !j.data) { ecranRefus(session.user.email); return; }
    const m = await sb.from('membres').select('*').eq('user_id', session.user.id).maybeSingle();
    if (m.error || !m.data) { ecranRefus(session.user.email); return; }
    membre = m.data; api.membre = membre; api.role = membre.role;
    hideGate(); barre(); resolveReady();
  }

  /* ---------------- base de données (même interface que dans Claude) ---------------- */
  const cache = {}, subs = {}, enCours = new Map();
  const cle = (c, id) => c + '\u0000' + id;
  let charge = false, canal = null, coupe = false;
  const col = c => (cache[c] = cache[c] || new Map());
  const docSnap = (c, id) => { const v = col(c).get(id); return { id, exists: v !== undefined, data: () => v }; };
  const snap = c => ({ docs: [...col(c).entries()].map(([id, v]) => ({ id, exists: true, data: () => v })) });
  const emit = c => (subs[c] || []).forEach(f => { try { f(); } catch (e) { console.error(e); } });
  async function chargerTout() {
    const vu = new Set(), chg = new Set(), premier = !charge; let de = 0;
    for (;;) {
      const { data, error } = await sb.from('docs').select('col,id,data').order('col').order('id').range(de, de + 999);
      if (error) throw error;
      for (const x of data) { if (enCours.has(cle(x.col, x.id))) { vu.add(cle(x.col, x.id)); continue; } const o = col(x.col).get(x.id); if (o === undefined || JSON.stringify(o) !== JSON.stringify(x.data)) { col(x.col).set(x.id, x.data); chg.add(x.col); } vu.add(x.col + '\u0000' + x.id); }
      if (data.length < 1000) break; de += 1000;
    }
    for (const [c, m] of Object.entries(cache)) for (const id of [...m.keys()]) if (!vu.has(c + '\u0000' + id) && !enCours.has(cle(c, id))) { m.delete(id); chg.add(c); }
    charge = true; window.claude.hosted && (window.claude.hosted.lu = new Date());
    (premier ? Object.keys(subs).concat(Object.keys(cache)) : [...chg]).forEach(emit);
  }
  function ecouter() {
    canal = sb.channel('docs-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        if (p.eventType === 'DELETE') { const o = p.old || {}; if (o.col) { col(o.col).delete(o.id); emit(o.col); } }
        else { const n = p.new; if (enCours.has(cle(n.col, n.id))) return; col(n.col).set(n.id, n.data); emit(n.col); }
      })
      .subscribe(st => {
        if (st === 'SUBSCRIBED') { if (coupe) { coupe = false; chargerTout().catch(() => {}); } }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') coupe = true;
      });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && charge) chargerTout().catch(() => {}); });
  // filet de sécurité : relecture complète toutes les 45 s quand la page est visible, et au retour sur la fenêtre
  setInterval(() => { if (document.visibilityState === 'visible' && charge) chargerTout().catch(() => {}); }, 45000);
  window.addEventListener('focus', () => { if (charge) chargerTout().catch(() => {}); });
  window.addEventListener('online', () => { if (charge) chargerTout().catch(() => {}); });
  const erreur = e => { const x = new Error(e && e.message || 'erreur'); x.code = (e && e.code === '42501') || /row-level security|permission/i.test(x.message) ? 'denied' : /quota|space|size/i.test(x.message) ? 'quota_exceeded' : 'network'; return x; };
  // écriture « optimiste » : la donnée reste affichée pendant l'envoi ; une relecture du serveur ne l'efface pas
  async function ecrireLot(c, items) {
    const avant = items.map(([id]) => [id, col(c).get(id)]);
    items.forEach(([id, obj]) => { col(c).set(id, obj); enCours.set(cle(c, id), (enCours.get(cle(c, id)) || 0) + 1); });
    emit(c);
    try {
      for (let i = 0; i < items.length; i += 200) {
        const rows = items.slice(i, i + 200).map(([id, obj]) => ({ col: c, id, data: obj }));
        const { error } = await sb.from('docs').upsert(rows.length === 1 ? rows[0] : rows, { onConflict: 'col,id' });
        if (error) throw erreur(error);
      }
    } catch (e) {
      avant.forEach(([id, v]) => { if (v === undefined) col(c).delete(id); else col(c).set(id, v); });
      emit(c); throw e;
    } finally {
      items.forEach(([id]) => { const k = cle(c, id), n = (enCours.get(k) || 1) - 1; if (n > 0) enCours.set(k, n); else enCours.delete(k); });
    }
  }
  const ecrire = (c, id, obj) => ecrireLot(c, [[id, obj]]);
  async function effacer(c, id) {
    const { error } = await sb.from('docs').delete().eq('col', c).eq('id', id);
    if (error) throw erreur(error);
    col(c).delete(id); emit(c);
  }
  const ref = (c, id) => ({
    set: o => ecrire(c, id, JSON.parse(JSON.stringify(o))),
    delete: () => effacer(c, id),
    onSnapshot(cb) { (subs[c] = subs[c] || []).push(() => cb(docSnap(c, id))); if (charge) cb(docSnap(c, id)); return () => {}; }
  });
  const db = {
    setMany: (c, items) => ecrireLot(c, items.map(([id, o]) => [id, JSON.parse(JSON.stringify(o))])),
    pending: () => enCours.size,
    collection: c => ({ doc: id => ref(c, id), onSnapshot(cb) { (subs[c] = subs[c] || []).push(() => cb(snap(c))); if (charge) cb(snap(c)); return () => {}; } }),
    doc: path => { const [c, id] = path.split('/'); return ref(c, id); }
  };
  let dbPret = null;
  const ouvrirDb = () => dbPret || (dbPret = (async () => { await ready; await chargerTout(); ecouter(); return db; })());

  /* ---------------- fichiers (scans, certificats) : espace privé ---------------- */
  const signes = new Map();
  async function urlSignee(path) {
    const s = signes.get(path); if (s && s.t > Date.now()) return s.u;
    const { data, error } = await sb.storage.from('fichiers').createSignedUrl(path, 600);
    if (error) throw error; signes.set(path, { u: data.signedUrl, t: Date.now() + 540e3 }); return data.signedUrl;
  }
  const assets = {
    async upload(file, o) {
      const nom = String(file.name || 'certificat.pdf').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
      const path = new Date().toISOString().slice(0, 7) + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '_' + nom;
      const { error } = await sb.storage.from('fichiers').upload(path, file, { contentType: (o && o.type) || file.type || 'application/octet-stream' });
      if (error) throw erreur(error);
      return { id: path, url: '/_blob/' + path };
    },
    async delete(id) { const { error } = await sb.storage.from('fichiers').remove([id]); if (error) throw erreur(error); signes.delete(id); }
  };
  const blobPath = u => { const s = String(u || ''); const i = s.indexOf('/_blob/'); return i >= 0 && (i === 0 || s.startsWith(location.origin)) ? decodeURIComponent(s.slice(i + 7)) : null; };
  const fetch0 = window.fetch.bind(window);
  window.fetch = (input, init) => { const p = typeof input === 'string' ? blobPath(input) : null; return p && sb ? urlSignee(p).then(u => fetch0(u, init)) : fetch0(input, init); };
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
    const p = blobPath(a.getAttribute('href')); if (!p || !sb) return;
    ev.preventDefault(); ev.stopPropagation(); const w = window.open('about:blank', '_blank');
    urlSignee(p).then(u => { if (w) w.location = u; else location.href = u; }).catch(() => { if (w) w.close(); alert('Fichier introuvable ou accès refusé.'); });
  }, true);

  /* ---------------- téléchargements ---------------- */
  const downloads = {
    async save({ filename, data }) {
      const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      const a = document.createElement('a'); a.href = u; a.download = String(filename || 'fichier'); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
    }
  };

  /* ---------------- comptes (administration) ---------------- */
  const ok = r => { if (r.error) throw erreur(r.error); return r.data; };
  const admin = {
    async list() {
      const [m, i] = await Promise.all([sb.from('membres').select('*').order('created_at'), sb.from('invitations').select('*').order('created_at')]);
      return { membres: ok(m) || [], invitations: ok(i) || [] };
    },
    async invite({ email, nom, role }) { ok(await sb.from('invitations').upsert({ email: String(email).trim().toLowerCase(), nom: nom || '', role: role === 'admin' ? 'admin' : role === 'lecture' ? 'lecture' : 'equipe' })); },
    async uninvite(email) { ok(await sb.from('invitations').delete().eq('email', email)); },
    async remove(user_id) { ok(await sb.rpc('retirer_membre', { p_user: user_id })); },
    async setRole(user_id, role) { ok(await sb.rpc('changer_role', { p_user: user_id, p_role: role })); },
    async transfer(user_id) { ok(await sb.rpc('transferer_propriete', { p_user: user_id })); }
  };
  const api = { membre: null, role: '', signOut: sortir, changePassword: changerMdp, admin, lien, recharger: () => { if (charge) chargerTout().catch(() => {}); } };

  window.claude = {
    hosted: api,
    async use(n) {
      if (n === 'downloads') return downloads;
      if (!sb) return null;
      if (n === 'db') return ouvrirDb();
      if (n === 'assets') { await ready; return assets; }
      return null;
    }
  };

  /* ---------------- démarrage ---------------- */
  async function demarrer() {
    if (!sb) { ecranSansConfig(); return; }
    sb.auth.onAuthStateChange(ev => {
      if (ev === 'PASSWORD_RECOVERY') ecranNouveauMdp();
      else if (ev === 'SIGNED_OUT' && membre) location.replace(location.pathname);
    });
    if (/type=recovery/.test(location.hash)) return;
    const s = await sb.auth.getSession();
    if (s.data && s.data.session) await apresConnexion(); else ecranConnexion();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();

/* ---------------- nouvelle version de l'application ----------------
   Vérifie régulièrement si une version plus récente est en ligne et propose de recharger. */
(function () {
  const meta = document.querySelector('meta[name="vm-version"]'), mine = meta ? meta.content : '';
  if (!mine) return;
  const fr = v => { const d = new Date(v); return isNaN(d) ? v : d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  window.claude && window.claude.hosted && (window.claude.hosted.version = fr(mine));
  const tag = () => { const s = document.getElementById('sync'); if (!s || document.getElementById('vmVer')) return; const v = document.createElement('small'); v.id = 'vmVer'; v.style.cssText = 'opacity:.7;margin-left:6px'; v.textContent = '· version du ' + fr(mine); s.after(v); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', tag) : tag(); setTimeout(tag, 1500);
  let shown = false;
  async function check() {
    if (shown || document.visibilityState !== 'visible') return;
    try {
      const r = await fetch('index.html?v=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const m = (await r.text()).match(/<meta name="vm-version" content="([^"]+)"/);
      if (!m || m[1] <= mine) return;
      shown = true;
      const b = document.createElement('div');
      b.setAttribute('role', 'alert');
      b.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:#0068b4;color:#fff;padding:12px 16px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3);display:flex;gap:12px;align-items:center;font:600 15px system-ui,sans-serif;max-width:calc(100% - 24px)';
      b.innerHTML = '<span>Une nouvelle version de l’application est disponible.</span>';
      const k = document.createElement('button');
      k.textContent = 'Mettre à jour';
      k.style.cssText = 'background:#fff;color:#0068b4;border:0;border-radius:8px;padding:8px 14px;font:700 15px system-ui,sans-serif;cursor:pointer';
      k.onclick = async () => { try { const ks = await caches.keys(); await Promise.all(ks.map(x => caches.delete(x))); const rg = await navigator.serviceWorker?.getRegistration(); await rg?.update(); } catch (x) {} location.replace(location.pathname + '?maj=' + Date.now() + location.hash); };
      b.appendChild(k); document.body.appendChild(b);
    } catch (x) {}
  }
  setTimeout(check, 4000);
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
})();

/* ne pas fermer la page pendant un enregistrement */
window.addEventListener('beforeunload', e => { try { if (window.__vmPending && window.__vmPending() > 0) { e.preventDefault(); e.returnValue = ''; } } catch (x) {} });
