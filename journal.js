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
  let signalements = []; // problèmes signalés, du plus récent au plus ancien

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
      $('vSignalements').classList.add('cache');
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
    chargerSignalements();
  }

  // Problèmes signalés par le bouton de la page du code QR
  async function chargerSignalements() {
    const { data, error } = await sb.from('signalements').select('*').order('created_at', { ascending: false }).limit(1000);
    if (error) {
      console.error(error);
      $('signalements').innerHTML = '<p class="small">Impossible de lire les signalements. Si vous venez d\'installer cette version, lancez signalements.sql dans Supabase.</p>';
      return;
    }
    signalements = data;
    rendreSignalements();
  }

  // Dernier départ avant le signalement : probablement le trajet en cause
  const departAvant = s => fiches.find(f => Date.parse(f.created_at) <= Date.parse(s.created_at));

  function carteSignalement(s) {
    const d = departAvant(s);
    return `<div class="sig${s.regle_le ? '' : s.roulable ? ' ouvert' : ' ouvert grave'}">
      <div><b>${esc(s.categorie)}</b> ${s.roulable ? '<span class="tag d">Peut rouler</span>' : '<span class="tag x">Ne pas utiliser</span>'}
        <p class="desc">${esc(s.description)}</p>
        <p class="small">Signalé par ${esc(s.nom)}, ${esc(fmt(s.created_at))}.${d ? ` Dernier départ : ${esc(d.nom)}, ${esc(fmt(d.created_at))}, ${esc(nb(d.km))} km.` : ''}${s.regle_le ? ` Réglé le ${esc(fmt(s.regle_le))}.` : ''}</p></div>
      <button type="button" class="sec" data-id="${esc(s.id)}" data-regler="${s.regle_le ? '' : '1'}">${s.regle_le ? 'Rouvrir' : 'Marquer comme réglé'}</button>
    </div>`;
  }

  function rendreSignalements() {
    const ouverts = signalements.filter(s => !s.regle_le), regles = signalements.filter(s => s.regle_le);
    $('signalements').innerHTML = ouverts.length ? ouverts.map(carteSignalement).join('') : '<p class="small">Aucun problème en cours.</p>';
    $('regles').classList.toggle('cache', !regles.length);
    $('reglesTitre').textContent = `Problèmes réglés (${regles.length})`;
    $('reglesListe').innerHTML = regles.map(carteSignalement).join('');
  }

  $('vSignalements').addEventListener('click', async e => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    b.disabled = true;
    const { data, error } = await sb.from('signalements')
      .update({ regle_le: b.dataset.regler ? new Date().toISOString() : null }).eq('id', b.dataset.id).select('id');
    const echec = error || !data.length;
    $('msgS').textContent = echec ? "Le changement n'a pas été enregistré. Rechargez la page et réessayez." : '';
    $('msgS').className = echec ? 'msg err' : 'msg';
    if (echec) { b.disabled = false; return; }
    chargerSignalements();
  });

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

  // Export PDF des fiches affichées (tient compte des filtres)
  async function logoDataUrl() {
    try {
      const blob = await (await fetch('logo.png')).blob();
      return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    } catch (e) { return null; }
  }
  // Les polices PDF standard ne connaissent pas les espaces insécables fines
  const txt = v => String(v ?? '').replace(/[\u202f\u00a0]/g, ' ');

  $('bPdf').addEventListener('click', async () => {
    const J = window.jspdf;
    if (!J || !(window.autoTable || J.jsPDF.API.autoTable)) { alert("L'outil PDF n'a pas pu se charger. Vérifiez la connexion et réessayez."); return; }
    const b = $('bPdf'); b.disabled = true; b.textContent = 'Création du PDF…';
    try {
      const doc = new J.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
      const W = doc.internal.pageSize.getWidth();
      const bleu = [1, 109, 200];
      // En-tête
      doc.setFillColor(...bleu); doc.rect(0, 0, W, 70, 'F');
      const logo = await logoDataUrl();
      if (logo) doc.addImage(logo, 'PNG', 36, 12, 110, 46);
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
      doc.text(txt('Journal de bord · ' + (C.NOM_VEHICULE || 'Voiture partagée')), logo ? 166 : 36, 43);
      // Période et filtres
      const du = $('fDu').value, au = $('fAu').value, t = $('fTexte').value.trim();
      const filtres = [
        du || au ? `Période : ${du || 'début'} au ${au || "aujourd'hui"}` : 'Période : toutes les fiches',
        t ? `Recherche : « ${t} »` : '',
        $('fDommage').checked ? 'Dommages seulement' : ''
      ].filter(Boolean).join('   ·   ');
      doc.setTextColor(33, 37, 41); doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text(txt(filtres), 36, 92);
      doc.text(txt('Généré le ' + fmt(Date.now())), W - 36, 92, { align: 'right' });
      // Résumé
      const total = vues.reduce((s, r) => s + (r.parcourus || 0), 0);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
      doc.text(txt(`${nb(vues.length)} départs   ·   ${nb(total)} km parcourus   ·   ${nb(vues.filter(r => r.dommage).length)} dommage(s) signalé(s)`), 36, 112);
      // Tableau
      const opts = {
        startY: 124,
        head: [['Date du départ', 'Nom', 'Destination ou motif', 'Km au départ', 'Km parcourus', 'Essence', 'Propreté', 'Dommage', 'Remarques']],
        body: vues.map(r => [fmt(r.created_at), r.nom, r.motif, nb(r.km),
          r.parcourus === null ? (r === fiches[0] ? 'en cours' : '–') : nb(r.parcourus),
          r.essence, r.proprete, r.dommage ? 'Oui : ' + (r.dommage_desc || '') : 'Non', r.remarques].map(txt)),
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 5, textColor: [33, 37, 41], lineColor: [217, 212, 202], lineWidth: 0.5 },
        headStyles: { fillColor: [43, 43, 43], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [247, 245, 240] },
        columnStyles: { 0: { cellWidth: 108 }, 3: { halign: 'right', cellWidth: 62 }, 4: { halign: 'right', cellWidth: 62 }, 5: { cellWidth: 48 }, 6: { cellWidth: 60 } },
        margin: { left: 36, right: 36, bottom: 40 },
        didParseCell: d => { if (d.section === 'body' && d.column.index === 7 && String(d.cell.raw).startsWith('Oui')) { d.cell.styles.textColor = [198, 40, 40]; d.cell.styles.fontStyle = 'bold'; } },
        didDrawPage: () => {
          const H = doc.internal.pageSize.getHeight();
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(95, 99, 104);
          doc.text(txt('Ville de Maniwaki · Voiture partagée'), 36, H - 20);
          doc.text(txt('Page ' + doc.getNumberOfPages()), W - 36, H - 20, { align: 'right' });
        }
      };
      const tableau = o => { if (window.autoTable) window.autoTable(doc, o); else doc.autoTable(o); };
      tableau(opts);
      // Problèmes signalés pendant la période (la recherche ne s'y applique pas)
      const sig = signalements.filter(s => { const j = jour(s.created_at); return !(du && j < du) && !(au && j > au); });
      if (sig.length) {
        let y = doc.lastAutoTable.finalY + 30;
        if (y > doc.internal.pageSize.getHeight() - 110) { doc.addPage(); y = 50; }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(33, 37, 41);
        doc.text(txt('Problèmes signalés pendant la période'), 36, y);
        tableau({
          ...opts, startY: y + 10,
          head: [['Date', 'Signalé par', 'Type', 'Description', 'Peut rouler', 'Réglé le']],
          body: sig.map(s => [fmt(s.created_at), s.nom, s.categorie, s.description, s.roulable ? 'Oui' : 'Non ou incertain', s.regle_le ? fmt(s.regle_le) : 'En cours'].map(txt)),
          columnStyles: { 0: { cellWidth: 108 }, 1: { cellWidth: 100 }, 2: { cellWidth: 100 }, 4: { cellWidth: 70 }, 5: { cellWidth: 108 } },
          didParseCell: d => { if (d.section === 'body' && ((d.column.index === 4 && d.cell.raw !== 'Oui') || (d.column.index === 5 && d.cell.raw === 'En cours'))) { d.cell.styles.textColor = [198, 40, 40]; d.cell.styles.fontStyle = 'bold'; } }
        });
      }
      doc.save('journal-voiture-' + jour(Date.now()) + '.pdf');
    } finally {
      b.disabled = false; b.textContent = 'Exporter en PDF';
    }
  });

  sb.auth.onAuthStateChange((_ev, session) => afficher(!!session));
})();
