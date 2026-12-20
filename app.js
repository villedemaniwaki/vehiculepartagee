// Formulaire employé : ajoute une fiche dans Supabase (aucun compte requis).
(() => {
  const C = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);
  const msg = (t, ok) => { const m = $('msg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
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
    const i = Object.assign(document.createElement('input'), { type: 'text', id: 'nom', maxLength: 100, autocomplete: 'name', value: memo });
    $('nom').replaceWith(i);
  }
  async function chargerNoms() {
    if (!sb) return champTexte();
    const { data, error } = await sb.from('employes').select('nom').order('nom');
    if (error || !data || !data.length) return champTexte();
    const sel = $('nom');
    sel.innerHTML = '<option value="">Choisissez votre nom</option>';
    for (const { nom } of data) sel.add(new Option(nom, nom));
    if (data.some(r => r.nom === memo)) sel.value = memo;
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
