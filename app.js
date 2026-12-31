// Page du code QR : fiche de départ et signalement d'un problème (aucun compte requis).
(() => {
  const C = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);
  const msg = (t, ok, id = 'msg') => { const m = $(id); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
  const choix = n => document.querySelector(`input[name="${n}"]:checked`)?.value || '';
  const fmt = d => new Date(d).toLocaleString('fr-CA', { dateStyle: 'medium', timeStyle: 'short' });

  if (C.NOM_VEHICULE) $('titre').textContent = C.NOM_VEHICULE;

  const configure = C.SUPABASE_URL && !C.SUPABASE_URL.includes('VOTRE-PROJET') && window.supabase;
  const sb = configure ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: false } }) : null;
  if (!sb) msg("L'application n'est pas encore reliée à la base de données (voir config.js).", false);

  // Liste déroulante des employés (table « employes » dans Supabase).
  // Si la liste est vide ou introuvable, un champ texte libre la remplace.
  let memo = '';
  try { memo = localStorage.getItem('vp-nom') || ''; } catch (e) {}
  function champTexte() {
    for (const id of ['nom', 'pNom']) {
      const i = Object.assign(document.createElement('input'), { type: 'text', id, maxLength: 100, autocomplete: 'name', value: memo });
      $(id).replaceWith(i);
    }
  }
  async function chargerNoms() {
    if (!sb) return champTexte();
    const { data, error } = await sb.from('employes').select('nom').order('nom');
    if (error || !data || !data.length) return champTexte();
    for (const id of ['nom', 'pNom']) {
      const sel = $(id);
      sel.innerHTML = '<option value="">Choisissez votre nom</option>';
      for (const { nom } of data) sel.add(new Option(nom, nom));
      if (data.some(r => r.nom === memo)) sel.value = memo;
    }
  }
  chargerNoms();

  const majDommage = () => $('boiteDommage').classList.toggle('cache', !$('dOui').checked);
  document.querySelectorAll('input[name="dommage"]').forEach(r => r.addEventListener('change', majDommage));
  majDommage();

  // Dernier relevé connu, pour aider à remplir
  async function dernier() {
    if (!sb) return;
    const { data, error } = await sb.rpc('dernier_releve');
    const r = !error && data && data[0];
    if (!r) return;
    const b = $('dernier');
    b.textContent = `Dernier départ : ${fmt(r.created_at)}, ${Number(r.km).toLocaleString('fr-CA')} km, essence ${r.essence}.`;
    b.style.display = 'block';
    if (!$('km').value) $('km').placeholder = 'Dernier relevé : ' + r.km;
  }
  dernier();

  // Avertissement tant qu'un problème n'est pas marqué comme réglé dans le journal
  async function avertir() {
    if (!sb) return;
    const { data, error } = await sb.rpc('problemes_ouverts');
    if (error || !data) return;
    const b = $('avert');
    b.classList.toggle('cache', !data.length);
    if (!data.length) { b.replaceChildren(); return; }
    const arret = data.some(p => !p.roulable);
    b.classList.toggle('grave', arret);
    const titre = document.createElement('strong');
    titre.textContent = arret ? 'Ne prenez pas la voiture' : 'Problème signalé sur la voiture';
    const texte = document.createElement('p');
    texte.textContent = arret
      ? 'Un usager a signalé qu\'elle n\'est peut-être pas sécuritaire. Parlez d\'abord au responsable du véhicule.'
      : 'Soyez prudent. Le responsable n\'a pas encore marqué ce problème comme réglé.';
    const liste = document.createElement('ul');
    for (const p of data) {
      const li = document.createElement('li');
      li.textContent = `${p.categorie === 'Autre' ? 'Autre problème' : p.categorie}, signalé le ${fmt(p.created_at)}`;
      liste.append(li);
    }
    b.replaceChildren(titre, texte, liste);
  }
  avertir();
  // La page reste souvent ouverte sur le téléphone entre deux trajets
  document.addEventListener('visibilitychange', () => { if (!document.hidden) avertir(); });

  // Signaler un problème
  function ecran(probleme) {
    $('vProbleme').classList.toggle('cache', !probleme);
    for (const id of ['vBouton', 'vFiche', 'note']) $(id).classList.toggle('cache', probleme);
    $('pMsg').className = 'msg';
    $('fp').classList.remove('cache');
    scrollTo({ top: 0 });
    if (probleme) $('pTitre').focus({ preventScroll: true });
  }
  $('bSignaler').addEventListener('click', () => ecran(true));
  $('bRetour').addEventListener('click', () => ecran(false));

  $('fp').addEventListener('submit', async e => {
    e.preventDefault();
    const err = t => msg(t, false, 'pMsg');
    const nom = $('pNom').value.trim();
    const description = $('pDesc').value.trim();
    if (!nom) { err('Choisissez votre nom.'); $('pNom').focus(); return; }
    if (!choix('categorie')) { err('Choisissez le type de problème.'); return; }
    if (!description) { err('Décrivez le problème.'); $('pDesc').focus(); return; }
    if (!choix('roulable')) { err('Indiquez si la voiture peut rouler de façon sécuritaire.'); return; }
    if (!sb) { err("L'application n'est pas encore reliée à la base de données."); return; }

    const roulable = choix('roulable') === 'oui';
    const b = $('pEnvoyer');
    b.disabled = true; b.textContent = 'Envoi…';
    const { error } = await sb.from('signalements').insert({ nom, categorie: choix('categorie'), description, roulable });
    b.disabled = false; b.textContent = 'Envoyer le signalement';
    if (error) { err("L'envoi a échoué. Réessayez, ou avisez directement le responsable du véhicule."); console.error(error); return; }
    try { localStorage.setItem('vp-nom', nom); } catch (e) {}
    $('fp').reset(); $('pNom').value = nom;
    $('fp').classList.add('cache');
    msg(`Merci ${nom}, votre signalement est enregistré.` +
      (roulable ? '' : ' Avisez aussi le responsable du véhicule de vive voix, sans attendre.'), true, 'pMsg');
    scrollTo({ top: 0, behavior: 'smooth' });
    avertir();
  });

  $('f').addEventListener('submit', async e => {
    e.preventDefault();
    const nom = $('nom').value.trim();
    const km = $('km').value.trim();
    const dommage = $('dOui').checked;
    if (!nom) { msg('Choisissez votre nom.', false); $('nom').focus(); return; }
    if (km === '' || +km < 0) { msg('Indiquez le kilométrage.', false); $('km').focus(); return; }
    if (!choix('essence')) { msg("Choisissez le niveau d'essence.", false); return; }
    if (!choix('proprete')) { msg("Choisissez l'état de propreté.", false); return; }
    if (dommage && !$('dDesc').value.trim()) { msg('Décrivez le dommage.', false); $('dDesc').focus(); return; }
    if (!sb) { msg("L'application n'est pas encore reliée à la base de données.", false); return; }

    const fiche = {
      nom, km: Math.round(+km), motif: $('motif').value.trim() || null,
      essence: choix('essence'), proprete: choix('proprete'), dommage,
      dommage_desc: dommage ? $('dDesc').value.trim() : null,
      remarques: $('rem').value.trim() || null
    };
    const b = $('envoyer');
    b.disabled = true; b.textContent = 'Envoi…';
    const { error } = await sb.from('fiches').insert(fiche);
    b.disabled = false; b.textContent = 'Envoyer la fiche';
    if (error) { msg("L'envoi a échoué. Vérifiez votre connexion et réessayez.", false); console.error(error); return; }
    try { localStorage.setItem('vp-nom', nom); } catch (e) {}
    $('f').reset(); $('nom').value = nom; majDommage();
    msg(`Merci ${nom}, votre fiche est enregistrée.`, true);
    scrollTo({ top: 0, behavior: 'smooth' });
    dernier();
  });
})();
