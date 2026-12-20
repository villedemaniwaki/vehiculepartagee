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

  // Nom mémorisé sur ce téléphone
  try { const n = localStorage.getItem('vp-nom'); if (n) $('nom').value = n; } catch (e) {}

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
    if (!nom) { msg('Indiquez votre nom.', false); $('nom').focus(); return; }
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
