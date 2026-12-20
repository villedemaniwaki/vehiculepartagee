// Journal de bord : réservé aux gestionnaires connectés (voir table « gestionnaires »).
// Conçu pour l'ordinateur (grand tableau, filtres) et lisible aussi sur téléphone.
(() => {
  const C = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = d => new Date(d).toLocaleString('fr-CA', { dateStyle: 'medium', timeStyle: 'short' });
  const jour = d => new Date(d).toLocaleDateString('fr-CA'); // AAAA-MM-JJ, heure locale
  const nb = n => Number(n).toLocaleString('fr-CA');
  const msgC = (t, ok) => { const m = $('msgC'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
  if (C.NOM_VEHICULE) $('titre').textContent = C.NOM_VEHICULE;

  const configure = C.SUPABASE_URL && !C.SUPABASE_URL.includes('VOTRE-PROJET') && window.supabase;
  const sb = configure ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
  if (!sb) { msgC("L'application n'est pas encore reliée à la base de données (voir config.js).", false); return; }

  let fiches = [];   // toutes les fiches, de la plus récente à la plus ancienne
  let vues = [];     // fiches après filtres

  function afficher(connecte) {
    $('vConnexion').classList.toggle('cache', connecte);
    $('vJournal').classList.toggle('cache', !connecte);
    if (connecte) charger();
  }

  async function charger() {
    const { data: ok } = await sb.rpc('est_gestionnaire');
    if (ok === false) {
      const { data: u } = await sb.auth.getUser();
      $('lignes').innerHTML = '<tr><td colspan="9">Vous êtes connecté avec ' + esc(u?.user?.email) +
        ', mais ce courriel n\'est pas inscrit comme gestionnaire. Ajoutez-le dans Supabase (table « gestionnaires »).</td></tr>';
      return;
    }
    const { data, error } = await sb.from('fiches').select('*').order('created_at', { ascending: false }).limit(5000);
    if (error) { $('lignes').innerHTML = '<tr><td colspan="9">Impossible de lire les fiches.</td></tr>'; return; }
    // Km parcourus = km du départ suivant − km de ce départ
    fiches = data.map((r, i) => {
      const suivant = data[i - 1];
      const d = suivant ? suivant.km - r.km : null;
      return { ...r, parcourus: d !== null && d >= 0 ? d : null };
    });
    $('info').textContent = fiches.length >= 5000 ? 'Les 5 000 fiches les plus récentes sont chargées.' : '';
    filtrer();
  }

  function filtrer() {
    const t = $('fTexte').value.trim().toLowerCase();
    const du = $('fDu').value, au = $('fAu').value, dmg = $('fDommage').checked;
    vues = fiches.filter(r => {
      const j = jour(r.created_at);
      if (du && j < du) return false;
      if (au && j > au) return false;
      if (dmg && !r.dommage) return false;
      if (t && ![r.nom, r.motif, r.remarques, r.dommage_desc].some(v => (v || '').toLowerCase().includes(t))) return false;
      return true;
    });
    rendre();
  }

  function rendre() {
    if (!fiches.length) {
      $('lignes').innerHTML = '<tr><td colspan="9">Aucune fiche pour le moment, ou votre courriel n\'est pas dans la liste des gestionnaires.</td></tr>';
    } else if (!vues.length) {
      $('lignes').innerHTML = '<tr><td colspan="9">Aucune fiche ne correspond aux filtres.</td></tr>';
    } else {
      $('lignes').innerHTML = vues.map(r => `<tr>
        <td class="date">${esc(fmt(r.created_at))}</td><td>${esc(r.nom)}</td><td>${esc(r.motif)}</td>
        <td class="n">${esc(nb(r.km))}</td>
        <td class="n">${r.parcourus === null ? '<span class="small">' + (r === fiches[0] ? 'en cours' : '–') + '</span>' : esc(nb(r.parcourus))}</td>
        <td>${esc(r.essence)}</td><td>${esc(r.proprete)}</td>
        <td>${r.dommage ? '<span class="tag x">Oui</span> ' + esc(r.dommage_desc) : 'Non'}</td>
        <td>${esc(r.remarques)}</td></tr>`).join('');
    }
    const total = vues.reduce((s, r) => s + (r.parcourus || 0), 0);
    $('stats').innerHTML = [
      [nb(vues.length), 'Départs'],
      [nb(total) + ' km', 'Km parcourus'],
      [fiches.length ? nb(fiches[0].km) + ' km' : '–', 'Dernier kilométrage'],
      [nb(vues.filter(r => r.dommage).length), 'Dommages signalés']
    ].map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  }

  ['fTexte', 'fDu', 'fAu', 'fDommage'].forEach(id => $(id).addEventListener('input', filtrer));

  $('fc').addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('bConnexion'); b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('mdp').value });
    b.disabled = false;
    if (error) msgC('Courriel ou mot de passe invalide.', false);
  });
  $('bDeco').addEventListener('click', () => sb.auth.signOut());

  // Export CSV des fiches affichées (séparateur « ; » pour Excel en français)
  $('bCsv').addEventListener('click', () => {
    const cols = [['created_at', 'Date'], ['nom', 'Nom'], ['motif', 'Destination'], ['km', 'Km au départ'], ['parcourus', 'Km parcourus'],
      ['essence', 'Essence'], ['proprete', 'Propreté'], ['dommage', 'Dommage'], ['dommage_desc', 'Description du dommage'], ['remarques', 'Remarques']];
    const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const val = (r, c) => c === 'dommage' ? (r[c] ? 'Oui' : 'Non') : c === 'created_at' ? fmt(r[c]) : r[c];
    const csv = '\ufeff' + [cols.map(c => cell(c[1])).join(';'), ...vues.map(r => cols.map(([c]) => cell(val(r, c))).join(';'))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'journal-voiture-' + jour(Date.now()) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  sb.auth.onAuthStateChange((_ev, session) => afficher(!!session));
})();
