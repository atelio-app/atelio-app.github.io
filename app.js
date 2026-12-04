// =====================================================================
// ATELIO : application web (prototype)
// Ces deux valeurs sont publiques : elles identifient ton projet Supabase.
// La sécurité vient des règles de droits (RLS) de la base, pas de ces clés.
// =====================================================================
const SUPABASE_URL = 'https://rguaunwxgdkbeqwdrfde.supabase.co';
const SUPABASE_KEY = 'sb_publishable_cMZnWaWrp8uvlTD2Gxk6HQ_2rCmCw1w';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');

const MDP_MIN = 5;
const ROLES = { super_admin: 'Éditeur', admin_esat: 'Administrateur ESAT', moniteur: 'Moniteur' };
const COULEURS = [
  { hex: '#B3261E', nom: 'Rouge brique' }, { hex: '#8C1D40', nom: 'Bordeaux' }, { hex: '#A3295C', nom: 'Framboise' },
  { hex: '#B0306E', nom: 'Rose' }, { hex: '#9C2A8F', nom: 'Magenta' }, { hex: '#6B3FA0', nom: 'Violet' },
  { hex: '#4B4FA3', nom: 'Indigo' }, { hex: '#2F55B5', nom: 'Bleu roi' }, { hex: '#1F6F94', nom: 'Turquoise' },
  { hex: '#0F766E', nom: 'Sarcelle' }, { hex: '#006064', nom: 'Pétrole' }, { hex: '#1B5E3B', nom: 'Vert sapin' },
  { hex: '#5F6B1F', nom: 'Vert olive' }, { hex: '#7A6100', nom: 'Moutarde' }, { hex: '#8A5A00', nom: 'Ocre' },
  { hex: '#7A4A2A', nom: 'Brun' }, { hex: '#42526B', nom: 'Ardoise' }, { hex: '#4A4A4A', nom: 'Anthracite' }
];

// Contraste d'une couleur avec du texte blanc (il faut au moins 4,5 pour rester lisible).
function contrasteBlanc(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
}

const S = { user: null, profil: null, m: null, a: null, prefs: { prenom: '', rappels: [] } };

// ---------------------------------------------------------------------
// Petits outils
// ---------------------------------------------------------------------

// Crée un élément de page : h('div', { class: 'card' }, 'texte', autreElement)
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function render(node) {
  const y = window.scrollY;
  app.replaceChildren(node);
  window.scrollTo(0, y);
}

function couleurSure(c) {
  return /^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : '#42526B';
}

function aujourdhuiISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function dateDepuisISO(iso) { return new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
function decalerJour(iso, n) {
  const d = dateDepuisISO(iso); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dateLongue(iso) {
  const t = (iso ? dateDepuisISO(iso) : new Date()).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function champ(id, libelle, input) {
  return h('div', {}, h('label', { class: 'lbl', for: id }, libelle), input);
}

// FONCTIONS À ACTIVER PAR ESAT. « defaut » = valeur tant que l'éditeur n'a rien choisi.
// Pour tester une nouveauté chez un seul ESAT : ajouter une ligne ici avec defaut: false,
// puis protéger la nouveauté avec aFonction('ma_cle') ; l'éditeur l'active pour l'ESAT voulu.
const FONCTIONS = [
  { cle: 'reporting', nom: 'Reporting et clôture des mois', desc: 'Graphiques et analyses des présences, et clôture mensuelle pour la paie.', defaut: true },
  { cle: 'planning', nom: 'Planning et absences prévues', desc: 'Jours de fermeture et absences planifiées (congés, formations).', defaut: true },
  { cle: 'journal', nom: 'Journal des modifications', desc: 'Historique de qui a saisi ou modifié quoi.', defaut: true },
  { cle: 'messages', nom: 'Messages de la direction sur l’accueil', desc: 'L’administrateur peut afficher un message sur l’accueil des moniteurs.', defaut: true },
  { cle: 'cantine', nom: 'Cantine (repas)', desc: 'Le moniteur précise si une personne présente mange à la cantine. Ajoute la colonne Repas au tableau de bord et des graphiques de repas (avec prévision du jour) au reporting.', defaut: false },
  { cle: 'prime', nom: 'Primes liées aux statuts', desc: 'Un statut peut ouvrir droit à une prime (nom et montant par journée). Ajoute la colonne Prime au tableau de bord et un indicateur de primes au reporting.', defaut: false },
  { cle: 'mitemps', nom: 'Mi-temps thérapeutique (horaires aménagés)', desc: 'La direction peut appliquer des horaires aménagés (matin, après-midi, jours travaillés) à un travailleur d’une date à une date, dans « Gérer l’ESAT ». Les saisies, le tableau de bord et les exports en tiennent compte.', defaut: false }
];
// Colonnes lues dans « presences » : « cantine » seulement si la fonction est activée (la colonne doit alors exister en base)
const colsPresences = (base) => base + (aFonction('cantine') ? ', cantine' : '');
// Message clair quand la colonne « cantine » n'existe pas encore en base (atelio-v27.sql non lancé)
const messageBase = (error) => (/cantine/i.test(error.message || '') ? 'La cantine n’est pas encore prête : l’éditeur doit exécuter atelio-v27.sql dans Supabase.' : 'Enregistrement impossible : ' + error.message);
function aFonction(cle) {
  if (S.profil && S.profil.role === 'super_admin') return true;
  const f = S.marque && S.marque.fonctions;
  if (f && typeof f[cle] === 'boolean') return f[cle];
  const d = FONCTIONS.find((x) => x.cle === cle);
  return d ? d.defaut : false;
}

// Longueur maximale du code d'un statut (V29 : 7 signes au lieu de 4)
const CODE_STATUT_MAX = 7;

// Les 4 statuts par défaut (Présent, Absent, Congés payés, Maladie) sont reconnus par leur « clé » (colonne cle de atelio-v30.sql)
// et non par leur code : l'éditeur peut changer leur code, leur nom et leur couleur. Sans atelio-v30.sql, on retombe sur le code.
const cleStatut = (s) => (s && !s.esat_id ? (s.cle || s.code) : null);
const estDefaut = (s, cle) => cleStatut(s) === cle;
// Les statuts par défaut sont modifiables seulement quand atelio-v30.sql a été lancé (la colonne cle existe).
const defautsModifiables = (liste) => (liste || []).some((s) => !s.esat_id && 'cle' in s);
// Le statut Présent a-t-il un second code, « présent avec repas » (réglage de l'éditeur, colonne code_repas) ?
const deuxCodesPresent = (s) => !!(s && estDefaut(s, 'P') && s.code_repas);
// Tous les codes pris par un statut (son code, et pour Présent le code « avec repas »), en majuscules
const codesDuStatut = (s) => [s.code, s.code_repas].filter(Boolean).map((c) => String(c).toUpperCase());

// Un statut « compte comme une présence » si c'est « Présent » (statut par défaut) ou si l'ESAT l'a coché.
function estPresence(s) { return !!s && (estDefaut(s, 'P') || s.compte_presence === true); }
function idsPresence(statuts) { return new Set((statuts || []).filter(estPresence).map((x) => x.id)); }

// PRIME : un statut peut ouvrir droit à une prime (nom + montant par journée, colonnes de atelio-v28.sql).
// Tant que la fonction « prime » n'est pas activée pour l'ESAT, rien n'est lu ni affiché.
const euros = (n) => nf(n, 2) + ' €';
const arrondi2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function statutsPrime(statuts) {
  if (!aFonction('prime')) return [];
  return (statuts || []).filter((s) => s.prime === true && Number(s.prime_montant) > 0);
}
// Montants des primes par identifiant de statut : { id: montant }
function primesParStatut(statuts) {
  return Object.fromEntries(statutsPrime(statuts).map((s) => [s.id, Number(s.prime_montant)]));
}

function pageAvec(contenu, large) {
  const actif = S.navActif;
  S.navActif = undefined;   // l'onglet actif n'est valable que pour cette page
  return h('div', {}, entete(actif), h('main', { class: 'page' + (large ? ' large' : '') }, contenu));
}

async function deconnexion() {
  await sb.auth.signOut();
  S.user = null; S.profil = null; S.m = null; S.a = null; S.t = null; S.c = null; S.accueil = null; S.prefs = { prenom: '', rappels: [] }; S.mdpFait = false; S.supEd = undefined; S.supMsg = null; S.msg = null; S.periodesH = {}; S.gh = null; S.dt = null;
  vueConnexion();
}

function vueMessage(titre, texte) {
  render(pageAvec([h('div', { class: 'card stack' }, h('h1', {}, titre), h('p', { class: 'muted' }, texte))]));
}

// ---------------------------------------------------------------------
// ACCUEIL, MENU DU COMPTE ET RAPPELS (pour tous les rôles)
// ---------------------------------------------------------------------
const JOURS_RAPPEL = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
const RAPPELS_MAX = 3;

function initiale() {
  const base = (S.prefs && S.prefs.prenom) || (S.user && S.user.email) || '?';
  return base.trim().charAt(0).toUpperCase();
}
function nomAffiche() { return (S.prefs && S.prefs.prenom) || (S.user ? S.user.email : ''); }

function fermerMenu(rendreFocus) {
  const m = document.getElementById('menu-compte');
  const b = document.getElementById('btn-compte');
  if (!m || m.hidden) return;
  m.hidden = true;
  if (b) { b.setAttribute('aria-expanded', 'false'); if (rendreFocus) b.focus(); }
}
document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.avatar-wrap')) fermerMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerMenu(true); });

function entete(actif) {
  const p = S.profil;
  const aller = (f) => () => { fermerMenu(false); f(); };
  const menu = h('div', { class: 'menu', id: 'menu-compte', hidden: true, role: 'group', 'aria-label': 'Mon compte' },
    h('div', { class: 'menu-id' },
      h('strong', {}, nomAffiche()),
      S.user && S.prefs && S.prefs.prenom ? h('span', { class: 'muted' }, S.user.email) : null,
      p ? h('span', { class: 'tag', style: 'align-self:flex-start;margin-top:4px' }, ROLES[p.role]) : null),
    S.user ? h('button', { type: 'button', class: 'menu-item', onClick: aller(() => vueCompte()) }, 'Mon compte et mes rappels') : null,
    S.user ? h('button', { type: 'button', class: 'menu-item', onClick: aller(() => vueChangerMdp({ volontaire: true })) }, 'Mon mot de passe') : null,
    S.user ? h('button', { type: 'button', class: 'menu-item', onClick: aller(() => vueAide()) }, 'Aide et support') : null,
    h('button', { type: 'button', class: 'menu-item', onClick: deconnexion }, 'Se déconnecter'),
    h('p', { class: 'muted', style: 'font-size:13px;padding:6px 16px 4px' }, 'Atelio ' + APP_VERSION));
  const bouton = h('button', {
    type: 'button', id: 'btn-compte', class: 'avatar', 'aria-haspopup': 'true', 'aria-expanded': 'false',
    'aria-label': 'Mon compte : ' + nomAffiche(),
    onClick: () => { const ouvert = menu.hidden; menu.hidden = !ouvert; bouton.setAttribute('aria-expanded', String(ouvert)); }
  }, initiale());
  return h('header', { class: 'top' },
    h(p ? 'button' : 'div', { class: 'marques' + (p ? ' lien-accueil' : ''), type: p ? 'button' : null, title: p ? 'Retour à l’accueil' : null, 'aria-label': p ? 'Retour à l’accueil' : null, onClick: p ? () => { fermerMenu(false); chargerAccueil(); } : null },
      h('img', { class: 'logo', src: 'logo.png', alt: p ? '' : 'Atelio' }),
      S.marque && logoSur(S.marque.logo) ? h('img', { class: 'logo-esat', src: logoSur(S.marque.logo), alt: p ? '' : 'Logo ' + (S.marque.nom || 'de l’ESAT') }) : null),
    h('div', { class: 'top-droite' },
      actif !== undefined && p ? onglets(actif) : null,
      h('div', { class: 'avatar-wrap' }, bouton, menu)));
}

// Navigation principale, différente selon le rôle
// Les onglets sont dessinés dans l'en-tête (en haut à droite) : cette fonction se contente de dire quel onglet est actif.
function navPrincipale(actif) { S.navActif = actif; return null; }

function onglets(actif) {
  const role = S.profil && S.profil.role;
  const onglets = [['accueil', 'Accueil', () => chargerAccueil()]];
  if (role === 'moniteur') onglets.push(['saisie', 'Saisie du jour', () => chargerMoniteur()]);
  else if (role === 'super_admin') onglets.push(['editeur', 'Espace éditeur', () => chargerAdmin()], ['data', 'Data', () => chargerData()]);
  else onglets.push(['tableau', 'Tableau de bord', () => chargerAdminEsat()], ['saisie', 'Saisie de présence', () => chargerMoniteur()], ...(aFonction('reporting') ? [['reporting', 'Reporting', () => chargerReporting()]] : []), ...(aFonction('planning') ? [['planning', 'Planning', () => chargerPlanning()]] : []), ...(aFonction('journal') ? [['journal', 'Journal', () => chargerJournal()]] : []), ['gestion', 'Gérer l’ESAT', () => chargerGestion()], ['statuts', 'Statuts et motifs', () => chargerStatutsEsat()], ['parametres', 'Paramètres', () => chargerParametres()]);
  return h('nav', { class: 'tabs', 'aria-label': 'Sections' }, onglets.map(([id, libelle, aller]) =>
    h('button', { type: 'button', class: 'tabbtn' + (actif === id ? ' on' : ''), 'aria-pressed': String(actif === id), onClick: aller }, libelle)));
}

// --- Préférences (prénom + rappels), propres à chaque personne
async function chargerPrefs() {
  S.prefs = { prenom: '', rappels: [] };
  try {
    const { data, error } = await sb.from('preferences').select('prenom, rappels').eq('user_id', S.user.id).maybeSingle();
    if (!error && data) S.prefs = { prenom: data.prenom || '', rappels: Array.isArray(data.rappels) ? data.rappels : [] };
  } catch (e) { /* l'accueil s'affiche quand même */ }
}

async function enregistrerPrefs(prenom, rappels) {
  const { error } = await sb.from('preferences').upsert(
    { user_id: S.user.id, prenom: prenom || null, rappels, maj: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) return { erreur: error.message };
  S.prefs = { prenom: prenom || '', rappels };
  return {};
}

function cleFait(r) { return 'atelio-fait-' + (S.user ? S.user.id : '') + '-' + aujourdhuiISO() + '-' + r.id; }
function lireFait(r) { try { return localStorage.getItem(cleFait(r)) === '1'; } catch (e) { return false; } }
function ecrireFait(r, v) { try { if (v) localStorage.setItem(cleFait(r), '1'); else localStorage.removeItem(cleFait(r)); } catch (e) { /* facultatif */ } }

// Les 5 jours (lundi à vendredi) de la semaine en cours
function semaineCourante() {
  const n = new Date();
  const lundi = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7));
  const lettres = ['L', 'M', 'M', 'J', 'V'];
  const noms = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
  const auj = aujourdhuiISO();
  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + i);
    const iso = isoDe(d);
    return { iso, annee: d.getFullYear(), num: d.getDate(), lettre: lettres[i], nom: noms[i], aujourdhui: iso === auj, futur: iso > auj };
  });
}

// --- Accueil
async function chargerAccueil() {
  S.abs = null;
  render(h('main', { class: 'center' }, h('p', { class: 'muted' }, 'Chargement…')));
  const role = S.profil.role;
  const jour = aujourdhuiISO();
  const info = { role };
  try {
    await chargerPeriodesH();
    if (role === 'moniteur' || role === 'admin_esat') info.messages = (await lireMessages()).liste;
    if (role === 'moniteur') {
      const sem = semaineCourante();
      const [tr, pr, va, vs, fe] = await Promise.all([
        sb.from('travailleurs').select('*').eq('actif', true),
        sb.from('presences').select('travailleur_id, statut_id').eq('jour', jour),
        sb.from('journees_validees').select('atelier_id').eq('jour', jour),
        sb.from('journees_validees').select('jour').gte('jour', sem[0].iso).lte('jour', sem[4].iso),
        sb.from('jours_fermes').select('jour, motif').gte('jour', sem[0].iso).lte('jour', sem[4].iso)
      ]);
      if (!tr.error && !pr.error && !va.error) {
        const saisis = new Set((pr.data || []).map((x) => x.travailleur_id));
        const attendus = (tr.data || []).filter((w) => creneau(w, jour) || saisis.has(w.id));
        info.total = attendus.length;
        info.faits = attendus.filter((w) => saisis.has(w.id)).length;
        info.absents = (tr.data || []).length - attendus.length;
        info.valide = (va.data || []).length > 0;
        const valides = new Set(!vs.error ? (vs.data || []).map((x) => x.jour) : []);
        const fermes = mapFermes(!fe.error ? (fe.data || []) : [], [sem[0].annee, sem[4].annee]);
        info.semaine = sem.map((j) => ({ ...j, valide: valides.has(j.iso), ferie: fermes[j.iso] || '' }));
      }
    } else if (role === 'admin_esat') {
      const prec = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
      const precDebut = premierDuMois(prec.getFullYear(), prec.getMonth());
      const precFin = isoJour(prec.getFullYear(), prec.getMonth(), nbJours(prec.getFullYear(), prec.getMonth()));
      const sem = semaineCourante();
      const [at, tr, pr, va, clo, anc, ps, st, fe] = await Promise.all([
        sb.from('ateliers').select('id, nom').eq('esat_id', S.profil.esat_id).order('nom'),
        sb.from('travailleurs').select('*').eq('actif', true),
        sb.from('presences').select('travailleur_id').eq('jour', jour),
        sb.from('journees_validees').select('atelier_id').eq('jour', jour),
        sb.from('mois_clotures').select('mois').eq('mois', precDebut).maybeSingle(),
        sb.from('presences').select('id').gte('jour', precDebut).lte('jour', precFin).limit(1),
        sb.from('presences').select('jour, statut_id').gte('jour', sem[0].iso).lte('jour', sem[4].iso).limit(5000),
        sb.from('statuts').select('*'),
        sb.from('jours_fermes').select('jour, motif').gte('jour', sem[0].iso).lte('jour', sem[4].iso)
      ]);
      if (!clo.error && !anc.error && !clo.data && (anc.data || []).length > 0) {
        info.aCloturer = { annee: prec.getFullYear(), mois: prec.getMonth() };
      }
      if (!at.error && !tr.error && !pr.error && !va.error) {
        const saisis = new Set((pr.data || []).map((x) => x.travailleur_id));
        const valides = new Set((va.data || []).map((x) => x.atelier_id));
        info.ateliers = (at.data || []).map((a) => {
          const membres = (tr.data || []).filter((w) => w.atelier_id === a.id);
          const attendus = membres.filter((w) => creneau(w, jour) || saisis.has(w.id));
          return { nom: a.nom, total: attendus.length, faits: attendus.filter((w) => saisis.has(w.id)).length, valide: valides.has(a.id) };
        });
      }
      if (!ps.error && !st.error) {
        const idsP = idsPresence(st.data);
        const fermes = mapFermes(!fe.error ? (fe.data || []) : [], [sem[0].annee, sem[4].annee]);
        info.semaine = sem.map((j) => {
          const lignes = (ps.data || []).filter((x) => x.jour === j.iso);
          const presents = lignes.filter((x) => idsP.has(x.statut_id)).length;
          return { ...j, saisis: lignes.length, presents, taux: lignes.length ? Math.round((presents / lignes.length) * 100) : null, ferie: fermes[j.iso] || '' };
        });
      }
    } else {
      const es = await sb.from('esats').select('id');
      if (!es.error) info.nbEsat = (es.data || []).length;
    }
  } catch (e) { /* on affiche l'accueil sans les chiffres */ }
  S.accueil = info;
  vueAccueil();
}

function blocAFaire(info) {
  const role = info.role;
  if (role === 'moniteur') {
    let texte;
    if (info.total === undefined) texte = 'Renseignez la présence de chaque personne de votre atelier, puis validez la journée.';
    else if (info.total === 0) texte = 'Aucun travailleur n’est encore dans votre atelier : la direction doit d’abord les ajouter.';
    else if (info.valide) texte = 'La journée est validée. Merci ! Vous pouvez encore la modifier si quelque chose a changé.';
    else texte = info.faits + ' personne' + (info.faits > 1 ? 's' : '') + ' sur ' + info.total + ' renseignée' + (info.faits > 1 ? 's' : '') + '. Renseignez la présence de chacun, puis validez la journée.';
    return h('section', { class: 'banner stack', 'aria-labelledby': 't-afaire', style: 'align-items:flex-start' },
      h('h2', { id: 't-afaire' }, 'À faire aujourd’hui'),
      h('p', { style: 'font-weight:430' }, texte),
      h('button', { type: 'button', class: 'primary', onClick: () => chargerMoniteur() }, info.valide ? 'Voir la saisie du jour' : 'Saisir la présence du jour'));
  }
  if (role === 'admin_esat') {
    return h('section', { class: 'banner stack', 'aria-labelledby': 't-afaire', style: 'align-items:flex-start' },
      h('h2', { id: 't-afaire' }, 'À faire aujourd’hui'),
      h('p', { style: 'font-weight:430' }, 'Vérifiez que chaque atelier a validé sa journée, puis consultez le tableau de bord ou les fiches mensuelles pour la paie.'),
      info.aCloturer ? h('p', { style: 'font-weight:430' }, '🔒 ' + libelleMois(info.aCloturer.annee, info.aCloturer.mois) + ' est terminé mais pas encore clôturé. Clôturez-le une fois la paie préparée, pour que personne ne le modifie par erreur.') : null,
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => chargerAdminEsat() }, 'Ouvrir le tableau de bord')));
  }
  return h('section', { class: 'banner stack', 'aria-labelledby': 't-afaire', style: 'align-items:flex-start' },
    h('h2', { id: 't-afaire' }, 'À faire aujourd’hui'),
    h('p', { style: 'font-weight:430' }, 'Gérez vos ESAT clients : ' + (info.nbEsat !== undefined ? info.nbEsat + ' ESAT enregistré' + (info.nbEsat > 1 ? 's' : '') + '. ' : '') + 'Créez les ateliers, importez les travailleurs et créez les accès de leurs administrateurs.'),
    h('button', { type: 'button', class: 'primary', onClick: () => chargerAdmin() }, 'Ouvrir l’espace éditeur'));
}

function rappelsDuJour() {
  const g = new Date().getDay();
  return (S.prefs.rappels || []).filter((r) => (r.jours || []).includes(g))
    .sort((a, b) => (a.heure || '99:99').localeCompare(b.heure || '99:99'));
}

// ----- Colonne de droite de l'accueil
const carteAccueil = (id, titre, ...contenu) => h('section', { class: 'card stack carte-acc', 'aria-labelledby': id }, h('h2', { id }, titre), contenu);

function blocCetteSemaine(info) {
  if (!info.semaine) return null;
  const jours = info.semaine;
  const colonnes = jours.map((j) => {
    const aTaux = j.taux !== null && j.taux !== undefined;
    const etiquette = aTaux ? j.taux + ' %' : (j.ferie ? 'Férié' : '–');
    const titre = j.nom + ' ' + j.num + ' : ' + (aTaux ? j.presents + ' présents sur ' + j.saisis + ' renseignés (' + j.taux + ' %)' : (j.ferie ? j.ferie : (j.futur ? 'à venir' : 'rien de saisi')));
    return h('div', { class: 'sem-col' + (j.aujourdhui ? ' auj' : ''), title: titre },
      h('span', { class: 'sem-val' }, etiquette),
      h('div', { class: 'sem-piste' }, aTaux ? h('div', { class: 'sem-barre', style: 'height:' + Math.max(4, j.taux) + '%' }) : null),
      h('span', { class: 'sem-j' }, j.lettre + ' ' + j.num));
  });
  const moyenne = (() => {
    const p = jours.reduce((t, j) => t + (j.presents || 0), 0); const sa = jours.reduce((t, j) => t + (j.saisis || 0), 0);
    return sa ? Math.round((p / sa) * 100) : null;
  })();
  return carteAccueil('t-sem', 'Cette semaine',
    h('p', { class: 'muted' }, moyenne === null ? 'Aucune présence saisie pour l’instant cette semaine.' : 'Taux de présence : ' + moyenne + ' % depuis lundi.'),
    h('div', { class: 'sem', role: 'group', 'aria-label': 'Taux de présence par jour, du lundi au vendredi' }, colonnes));
}

function blocAteliersAujourdhui(info) {
  if (!info.ateliers) return null;
  const etat = (a) => (a.valide ? ['Validée', 'val'] : (a.faits > 0 ? ['En cours', 'cours'] : (a.total === 0 ? ['Aucun travailleur', 'rien'] : ['Pas commencée', 'rien'])));
  return carteAccueil('t-ateliers', 'Ateliers aujourd’hui',
    info.ateliers.length === 0
      ? h('p', { class: 'muted' }, 'Aucun atelier pour l’instant. Créez-les dans « Gérer l’ESAT ».')
      : h('ul', { class: 'list', style: 'gap:14px' }, info.ateliers.map((a) => {
          const [texte, cl] = etat(a);
          const pct = a.total ? Math.round((a.faits / a.total) * 100) : 0;
          return h('li', { class: 'stack', style: 'gap:6px' },
            h('div', { class: 'row', style: 'gap:8px' },
              h('strong', {}, a.nom),
              h('span', { class: 'etat ' + cl }, (a.valide ? '✓ ' : '') + texte)),
            h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(a.total), 'aria-valuenow': String(a.faits), 'aria-label': a.nom + ' : ' + a.faits + ' sur ' + a.total + ' renseignés' },
              h('div', { style: 'width:' + pct + '%' })),
            h('span', { class: 'muted', style: 'font-size:14px' }, a.faits + ' sur ' + a.total + ' renseigné' + (a.faits > 1 ? 's' : '')));
        })));
}

async function ouvrirFichesDuMois() {
  await chargerAdminEsat();
  const d = S.d; if (!d || !d.calc) return;
  const m0 = cleMois(d.annee, d.mois);
  d.fAtelier = 'tous'; d.fTrav = 'tous'; d.fDe = m0; d.fA = m0;
  chargerFiches();
}

async function ouvrirAjoutTravailleur() {
  await chargerGestion();
  const champ_ = document.getElementById('nvNom');
  if (champ_) { champ_.scrollIntoView({ block: 'center' }); champ_.focus(); }
}

function blocRaccourcis(info) {
  const b = (texte, f, primaire) => h('button', { type: 'button', class: primaire ? 'primary' : 'secondary', onClick: f }, texte);
  return carteAccueil('t-rac', 'Raccourcis',
    h('div', { class: 'row', style: 'justify-content:flex-start;gap:10px' },
      info.aCloturer && aFonction('reporting') ? b('Clôturer ' + minuscule(libelleMois(info.aCloturer.annee, info.aCloturer.mois)), () => chargerReporting(info.aCloturer), true) : null,
      b('Fiches mensuelles du mois (PDF)', ouvrirFichesDuMois, !info.aCloturer),
      b('Saisir ou corriger une présence', () => chargerMoniteur()),
      b('Ajouter un travailleur', ouvrirAjoutTravailleur),
      aFonction('planning') ? b('Prévoir une absence', () => chargerPlanning()) : null));
}

function blocAvancementJour(info) {
  if (info.total === undefined) return null;
  const pct = info.total ? Math.round((info.faits / info.total) * 100) : 0;
  return carteAccueil('t-avance', 'Avancement du jour',
    h('p', { class: 'avance' }, h('strong', {}, String(info.faits)), ' sur ' + info.total, h('span', { class: 'muted' }, info.total > 1 ? ' personnes renseignées' : ' personne renseignée')),
    h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(info.total), 'aria-valuenow': String(info.faits), 'aria-label': 'Avancement de la saisie du jour' }, h('div', { style: 'width:' + pct + '%' })),
    h('div', {}, h('span', { class: 'etat ' + (info.valide ? 'val' : (info.faits > 0 ? 'cours' : 'rien')) },
      info.valide ? '✓ Journée validée' : (info.faits > 0 ? 'En cours' : 'Pas commencée'))),
    info.absents > 0 ? h('p', { class: 'muted', style: 'font-size:15px' }, info.absents + (info.absents > 1 ? ' personnes ne travaillent pas' : ' personne ne travaille pas') + ' aujourd’hui (selon leurs horaires).') : null);
}

function blocSemaineMoniteur(info) {
  if (!info.semaine) return null;
  const min = decalerJour(aujourdhuiISO(), -JOURS_ARRIERE_MAX);
  const tuiles = info.semaine.map((j) => {
    let texte, cl;
    if (j.ferie) { texte = 'Férié'; cl = 'ferme'; }
    else if (j.valide) { texte = '✓ Validée'; cl = 'val'; }
    else if (j.futur) { texte = 'À venir'; cl = 'futur'; }
    else if (j.aujourdhui) { texte = 'À valider'; cl = 'cours'; }
    else { texte = 'Non validée'; cl = 'manque'; }
    const cliquable = !j.futur && j.iso >= min;
    return h(cliquable ? 'button' : 'div', {
      type: cliquable ? 'button' : null, class: 'tuile ' + cl + (j.aujourdhui ? ' auj' : ''),
      title: j.nom + ' ' + j.num + ' : ' + texte, onClick: cliquable ? () => chargerMoniteur(j.iso) : null
    }, h('span', { class: 'tuile-j' }, j.lettre + ' ' + j.num), h('span', { class: 'tuile-t' }, texte));
  });
  return carteAccueil('t-semm', 'Ma semaine',
    h('p', { class: 'muted' }, 'Cliquez sur un jour pour ouvrir sa saisie et rattraper une journée non validée.'),
    h('div', { class: 'tuiles', role: 'group', 'aria-label': 'Journées de la semaine' }, tuiles));
}

// --- Messages affichés sur l'accueil (éditeur -> tous ; administrateur -> son ESAT)
const MSG_MAX = 300;
const MSG_DUREES = [[1, '1 jour'], [7, '1 semaine'], [30, '1 mois'], [0, 'Sans date de fin']];

async function lireMessages() {
  const { data, error } = await sb.from('messages_accueil').select('id, texte, esat_id, expire_le, cree_le').order('cree_le', { ascending: false });
  if (error) return { liste: [], indispo: /messages_accueil|does not exist|schema cache/i.test(error.message), erreur: error.message };
  return { liste: data || [] };
}

function dateCourteFr(iso) { return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : ''; }

function blocMessages(recharger) {
  const m = S.msg || { liste: [] };
  const editeur = S.profil.role === 'super_admin';
  const miens = (m.liste || []).filter((x) => (editeur ? !x.esat_id : !!x.esat_id));
  const ta = h('textarea', { id: 'msgTexte', class: 'in', rows: '3', maxlength: String(MSG_MAX), style: 'max-width:560px;width:100%', placeholder: editeur ? 'ex. Une mise à jour d’Atelio sera installée ce soir.' : 'ex. Réunion d’équipe jeudi à 14 h : pensez à valider vos journées avant.' });
  ta.value = m.brouillon || '';
  const compteur = h('small', { class: 'muted' }, ta.value.length + ' / ' + MSG_MAX);
  ta.addEventListener('input', () => { m.brouillon = ta.value; compteur.textContent = ta.value.length + ' / ' + MSG_MAX; });
  const duree = h('select', { id: 'msgDuree', class: 'in', style: 'max-width:220px' }, MSG_DUREES.map(([j, l]) => h('option', { value: String(j) }, l)));
  duree.value = String(m.duree != null ? m.duree : 7);
  duree.addEventListener('change', () => { m.duree = Number(duree.value); });

  const publier = async () => {
    const t = ta.value.trim();
    S.msg = m; m.ok = ''; m.err = '';
    if (!t) { m.err = 'Écrivez votre message.'; return recharger(); }
    const { error } = await sb.rpc('poster_message', { p_texte: t, p_jours: Number(duree.value) });
    if (error) { m.err = /poster_message|does not exist|schema cache/i.test(error.message) ? 'Option non activée : exécutez d’abord atelio-v24.sql dans Supabase.' : 'Publication impossible : ' + error.message; return recharger(); }
    m.brouillon = ''; m.ok = 'Message publié sur l’accueil des moniteurs.';
    recharger();
  };
  const retirer = async (id) => {
    S.msg = m; m.ok = ''; m.err = '';
    const { error } = await sb.rpc('retirer_message', { p_id: id });
    if (error) m.err = 'Retrait impossible : ' + error.message; else m.ok = 'Message retiré.';
    recharger();
  };

  return h('section', { class: 'card stack', 'aria-labelledby': 't-messages' },
    h('h2', { id: 't-messages' }, 'Message sur l’accueil des moniteurs'),
    h('p', { class: 'muted' }, editeur
      ? 'Le message apparaît en haut de l’accueil de tous les moniteurs (et administrateurs) de tous les ESAT : annonce, maintenance, nouveauté…'
      : 'Le message apparaît en haut de l’accueil de tous les moniteurs de votre ESAT : consigne, réunion, rappel…'),
    m.indispo ? h('p', { class: 'err', role: 'alert' }, 'Option non activée : exécutez d’abord atelio-v24.sql dans Supabase.') : null,
    h('div', {}, h('label', { class: 'lbl', for: 'msgTexte' }, 'Votre message'), ta, compteur),
    h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end;gap:12px;flex-wrap:wrap' },
      h('div', {}, h('label', { class: 'lbl', for: 'msgDuree' }, 'Afficher pendant'), duree),
      h('button', { type: 'button', class: 'primary', disabled: !!m.indispo, onClick: publier }, 'Publier le message')),
    m.err ? h('p', { class: 'err', role: 'alert' }, m.err) : null,
    m.ok ? h('p', { class: 'ok', role: 'status' }, m.ok) : null,
    h('h3', {}, 'Messages affichés en ce moment'),
    miens.length === 0
      ? h('p', { class: 'muted' }, 'Aucun message affiché.')
      : h('ul', { class: 'list', style: 'gap:10px' }, miens.map((x) => h('li', { class: 'msg-li' },
          h('div', { style: 'min-width:0' }, h('p', { style: 'overflow-wrap:anywhere' }, x.texte),
            h('small', { class: 'muted' }, x.expire_le ? 'Affiché jusqu’au ' + dateCourteFr(x.expire_le) : 'Sans date de fin')),
          h('button', { type: 'button', class: 'secondary', onClick: () => retirer(x.id), 'aria-label': 'Retirer ce message' }, 'Retirer')))));
}

// Bandeau en haut de l'accueil
function bandeauMessages(info) {
  const liste = (info.messages || []).filter((x) => info.role === 'moniteur' || !x.esat_id);
  if (!liste.length) return null;
  return h('div', { class: 'stack annonces', role: 'region', 'aria-label': 'Messages' }, liste.map((x) =>
    h('div', { class: 'annonce' + (x.esat_id ? '' : ' ed') },
      h('small', {}, x.esat_id ? 'Message de votre direction' : 'Message d’Atelio'),
      h('p', {}, x.texte))));
}

function vueAccueil() {
  const info = S.accueil || { role: S.profil.role };
  const prenom = S.prefs && S.prefs.prenom;
  const rappels = rappelsDuJour();
  const total = (S.prefs.rappels || []).length;

  const liste = rappels.length === 0
    ? h('p', { class: 'muted' }, total === 0 ? 'Vous n’avez pas encore de rappel. Ajoutez-en jusqu’à 3 dans « Mon compte », par exemple « Vérifier que la liste est faite ».' : 'Aucun rappel pour aujourd’hui.')
    : h('ul', { class: 'list', style: 'gap:10px' }, rappels.map((r) => {
        const fait = lireFait(r);
        const id = 'fait-' + r.id;
        const coche = h('input', { type: 'checkbox', id, class: 'coche', checked: fait });
        const texte = h('span', { class: fait ? 'fait' : '' }, (r.heure ? r.heure + ' · ' : ''), r.texte);
        coche.addEventListener('change', () => { ecrireFait(r, coche.checked); texte.className = coche.checked ? 'fait' : ''; });
        return h('li', { class: 'rappel' }, coche, h('label', { for: id }, texte));
      }));

  const role = info.role;
  const aside = role === 'admin_esat'
    ? [blocAteliersAujourdhui(info), blocCetteSemaine(info)]
    : (role === 'moniteur' ? [blocAvancementJour(info), blocSemaineMoniteur(info)] : []);
  const droite = aside.filter(Boolean);

  render(pageAvec([
    navPrincipale('accueil'),
    h('div', { class: 'stack', style: 'gap:6px' },
      h('p', { class: 'muted' }, dateLongue()),
      h('h1', {}, prenom ? ['Bonjour ', h('em', {}, prenom)] : 'Bonjour')),
    bandeauMessages(info),
    h('div', { class: 'accueil' + (droite.length ? '' : ' seul') },
      h('div', { class: 'stack', style: 'gap:24px;min-width:0' },
        blocAFaire(info),
        role === 'admin_esat' ? blocRaccourcis(info) : null,
        h('section', { class: 'card stack', 'aria-labelledby': 't-rappels' },
          h('div', { class: 'row' },
            h('h2', { id: 't-rappels' }, 'Mes rappels du jour'),
            h('button', { type: 'button', class: 'linkbtn', onClick: () => vueCompte() }, 'Gérer mes rappels')),
          liste),
        prenom ? null : h('p', { class: 'muted' }, 'Astuce : ajoutez votre prénom dans « Mon compte » pour personnaliser cet accueil.'),
        h('p', { class: 'muted' }, 'Une question ? ', h('button', { type: 'button', class: 'linkbtn', onClick: () => vueAide() }, 'Ouvrir l’aide et le support'))),
      droite.length ? h('div', { class: 'stack', style: 'gap:24px;min-width:0' }, droite) : null)
  ]));
}

// --- Mon compte : prénom + rappels
function vueCompte(garder) {
  if (!garder || !S.c) S.c = { edition: null, texte: '', heure: '', jours: [1, 2, 3, 4, 5], err: '', msg: '' };
  const c = S.c;
  const rappels = S.prefs.rappels || [];
  const pleins = rappels.length >= RAPPELS_MAX && !c.edition;

  const prenomIn = h('input', { id: 'cpPrenom', class: 'in', type: 'text', maxlength: '40', autocomplete: 'given-name', value: S.prefs.prenom || '', style: 'max-width:340px' });
  const texteIn = h('input', { id: 'rpTexte', class: 'in', type: 'text', maxlength: '80', value: c.texte, disabled: pleins });
  const heureIn = h('input', { id: 'rpHeure', class: 'in', type: 'time', value: c.heure, disabled: pleins, style: 'max-width:160px' });
  texteIn.addEventListener('input', () => { c.texte = texteIn.value; });
  heureIn.addEventListener('input', () => { c.heure = heureIn.value; });

  const signaler = (err, msg) => { c.err = err || ''; c.msg = msg || ''; vueCompte(true); };

  const sauverPrenom = async () => {
    const r = await enregistrerPrefs(prenomIn.value.trim().slice(0, 40), S.prefs.rappels || []);
    if (r.erreur) return signaler('Enregistrement impossible : ' + r.erreur);
    signaler('', 'Prénom enregistré.');
  };
  const sauverRappel = async () => {
    const texte = texteIn.value.trim().slice(0, 80);
    if (!texte) return signaler('Écrivez ce que vous voulez vous rappeler.');
    if (!c.jours.length) return signaler('Choisissez au moins un jour.');
    const jours = c.jours.filter((j) => Number.isInteger(j) && j >= 0 && j <= 6);
    const neuf = { id: c.edition || Math.random().toString(36).slice(2, 8), texte, heure: /^\d{2}:\d{2}$/.test(c.heure) ? c.heure : '', jours };
    const liste = c.edition ? rappels.map((r) => (r.id === c.edition ? neuf : r)) : rappels.concat([neuf]);
    if (liste.length > RAPPELS_MAX) return signaler('Vous pouvez avoir 3 rappels au maximum.');
    const r = await enregistrerPrefs(S.prefs.prenom || '', liste);
    if (r.erreur) return signaler('Enregistrement impossible : ' + r.erreur);
    const edition = c.edition;
    S.c = { edition: null, texte: '', heure: '', jours: [1, 2, 3, 4, 5], err: '', msg: edition ? 'Rappel modifié.' : 'Rappel ajouté.' };
    vueCompte(true);
  };
  const supprimerRappel = async (r) => {
    const liste = rappels.filter((x) => x.id !== r.id);
    const rep = await enregistrerPrefs(S.prefs.prenom || '', liste);
    if (rep.erreur) return signaler('Suppression impossible : ' + rep.erreur);
    S.c = { edition: null, texte: '', heure: '', jours: [1, 2, 3, 4, 5], err: '', msg: 'Rappel supprimé.' };
    vueCompte(true);
  };
  const modifier = (r) => { S.c = { edition: r.id, texte: r.texte, heure: r.heure || '', jours: (r.jours || []).slice(), err: '', msg: '' }; vueCompte(true); };
  const annuler = () => { S.c = { edition: null, texte: '', heure: '', jours: [1, 2, 3, 4, 5], err: '', msg: '' }; vueCompte(true); };

  const jourCase = ([n, lib]) => {
    const id = 'rpj-' + n;
    const cb = h('input', { type: 'checkbox', id, class: 'coche', checked: c.jours.includes(n), disabled: pleins });
    cb.addEventListener('change', () => { c.jours = cb.checked ? c.jours.concat([n]) : c.jours.filter((x) => x !== n); });
    return h('span', { class: 'jourcase' }, cb, h('label', { for: id }, lib));
  };
  const libJours = (r) => {
    const j = r.jours || [];
    if (j.length === 7) return 'tous les jours';
    if ([1, 2, 3, 4, 5].every((x) => j.includes(x)) && j.length === 5) return 'du lundi au vendredi';
    return JOURS_RAPPEL.filter(([n]) => j.includes(n)).map(([, l]) => l).join(', ');
  };

  render(pageAvec([
    navPrincipale('compte'),
    h('div', { class: 'stack', style: 'gap:6px' },
      h('p', { class: 'muted' }, S.user.email + ' · ' + ROLES[S.profil.role]),
      h('h1', {}, 'Mon ', h('em', {}, 'compte'))),
    h('section', { class: 'card stack', 'aria-labelledby': 't-prenom' },
      h('h2', { id: 't-prenom' }, 'Mon prénom'),
      h('div', {}, h('label', { class: 'lbl', for: 'cpPrenom' }, 'Comment souhaitez-vous qu’on vous appelle ?'), prenomIn),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: sauverPrenom }, 'Enregistrer mon prénom'))),
    h('section', { class: 'card stack', 'aria-labelledby': 't-mesrappels' },
      h('h2', { id: 't-mesrappels' }, 'Mes rappels'),
      h('p', { class: 'muted' }, 'Jusqu’à 3 rappels. Ils s’affichent sur votre page d’accueil les jours choisis, par exemple pour vérifier que la liste est faite. Ils ne sont visibles que par vous.'),
      rappels.length === 0 ? h('p', { class: 'muted' }, 'Aucun rappel pour l’instant.') : null,
      h('ul', { class: 'list', style: 'gap:10px' }, rappels.map((r) => h('li', { class: 'row' },
        h('span', {}, h('strong', {}, (r.heure ? r.heure + ' · ' : '') + r.texte), h('br'), h('span', { class: 'muted' }, libJours(r))),
        h('span', { class: 'row', style: 'gap:8px' },
          h('button', { type: 'button', class: 'linkbtn', 'aria-label': 'Modifier le rappel ' + r.texte, onClick: () => modifier(r) }, 'Modifier'),
          h('button', { type: 'button', class: 'rm', 'aria-label': 'Supprimer le rappel ' + r.texte, onClick: () => supprimerRappel(r) }, 'Supprimer'))))),
      h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
        h('h3', {}, c.edition ? 'Modifier le rappel' : 'Ajouter un rappel'),
        pleins ? h('p', { class: 'muted' }, 'Vous avez déjà 3 rappels. Supprimez-en un pour en ajouter un autre.') : null,
        h('div', { class: 'fields' },
          h('div', { style: 'flex:3 1 260px' }, h('label', { class: 'lbl', for: 'rpTexte' }, 'Ce que je veux me rappeler'), texteIn),
          h('div', { style: 'flex:1 1 140px' }, h('label', { class: 'lbl', for: 'rpHeure' }, 'Heure (facultatif)'), heureIn)),
        h('div', { role: 'group', 'aria-labelledby': 'rpJoursLbl' },
          h('span', { class: 'lbl', id: 'rpJoursLbl' }, 'Les jours'),
          h('div', { class: 'jours' }, JOURS_RAPPEL.map(jourCase))),
        c.err ? h('p', { class: 'err', role: 'alert' }, c.err) : null,
        c.msg ? h('p', { class: 'ok', role: 'status' }, c.msg) : null,
        h('div', { class: 'row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'primary', disabled: pleins, onClick: sauverRappel }, c.edition ? 'Enregistrer le rappel' : 'Ajouter le rappel'),
          c.edition ? h('button', { type: 'button', class: 'secondary', onClick: annuler }, 'Annuler') : null)))
  ]));
}

// ---------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------
function vueConnexion(message) {
  const email = h('input', { id: 'email', class: 'in', type: 'email', autocomplete: 'username', required: true });
  const mdp = h('input', { id: 'mdp', class: 'in', type: 'password', autocomplete: 'current-password', required: true });
  const erreur = h('p', { class: 'err', role: 'alert' }, message || '');
  const bouton = h('button', { type: 'submit', class: 'primary' }, 'Se connecter');

  const form = h('form', {
    class: 'card login',
    onSubmit: async (e) => {
      e.preventDefault();
      bouton.disabled = true;
      erreur.textContent = '';
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: mdp.value });
      if (error) {
        erreur.textContent = 'E-mail ou mot de passe incorrect.';
        bouton.disabled = false;
        return;
      }
      await demarrer();
    }
  },
    h('img', { src: 'logo.png', alt: 'Atelio' }),
    h('h1', {}, 'Heureux de vous ', h('em', {}, 'revoir')),
    champ('email', 'Adresse e-mail', email),
    champ('mdp', 'Mot de passe', mdp),
    erreur,
    bouton,
    h('button', { type: 'button', class: 'linkbtn', onClick: vueMotDePasseOublie }, 'Mot de passe oublié ?'),
    h('p', { class: 'muted' }, 'Il n’y a pas d’inscription libre : votre accès est créé par l’éditeur d’Atelio ou par la direction de votre ESAT.'),
    h('p', { class: 'muted', style: 'font-size:13px' }, 'Atelio ' + APP_VERSION)
  );
  render(h('main', { class: 'center' }, form));
}

// Mot de passe oublié : pas d'envoi d'e-mail automatique, c'est la personne responsable qui en donne un nouveau.
function vueMotDePasseOublie() {
  render(h('main', { class: 'center' }, h('section', { class: 'card login', 'aria-labelledby': 't-oubli' },
    h('img', { src: 'logo.png', alt: 'Atelio' }),
    h('h1', { id: 't-oubli' }, 'Mot de passe oublié'),
    h('p', {}, 'Pas d’inquiétude, c’est rapide :'),
    h('ul', { class: 'list', style: 'gap:10px' },
      h('li', {}, h('strong', {}, 'Moniteur : '), 'demandez à la direction de votre ESAT de vous donner un nouveau mot de passe provisoire.'),
      h('li', {}, h('strong', {}, 'Direction de l’ESAT : '), 'contactez l’éditeur d’Atelio, qui vous en donnera un nouveau.')),
    h('p', { class: 'muted' }, 'Avec ce mot de passe provisoire, vous pourrez vous connecter, puis vous choisirez tout de suite un nouveau mot de passe que vous seul connaissez.'),
    h('button', { type: 'button', class: 'primary', onClick: () => vueConnexion() }, 'Retour à la connexion'))));
}

// ---------------------------------------------------------------------
// Démarrage : qui est connecté, et où l'envoyer ?
// ---------------------------------------------------------------------
async function demarrer() {
  render(h('main', { class: 'center' }, h('p', { class: 'muted' }, 'Chargement…')));
  const { data } = await sb.auth.getSession();
  if (!data.session) return vueConnexion();
  S.user = data.session.user;
  if (S.user.user_metadata && S.user.user_metadata.mdp_temporaire === true && !S.mdpFait) return vueChangerMdp();

  const { data: profil, error } = await sb
    .from('profils').select('id, role, email, esat_id, atelier_id')
    .eq('id', S.user.id).maybeSingle();

  if (error || !profil) {
    return vueMessage('Compte non rattaché',
      'Votre connexion fonctionne, mais votre compte n’est pas encore rattaché à un ESAT. Contactez l’éditeur d’Atelio.');
  }
  S.profil = profil;

  await chargerPrefs();
  await chargerMarque();
  return chargerAccueil();
}

// ---------------------------------------------------------------------
// ÉCRAN MONITEUR
// ---------------------------------------------------------------------
const JOURS_ARRIERE_MAX = 92; // on peut corriger un jour passé, jusqu'à environ 3 mois en arrière

// V29 : l'administrateur de l'ESAT peut lui aussi saisir et corriger les présences (moniteur absent, erreur à corriger).
// Il choisit l'atelier ; la base de données lui donne déjà les droits d'écriture sur tout son ESAT (sauf mois clôturé).
const arriereMax = () => (S.profil && S.profil.role === 'admin_esat' ? 366 : JOURS_ARRIERE_MAX);
const figee = (m) => !!(m.verrou || (m.valide && !m.parAdmin));   // l'administrateur peut corriger une journée déjà validée

async function chargerMoniteur(jourChoisi, atelierChoisi) {
  const p = S.profil;
  const parAdmin = p.role === 'admin_esat';
  let atelierId = p.atelier_id;
  let ateliersEsat = [];
  if (parAdmin) {
    const ra = await sb.from('ateliers').select('id, nom').eq('esat_id', p.esat_id).order('nom');
    if (ra.error) return vueMessage('Chargement impossible', ra.error.message);
    ateliersEsat = ra.data || [];
    const souhaite = atelierChoisi || (S.m && S.m.parAdmin && S.m.atelierId) || '';
    atelierId = ateliersEsat.some((x) => x.id === souhaite) ? souhaite : (ateliersEsat[0] ? ateliersEsat[0].id : null);
    if (!atelierId) return vueMessage('Aucun atelier', 'Créez d’abord un atelier et ses travailleurs dans « Gérer l’ESAT ».');
  }
  if (!atelierId) {
    return vueMessage('Aucun atelier attribué', 'Aucun atelier ne vous est encore attribué. Contactez la direction de votre ESAT.');
  }
  await chargerPeriodesH();
  const aujourdhui = aujourdhuiISO();
  const minimum = decalerJour(aujourdhui, -arriereMax());
  const jour = (typeof jourChoisi === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jourChoisi) && jourChoisi <= aujourdhui && jourChoisi >= minimum)
    ? jourChoisi : aujourdhui;
  if (jourChoisi === undefined) S.abs = null;
  const [a, e, st, tr, pr, va, cl, ap, fe] = await Promise.all([
    sb.from('ateliers').select('nom').eq('id', atelierId).maybeSingle(),
    sb.from('esats').select('nom').eq('id', p.esat_id).maybeSingle(),
    sb.from('statuts').select('*').order('ordre').order('code'),
    sb.from('travailleurs').select('*').eq('atelier_id', atelierId).eq('actif', true).order('nom').order('prenom'),
    sb.from('presences').select(colsPresences('travailleur_id, statut_id')).eq('jour', jour),
    sb.from('journees_validees').select('atelier_id').eq('atelier_id', atelierId).eq('jour', jour).maybeSingle(),
    sb.from('mois_clotures').select('mois').eq('mois', premierDuMois(+jour.slice(0, 4), +jour.slice(5, 7) - 1)).maybeSingle(),
    sb.from('absences_prevues').select('id, travailleur_id, statut_id, debut, fin, note').gte('fin', jour < aujourdhui ? jour : aujourdhui).order('debut'),
    sb.from('jours_fermes').select('motif').eq('jour', jour).maybeSingle()
  ]);
  const ko = [a, e, st, tr, pr, va].find((r) => r.error);
  if (ko) return vueMessage('Chargement impossible', /cantine/i.test(ko.error.message || '') ? messageBase(ko.error) : ko.error.message);

  // Pour l'administrateur, la base renvoie tout l'ESAT : on ne garde que l'atelier affiché
  const idsAtelier = new Set(tr.data.map((w) => w.id));
  const presJour = parAdmin ? pr.data.filter((r) => idsAtelier.has(r.travailleur_id)) : pr.data;
  const prevuesAtelier = ap.error ? [] : (parAdmin ? ap.data.filter((it) => idsAtelier.has(it.travailleur_id)) : ap.data);
  const saisieJour = Object.fromEntries(presJour.map((r) => [r.travailleur_id, r.statut_id]));
  // Cantine : valeur déjà saisie ce jour-là + habitude de chacun (dernière valeur connue) pour pré-remplir
  const cantine = {}; const habitude = {};
  if (aFonction('cantine')) {
    presJour.forEach((r) => { if (typeof r.cantine === 'boolean') cantine[r.travailleur_id] = r.cantine; });
    try {
      const hist = await sb.from('presences').select('travailleur_id, jour, cantine').not('cantine', 'is', null).in('travailleur_id', tr.data.map((w) => w.id))
        .lt('jour', jour).gte('jour', decalerJour(jour, -35)).order('jour', { ascending: false }).limit(2000);
      if (!hist.error) (hist.data || []).forEach((r) => { if (!(r.travailleur_id in habitude)) habitude[r.travailleur_id] = r.cantine; });
    } catch (e) { /* sans habitude : la cantine sera à préciser */ }
  }
  const ferie = mapFermes(fe && !fe.error && fe.data ? [fe.data] : [], [+jour.slice(0, 4)])[jour] || '';
  const gJour = dateDepuisISO(jour).getDay();
  const prevu = {};
  if (!ferie && gJour >= 1 && gJour <= 5 && !ap.error) {
    prevuesAtelier.forEach((it) => {
      if (it.debut <= jour && jour <= it.fin && !saisieJour[it.travailleur_id] && tr.data.some((w) => w.id === it.travailleur_id && creneau(w, jour)) && st.data.some((s) => s.id === it.statut_id)) prevu[it.travailleur_id] = it.statut_id;
    });
  }
  S.m = {
    prevu, prevues: prevuesAtelier, ferie,
    jour, atelierId, ateliers: ateliersEsat, parAdmin,
    atelier: a.data ? a.data.nom : '',
    esat: e.data ? e.data.nom : '',
    statuts: st.data,
    travailleurs: tr.data,
    saisie: saisieJour,
    cantine, habitude,
    valide: !!va.data,
    verrou: !!(cl && !cl.error && cl.data),
    msg: ''
  };
  vueMoniteur();
}

// Valeur de la cantine à enregistrer avec un statut : undefined = fonction inactive (on ne touche à rien),
// null = non concerné ou à préciser, true/false = valeur déjà saisie ou habituelle de la personne.
function cantinePour(travailleurId, statutId) {
  if (!aFonction('cantine')) return undefined;
  const m = S.m;
  if (!estPresence(m.statuts.find((x) => x.id === statutId))) return null;
  if (typeof m.cantine[travailleurId] === 'boolean') return m.cantine[travailleurId];
  return typeof m.habitude[travailleurId] === 'boolean' ? m.habitude[travailleurId] : null;
}

async function choisirCantine(travailleurId, valeur) {
  const m = S.m;
  if (figee(m)) return;
  const avant = m.cantine[travailleurId];
  m.cantine[travailleurId] = valeur;
  m.msg = '';
  vueMoniteur();
  const { error } = await sb.from('presences').update({ cantine: valeur }).eq('travailleur_id', travailleurId).eq('jour', m.jour);
  if (error) {
    if (typeof avant === 'boolean') m.cantine[travailleurId] = avant; else delete m.cantine[travailleurId];
    m.msg = messageBase(error);
    vueMoniteur();
  }
}

async function choisirStatut(travailleurId, statutId) {
  const m = S.m;
  if (figee(m)) return;
  const avant = m.saisie[travailleurId];
  const cantAvant = m.cantine[travailleurId];
  const cant = cantinePour(travailleurId, statutId);
  const etaitPrevu = m.prevu[travailleurId];
  if (cant === true || cant === false) m.cantine[travailleurId] = cant; else if (cant === null) delete m.cantine[travailleurId];
  m.saisie[travailleurId] = statutId;
  delete m.prevu[travailleurId];
  m.msg = '';
  vueMoniteur();
  const { error } = await sb.from('presences').upsert(
    { esat_id: S.profil.esat_id, travailleur_id: travailleurId, jour: m.jour, statut_id: statutId, saisi_par: S.user.id, ...(cant !== undefined ? { cantine: cant } : {}) },
    { onConflict: 'travailleur_id,jour' }
  );
  if (error) {
    if (typeof cantAvant === 'boolean') m.cantine[travailleurId] = cantAvant; else delete m.cantine[travailleurId];
    if (avant) m.saisie[travailleurId] = avant; else delete m.saisie[travailleurId];
    if (etaitPrevu) m.prevu[travailleurId] = etaitPrevu;
    m.msg = messageBase(error);
    vueMoniteur();
  }
}

async function toutLeMondePresent() {
  const m = S.m;
  if (figee(m)) return;
  const present = m.statuts.find((s) => estDefaut(s, 'P'));
  if (!present) return;
  // Les absences prévues sont appliquées à la place de « Présent » pour les personnes concernées
  const lignes = m.travailleurs.filter((w) => creneau(w, m.jour) && !(m.parAdmin && m.saisie[w.id])).map((w) => {
    const statutId = m.prevu[w.id] || present.id;
    const cant = cantinePour(w.id, statutId);
    return { esat_id: S.profil.esat_id, travailleur_id: w.id, jour: m.jour, statut_id: statutId, saisi_par: S.user.id, ...(cant !== undefined ? { cantine: cant } : {}) };
  });
  const avant = { ...m.saisie };
  const cantAvant = { ...m.cantine };
  const prevuAvant = m.prevu;
  lignes.forEach((l) => { m.saisie[l.travailleur_id] = l.statut_id; if (typeof l.cantine === 'boolean') m.cantine[l.travailleur_id] = l.cantine; else delete m.cantine[l.travailleur_id]; });
  m.prevu = {};
  m.msg = '';
  vueMoniteur();
  const { error } = await sb.from('presences').upsert(lignes, { onConflict: 'travailleur_id,jour' });
  if (error) {
    m.saisie = avant;
    m.cantine = cantAvant;
    m.prevu = prevuAvant;
    m.msg = messageBase(error);
    vueMoniteur();
  }
}

async function appliquerPrevues() {
  const m = S.m;
  if (figee(m)) return;
  const ids = Object.keys(m.prevu);
  if (!ids.length) return;
  const lignes = ids.map((id) => {
    const cant = cantinePour(id, m.prevu[id]);
    return { esat_id: S.profil.esat_id, travailleur_id: id, jour: m.jour, statut_id: m.prevu[id], saisi_par: S.user.id, ...(cant !== undefined ? { cantine: cant } : {}) };
  });
  const avant = { ...m.saisie };
  const cantAvant = { ...m.cantine };
  const prevuAvant = m.prevu;
  lignes.forEach((l) => { m.saisie[l.travailleur_id] = l.statut_id; if (typeof l.cantine === 'boolean') m.cantine[l.travailleur_id] = l.cantine; else delete m.cantine[l.travailleur_id]; });
  m.prevu = {};
  m.msg = '';
  vueMoniteur();
  const { error } = await sb.from('presences').upsert(lignes, { onConflict: 'travailleur_id,jour' });
  if (error) {
    m.saisie = avant;
    m.cantine = cantAvant;
    m.prevu = prevuAvant;
    m.msg = messageBase(error);
    vueMoniteur();
  }
}

async function validerJournee() {
  const m = S.m;
  const { error } = await sb.from('journees_validees').insert({
    atelier_id: m.atelierId, jour: m.jour, esat_id: S.profil.esat_id, valide_par: S.user.id
  });
  if (error) { m.msg = 'Validation impossible : ' + error.message; } else { m.valide = true; m.msg = ''; }
  vueMoniteur();
}

async function rouvrirJournee() {
  const m = S.m;
  const { error } = await sb.from('journees_validees').delete()
    .eq('atelier_id', m.atelierId).eq('jour', m.jour);
  if (error) { m.msg = 'Modification impossible : ' + error.message; } else { m.valide = false; m.msg = ''; }
  vueMoniteur();
}

function vueMoniteur() {
  const m = S.m;
  const codes = m.statuts.map((s) => s.id);
  // Seuls les travailleurs attendus ce jour-là comptent (les autres ne travaillent pas ce jour selon leurs horaires)
  const attendu = (w) => !!creneau(w, m.jour) || !!m.saisie[w.id];
  const presentsAttendus = m.travailleurs.filter(attendu);
  const total = presentsAttendus.length;
  const faits = presentsAttendus.filter((w) => codes.includes(m.saisie[w.id])).length;
  const reste = total - faits;
  const aujourdhui = aujourdhuiISO();
  const estAujourdhui = m.jour === aujourdhui;
  const minimum = decalerJour(aujourdhui, -arriereMax());
  const fige = figee(m);
  const avecCantine = aFonction('cantine');
  const nbPrevu = Object.keys(m.prevu).length;

  // Choix du jour : pour corriger une saisie passée
  const champJour = h('input', {
    id: 'jourSaisie', class: 'in', type: 'date', value: m.jour, max: aujourdhui, min: minimum, style: 'width:auto;min-width:190px',
    onChange: (e) => { if (e.target.value) chargerMoniteur(e.target.value); }
  });
  const choixJour = h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end', role: 'group', 'aria-label': 'Choix du jour' },
    h('button', { type: 'button', class: 'secondary', disabled: m.jour <= minimum, onClick: () => chargerMoniteur(decalerJour(m.jour, -1)) }, '‹ Jour précédent'),
    h('div', {}, h('label', { class: 'lbl', for: 'jourSaisie' }, 'Jour'), champJour),
    h('button', { type: 'button', class: 'secondary', disabled: estAujourdhui, onClick: () => chargerMoniteur(decalerJour(m.jour, 1)) }, 'Jour suivant ›'),
    estAujourdhui ? null : h('button', { type: 'button', class: 'primary', onClick: () => chargerMoniteur() }, 'Revenir à aujourd’hui'));

  const choixAtelier = m.parAdmin
    ? h('div', { style: 'max-width:340px' }, h('label', { class: 'lbl', for: 'atelierSaisie' }, 'Atelier'),
        (() => {
          const sel = h('select', { id: 'atelierSaisie', class: 'in', onChange: (e) => chargerMoniteur(m.jour, e.target.value) },
            m.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
          sel.value = m.atelierId;
          return sel;
        })())
    : null;

  const titre = h('div', { class: 'stack', style: 'gap:14px' },
    navPrincipale('saisie'),
    h('p', { class: 'muted' }, m.esat),
    h('h1', { style: 'margin-top:4px' }, m.parAdmin ? 'Saisie de présence · ' : 'Atelier ', h('em', {}, m.atelier)),
    m.parAdmin ? h('p', { class: 'muted' }, 'Vous saisissez ou corrigez à la place du moniteur. Vos modifications sont enregistrées à votre nom' + (aFonction('journal') ? ' dans le journal.' : '.')) : null,
    choixAtelier,
    h('p', { style: 'margin-top:8px;font-size:20px;font-weight:500' }, dateLongue(m.jour),
      estAujourdhui ? null : h('span', { class: 'tag', style: 'margin-left:12px;vertical-align:middle' }, 'Jour passé')),
    choixJour
  );

  if (m.travailleurs.length === 0) {
    return render(pageAvec([titre, h('div', { class: 'card stack' },
      h('h2', {}, 'Aucun travailleur dans cet atelier pour l’instant'),
      h('p', { class: 'muted' }, 'La direction de votre ESAT doit d’abord ajouter les travailleurs de l’atelier.'))]));
  }

  // Le moniteur voit « Présent » et « Absent », avec une liste de motifs facultative à côté :
  //  - « Présent » : les statuts qui comptent comme une présence (ex. Formation, Stage), cochés par la direction ;
  //  - « Absent » : tous les autres statuts (Congés payés, Maladie, statuts personnalisés...).
  const sP = m.statuts.find((s) => estDefaut(s, 'P'));
  const sA = m.statuts.find((s) => estDefaut(s, 'A'));
  const motifsPresence = m.statuts.filter((s) => s !== sP && estPresence(s));
  const motifsAbsence = m.statuts.filter((s) => s !== sP && !estPresence(s));

  const bouton = (s, texte, onClick, selectionne) => h('button', {
    type: 'button', class: 'st' + (selectionne ? ' sel' : ''),
    style: '--c:' + couleurSure(s.couleur), 'aria-pressed': String(selectionne),
    disabled: fige, onClick
  }, h('span', { class: 'code' }, s.code), h('span', {}, texte));

  const lignes = m.travailleurs.map((w) => {
    const nomW = w.prenom + ' ' + w.nom;
    const cur = m.statuts.find((s) => s.id === m.saisie[w.id]);
    const cr = creneau(w, m.jour);
    const demi = cr === 'M' || cr === 'A' ? h('span', { class: 'tag', style: 'margin-left:8px', title: 'Horaire de ' + w.prenom + ' ce jour-là' }, LIBELLE_CRENEAU[cr]) : null;
    const identite = [h('td', { class: 'nomcol' }, w.nom), h('td', {}, w.prenom, demi)];
    if (!attendu(w)) {
      return h('tr', { class: 'absent', style: 'opacity:.65' }, identite,
        h('td', { colspan: avecCantine ? '3' : '2' }, h('span', { class: 'vide-motif' }, 'Ne travaille pas ce jour (horaires)')));
    }
    if (!sP || !sA) {
      // Sécurité : si les statuts par défaut manquent, on affiche tous les statuts.
      return h('tr', {}, identite,
        h('td', { colspan: avecCantine ? '3' : '2' }, h('div', { class: 'opts', role: 'group', 'aria-label': 'Statut de ' + nomW },
          m.statuts.map((s) => bouton(s, s.nom, () => choisirStatut(w.id, s.id), cur === s)))));
    }
    const present = !!cur && estPresence(cur);   // « Présent » ou un statut qui compte comme une présence (ex. Formation)
    const absent = !!cur && !present;
    const idPrevu = m.prevu[w.id];
    const sPrevu = idPrevu && !cur ? m.statuts.find((s) => s.id === idPrevu) : null;
    const motif = absent
      ? h('select', {
          class: 'in motif', 'aria-label': 'Motif de l’absence de ' + nomW, disabled: fige,
          onChange: (e) => choisirStatut(w.id, e.target.value)
        }, motifsAbsence.map((s) => h('option', { value: s.id, selected: s === cur }, s === sA ? 'Non précisé' : s.nom)))
      : present && motifsPresence.length
      ? h('select', {
          class: 'in motif', 'aria-label': 'Motif de présence de ' + nomW, disabled: fige,
          onChange: (e) => choisirStatut(w.id, e.target.value)
        }, [sP].concat(motifsPresence).map((s) => h('option', { value: s.id, selected: s === cur }, s === sP ? 'Sans motif' : s.nom)))
      : (sPrevu
        ? h('div', { class: 'prevu' }, h('span', {}, 'Prévu : ' + (sPrevu === sA ? 'Absent' : sPrevu.nom)),
            h('button', { type: 'button', class: 'linkbtn', disabled: fige, onClick: () => choisirStatut(w.id, sPrevu.id) }, 'Confirmer'))
        : h('span', { class: 'vide-motif' }, '—'));
    return h('tr', { class: absent ? 'absent' : '' }, identite,
      h('td', {}, h('div', { class: 'opts', role: 'group', 'aria-label': 'Présence de ' + nomW },
        bouton(sP, 'Présent', () => { if (!present) choisirStatut(w.id, sP.id); }, present),
        bouton(sA, 'Absent', () => { if (!absent) choisirStatut(w.id, sA.id); }, absent))),
      h('td', {}, motif),
      avecCantine ? h('td', {}, estPresence(cur)
        ? h('div', { class: 'opts', role: 'group', 'aria-label': 'Cantine pour ' + nomW },
            [[true, 'Mange'], [false, 'Ne mange pas']].map(([val, texte]) => h('button', {
              type: 'button', class: 'st' + (m.cantine[w.id] === val ? ' sel' : ''), style: '--c:#0B3558',
              'aria-pressed': String(m.cantine[w.id] === val), disabled: fige, onClick: () => choisirCantine(w.id, val)
            }, h('span', {}, texte))),
            typeof m.cantine[w.id] === 'boolean' ? null : h('span', { class: 'tag', style: 'align-self:center' }, 'À préciser'))
        : h('span', { class: 'vide-motif' }, '—')) : null);
  });

  const tableau = h('div', { class: 'scroll' }, h('table', { class: 'tbl saisie' },
    h('caption', { class: 'sr' }, 'Présences de l’atelier ' + m.atelier + ', ' + dateLongue(m.jour)),
    h('thead', {}, h('tr', {}, h('th', {}, 'Nom'), h('th', {}, 'Prénom'), h('th', {}, 'Présence'), h('th', {}, 'Motif (si besoin)'), avecCantine ? h('th', {}, 'Cantine') : null)),
    h('tbody', {}, lignes)));

  const recap = h('div', { class: 'card stack' },
    h('h2', {}, 'Récapitulatif de la journée'),
    h('div', { class: 'chips' }, m.statuts.map((s) => {
      const n = presentsAttendus.filter((w) => m.saisie[w.id] === s.id).length;
      return h('span', { class: 'chip', style: '--c:' + couleurSure(s.couleur) },
        h('span', { class: 'code' }, s.code), s.nom + ' : ' + n);
    }).concat(avecCantine ? (() => {
      const pres = presentsAttendus.filter((w) => estPresence(m.statuts.find((x) => x.id === m.saisie[w.id])));
      const mange = pres.filter((w) => m.cantine[w.id] === true).length;
      const aPrec = pres.filter((w) => typeof m.cantine[w.id] !== 'boolean').length;
      return [h('span', { class: 'chip', style: '--c:#0B3558' }, h('span', { class: 'code' }, '🍽'), 'Repas : ' + mange)]
        .concat(aPrec ? [h('span', { class: 'chip', style: '--c:#B34700' }, h('span', { class: 'code' }, '?'), 'Cantine à préciser : ' + aPrec)] : []);
    })() : []))
  );

  const bas = m.verrou
    ? h('div', { class: 'banner', role: 'status' },
        h('span', {}, m.parAdmin
          ? '🔒 Ce mois est clôturé : les présences ne peuvent plus être modifiées. Pour corriger, rouvrez d’abord le mois dans « Reporting » (rubrique clôture), puis clôturez-le à nouveau.'
          : '🔒 Ce mois est clôturé par la direction : les présences ne peuvent plus être modifiées. Si une correction est nécessaire, contactez-la.'))
    : m.valide && m.parAdmin
    ? h('div', { class: 'banner', role: 'status' },
        h('span', {}, 'Journée validée. Vous pouvez encore corriger les présences ci-dessus : les modifications sont prises en compte tout de suite. Si le moniteur doit reprendre la saisie, rouvrez la journée.'),
        h('button', { type: 'button', class: 'secondary', onClick: rouvrirJournee }, 'Rouvrir la journée'))
    : m.valide
    ? h('div', { class: 'banner', role: 'status' },
        h('span', {}, 'Journée validée. L’administration peut maintenant la consulter pour la paie.'),
        h('button', { type: 'button', class: 'secondary', onClick: rouvrirJournee }, 'Modifier la saisie'))
    : h('div', { class: 'row' },
        h('p', {}, reste > 0
          ? 'Il reste ' + reste + (reste > 1 ? ' personnes' : ' personne') + ' à renseigner.'
          : 'Tout est renseigné : vous pouvez valider la journée.'),
        h('button', { type: 'button', class: 'primary', disabled: reste > 0, onClick: validerJournee }, 'Valider la journée'));

  render(pageAvec([
    titre,
    m.ferie ? h('div', { class: 'banner', role: 'status' }, h('span', {}, 'Jour férié ou fermeture : ' + m.ferie + '. L’ESAT est fermé ce jour-là ; saisissez uniquement si des personnes ont travaillé.')) : null,
    h('div', { class: 'card stack' },
      h('div', { class: 'row' },
        h('p', { style: 'font-size:20px;font-weight:500' }, faits + ' sur ' + total + ' personnes renseignées'),
        h('div', { class: 'row', style: 'gap:10px' },
          nbPrevu > 0 ? h('button', { type: 'button', class: 'secondary', disabled: fige, onClick: appliquerPrevues }, 'Appliquer les absences prévues (' + nbPrevu + ')') : null,
          h('button', { type: 'button', class: 'secondary', disabled: fige, onClick: toutLeMondePresent }, 'Tout le monde est présent'))),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { style: 'width:' + (total ? Math.round((faits / total) * 100) : 0) + '%' }))
    ),
    m.msg ? h('p', { class: 'err', role: 'alert' }, m.msg) : null,
    tableau,
    recap,
    bas,
    blocAbsencesPrevues(ctxAbsences({
      workers: m.travailleurs.map((w) => ({ ...w, actif: true, atelier_id: m.atelierId })), ateliers: [{ id: m.atelierId, nom: m.atelier }],
      statuts: m.statuts, items: m.prevues, parAtelier: false,
      redessiner: () => vueMoniteur(), recharger: () => chargerMoniteur(m.jour)
    }))
  ]));
}

// ---------------------------------------------------------------------
// ESPACE ÉDITEUR (super-admin)
// ---------------------------------------------------------------------
async function chargerAdmin(selectionId) {
  if (S.supEd === undefined) S.supEd = await lireSupport();
  S.msg = { ...(await lireMessages()), brouillon: (S.msg && S.msg.brouillon) || '', duree: S.msg && S.msg.duree, ok: S.msg && S.msg.ok, err: S.msg && S.msg.err };
  const [es, st, pf] = await Promise.all([
    sb.from('esats').select('*').order('cree_le'),
    sb.from('statuts').select('*').order('ordre').order('code'),
    sb.from('profils').select('id, email, role, esat_id')
  ]);
  const ko = [es, st, pf].find((r) => r.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);

  const ancien = S.a || {};
  S.a = {
    esats: es.data, statuts: st.data, profils: pf.data,
    sel: selectionId || ancien.sel || (es.data[0] ? es.data[0].id : null),
    couleur: ancien.couleur || COULEURS[0].hex,
    msgEsat: '', errEsat: '', msgStatut: '', errStatut: ''
  };
  vueAdmin();
}

async function ajouterEsat(nomInput) {
  const nom = nomInput.value.trim();
  if (!nom) { S.a.errEsat = 'Renseignez le nom de l’ESAT.'; S.a.msgEsat = ''; return vueAdmin(); }
  const { data, error } = await sb.from('esats').insert({ nom }).select('id').single();
  if (error) { S.a.errEsat = 'Création impossible : ' + error.message; S.a.msgEsat = ''; return vueAdmin(); }
  await chargerAdmin(data.id);
  S.a.msgEsat = 'ESAT « ' + nom + ' » créé.';
  vueAdmin();
}

// ---------------------------------------------------------------------
// STATUTS ET MOTIFS D'ABSENCE : partagé entre l'éditeur et l'administrateur d'ESAT.
// « ctx » dit où sont les données : get() renvoie l'état, id() l'ESAT concerné,
// redraw() réaffiche l'écran, reload() recharge les données depuis la base.
// ---------------------------------------------------------------------
const CTX_A = { get: () => S.a, id: () => S.a.sel, redraw: () => vueAdmin(), reload: () => chargerAdmin(S.a.sel) };
const CTX_T = { get: () => S.t, id: () => S.t.esatId, redraw: () => vueStatutsEsat(), reload: () => chargerStatutsEsat(true) };

async function enregistrerStatut(ctx, nomInput, codeInput) {
  const st = ctx.get();
  const esatId = ctx.id();
  const echec = (t) => { st.errStatut = t; st.msgStatut = ''; ctx.redraw(); };
  const nom = nomInput.value.trim().slice(0, 40);
  const code = codeInput.value.trim().toUpperCase();
  if (!nom || !code) return echec('Renseignez le nom et le code du statut.');
  if (code.length > CODE_STATUT_MAX) return echec('Le code est limité à ' + CODE_STATUT_MAX + ' signes (ex. FORM, STAGE).');
  if (!/^#[0-9a-fA-F]{6}$/.test(st.couleur) || contrasteBlanc(st.couleur) < 4.5) return echec('Choisissez une couleur plus foncée : le texte blanc doit rester lisible.');
  const edition = st.edition || null;
  const cible = edition ? st.statuts.find((s) => s.id === edition) : null;
  const defaut = !!cible && cible.esat_id === null;   // statut par défaut : commun à tous les ESAT, modifiable par l'éditeur seulement
  if (defaut && !(S.profil.role === 'super_admin' && defautsModifiables(st.statuts))) return echec('Les statuts par défaut ne peuvent être modifiés que par l’éditeur, une fois atelio-v30.sql lancé dans Supabase.');
  // Un statut ordinaire ne doit pas reprendre un code ou un nom déjà pris dans son ESAT (par défaut compris).
  // Un statut par défaut est commun à tous : son code et son nom ne doivent être pris par aucun statut, dans aucun ESAT.
  const autres = st.statuts.filter((s) => s.id !== edition && (defaut || s.esat_id === null || s.esat_id === esatId));
  const parCode = autres.find((s) => codesDuStatut(s).includes(code));
  if (parCode) return echec(defaut ? 'Ce code est déjà utilisé par le statut « ' + parCode.nom + ' » : choisissez-en un autre.' : 'Ce code existe déjà pour cet ESAT : choisissez-en un autre.');
  const existeNom = autres.some((s) => norm(s.nom) === norm(nom));
  if (existeNom) return echec('Un statut porte déjà ce nom.');
  const champs = { code, nom, couleur: st.couleur };
  if (defaut) {
    // Présent : deuxième code facultatif pour « présent avec repas »
    if (estDefaut(cible, 'P') && 'code_repas' in cible) {
      if (st.stRepasOn) {
        const cr = String(st.stCodeRepas || '').trim().toUpperCase();
        if (!cr) return echec('Indiquez le code « présent avec repas » (ex. PR), ou décochez l’option.');
        if (cr.length > CODE_STATUT_MAX) return echec('Le code « présent avec repas » est limité à ' + CODE_STATUT_MAX + ' signes.');
        if (cr === code) return echec('Les deux codes de « ' + nom + ' » doivent être différents.');
        const pris = autres.find((s) => codesDuStatut(s).includes(cr));
        if (pris) return echec('Le code « ' + cr + ' » est déjà utilisé par le statut « ' + pris.nom + ' ».');
        champs.code_repas = cr;
      } else {
        champs.code_repas = null;
      }
    }
  } else {
    champs.compte_presence = !!st.stPres;
    // Prime : les colonnes ne sont envoyées que si la fonction est activée (atelio-v28.sql lancé)
    if (aFonction('prime')) {
      const prime = !!st.stPrime;
      let montant = null;
      let nomPrime = null;
      if (prime) {
        nomPrime = (st.stPrimeNom || '').trim().slice(0, 40);
        montant = Number(String(st.stPrimeMontant == null ? '' : st.stPrimeMontant).replace(/\s/g, '').replace(',', '.'));
        if (!nomPrime) return echec('Donnez un nom à la prime (ex. Prime de formation).');
        if (!Number.isFinite(montant) || montant <= 0) return echec('Indiquez le montant de la prime par journée, supérieur à 0 (ex. 5,50).');
        if (montant > 9999.99) return echec('Le montant de la prime est trop élevé.');
        montant = arrondi2(montant);
      }
      champs.prime = prime; champs.prime_nom = nomPrime; champs.prime_montant = montant;
    }
  }
  const res = defaut
    ? await sb.from('statuts').update(champs).eq('id', edition).is('esat_id', null).select('id')
    : edition
      ? await sb.from('statuts').update(champs).eq('id', edition).eq('esat_id', esatId).select('id')
      : await sb.from('statuts').insert({ esat_id: esatId, ordre: 100, ...champs });
  const error = res.error;
  if (error && /(could not find|does not exist).*(code_repas|\bcle\b)|(code_repas|\bcle\b).*(schema cache|does not exist)/i.test(error.message || '')) return echec('La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v30.sql dans Supabase (SQL Editor).');
  if (error && /prime.*(schema cache|does not exist)|(could not find|does not exist).*prime/i.test(error.message || '')) return echec('La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v28.sql dans Supabase (SQL Editor).');
  if (error && code.length > 4 && /check constraint|violates/i.test(error.message || '') && /code/i.test(error.message || '')) return echec('La base de données n’accepte pas encore les codes de plus de 4 signes : lancez d’abord le fichier atelio-v29.sql dans Supabase (SQL Editor).');
  if (error && /compte_presence/.test(error.message || '')) return echec('La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v25.sql dans Supabase (SQL Editor).');
  if (error) return echec((edition ? 'Modification' : 'Ajout') + ' impossible : ' + error.message);
  // Un refus des règles de sécurité ne renvoie pas d'erreur : simplement aucune ligne modifiée
  if (edition && !(res.data && res.data.length)) return echec('La modification n’a pas été enregistrée (statut introuvable ou droits insuffisants). Actualisez la page et réessayez.');
  await ctx.reload();
  const neuf = ctx.get();
  neuf.msgStatut = 'Statut « ' + nom + ' » ' + (edition ? 'modifié' : 'ajouté') + (defaut ? ' : le changement s’applique à tous les ESAT.' : '.');
  ctx.redraw();
}

async function supprimerStatut(ctx, statut) {
  const st = ctx.get();
  const { error } = await sb.from('statuts').delete().eq('id', statut.id).eq('esat_id', ctx.id());
  if (error) {
    st.errStatut = error.code === '23503'
      ? 'Ce statut est déjà utilisé dans des présences : il ne peut pas être supprimé.'
      : 'Suppression impossible : ' + error.message;
    st.msgStatut = '';
    return ctx.redraw();
  }
  await ctx.reload();
  ctx.get().msgStatut = 'Statut « ' + statut.nom + ' » supprimé.';
  ctx.redraw();
}

// ---------------------------------------------------------------------
// ÉDITEUR : importer les statuts d'un ESAT depuis un fichier Excel, avec un fichier modèle à remplir.
// Le modèle et l'import utilisent les mêmes colonnes.
// ---------------------------------------------------------------------
const COLONNES_STATUTS = [
  { titre: 'Code', largeur: 12 },
  { titre: 'Nom du statut', largeur: 34 },
  { titre: 'Couleur', largeur: 18 },
  { titre: 'Compte comme une présence ?', largeur: 24 },
  { titre: 'Compte comme prime ?', largeur: 20 },
  { titre: 'Nom de la prime', largeur: 28 },
  { titre: 'Montant par journée (€)', largeur: 22 }
];
const IMPORT_STATUTS_MAX = 100;   // nombre maximum de statuts lus dans un fichier

// Nom lisible d'une couleur : celui de la palette, sinon son code (#RRGGBB)
function nomCouleurStatut(hex) {
  const c = COULEURS.find((x) => x.hex.toLowerCase() === String(hex || '').toLowerCase());
  return c ? c.nom : String(hex || '').toUpperCase();
}
function ligneStatut(s) {
  const prime = s.prime === true;
  return [s.code, s.nom, nomCouleurStatut(s.couleur), estPresence(s) ? 'Oui' : 'Non', prime ? 'Oui' : 'Non',
    prime ? (s.prime_nom || '') : '', prime && s.prime_montant != null ? Number(s.prime_montant) : ''];
}

// Fichier modèle : explications, feuille « Statuts » à remplir, feuille « Statuts par défaut » (pour information)
async function construireModeleStatuts(defauts) {
  const ExcelJS = await chargerExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Atelio';
  wb.created = new Date();
  const ENCRE = 'FF0B3558', GRIS = 'FF5B5F6A', BLANC = 'FFFFFFFF';
  const fin = { style: 'thin', color: { argb: 'FFD9D9DE' } };
  const bordure = { top: fin, left: fin, bottom: fin, right: fin };
  const NB_LIGNES = IMPORT_STATUTS_MAX;   // lignes préparées dans la feuille à remplir
  const nbCol = COLONNES_STATUTS.length;

  const feuille = (nom, lignes, vides) => {
    const ws = wb.addWorksheet(nom, { views: [{ state: 'frozen', ySplit: 1 }] });
    COLONNES_STATUTS.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.largeur;
      const cell = ws.getCell(1, i + 1);
      cell.value = c.titre;
      cell.font = { bold: true, color: { argb: BLANC }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ENCRE } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = bordure;
    });
    ws.getRow(1).height = 36;
    const total = vides ? NB_LIGNES : lignes.length;
    for (let k = 0; k < total; k++) {
      const r = 2 + k;
      const l = lignes[k];
      for (let c = 1; c <= nbCol; c++) {
        const cell = ws.getCell(r, c);
        cell.border = bordure;
        cell.alignment = { vertical: 'middle', horizontal: (c >= 3 && c <= 5) || c === 7 ? 'center' : 'left' };
        if (l && l.vals[c - 1] !== '' && l.vals[c - 1] != null) cell.value = l.vals[c - 1];
        if (l && l.exemple) cell.font = { italic: true, color: { argb: GRIS } };
      }
      if (l && l.hex) {   // la cellule « Couleur » prend la couleur du statut
        const cc = ws.getCell(r, 3);
        cc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(couleurSure(l.hex)) } };
        cc.font = { bold: true, color: { argb: BLANC } };
      }
      if (l) ws.getCell(r, 7).numFmt = '#,##0.00';
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, total + 1), column: nbCol } };
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    return ws;
  };
  const note = (ws, texte) => {
    ws.getColumn(9).width = 56;
    const cell = ws.getCell(1, 9);
    cell.value = texte;
    cell.font = { color: { argb: GRIS } };
  };

  // Explications
  const lm = wb.addWorksheet('Lisez-moi');
  lm.getColumn(1).width = 95;
  lm.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const titre = lm.getCell(1, 1);
  titre.value = 'Atelio · Fichier modèle des statuts';
  titre.font = { size: 16, bold: true, color: { argb: ENCRE } };
  const textes = [
    ['', ''],
    ['À quoi sert ce fichier', 'T'],
    ['Préparer les statuts propres à un ESAT (par exemple Formation, Stage, Rendez-vous médical), puis les importer d’un coup dans Atelio.', ''],
    ['', ''],
    ['Comment le remplir (feuille « Statuts »)', 'T'],
    ['1. Une ligne par statut. Effacez la ligne d’exemple (en gris).', ''],
    ['2. Code : 7 signes au maximum (par exemple FORM, STAGE). Chaque code est unique.', ''],
    ['3. Nom du statut : ce que verra le moniteur (40 signes au maximum).', ''],
    ['4. Couleur : choisissez dans la liste. Vous pouvez aussi écrire un code #RRGGBB, assez foncé pour que le texte blanc reste lisible. Si vous laissez vide, Atelio choisit une couleur.', ''],
    ['5. Compte comme une présence ? Oui si la personne est bien présente (Formation, Stage) : le moniteur le choisit alors à côté de « Présent ». Non si c’est un motif d’absence.', ''],
    ['6. Compte comme prime ? À remplir seulement si l’ESAT utilise les primes. Oui = chaque journée avec ce statut ouvre droit à une prime : indiquez alors son nom et son montant par journée en euros.', ''],
    ['', ''],
    ['Comment l’importer', 'T'],
    ['Dans Atelio : Espace éditeur → choisissez l’ESAT → « Statuts de présence de cet ESAT » → « Importer des statuts (Excel) ». Atelio affiche un aperçu : rien n’est créé tant que vous n’avez pas confirmé.', ''],
    ['Les statuts qui existent déjà (même code et même nom) sont ignorés : vous pouvez réimporter le fichier sans créer de doublons.', ''],
    ['', ''],
    ['Statuts par défaut', 'T'],
    ['La feuille « Statuts par défaut » liste les statuts que tous les ESAT ont déjà (Présent, Absent, Congés payés, Maladie…). Il ne faut pas les recréer, ni reprendre leurs codes.', ''],
    ['', ''],
    ['Confidentialité', 'T'],
    ['Ce fichier ne contient que des statuts (des intitulés), aucune donnée sur les personnes.', '']
  ];
  textes.forEach(([t, type], i) => {
    const cell = lm.getCell(2 + i, 1);
    cell.value = t;
    cell.alignment = { wrapText: true, vertical: 'top' };
    cell.font = type === 'T' ? { bold: true, size: 12, color: { argb: ENCRE } } : { size: 11 };
  });

  // Feuille à remplir (une ligne d'exemple, puis des lignes vides avec leurs listes déroulantes)
  const ws = feuille('Statuts', [{ vals: ['FORM', 'Formation (exemple, à effacer)', 'Turquoise', 'Oui', 'Non', '', ''], hex: '#1F6F94', exemple: true }], true);
  note(ws, 'Une ligne par statut. Effacez l’exemple en gris.');
  // Une règle de saisie par colonne, posée sur toute la plage d'un coup (une règle par cellule créait des plages qui se chevauchent : Excel proposait de « réparer » le fichier)
  const liste = COULEURS.map((c) => c.nom).join(',');
  const plage = (col) => col + '2:' + col + (NB_LIGNES + 1);
  const ouiNon = { type: 'list', allowBlank: true, formulae: ['"Oui,Non"'], showErrorMessage: true, errorTitle: 'Oui ou Non', error: 'Choisissez Oui ou Non dans la liste.' };
  ws.dataValidations.add(plage('A'), { type: 'textLength', operator: 'between', formulae: [1, CODE_STATUT_MAX], allowBlank: true, showErrorMessage: true, errorTitle: 'Code trop long', error: 'Le code est limité à ' + CODE_STATUT_MAX + ' signes (ex. FORM, STAGE).' });
  ws.dataValidations.add(plage('B'), { type: 'textLength', operator: 'lessThanOrEqual', formulae: [40], allowBlank: true, showErrorMessage: true, errorTitle: 'Nom trop long', error: 'Le nom est limité à 40 signes.' });
  ws.dataValidations.add(plage('C'), { type: 'list', allowBlank: true, formulae: ['"' + liste + '"'], showErrorMessage: false });
  ws.dataValidations.add(plage('D'), ouiNon);
  ws.dataValidations.add(plage('E'), ouiNon);
  ws.dataValidations.add(plage('G'), { type: 'decimal', operator: 'between', formulae: [0, 9999.99], allowBlank: true, showErrorMessage: true, errorTitle: 'Montant', error: 'Indiquez un montant en euros, par exemple 5,50.' });

  const wsBase = feuille('Statuts par défaut', defauts.map((s) => ({ vals: ligneStatut(s), hex: s.couleur })), false);
  note(wsBase, 'Statuts communs à tous les ESAT : ils existent déjà, ne les recréez pas.');
  return wb;
}

async function enregistrerClasseur(wb, nomFichier) {
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = h('a', { href: url, download: nomFichier });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function telechargerModeleStatuts(ctx) {
  const st = ctx.get();
  if (S.profil.role !== 'super_admin' || st.modeleEnCours) return;
  st.modeleEnCours = true; st.msgImport = ''; st.errImport = '';
  try {
    const wb = await construireModeleStatuts(st.statuts.filter((s) => s.esat_id === null));
    await enregistrerClasseur(wb, 'atelio-modele-statuts.xlsx');
    st.msgImport = 'Le modèle « atelio-modele-statuts.xlsx » a été téléchargé. Remplissez-le, puis importez-le avec « Importer des statuts (Excel) ».';
  } catch (e) {
    st.errImport = 'Le modèle n’a pas pu être créé : ' + (e && e.message ? e.message : e);
  }
  st.modeleEnCours = false;
  ctx.redraw();
}

// --- Lecture du fichier ---------------------------------------------------
// Les cellules sont lues comme du texte : on accepte « Oui », « oui », « O », « 1 »… et les montants avec virgule.
function lireOuiNon(t) {
  const v = norm(t).replace(/[ .!?]/g, '');
  if (v === '') return false;
  if (['oui', 'o', 'yes', 'y', 'vrai', 'true', '1', 'x'].includes(v)) return true;
  if (['non', 'n', 'no', 'faux', 'false', '0'].includes(v)) return false;
  return null;   // réponse non comprise
}
// Couleur : nom de la palette ou code #RRGGBB. Vide = '' (Atelio choisira), non comprise = null.
function lireCouleurStatut(t) {
  const v = String(t || '').trim();
  if (!v) return '';
  const c = COULEURS.find((x) => norm(x.nom) === norm(v));
  if (c) return c.hex;
  const m = /^#?([0-9a-fA-F]{6})$/.exec(v);
  return m ? '#' + m[1].toUpperCase() : null;
}
function lireMontant(t) {
  const v = String(t || '').replace(/[\s€]/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(v) ? arrondi2(Number(v)) : null;
}

// Cherche la ligne de titres (dans les 10 premières lignes) puis lit une ligne par statut.
function statutsDepuisFeuille(aoa) {
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const t = (aoa[i] || []).map(norm);
    const col = (test) => t.findIndex(test);
    const cCode = col((x) => x === 'code');
    let cNom = col((x) => x === 'nom du statut');
    if (cNom < 0) cNom = col((x) => x === 'nom');
    if (cCode < 0 || cNom < 0) continue;
    const c = {
      couleur: col((x) => x.startsWith('couleur')),
      presence: col((x) => x.includes('presence')),
      prime: col((x) => x.startsWith('compte comme prime')),
      nomPrime: col((x) => x.startsWith('nom de la prime')),
      montant: col((x) => x.startsWith('montant'))
    };
    const lignes = [];
    for (let k = i + 1; k < aoa.length; k++) {
      const r = aoa[k] || [];
      const val = (n) => (n < 0 ? '' : String(r[n] == null ? '' : r[n]).trim());
      const l = { num: k + 1, code: val(cCode), nom: val(cNom), couleurT: val(c.couleur), presenceT: val(c.presence), primeT: val(c.prime), nomPrimeT: val(c.nomPrime), montantT: val(c.montant) };
      if (!(l.code || l.nom || l.couleurT || l.presenceT || l.primeT || l.nomPrimeT || l.montantT)) continue;   // ligne vide
      if (/exemple/.test(norm(l.nom)) && /effacer|supprimer/.test(norm(l.nom))) continue;                       // ligne d'exemple du modèle
      lignes.push(l);
    }
    return { lignes };
  }
  return { error: 'Colonnes introuvables : la première ligne du fichier doit contenir « Code » et « Nom du statut ». Utilisez le modèle Excel.' };
}

// Contrôle chaque ligne avec les mêmes règles que le formulaire « Ajouter un statut ».
// etat : « nouveau » (sera créé), « doublon » (existe déjà : ignoré) ou « erreur » (refusé, avec la raison).
function analyserStatuts(lignes, st, esatId) {
  const existants = st.statuts.filter((s) => s.esat_id === null || s.esat_id === esatId);
  const utilisees = new Set(existants.map((s) => String(s.couleur).toLowerCase()));
  const codesVus = new Map();   // dans le fichier : code → nom
  const nomsVus = new Map();    // dans le fichier : nom → code
  return lignes.map((l) => {
    const r = { ...l, code: l.code.toUpperCase(), etat: 'erreur', raison: '', couleur: '', presence: false, prime: false, nomPrime: '', montant: null, couleurAuto: false };
    const refus = (t) => { r.raison = t; return r; };
    if (!r.code || !r.nom) return refus('le code et le nom sont obligatoires.');
    if (r.code.length > CODE_STATUT_MAX) return refus('code trop long (' + CODE_STATUT_MAX + ' signes au maximum).');
    if (r.nom.length > 40) return refus('nom trop long (40 signes au maximum).');
    const parCode = existants.find((s) => codesDuStatut(s).includes(r.code));   // le code « présent avec repas » compte aussi
    const parNom = existants.find((s) => norm(s.nom) === norm(r.nom));
    if (parCode && parNom && parCode.id === parNom.id) { r.etat = 'doublon'; r.raison = 'existe déjà'; return r; }
    if (parCode) return refus('le code ' + r.code + ' est déjà utilisé par « ' + parCode.nom + ' ».');
    if (parNom) return refus('ce nom est déjà utilisé par le statut ' + parNom.code + '.');
    const nn = norm(r.nom);
    if (codesVus.has(r.code) || nomsVus.has(nn)) {
      if (codesVus.get(r.code) === nn) { r.etat = 'doublon'; r.raison = 'déjà dans le fichier'; return r; }
      return refus('ce code ou ce nom apparaît déjà plus haut dans le fichier.');
    }
    const hex = lireCouleurStatut(r.couleurT);
    if (hex === null) return refus('couleur inconnue (choisissez-la dans la liste du modèle ou écrivez un code #RRGGBB).');
    if (hex && contrasteBlanc(hex) < 4.5) return refus('couleur trop claire : le texte blanc ne serait pas lisible.');
    const pres = lireOuiNon(r.presenceT);
    if (pres === null) return refus('« Compte comme une présence ? » : répondez Oui ou Non.');
    const prime = lireOuiNon(r.primeT);
    if (prime === null) return refus('« Compte comme prime ? » : répondez Oui ou Non.');
    let nomPrime = '';
    let montant = null;
    if (prime) {
      nomPrime = r.nomPrimeT.trim();
      if (!nomPrime) return refus('prime : indiquez son nom.');
      if (nomPrime.length > 40) return refus('prime : nom trop long (40 signes au maximum).');
      montant = lireMontant(r.montantT);
      if (montant === null || montant <= 0) return refus('prime : indiquez un montant par journée supérieur à 0 (ex. 5,50).');
      if (montant > 9999.99) return refus('prime : montant trop élevé.');
    }
    let couleur = hex;
    if (!couleur) {   // couleur laissée vide : première couleur de la palette pas encore utilisée par cet ESAT
      couleur = (COULEURS.find((c) => !utilisees.has(c.hex.toLowerCase())) || COULEURS[0]).hex;
      r.couleurAuto = true;
    }
    utilisees.add(couleur.toLowerCase());
    codesVus.set(r.code, nn); nomsVus.set(nn, r.code);
    return Object.assign(r, { etat: 'nouveau', couleur, presence: pres, prime, nomPrime, montant });
  });
}

async function lireFichierStatuts(ctx, fichier) {
  const st = ctx.get();
  if (!fichier || S.profil.role !== 'super_admin') return;
  const echec = (t) => { st.errImport = t; st.msgImport = ''; st.importStatuts = null; ctx.redraw(); };
  if (typeof XLSX === 'undefined') return echec('Le lecteur de fichiers n’a pas pu se charger : rechargez la page.');
  if (fichier.size > 2 * 1024 * 1024) return echec('Fichier trop volumineux (2 Mo maximum).');
  try {
    const buf = await fichier.arrayBuffer();
    let wb;
    if (/\.(csv|txt)$/i.test(fichier.name)) {
      // Les CSV d'Excel France sont souvent en Windows-1252 (accents) : on essaie UTF-8, sinon Windows-1252.
      let texte;
      try { texte = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { texte = new TextDecoder('windows-1252').decode(buf); }
      wb = XLSX.read(texte, { type: 'string' });
    } else {
      wb = XLSX.read(buf, { type: 'array' });
    }
    // On lit la feuille « Statuts » en priorité ; on ignore « Lisez-moi » et « Statuts par défaut » (ou « de base » dans les anciens modèles).
    const noms = wb.SheetNames.filter((n) => !/^(lisez|statuts (par defaut|de base))/.test(norm(n)))
      .sort((a, b) => (norm(b) === 'statuts') - (norm(a) === 'statuts'));
    let lu = null;
    for (const n of noms) {
      const t = statutsDepuisFeuille(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }));
      if (!t.error) { lu = t; break; }
    }
    if (!lu) return echec('Colonnes introuvables : la première ligne du fichier doit contenir « Code » et « Nom du statut ». Utilisez le modèle Excel.');
    if (!lu.lignes.length) return echec('Le fichier ne contient aucun statut à importer (une ligne par statut, sous les titres).');
    if (lu.lignes.length > IMPORT_STATUTS_MAX) return echec('Trop de lignes (' + IMPORT_STATUTS_MAX + ' statuts au maximum par import).');
    st.importStatuts = { fichier: fichier.name, esatId: ctx.id(), lignes: analyserStatuts(lu.lignes, st, ctx.id()) };
    st.errImport = ''; st.msgImport = '';
    ctx.redraw();
  } catch (e) {
    echec('Ce fichier n’a pas pu être lu. Utilisez le modèle Excel (.xlsx) ou un fichier CSV.');
  }
}

async function confirmerImportStatuts(ctx) {
  const st = ctx.get();
  const imp = st.importStatuts;
  if (!imp || st.importEnCours || S.profil.role !== 'super_admin' || imp.esatId !== ctx.id()) return;
  const aCreer = imp.lignes.filter((l) => l.etat === 'nouveau');
  if (!aCreer.length) return;
  st.importEnCours = true; st.errImport = ''; st.msgImport = '';
  ctx.redraw();
  const esat = (S.a.esats || []).find((e) => e.id === imp.esatId);
  const lignes = aCreer.map((l) => {
    const ligne = { esat_id: imp.esatId, ordre: 100, code: l.code, nom: l.nom, couleur: l.couleur, compte_presence: l.presence };
    if (l.prime) { ligne.prime = true; ligne.prime_nom = l.nomPrime; ligne.prime_montant = l.montant; }   // colonnes de atelio-v28.sql : envoyées seulement si une prime existe
    return ligne;
  });
  const { error } = await sb.from('statuts').insert(lignes);   // une seule requête : tout est créé, ou rien
  st.importEnCours = false;
  if (error) {
    const m = error.message || '';
    st.errImport = /prime.*(schema cache|does not exist)|(could not find|does not exist).*prime/i.test(m) ? 'La base de données n’est pas encore à jour pour les primes : lancez d’abord le fichier atelio-v28.sql dans Supabase (SQL Editor). Aucun statut n’a été créé.'
      : (aCreer.some((l) => l.code.length > 4) && /check constraint|violates/i.test(m) && /code/i.test(m)) ? 'La base de données n’accepte pas encore les codes de plus de 4 signes : lancez d’abord le fichier atelio-v29.sql dans Supabase (SQL Editor). Aucun statut n’a été créé.'
      : /compte_presence/.test(m) ? 'La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v25.sql dans Supabase (SQL Editor). Aucun statut n’a été créé.'
      : (error.code === '23505' || /duplicate key/i.test(m)) ? 'Un de ces statuts existe déjà (même code ou même nom). Actualisez la page et recommencez : aucun statut n’a été créé.'
      : 'Import impossible : ' + m + ' Aucun statut n’a été créé.';
    return ctx.redraw();
  }
  await ctx.reload();
  const neuf = ctx.get();
  const ignores = imp.lignes.length - aCreer.length;
  neuf.msgImport = aCreer.length + ' statut(s) importé(s) pour ' + (esat ? esat.nom : 'cet ESAT') + (ignores ? ' (' + ignores + ' ligne(s) ignorée(s) : déjà présentes ou en erreur)' : '') + '.';
  ctx.redraw();
}

function apercuImportStatuts(ctx) {
  const st = ctx.get();
  const imp = st.importStatuts;
  if (!imp) return null;
  const L = imp.lignes;
  const n = (e) => L.filter((l) => l.etat === e).length;
  const aCreer = n('nouveau');
  const detail = (l) => (l.etat === 'erreur' ? h('span', { class: 'muted' }, [l.couleurT, l.presenceT && 'présence : ' + l.presenceT, l.primeT && 'prime : ' + l.primeT].filter(Boolean).join(' · '))
    : h('span', { class: 'row', style: 'gap:8px;justify-content:flex-start' },
      l.presence ? h('span', { class: 'tag' }, 'compte comme présence') : null,
      l.prime ? h('span', { class: 'tag tag-prime' }, l.nomPrime + ' · ' + euros(l.montant) + ' / jour') : null,
      l.couleurAuto ? h('span', { class: 'muted' }, 'couleur choisie par Atelio') : null));
  return h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
    h('p', { style: 'font-weight:700;font-size:18px' }, 'Fichier « ' + imp.fichier + ' » : ' + L.length + ' ligne(s) lue(s)'),
    h('p', {}, aCreer + ' à créer · ' + n('doublon') + ' déjà présent(s) · ' + n('erreur') + ' en erreur'),
    n('erreur') ? h('p', { class: 'muted' }, 'Les lignes en erreur ne seront pas importées : corrigez-les dans le fichier puis importez-le de nouveau (les statuts déjà créés seront ignorés).') : null,
    h('div', { class: 'scroll', style: 'max-height:380px;overflow-y:auto' }, h('table', { class: 'tbl' },
      h('caption', { class: 'sr' }, 'Aperçu de l’import des statuts'),
      h('thead', {}, h('tr', {}, h('th', {}, 'Ligne'), h('th', {}, 'Statut'), h('th', {}, 'Détails'), h('th', {}, 'Résultat'))),
      h('tbody', {}, L.map((l) => h('tr', { class: l.etat === 'nouveau' ? '' : 'off' },
        h('td', {}, String(l.num)),
        h('td', {}, l.etat === 'erreur' ? (l.code + ' · ' + l.nom) : pastille({ code: l.code, nom: l.nom, couleur: l.couleur })),
        h('td', {}, detail(l)),
        h('td', {}, l.etat === 'nouveau' ? h('span', { class: 'tag' }, 'À créer')
          : l.etat === 'doublon' ? h('span', { class: 'tag' }, 'Ignoré : ' + l.raison)
          : h('span', { class: 'err' }, 'Erreur : ' + l.raison))))))),
    h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
      h('button', { type: 'button', class: 'primary', id: 'btnConfirmerStatuts', disabled: aCreer === 0 || st.importEnCours, onClick: () => confirmerImportStatuts(ctx) },
        st.importEnCours ? 'Import en cours…' : 'Importer ' + aCreer + ' statut(s)'),
      h('button', { type: 'button', class: 'secondary', id: 'btnAnnulerStatuts', disabled: st.importEnCours, onClick: () => { st.importStatuts = null; ctx.redraw(); } }, 'Annuler')));
}

// Bloc affiché en haut des statuts d'un ESAT, pour l'éditeur seulement
function blocImportStatuts(ctx) {
  const st = ctx.get();
  const choix = h('input', { id: 'fichierStatuts', type: 'file', accept: '.xlsx,.xls,.csv', style: 'display:none', 'aria-label': 'Choisir le fichier des statuts', onChange: (e) => { const f = e.target.files[0]; e.target.value = ''; lireFichierStatuts(ctx, f); } });
  return h('div', { class: 'stack', style: 'gap:10px' },
    h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
      h('button', { type: 'button', class: 'primary', id: 'btnImportStatuts', onClick: () => choix.click() }, 'Importer des statuts (Excel)'),
      h('button', { type: 'button', class: 'secondary', id: 'btnModeleStatuts', onClick: () => telechargerModeleStatuts(ctx) }, 'Télécharger le modèle Excel'),
      choix),
    h('p', { class: 'muted' }, 'Pour créer plusieurs statuts d’un coup : téléchargez le modèle, remplissez-le (un statut par ligne), puis importez-le ici. Vous verrez un aperçu avant la création, et les statuts déjà présents sont ignorés.'),
    st.errImport ? h('p', { class: 'err', role: 'alert' }, st.errImport) : null,
    st.msgImport ? h('p', { class: 'ok', role: 'status' }, st.msgImport) : null,
    apercuImportStatuts(ctx));
}

function blocStatuts(ctx) {
  const st = ctx.get();
  const esatId = ctx.id();
  const estEditeur = S.profil.role === 'super_admin';
  const defauts = st.statuts.filter((s) => s.esat_id === null);
  const perso = st.statuts.filter((s) => s.esat_id === esatId);
  const defautsOk = estEditeur && defautsModifiables(st.statuts);   // l'éditeur peut modifier les statuts par défaut (atelio-v30.sql lancé)
  const edition = st.edition ? defauts.concat(perso).find((s) => s.id === st.edition && (s.esat_id !== null || defautsOk)) : null;
  const editDefaut = !!edition && edition.esat_id === null;
  const editPresent = editDefaut && estDefaut(edition, 'P') && 'code_repas' in edition;   // Présent : option « deux codes »
  const nom = h('input', { id: 'stNom', class: 'in', type: 'text', maxlength: '40', value: st.stNom || '' });
  const code = h('input', { id: 'stCode', class: 'in', type: 'text', maxlength: String(CODE_STATUT_MAX), value: st.stCode || '' });
  const codeRepas = h('input', { id: 'stCodeRepas', class: 'in', type: 'text', maxlength: String(CODE_STATUT_MAX), value: st.stCodeRepas || '', placeholder: 'ex. PR' });
  nom.addEventListener('input', () => { st.stNom = nom.value; });
  code.addEventListener('input', () => { code.value = code.value.toUpperCase(); st.stCode = code.value; });
  codeRepas.addEventListener('input', () => { codeRepas.value = codeRepas.value.toUpperCase(); st.stCodeRepas = codeRepas.value; });
  const faible = contrasteBlanc(st.couleur) < 4.5;
  const dansPalette = COULEURS.some((c) => c.hex.toLowerCase() === st.couleur.toLowerCase());
  const choisir = (hex) => { st.couleur = hex; st.errStatut = ''; st.msgStatut = ''; ctx.redraw(); };
  const modifier = (s) => {
    st.edition = s.id; st.stNom = s.nom; st.stCode = s.code; st.stPres = s.compte_presence === true; st.couleur = s.couleur;
    st.stPrime = s.prime === true; st.stPrimeNom = s.prime_nom || ''; st.stPrimeMontant = s.prime_montant != null ? String(s.prime_montant).replace('.', ',') : '';
    st.stRepasOn = !!s.code_repas; st.stCodeRepas = s.code_repas || '';
    st.errStatut = ''; st.msgStatut = ''; ctx.redraw();
  };
  const annuler = () => { st.edition = null; st.stNom = ''; st.stCode = ''; st.stPres = false; st.stPrime = false; st.stPrimeNom = ''; st.stPrimeMontant = ''; st.stRepasOn = false; st.stCodeRepas = ''; st.errStatut = ''; st.msgStatut = ''; ctx.redraw(); };
  const avecPrime = aFonction('prime');
  const primeNom = h('input', { id: 'stPrimeNom', class: 'in', type: 'text', maxlength: '40', value: st.stPrimeNom || '', placeholder: 'ex. Prime de formation' });
  const primeMontant = h('input', { id: 'stPrimeMontant', class: 'in', type: 'text', inputmode: 'decimal', maxlength: '8', value: st.stPrimeMontant || '', placeholder: 'ex. 5,50' });
  primeNom.addEventListener('input', () => { st.stPrimeNom = primeNom.value; });
  primeMontant.addEventListener('input', () => { st.stPrimeMontant = primeMontant.value; });

  // Une seule liste : les statuts par défaut d'abord, puis ceux de l'ESAT
  const ligne = (s) => {
    const defaut = s.esat_id === null;
    return h('li', { class: 'row', 'data-statut': s.code },
      h('span', { class: 'row', style: 'gap:10px;justify-content:flex-start' }, pastille(s),
        defaut ? h('span', { class: 'tag', title: 'Statut commun à tous les ESAT' }, 'par défaut') : null,
        deuxCodesPresent(s) ? h('span', { class: 'tag', title: 'Code affiché dans le tableau de bord quand la personne est présente et mange à la cantine' }, 'avec repas : ' + s.code_repas) : null,
        !defaut && s.compte_presence === true ? h('span', { class: 'tag' }, 'compte comme présence') : null,
        !defaut && avecPrime && s.prime === true ? h('span', { class: 'tag tag-prime', title: 'Ce statut ouvre droit à une prime' }, (s.prime_nom || 'Prime') + ' · ' + euros(s.prime_montant) + ' / jour') : null),
      h('span', { class: 'row', style: 'gap:8px' },
        !defaut || defautsOk ? h('button', { type: 'button', class: 'linkbtn', 'aria-label': 'Modifier le statut ' + s.nom, onClick: () => modifier(s) }, 'Modifier') : null,
        !defaut ? h('button', { type: 'button', class: 'rm', 'aria-label': 'Supprimer le statut ' + s.nom, onClick: () => supprimerStatut(ctx, s) }, 'Supprimer') : null));
  };

  return h('div', { class: 'card stack' },
    h('h2', {}, 'Statuts de présence de cet ESAT'),
    ctx === CTX_A ? blocImportStatuts(ctx) : null,
    h('div', { class: 'stack', style: 'gap:8px' },
      h('h3', {}, 'Statuts de cet ESAT'),
      h('p', { class: 'muted' }, 'Le moniteur voit « Présent » et « Absent ». À côté de « Présent », il peut préciser un motif de présence : les statuts cochés « Compte comme une présence » (ex. Formation, Stage). À côté de « Absent », il choisit le motif parmi les autres statuts. Les statuts « par défaut » existent pour tous les ESAT ; les autres sont propres à cet ESAT.'),
      estEditeur
        ? h('p', { class: 'muted' }, defautsOk ? 'Vous pouvez modifier les statuts par défaut : le changement s’applique à tous les ESAT.' : 'Pour modifier les statuts par défaut (nom, code, couleur), lancez d’abord le fichier atelio-v30.sql dans Supabase (SQL Editor).')
        : h('p', { class: 'muted' }, 'Les statuts par défaut sont gérés par l’éditeur d’Atelio.'),
      h('ul', { class: 'list', style: 'gap:10px', id: 'listeStatuts' }, defauts.concat(perso).map(ligne)),
      perso.length === 0 ? h('p', { class: 'muted' }, 'Aucun statut propre à cet ESAT pour l’instant.') : null),
    h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
      h('h3', {}, edition ? (editDefaut ? 'Modifier le statut par défaut « ' : 'Modifier le statut « ') + edition.nom + ' »' : 'Ajouter un statut pour cet ESAT'),
      editDefaut ? h('p', { class: 'muted' }, 'Ce statut est commun à tous les ESAT : la modification s’applique partout.') : null,
      h('div', { class: 'fields' },
        h('div', { style: 'flex:2 1 220px' }, h('label', { class: 'lbl', for: 'stNom' }, 'Nom du statut (ex. Formation)'), nom),
        h('div', { style: 'flex:1 1 120px' }, h('label', { class: 'lbl', for: 'stCode' }, (editPresent && st.stRepasOn ? 'Code « présent sans repas »' : 'Code') + ' (' + CODE_STATUT_MAX + ' signes max.)'), code)),
      editPresent ? h('div', { class: 'stack', style: 'gap:12px' },
        h('label', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-start' },
          h('input', { type: 'checkbox', id: 'stRepasOn', class: 'coche', checked: !!st.stRepasOn, onChange: (e) => { st.stRepasOn = e.target.checked; ctx.redraw(); } }),
          h('span', {}, h('strong', {}, 'Utiliser deux codes : présent avec repas et présent sans repas'), h('br'), h('span', { class: 'muted' }, 'Dans le tableau de bord, une personne présente qui mange à la cantine affiche le code « avec repas » ; les autres présents gardent le code ci-dessus (présent sans repas). Cela ne concerne que les ESAT pour lesquels la cantine est activée.'))),
        st.stRepasOn ? h('div', { class: 'fields' },
          h('div', { style: 'flex:1 1 220px' }, h('label', { class: 'lbl', for: 'stCodeRepas' }, 'Code « présent avec repas » (' + CODE_STATUT_MAX + ' signes max.)'), codeRepas)) : null) : null,
      editDefaut ? null : h('label', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-start' },
        h('input', { type: 'checkbox', id: 'stPres', class: 'coche', checked: !!st.stPres, onChange: (e) => { st.stPres = e.target.checked; } }),
        h('span', {}, h('strong', {}, 'Compte comme une présence'), h('br'), h('span', { class: 'muted' }, 'Cochez si cette journée doit compter dans les taux de présence et dans le total « Présent » (ex. Formation, Stage). Le moniteur la choisit alors à côté de « Présent ». Sinon elle compte comme une absence et se choisit à côté de « Absent ».'))),
      avecPrime && !editDefaut ? h('div', { class: 'stack', style: 'gap:12px' },
        h('label', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-start' },
          h('input', { type: 'checkbox', id: 'stPrime', class: 'coche', checked: !!st.stPrime, onChange: (e) => { st.stPrime = e.target.checked; ctx.redraw(); } }),
          h('span', {}, h('strong', {}, 'Ce statut ouvre droit à une prime'), h('br'), h('span', { class: 'muted' }, 'Chaque journée saisie avec ce statut ajoute la prime ci-dessous. Le total par personne apparaît dans la colonne « Prime » du tableau de bord, et le reporting en fait un indicateur.'))),
        st.stPrime ? h('div', { class: 'fields' },
          h('div', { style: 'flex:2 1 220px' }, h('label', { class: 'lbl', for: 'stPrimeNom' }, 'Nom de la prime'), primeNom),
          h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'stPrimeMontant' }, 'Montant par journée (€)'), primeMontant)) : null,
        st.stPrime ? h('p', { class: 'muted' }, 'Si vous changez le montant plus tard, il s’applique à toutes les journées de ce statut, y compris celles des mois passés.') : null) : null,
      h('div', { class: 'stack', style: 'gap:10px' },
        h('span', { class: 'lbl', id: 'couleurLbl', style: 'margin:0' }, 'Couleur'),
        h('div', { class: 'chips', role: 'group', 'aria-labelledby': 'couleurLbl', style: 'gap:12px' },
          COULEURS.map((c) => h('button', {
            type: 'button', class: 'sw' + (st.couleur.toLowerCase() === c.hex.toLowerCase() ? ' on' : ''), style: '--c:' + c.hex,
            title: c.nom, 'aria-label': c.nom, 'aria-pressed': String(st.couleur.toLowerCase() === c.hex.toLowerCase()),
            onClick: () => choisir(c.hex)
          }))),
        h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
          h('label', { class: 'lbl', for: 'couleurLibre', style: 'margin:0' }, 'Ou une autre couleur :'),
          h('input', { id: 'couleurLibre', type: 'color', value: st.couleur, class: 'sw-libre', onChange: (e) => choisir(e.target.value) }),
          h('span', { class: 'muted' }, dansPalette ? '' : 'Couleur personnalisée ' + st.couleur.toUpperCase())),
        h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
          h('span', { class: 'muted' }, 'Aperçu :'),
          h('span', { class: 'chip', style: '--c:' + couleurSure(st.couleur) }, h('span', { class: 'code' }, 'EX'), 'Exemple')),
        faible ? h('p', { class: 'err', role: 'alert' }, 'Cette couleur est trop claire : le texte blanc ne serait pas lisible. Choisissez-en une plus foncée.') : null),
      st.errStatut ? h('p', { class: 'err', role: 'alert' }, st.errStatut) : null,
      st.msgStatut ? h('p', { class: 'ok', role: 'status' }, st.msgStatut) : null,
      h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
        h('button', { type: 'button', class: 'primary', onClick: () => enregistrerStatut(ctx, nom, code) }, edition ? 'Enregistrer les modifications' : 'Ajouter ce statut'),
        edition ? h('button', { type: 'button', class: 'secondary', onClick: annuler }, 'Annuler') : null)));
}

async function basculerFonction(esat, f, actif) {
  const a = S.a;
  a.msgFonc = ''; a.errFonc = '';
  const { error } = await sb.rpc('maj_fonction', { p_esat: esat.id, p_cle: f.cle, p_actif: actif });
  if (error) {
    a.errFonc = /maj_fonction|does not exist|schema cache/i.test(error.message) ? 'Option non activée : exécutez d’abord atelio-v26.sql dans Supabase.' : 'Modification impossible : ' + error.message;
    return vueAdmin();
  }
  esat.fonctions = { ...(esat.fonctions || {}), [f.cle]: actif };
  a.msgFonc = '« ' + f.nom + ' » ' + (actif ? 'activée' : 'désactivée') + ' pour ' + esat.nom + '.';
  vueAdmin();
}

function blocFonctions(esat) {
  const a = S.a;
  const etat = (f) => (esat.fonctions && typeof esat.fonctions[f.cle] === 'boolean') ? esat.fonctions[f.cle] : f.defaut;
  return h('div', { class: 'card stack' },
    h('h2', {}, 'Fonctions activées pour cet ESAT'),
    h('p', { class: 'muted' }, 'Décochez une fonction pour la masquer à cet ESAT, ou cochez une nouveauté pour la tester chez lui seul. Le changement est immédiat (l’ESAT le voit après avoir actualisé la page).'),
    h('ul', { class: 'list', style: 'gap:12px' }, FONCTIONS.map((f) => h('li', {},
      h('label', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-start;cursor:pointer' },
        h('input', { type: 'checkbox', class: 'coche', checked: etat(f), onChange: (e) => basculerFonction(esat, f, e.target.checked) }),
        h('span', {}, h('strong', {}, f.nom), h('br'), h('span', { class: 'muted' }, f.desc)))))),
    a.errFonc ? h('p', { class: 'err', role: 'alert' }, a.errFonc) : null,
    a.msgFonc ? h('p', { class: 'ok', role: 'status' }, a.msgFonc) : null);
}

function pastille(s) {
  return h('span', { class: 'chip', style: '--c:' + couleurSure(s.couleur) }, h('span', { class: 'code' }, s.code), s.nom);
}

function vueAdmin() {
  const a = S.a;
  const esat = a.esats.find((e) => e.id === a.sel);

  const nomEsat = h('input', { id: 'nomEsat', class: 'in', type: 'text' });
  const colGauche = h('section', { class: 'col-a', 'aria-labelledby': 't-clients' },
    h('div', { class: 'card stack' },
      h('h2', { id: 't-clients' }, 'Mes clients (ESAT)'),
      a.esats.length === 0 ? h('p', { class: 'muted' }, 'Aucun ESAT pour l’instant.') : null,
      h('ul', { class: 'list', style: 'gap:10px' }, a.esats.map((e) => {
        const nb = a.profils.filter((p) => p.esat_id === e.id).length;
        return h('li', {}, h('button', {
          type: 'button', class: 'esatbtn' + (e.id === a.sel ? ' on' : ''), 'aria-pressed': String(e.id === a.sel),
          onClick: () => { a.sel = e.id; a.errStatut = ''; a.msgStatut = ''; a.errImport = ''; a.msgImport = ''; a.importStatuts = null; a.stNom = ''; a.stCode = ''; a.stPres = false; a.stPrime = false; a.stPrimeNom = ''; a.stPrimeMontant = ''; a.stRepasOn = false; a.stCodeRepas = ''; a.edition = null; vueAdmin(); }
        }, h('span', {}, e.nom), h('small', {}, nb + (nb > 1 ? ' comptes' : ' compte'))));
      }))
    ),
    h('div', { class: 'card stack' },
      h('h2', {}, 'Ajouter un ESAT client'),
      champ('nomEsat', 'Nom de l’ESAT', nomEsat),
      a.errEsat ? h('p', { class: 'err', role: 'alert' }, a.errEsat) : null,
      a.msgEsat ? h('p', { class: 'ok', role: 'status' }, a.msgEsat) : null,
      h('button', { type: 'button', class: 'primary', onClick: () => ajouterEsat(nomEsat) }, 'Créer l’ESAT'),
      h('p', { class: 'muted' }, 'Ensuite, ouvrez « Gérer les ateliers et les travailleurs » pour créer ses ateliers et le compte de son administrateur.')
    )
  );

  let colDroite;
  if (!esat) {
    colDroite = h('section', { class: 'col-b' }, h('div', { class: 'card' }, h('p', {}, 'Créez ou sélectionnez un ESAT pour gérer ses statuts.')));
  } else {
    const comptes = a.profils.filter((p) => p.esat_id === esat.id);

    colDroite = h('section', { class: 'col-b', 'aria-labelledby': 't-detail' },
      h('div', { class: 'card stack' },
        h('p', { class: 'muted' }, 'ESAT sélectionné'),
        h('h2', { id: 't-detail', style: 'font-size:26px' }, esat.nom),
        h('p', { class: 'muted' }, 'Pour une première mise en route : créer les ateliers, importer la liste Excel des travailleurs et créer les accès, à la place de l’ESAT.'),
        h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => chargerGestion(false, esat.id) }, 'Gérer les ateliers et les travailleurs')),
        h('h3', {}, 'Comptes rattachés'),
        comptes.length === 0
          ? h('p', { class: 'muted' }, 'Aucun compte pour l’instant.')
          : h('ul', { class: 'list', style: 'gap:6px' }, comptes.map((c) => h('li', {}, c.email + ' · ' + ROLES[c.role])))
      ),
      blocFonctions(esat),
      blocStatuts(CTX_A)
    );
  }

  render(pageAvec([
    navPrincipale('editeur'),
    h('div', { class: 'stack', style: 'gap:8px' },
      h('h1', {}, 'Espace ', h('em', {}, 'éditeur')),
      h('p', { class: 'muted' }, 'Vous gérez les ESAT clients, leurs statuts et leurs comptes, et vous pouvez préparer leurs ateliers et leurs travailleurs. Vous ne voyez jamais les présences.')),
    h('section', { class: 'card stack', 'aria-labelledby': 't-supEd' },
      h('h2', { id: 't-supEd' }, 'Adresse de support des administrateurs'),
      h('p', { class: 'muted' }, 'Dans « Aide et support », les administrateurs d’ESAT écrivent à cette adresse (bouton « Écrire au support »). Les moniteurs, eux, écrivent à leur administrateur.'),
      h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end;gap:12px;flex-wrap:wrap' },
        h('div', { style: 'flex:1;min-width:260px' }, h('label', { class: 'lbl', for: 'supEd' }, 'Adresse e-mail'),
          h('input', { id: 'supEd', type: 'email', autocomplete: 'off', placeholder: 'ex. support@atelio.fr', value: S.supEd || '' })),
        h('button', { type: 'button', class: 'primary', onClick: enregistrerSupportEditeur }, 'Enregistrer')),
      S.supMsg ? h('p', { class: S.supMsg.ko ? 'err' : 'ok', role: S.supMsg.ko ? 'alert' : 'status' }, S.supMsg.t) : null),
    blocMessages(() => chargerAdmin()),
    h('div', { class: 'cols' }, colGauche, colDroite)
  ], true));
}

async function enregistrerSupportEditeur() {
  const v = (document.getElementById('supEd').value || '').trim();
  if (v && !MAIL_OK.test(v)) { S.supMsg = { ko: true, t: 'Adresse e-mail invalide.' }; return chargerAdmin(); }
  const { error } = await sb.rpc('maj_support_editeur', { p_email: v || null });
  if (error) {
    S.supMsg = { ko: true, t: /maj_support|does not exist|schema cache/i.test(error.message)
      ? 'Option non activée : exécutez d’abord atelio-v22.sql dans Supabase.' : 'Enregistrement impossible : ' + error.message };
  } else { S.supEd = v; S.supMsg = { ko: false, t: v ? 'Adresse enregistrée.' : 'Adresse retirée.' }; }
  chargerAdmin();
}

// ---------------------------------------------------------------------
// TABLEAU DE BORD (administrateur d'ESAT) : calendrier mensuel
// ---------------------------------------------------------------------
const JOURS_LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function nbJours(a, m) { return new Date(a, m + 1, 0).getDate(); }
function isoJour(a, m, j) { return a + '-' + String(m + 1).padStart(2, '0') + '-' + String(j).padStart(2, '0'); }
function libelleMois(a, m) {
  const t = new Date(a, m, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Supabase renvoie 1000 lignes au maximum par demande : on lit par paquets.
async function toutLire(creer) {
  const lignes = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await creer().range(i, i + 999);
    if (error) return { error };
    lignes.push(...data);
    if (data.length < 1000) break;
  }
  return { data: lignes };
}

async function chargerAdminEsat(choix) {
  const p = S.profil;
  await chargerPeriodesH();
  const ancien = S.d || {};
  const now = new Date();
  const annee = choix && choix.annee != null ? choix.annee : (ancien.annee != null ? ancien.annee : now.getFullYear());
  const mois = choix && choix.mois != null ? choix.mois : (ancien.mois != null ? ancien.mois : now.getMonth());
  const debut = isoJour(annee, mois, 1);
  const fin = isoJour(annee, mois, nbJours(annee, mois));

  const [e, at, st, tr, va, cl, fe] = await Promise.all([
    sb.from('esats').select('nom').eq('id', p.esat_id).maybeSingle(),
    sb.from('ateliers').select('id, nom').eq('esat_id', p.esat_id).order('nom'),
    sb.from('statuts').select('*').order('ordre').order('code'),
    sb.from('travailleurs').select('*').order('prenom'),
    sb.from('journees_validees').select('atelier_id, jour').gte('jour', debut).lte('jour', fin),
    sb.from('mois_clotures').select('mois').eq('mois', debut).maybeSingle(),
    sb.from('jours_fermes').select('jour, motif').gte('jour', debut).lte('jour', fin)
  ]);
  const pr = await toutLire(() => sb.from('presences').select(colsPresences('id, travailleur_id, jour, statut_id'))
    .gte('jour', debut).lte('jour', fin).order('id'));
  const ko = [e, at, st, tr, va, pr].find((r) => r.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);

  const pres = {}; const cant = {};
  pr.data.forEach((r) => { pres[r.travailleur_id + '|' + r.jour] = r.statut_id; if (r.cantine === true || r.cantine === false) cant[r.travailleur_id + '|' + r.jour] = r.cantine; });
  const valid = {};
  va.data.forEach((r) => { valid[r.atelier_id + '|' + r.jour] = true; });

  S.d = {
    annee, mois, atelierId: ancien.atelierId || 'tous',
    esat: e.data ? e.data.nom : '', ateliers: at.data, statuts: st.data, travailleurs: tr.data, pres, cant, valid,
    cloture: !!(cl && !cl.error && cl.data),
    fermes: mapFermes(fe && !fe.error ? fe.data : [], [annee])
  };
  vueAdminEsat();
}

function celluleCsv(v) {
  let t = String(v == null ? '' : v);
  if (/^[=+\-@]/.test(t)) t = '’' + t; // évite qu'Excel exécute une formule
  return '"' + t.replace(/"/g, '""') + '"';
}

function telecharger(nomFichier, lignes) {
  const csv = '﻿' + lignes.map((l) => l.map(celluleCsv).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = h('a', { href: url, download: nomFichier });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------
// EXPORT EXCEL (.xlsx) mis en forme : titre, dates, couleurs des statuts, totaux, légende
// ---------------------------------------------------------------------
function chargerExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    sc.onload = () => (window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error('ExcelJS indisponible')));
    sc.onerror = () => reject(new Error('Chargement impossible : vérifiez votre connexion internet.'));
    document.head.append(sc);
  });
}

function lettreColonne(n) { // 1 -> A, 27 -> AA
  let s = '';
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
const argb = (hex) => 'FF' + String(hex).replace('#', '').toUpperCase();
const critere = (t) => String(t).replace(/[~*?]/g, '~$&').replace(/"/g, '""'); // pour COUNTIF

function dimensionsImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.width || 3, h: img.height || 1 });
    img.onerror = () => resolve({ w: 3, h: 1 });
    img.src = url;
  });
}

async function construireClasseur(o) {
  const ExcelJS = await chargerExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Atelio';
  wb.created = new Date();

  const n = o.info.length;
  const PREM_JOUR = 4;                       // colonne D
  const DERN_JOUR = PREM_JOUR + n - 1;
  const PREM_TOT = DERN_JOUR + 1;
  const primes = o.primes && o.primes.length ? o.primes : null;   // statuts qui ouvrent droit à une prime
  const avecRepas = !!o.avecRepas;                              // colonne « Repas » (cantine), comme dans le tableau de bord
  const nbTot = o.colsTot.length + 1 + (avecRepas ? 1 : 0) + (primes ? 1 : 0);   // + « Non saisi » (+ « Repas ») (+ « Prime »)
  const DERN = PREM_TOT + nbTot - 1;
  const COL_MANQUE = PREM_TOT + o.colsTot.length;               // colonne « Non saisi »
  const COL_REPAS = avecRepas ? COL_MANQUE + 1 : 0;             // colonne « Repas »
  const COL_PRIME = primes ? COL_MANQUE + 1 + (avecRepas ? 1 : 0) : 0;   // colonne « Prime » (dernière)
  const FMT_EUROS = '#,##0.00 "€"';
  const L = lettreColonne;
  const fin = { style: 'thin', color: { argb: 'FFD9D9DE' } };
  const bordure = { top: fin, left: fin, bottom: fin, right: fin };
  const ENCRE = 'FF17191C', GRIS = 'FF5B5F6A';
  const MARQUE = couleurMarque() ? argb(couleurMarque()) : ENCRE;
  const mois = libelleMois(o.annee, o.mois);
  const jourSemaine = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

  const ws = wb.addWorksheet('Présences', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 5 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 }, printTitlesRow: '4:5' },
    headerFooter: { oddFooter: '&LAtelio&CPage &P sur &N&R' + mois }
  });

  // Titre
  ws.mergeCells(1, 1, 1, Math.min(DERN, 16));
  ws.getCell(1, 1).value = o.esat + ' · Présences · ' + mois;
  ws.getCell(1, 1).font = { size: 16, bold: true, color: { argb: ENCRE } };
  ws.getRow(1).height = 26;
  ws.mergeCells(2, 1, 2, Math.min(DERN, 16));
  ws.getCell(2, 1).value = o.vue + ' · édité le ' + new Date().toLocaleDateString('fr-FR');
  ws.getCell(2, 1).font = { size: 11, color: { argb: GRIS } };

  // Logo de l'ESAT (en haut, à droite du titre)
  const logoExcel = S.marque ? logoSur(S.marque.logo) : '';
  if (logoExcel) {
    try {
      const dim = await dimensionsImage(logoExcel);
      const idImg = wb.addImage({ base64: logoExcel, extension: logoExcel.startsWith('data:image/png') ? 'png' : 'jpeg' });
      const haut = 46;
      ws.addImage(idImg, { tl: { col: 7, row: 0.1 }, ext: { width: Math.round(haut * dim.w / dim.h), height: haut } });
    } catch (e) { /* l'export fonctionne aussi sans logo */ }
  }

  // En-têtes (2 lignes : jour de la semaine, puis date)
  const entete = (cell, texte, fond) => {
    cell.value = texte;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fond || MARQUE } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = bordure;
  };
  // En-tête sur deux lignes SANS fusion de cellules : Excel refuse de trier (A à Z) quand la zone contient des cellules fusionnées.
  // Le titre de la colonne est sur la ligne 5, celle des filtres ; la ligne 4 est colorée de la même façon, sans trait entre les deux.
  const enteteDouble = (col, texte, fond, gauche) => {
    entete(ws.getCell(4, col), '', fond);
    entete(ws.getCell(5, col), texte, fond);
    ws.getCell(4, col).border = { top: fin, left: fin, right: fin };
    ws.getCell(5, col).border = { left: fin, right: fin, bottom: fin };
    if (gauche) ws.getCell(5, col).alignment = { horizontal: 'left', vertical: 'middle' };
  };
  ['Atelier', 'Nom', 'Prénom'].forEach((t, i) => enteteDouble(i + 1, t, undefined, true));
  o.info.forEach((x, i) => {
    const c = PREM_JOUR + i;
    const fond = x.we ? GRIS : MARQUE;
    entete(ws.getCell(4, c), jourSemaine[new Date(o.annee, o.mois, x.j).getDay()], fond);
    entete(ws.getCell(5, c), new Date(Date.UTC(o.annee, o.mois, x.j)), fond);
    ws.getCell(5, c).numFmt = 'dd/mm';
  });
  const libellesTot = o.colsTot.map((c) => c.nomLong || c.label).concat(['Non saisi']);   // Excel : noms complets (pas de survol dans un tableur)
  libellesTot.forEach((t, i) => enteteDouble(PREM_TOT + i, t, i === 0 ? 'FF2F7B3A' : MARQUE));
  if (avecRepas) enteteDouble(COL_REPAS, 'Repas', MARQUE);
  if (primes) enteteDouble(COL_PRIME, 'Prime', MARQUE);

  // Largeurs
  ws.getColumn(1).width = 18; ws.getColumn(2).width = 18; ws.getColumn(3).width = 16;
  for (let c = PREM_JOUR; c <= DERN_JOUR; c++) ws.getColumn(c).width = 11;
  const titresTot = libellesTot.concat(avecRepas ? ['Repas'] : [], primes ? ['Prime'] : []);
  titresTot.forEach((t, i) => { ws.getColumn(PREM_TOT + i).width = Math.min(20, Math.max(14, Math.ceil(t.length / 2) + 7)); });
  ws.getRow(4).height = 16;
  ws.getRow(5).height = 36;   // deux lignes de titre lisibles (ex. « Journée non travaillée »)

  // Colonnes de totaux : formules qui comptent les statuts de la ligne (restent justes si on corrige à la main)
  const parId = Object.fromEntries(o.statuts.map((s) => [s.id, s]));
  const idxAbs0 = 1;                         // 0 = Présent, 1 = Total absences, 2.. = motifs
  const formuleTot = (i, r, valeur) => {
    const col = o.colsTot[i];
    const plage = L(PREM_JOUR) + r + ':' + L(DERN_JOUR) + r;
    if (i === 0) {
      const noms = col.ids.map((id) => parId[id]).filter(Boolean);
      if (!noms.length) return valeur;
      return { formula: noms.map((s) => 'COUNTIF(' + plage + ',"' + critere(s.nom) + '")').join('+'), result: valeur };
    }
    if (i >= 2) {
      const s = parId[col.ids[0]];
      if (!s) return valeur;
      return { formula: 'COUNTIF(' + plage + ',"' + critere(s.nom) + '")', result: valeur };
    }
    if (o.colsTot.length > 2) return { formula: 'SUM(' + L(PREM_TOT + 2) + r + ':' + L(PREM_TOT + o.colsTot.length - 1) + r + ')', result: valeur };
    return valeur;
  };

  const styleTot = (cell) => { cell.alignment = { horizontal: 'center', vertical: 'middle' }; cell.border = bordure; cell.font = { bold: true, size: 11 }; };

  let r = 6;
  o.lignes.forEach((l) => {
    ws.getCell(r, 1).value = l.atelier;
    ws.getCell(r, 2).value = l.nom;
    ws.getCell(r, 3).value = l.prenom;
    [1, 2, 3].forEach((c) => { ws.getCell(r, c).border = bordure; ws.getCell(r, c).alignment = { vertical: 'middle' }; });
    ws.getCell(r, 2).font = { bold: true };
    l.cells.forEach(({ x, s, off }, i) => {
      const cell = ws.getCell(r, PREM_JOUR + i);
      cell.border = bordure;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (s) {
        cell.value = s.nom;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(couleurSure(s.couleur)) } };
        cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 9 };
      } else if (x.we || off) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDF0' } };
      } else if (x.j <= o.jusqua) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBE1D1' } }; // jour ouvré passé sans saisie
      }
    });
    o.colsTot.forEach((col, i) => {
      const cell = ws.getCell(r, PREM_TOT + i);
      cell.value = formuleTot(i, r, o.somme(col, l.cpt));
      styleTot(cell);
    });
    ws.getCell(r, COL_MANQUE).value = l.manque;
    styleTot(ws.getCell(r, COL_MANQUE));
    if (avecRepas) { ws.getCell(r, COL_REPAS).value = l.repas || 0; styleTot(ws.getCell(r, COL_REPAS)); }
    if (primes) {
      const plage = L(PREM_JOUR) + r + ':' + L(DERN_JOUR) + r;
      const cp = ws.getCell(r, COL_PRIME);
      // formule : nombre de journées de chaque statut à prime x son montant (se recalcule si on corrige une case)
      cp.value = { formula: primes.map((s) => 'COUNTIF(' + plage + ',"' + critere(s.nom) + '")*' + Number(s.prime_montant)).join('+'), result: l.prime || 0 };
      styleTot(cp);
      cp.numFmt = FMT_EUROS;
    }
    ws.getRow(r).height = 24;
    r++;
  });
  const dernLigne = r - 1;

  // Ligne de total : séparée des personnes par une ligne vide, pour qu'un tri A à Z ne la déplace jamais
  if (o.lignes.length) {
    ws.getRow(r).height = 8;
    r++;
    ws.mergeCells(r, 1, r, 3);
    ws.getCell(r, 1).value = o.libelleTotal;
    const totCpt = {}; let totManque = 0;
    o.lignes.forEach((l) => { Object.keys(l.cpt).forEach((k) => { totCpt[k] = (totCpt[k] || 0) + l.cpt[k]; }); totManque += l.manque; });
    o.info.forEach((x, i) => {
      const saisis = o.lignes.filter((l) => l.cells[i].s).length;
      const presents = o.lignes.filter((l) => l.cells[i].s && o.idPresent.has(l.cells[i].s.id)).length;
      const cell = ws.getCell(r, PREM_JOUR + i);
      cell.value = saisis === 0 ? '' : presents + ' sur ' + o.lignes.length;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.font = { size: 9, bold: true };
    });
    o.colsTot.forEach((col, i) => {
      const c = ws.getCell(r, PREM_TOT + i);
      c.value = { formula: 'SUM(' + L(PREM_TOT + i) + '6:' + L(PREM_TOT + i) + dernLigne + ')', result: o.somme(col, totCpt) };
    });
    ws.getCell(r, COL_MANQUE).value = { formula: 'SUM(' + L(COL_MANQUE) + '6:' + L(COL_MANQUE) + dernLigne + ')', result: totManque };
    if (avecRepas) ws.getCell(r, COL_REPAS).value = { formula: 'SUM(' + L(COL_REPAS) + '6:' + L(COL_REPAS) + dernLigne + ')', result: o.lignes.reduce((t, l) => t + (l.repas || 0), 0) };
    if (primes) {
      ws.getCell(r, COL_PRIME).value = { formula: 'SUM(' + L(COL_PRIME) + '6:' + L(COL_PRIME) + dernLigne + ')', result: arrondi2(o.lignes.reduce((t, l) => t + (l.prime || 0), 0)) };
      ws.getCell(r, COL_PRIME).numFmt = FMT_EUROS;
    }
    for (let c = 1; c <= DERN; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9E9EC' } };
      cell.border = bordure;
      if (c <= 3 || c >= PREM_TOT) cell.font = { bold: true, size: 11 };
      if (c >= PREM_TOT) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
    ws.getRow(r).height = 26;
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: dernLigne, column: DERN } };   // filtre et tri : seulement les personnes
  }

  // Feuille « Synthèse par atelier » (vue de tous les ateliers)
  if (o.synthese && o.synthese.length) {
    const sy = wb.addWorksheet('Synthèse par atelier', { views: [{ state: 'frozen', ySplit: 3 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const nbColsSy = 2 + libellesTot.length + (avecRepas ? 1 : 0) + (primes ? 1 : 0);   // + « Repas » + « Prime » à la fin
    const COL_REPAS_SY = 3 + libellesTot.length;
    const COL_PRIME_SY = 3 + libellesTot.length + (avecRepas ? 1 : 0);
    sy.mergeCells(1, 1, 1, nbColsSy);
    sy.getCell(1, 1).value = o.esat + ' · Synthèse par atelier · ' + mois;
    sy.getCell(1, 1).font = { size: 16, bold: true };
    sy.getRow(1).height = 26;
    const ent = ['Atelier', 'Effectif'].concat(libellesTot, avecRepas ? ['Repas'] : [], primes ? ['Prime'] : []);
    ent.forEach((t, i) => { entete(sy.getCell(3, i + 1), t, i >= 2 && i === 2 ? 'FF2F7B3A' : MARQUE); });
    sy.getColumn(1).width = 26; sy.getColumn(2).width = 12;
    for (let i = 0; i < nbColsSy - 2; i++) sy.getColumn(3 + i).width = 15;
    const totSy = { eff: 0, cpt: {}, manque: 0, prime: 0 };
    o.synthese.forEach((a, k) => {
      const rr = 4 + k;
      sy.getCell(rr, 1).value = a.atelier; sy.getCell(rr, 1).font = { bold: true };
      sy.getCell(rr, 2).value = a.effectif;
      o.colsTot.forEach((col, i) => { sy.getCell(rr, 3 + i).value = o.somme(col, a.cpt); });
      sy.getCell(rr, 3 + o.colsTot.length).value = a.manque;
      if (avecRepas) sy.getCell(rr, COL_REPAS_SY).value = a.repas || 0;
      if (primes) { sy.getCell(rr, COL_PRIME_SY).value = a.prime || 0; sy.getCell(rr, COL_PRIME_SY).numFmt = FMT_EUROS; }
      for (let c = 1; c <= nbColsSy; c++) { sy.getCell(rr, c).border = bordure; if (c > 1) sy.getCell(rr, c).alignment = { horizontal: 'center' }; }
      totSy.eff += a.effectif; totSy.manque += a.manque; totSy.prime += a.prime || 0;
      Object.keys(a.cpt).forEach((q) => { totSy.cpt[q] = (totSy.cpt[q] || 0) + a.cpt[q]; });
    });
    const finSy = 3 + o.synthese.length;      // dernière ligne d'atelier
    const rt = finSy + 2;                      // total : une ligne vide plus bas, hors de la zone triable
    sy.getRow(finSy + 1).height = 8;
    sy.autoFilter = { from: { row: 3, column: 1 }, to: { row: finSy, column: nbColsSy } };
    sy.getCell(rt, 1).value = 'Total ESAT';
    sy.getCell(rt, 2).value = { formula: 'SUM(B4:B' + finSy + ')', result: totSy.eff };
    for (let i = 0; i < libellesTot.length; i++) {
      const res = i < o.colsTot.length ? o.somme(o.colsTot[i], totSy.cpt) : totSy.manque;
      sy.getCell(rt, 3 + i).value = { formula: 'SUM(' + L(3 + i) + '4:' + L(3 + i) + finSy + ')', result: res };
    }
    if (avecRepas) sy.getCell(rt, COL_REPAS_SY).value = { formula: 'SUM(' + L(COL_REPAS_SY) + '4:' + L(COL_REPAS_SY) + finSy + ')', result: o.synthese.reduce((t, a) => t + (a.repas || 0), 0) };
    if (primes) {
      sy.getCell(rt, COL_PRIME_SY).value = { formula: 'SUM(' + L(COL_PRIME_SY) + '4:' + L(COL_PRIME_SY) + finSy + ')', result: arrondi2(totSy.prime) };
      sy.getCell(rt, COL_PRIME_SY).numFmt = FMT_EUROS;
    }
    for (let c = 1; c <= nbColsSy; c++) {
      const cell = sy.getCell(rt, c);
      cell.font = { bold: true }; cell.border = bordure; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9E9EC' } };
      if (c > 1) cell.alignment = { horizontal: 'center' };
    }
  }

  // Feuille « Légende »
  const lg = wb.addWorksheet('Légende');
  lg.getColumn(1).width = 10; lg.getColumn(2).width = 28; lg.getColumn(3).width = 70;
  lg.getCell(1, 1).value = 'Légende'; lg.getCell(1, 1).font = { size: 16, bold: true };
  ['Code', 'Statut'].forEach((t, i) => entete(lg.getCell(3, i + 1), t));
  o.statuts.forEach((s, k) => {
    const rr = 4 + k;
    lg.getCell(rr, 1).value = s.code;
    lg.getCell(rr, 2).value = s.nom;
    lg.getCell(rr, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(couleurSure(s.couleur)) } };
    lg.getCell(rr, 1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    lg.getCell(rr, 1).alignment = { horizontal: 'center' };
    lg.getCell(rr, 1).border = bordure; lg.getCell(rr, 2).border = bordure;
  });
  const notes = [
    'Case colorée : statut saisi par le moniteur ce jour-là.',
    'Case rosée : jour ouvré passé sans statut saisi (compté dans « Non saisi »).',
    'Case grise : week-end.',
    '« Non saisi » compte les jours du lundi au vendredi sans statut, jours fériés compris.',
    '« Total absences » additionne tous les motifs d’absence, détaillés dans les colonnes qui suivent.',
    '« Non précisé » : absence sans motif détaillé.',
    'Les totaux par ligne se recalculent si vous corrigez une case à la main (la colonne « Non saisi » est fixe).'
  ];
  if (avecRepas) notes.push('« Repas » : repas pris à la cantine dans le mois (valeur fixe, relevée dans Atelio).');
  if (primes) notes.push('« Prime » : chaque journée avec un statut qui ouvre droit à une prime ajoute son montant (' + primes.map((s) => (s.prime_nom || 'Prime') + ' pour « ' + s.nom + ' » : ' + euros(s.prime_montant) + ' par journée').join(' ; ') + ').');
  notes.forEach((t, k) => { lg.getCell(5 + o.statuts.length + k, 1).value = t; lg.getCell(5 + o.statuts.length + k, 1).font = { color: { argb: GRIS } }; });
  return wb;
}

async function exporterExcel(o) {
  try {
    const wb = await construireClasseur(o);
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = h('a', { href: url, download: o.nomFichier });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) {
    window.alert('Export impossible : ' + (e && e.message ? e.message : e));
  }
}

// Ce que montre une case du tableau de bord : le code du statut et son nom complet (affiché au survol).
// Si Présent a deux codes (atelio-v30.sql) et que la cantine est activée : un code pour « présent avec repas », l'autre pour « présent sans repas ».
function affichageStatut(s, mange, cantine) {
  if (cantine && deuxCodesPresent(s)) {
    if (mange === true) return { code: s.code_repas, nom: s.nom + ' avec repas' };
    if (mange === false) return { code: s.code, nom: s.nom + ' sans repas' };
    return { code: s.code, nom: s.nom + ' (repas non précisé)' };
  }
  return { code: s.code, nom: s.nom };
}

function vueAdminEsat() {
  const d = S.d;
  const n = nbJours(d.annee, d.mois);
  const now = new Date();
  const idsP = idsPresence(d.statuts);
  const parId = Object.fromEntries(d.statuts.map((s) => [s.id, s]));
  if (d.atelierId !== 'tous' && !d.ateliers.some((a) => a.id === d.atelierId)) d.atelierId = 'tous';

  const info = Array.from({ length: n }, (_, i) => {
    const j = i + 1;
    const g = new Date(d.annee, d.mois, j).getDay();
    const iso = isoJour(d.annee, d.mois, j);
    const ferie = (d.fermes && d.fermes[iso]) || '';
    return { j, iso, lettre: JOURS_LETTRES[g], we: g === 0 || g === 6 || !!ferie, ferie };
  });

  // Jusqu'à quel jour compte-t-on les "non saisis" ? (hors aujourd'hui, qui est en cours)
  let jusqua = 0;
  if (d.annee === now.getFullYear() && d.mois === now.getMonth()) jusqua = now.getDate() - 1;
  else if (d.annee < now.getFullYear() || (d.annee === now.getFullYear() && d.mois < now.getMonth())) jusqua = n;

  const gens = d.travailleurs.filter((w) => w.actif || info.some((x) => d.pres[w.id + '|' + x.iso]))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
  const primesStatut = primesParStatut(d.statuts);   // { id du statut : montant par journée }
  const avecPrime = Object.keys(primesStatut).length > 0;
  const details = gens.map((w) => {
    const cpt = {};
    let manque = 0; let repas = 0; let prime = 0; let nbPrime = 0;
    const cells = info.map((x) => {
      const sid = d.pres[w.id + '|' + x.iso];
      const s = sid ? parId[sid] : null;
      if (s && idsP.has(s.id) && d.cant && d.cant[w.id + '|' + x.iso]) repas++;
      if (s && primesStatut[s.id]) { prime += primesStatut[s.id]; nbPrime++; }
      const cr = creneau(w, x.iso);
      const off = !s && !x.we && !cr;   // ne travaille pas ce jour-là (horaires)
      if (s) cpt[s.id] = (cpt[s.id] || 0) + 1;
      else if (!x.we && !off && x.j <= jusqua) manque++;
      return { x, s, off, cr, mange: d.cant ? d.cant[w.id + '|' + x.iso] : undefined };
    });
    return { w, cells, cpt, manque, repas, prime: arrondi2(prime), nbPrime };
  });
  const avecRepas = aFonction('cantine');

  // Colonnes de totaux : Présent, total des absences, puis un motif par colonne.
  // Les motifs sont les statuts de l'ESAT (par défaut + ceux ajoutés pour lui par l'éditeur).
  const sA = d.statuts.find((s) => estDefaut(s, 'A'));
  const absences = d.statuts.filter((s) => !idsP.has(s.id));
  const colsTot = [{ label: 'Présent', ids: Array.from(idsP) }, { label: 'Total absences', ids: absences.map((s) => s.id) }]
    .concat(absences.map((s) => ({
      label: s.code,                                          // tableau de bord : le code, le nom complet s'affiche au survol
      titre: s === sA ? s.nom + ' (non précisé)' : s.nom,
      nomLong: s === sA ? 'Non précisé' : s.nom,              // export Excel et fiches : le nom complet
      ids: [s.id]
    })));
  const somme = (c, cpt) => c.ids.reduce((tot, id) => tot + (cpt[id] || 0), 0);
  d.calc = { info, details, colsTot, somme };
  const entetesTotaux = colsTot.map((c) => h('th', { class: 'tot', title: c.titre || null }, c.label))
    .concat([h('th', { class: 'tot', title: 'Jours du lundi au vendredi sans statut saisi' }, 'Non saisi'), avecRepas ? h('th', { class: 'tot', title: 'Repas pris à la cantine dans le mois' }, 'Repas') : null,
      avecPrime ? h('th', { class: 'tot', title: 'Total des primes du mois : chaque journée avec un statut qui ouvre droit à une prime' }, 'Prime') : null]);
  const entetesJours = info.map((x) => h('th', { class: x.we ? 'we' : '', title: x.ferie || null }, h('div', {}, x.lettre), h('div', {}, String(x.j))));

  // Une case = le code du statut (le nom complet s'affiche au survol, et se lit avec un lecteur d'écran).
  // Statut Présent à deux codes (cantine activée) : « présent avec repas » et « présent sans repas ».
  const cellulesJours = (l) => l.cells.map(({ x, s, off, cr, mange }) => {
    if (s) {
      const a = affichageStatut(s, mange, avecRepas);
      const demi = cr === 'M' ? ' · matin' : cr === 'A' ? ' · après-midi' : '';
      return h('td', { class: 'c' + (x.we ? ' we' : ''), title: a.nom + demi },
        h('span', { class: 'sr' }, a.nom + demi + ' '),
        h('span', { class: 'pill', 'aria-hidden': 'true', style: '--c:' + couleurSure(s.couleur) }, a.code + demi));
    }
    return off
      ? h('td', { class: 'c vide we', title: 'Ne travaille pas ce jour (horaires)' }, '')
      : h('td', { class: 'c vide' + (x.we ? ' we' : ''), title: cr === 'M' || cr === 'A' ? LIBELLE_CRENEAU[cr] : null }, x.we ? '' : (cr === 'M' ? 'M' : cr === 'A' ? 'A' : '\u00b7'));
  });
  const totauxLigne = (l) => [
    colsTot.map((c) => h('td', { class: 'tot' }, String(somme(c, l.cpt)))),
    h('td', { class: 'tot' }, String(l.manque)),
    avecRepas ? h('td', { class: 'tot' }, String(l.repas || 0)) : null,
    avecPrime ? h('td', { class: 'tot', title: (l.nbPrime || 0) + ' journée' + (l.nbPrime > 1 ? 's' : '') + ' avec prime' }, l.prime ? euros(l.prime) : '—') : null
  ];
  const nomFichier = (suffixe) => 'atelio-presences-' + d.annee + '-' + String(d.mois + 1).padStart(2, '0') + '-' + suffixe + '.xlsx';

  let tableau;
  let exportation = null;
  const vueAtelier = d.atelierId !== 'tous';

  if (d.ateliers.length === 0) {
    tableau = h('div', { class: 'card' }, h('p', {}, 'Aucun atelier pour l’instant. Créez-les dans l’onglet « Gérer l’ESAT ».'));
  } else if (vueAtelier) {
    // ----- Détail : un atelier, un travailleur par ligne
    const atelier = d.ateliers.find((a) => a.id === d.atelierId);
    const lignes = details.filter((l) => l.w.atelier_id === d.atelierId);
    const corps = lignes.map((l) => h('tr', {},
      h('td', { class: 's s1' }, l.w.nom),
      h('td', { class: 's s2 sl' }, l.w.prenom),
      cellulesJours(l),
      totauxLigne(l)
    ));
    tableau = h('div', { class: 'scroll' }, h('table', { class: 'cal' },
      h('caption', { class: 'sr' }, 'Présences de l’atelier ' + atelier.nom + ', ' + libelleMois(d.annee, d.mois)),
      h('thead', {}, h('tr', {}, h('th', { class: 's s1' }, 'Nom'), h('th', { class: 's s2 sl' }, 'Prénom'), entetesJours, entetesTotaux)),
      h('tbody', {}, corps.length ? corps : h('tr', {}, h('td', { class: 's s1', colspan: '2' }, 'Aucun travailleur dans cet atelier.')))));
    exportation = () => exporterExcel({
      d, esat: d.esat, annee: d.annee, mois: d.mois, info, colsTot, somme, statuts: d.statuts, jusqua, idPresent: idsP,
      vue: 'Atelier : ' + atelier.nom, libelleTotal: 'Total atelier',
      nomFichier: nomFichier(atelier.nom.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase()),
      lignes: lignes.map((l) => ({ atelier: atelier.nom, nom: l.w.nom, prenom: l.w.prenom, cells: l.cells, cpt: l.cpt, manque: l.manque, repas: l.repas, prime: l.prime })),
      avecRepas,
      primes: avecPrime ? statutsPrime(d.statuts) : null,
      synthese: null
    });
  } else {
    // ----- Condensé : chaque atelier résumé, puis ses travailleurs en dessous
    const parAtelier = d.ateliers.map((a) => {
      const membres = details.filter((l) => l.w.atelier_id === a.id);
      const jours = info.map((x) => {
        const saisis = membres.filter((l) => d.pres[l.w.id + '|' + x.iso]).length;
        const presents = membres.filter((l) => idsP.has(d.pres[l.w.id + '|' + x.iso])).length;
        const attendus = membres.filter((l) => x.we || d.pres[l.w.id + '|' + x.iso] || creneau(l.w, x.iso)).length;
        return { x, saisis, presents, total: attendus, valide: !!d.valid[a.id + '|' + x.iso] };
      });
      const cpt = {};
      let manque = 0; let repas = 0; let prime = 0; let nbPrime = 0;
      membres.forEach((l) => {
        Object.keys(l.cpt).forEach((k) => { cpt[k] = (cpt[k] || 0) + l.cpt[k]; });
        manque += l.manque; repas += l.repas || 0; prime += l.prime || 0; nbPrime += l.nbPrime || 0;
      });
      return { a, membres, jours, cpt, manque, repas, prime: arrondi2(prime), nbPrime, total: membres.length };
    });
    const totalJours = info.map((x, i) => {
      const saisis = parAtelier.reduce((t, l) => t + l.jours[i].saisis, 0);
      const presents = parAtelier.reduce((t, l) => t + l.jours[i].presents, 0);
      const total = parAtelier.reduce((t, l) => t + l.jours[i].total, 0);
      const valide = parAtelier.filter((l) => l.total > 0).every((l) => l.jours[i].valide) && total > 0;
      return { x, saisis, presents, total, valide };
    });
    const totalCpt = {};
    let totalManque = 0; let totalRepas = 0; let totalPrime = 0; let totalNbPrime = 0;
    let totalEffectif = 0;
    parAtelier.forEach((l) => {
      Object.keys(l.cpt).forEach((k) => { totalCpt[k] = (totalCpt[k] || 0) + l.cpt[k]; });
      totalManque += l.manque; totalRepas += l.repas || 0; totalPrime += l.prime || 0; totalNbPrime += l.nbPrime || 0;
      totalEffectif += l.total;
    });

    const cellule = (j) => {
      const etat = j.valide ? 'val' : (j.saisis > 0 ? 'part' : 'vide');
      const texte = j.total === 0 || (j.x.we && j.saisis === 0) ? '' : (j.saisis === 0 ? '·' : j.presents + '/' + j.total);
      return h('td', {
        class: 'c ' + etat + (j.x.we ? ' we' : ''),
        title: j.presents + ' présents sur ' + j.total + ', ' + j.saisis + ' renseignés' + (j.valide ? ', journée validée' : '')
      }, texte);
    };

    const lignesTable = [];
    parAtelier.forEach((l) => {
      lignesTable.push(h('tr', { class: 'resume' },
        h('td', { class: 's s1' }, h('button', {
          type: 'button', class: 'linkbtn', style: 'min-height:36px',
          'aria-label': 'Voir le détail de l’atelier ' + l.a.nom,
          onClick: () => { d.atelierId = l.a.id; vueAdminEsat(); }
        }, l.a.nom)),
        h('td', { class: 's s2' }, 'Effectif : ' + l.total),
        h('td', { class: 's s3 sl' }, ''),
        l.jours.map(cellule),
        totauxLigne(l)));
      l.membres.forEach((m) => lignesTable.push(h('tr', {},
        h('td', { class: 's s1 atl' }, l.a.nom),
        h('td', { class: 's s2' }, m.w.nom),
        h('td', { class: 's s3 sl' }, m.w.prenom),
        cellulesJours(m),
        totauxLigne(m))));
    });
    lignesTable.push(h('tr', { class: 'resume' },
      h('td', { class: 's s1' }, 'Total ESAT'),
      h('td', { class: 's s2' }, 'Effectif : ' + totalEffectif),
      h('td', { class: 's s3 sl' }, ''),
      totalJours.map(cellule),
      totauxLigne({ cpt: totalCpt, manque: totalManque, repas: totalRepas, prime: arrondi2(totalPrime), nbPrime: totalNbPrime })));

    tableau = h('div', { class: 'scroll' }, h('table', { class: 'cal' },
      h('caption', { class: 'sr' }, 'Présences de tous les ateliers et de leurs travailleurs, ' + libelleMois(d.annee, d.mois)),
      h('thead', {}, h('tr', {},
        h('th', { class: 's s1' }, 'Atelier'), h('th', { class: 's s2' }, 'Nom'), h('th', { class: 's s3 sl' }, 'Prénom'), entetesJours, entetesTotaux)),
      h('tbody', {}, lignesTable)));

    exportation = () => exporterExcel({
      d, esat: d.esat, annee: d.annee, mois: d.mois, info, colsTot, somme, statuts: d.statuts, jusqua, idPresent: idsP,
      vue: 'Tous les ateliers', libelleTotal: 'Total ESAT',
      nomFichier: nomFichier('tous-les-ateliers'),
      lignes: parAtelier.flatMap((l) => l.membres.map((m) => ({ atelier: l.a.nom, nom: m.w.nom, prenom: m.w.prenom, cells: m.cells, cpt: m.cpt, manque: m.manque, repas: m.repas, prime: m.prime }))),
      avecRepas,
      primes: avecPrime ? statutsPrime(d.statuts) : null,
      synthese: parAtelier.map((l) => ({ atelier: l.a.nom, effectif: l.total, cpt: l.cpt, manque: l.manque, repas: l.repas, prime: l.prime }))
    });
  }

  const choixAtelier = h('select', {
    id: 'choixAtelier', class: 'in', style: 'max-width:340px',
    onChange: (e) => { d.atelierId = e.target.value; vueAdminEsat(); }
  }, h('option', { value: 'tous' }, 'Tous les ateliers (vue condensée)'),
    d.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  choixAtelier.value = d.atelierId;

  const decaler = (delta) => {
    const dt = new Date(d.annee, d.mois + delta, 1);
    chargerAdminEsat({ annee: dt.getFullYear(), mois: dt.getMonth() });
  };

  const legende = h('div', { class: 'card stack' },
    h('h3', {}, 'Légende'),
    h('div', { class: 'chips' }, d.statuts.flatMap((s) => (avecRepas && deuxCodesPresent(s))
      ? [pastille({ ...s, nom: s.nom + ' sans repas' }), pastille({ ...s, code: s.code_repas, nom: s.nom + ' avec repas' })]
      : [pastille(s)])),
    h('p', { class: 'muted' }, 'Dans le tableau, chaque case affiche le code du statut : passez le curseur dessus pour voir le nom complet.'),
    h('p', { class: 'muted' }, vueAtelier
      ? 'Un point = aucun statut saisi ce jour-là. « Non saisi » compte les jours du lundi au vendredi sans statut, jours fériés compris. « Total absences » additionne tous les motifs d’absence, détaillés dans les colonnes qui suivent. Les jours fermés (fériés, fermetures) sont grisés comme les week-ends et ne comptent pas dans « Non saisi ».'
      : 'Les lignes grisées résument chaque atelier (présents sur effectif ; bordure verte = journée validée par le moniteur ; fond gris = saisie en cours ; point = rien saisi). En dessous, chaque travailleur avec son statut du jour. « Non saisi » compte les jours du lundi au vendredi sans statut, jours fériés compris. « Total absences » additionne tous les motifs d’absence, détaillés dans les colonnes qui suivent.'));

  render(pageAvec([
    navAdminEsat('tableau'),
    h('div', { class: 'stack', style: 'gap:6px' },
      h('p', { class: 'muted' }, d.esat),
      h('h1', {}, 'Tableau de bord des ', h('em', {}, 'présences'))),
    h('div', { class: 'row' },
      h('div', { class: 'row', style: 'justify-content:flex-start' },
        h('button', { type: 'button', class: 'secondary', 'aria-label': 'Mois précédent', onClick: () => decaler(-1) }, '‹ Précédent'),
        h('h2', { style: 'min-width:170px;text-align:center', 'aria-live': 'polite' }, libelleMois(d.annee, d.mois)),
        h('button', { type: 'button', class: 'secondary', 'aria-label': 'Mois suivant', onClick: () => decaler(1) }, 'Suivant ›'),
        d.cloture ? h('span', { class: 'tag verr', title: 'Les présences de ce mois ne sont plus modifiables' }, '🔒 Mois clôturé') : null),
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        h('div', {}, h('label', { class: 'lbl', for: 'choixAtelier' }, 'Atelier'), choixAtelier),
        exportation ? h('button', { type: 'button', class: 'secondary', style: 'align-self:flex-end', onClick: exportation }, 'Exporter (Excel)') : null,
        d.ateliers.length ? h('button', {
          type: 'button', class: 'secondary', style: 'align-self:flex-end',
          onClick: () => { d.fAtelier = d.atelierId; d.fTrav = 'tous'; const m0 = cleMois(d.annee, d.mois); d.fDe = m0; d.fA = m0; chargerFiches(); }
        }, 'Fiches mensuelles (PDF)') : null)),
    tableau,
    legende
  ], true));
}

// ---------------------------------------------------------------------
// FICHES MENSUELLES : une page par travailleur, à imprimer ou enregistrer en PDF
// ---------------------------------------------------------------------
const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

function ficheTravailleur(d, l, nomAtelier, k) {
  const c = k; const jusqua = k.jusqua;
  const moitie = Math.ceil(c.info.length / 2);
  const ligne = ({ x, s, off }) => {
    const jour = JOURS_COURTS[new Date(k.annee, k.mois, x.j).getDay()];
    let contenu;
    if (s) contenu = [h('span', { class: 'pt', style: '--c:' + couleurSure(s.couleur) }), s.nom];
    else if (x.we) contenu = h('span', { class: 'vide' }, x.ferie || 'Week-end');
    else if (off) contenu = h('span', { class: 'vide' }, 'Ne travaille pas');
    else if (x.j <= jusqua) contenu = h('span', { class: 'vide' }, 'Non saisi');
    else contenu = '';
    return h('tr', { class: x.we || off ? 'we' : '' }, h('td', {}, jour + ' ' + x.j), h('td', {}, contenu));
  };
  const tableJours = (cells) => h('table', { class: 'tbl' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Jour'), h('th', {}, 'Statut'))),
    h('tbody', {}, cells.map(ligne)));
  const resume = c.colsTot.map((col, i) => ({ label: col.nomLong || col.label, n: c.somme(col, l.cpt), cle: i }))
    .filter((r) => r.cle < 2 || r.n > 0)
    .concat([{ label: 'Non saisi', n: l.manque }]);

  const logo = S.marque ? logoSur(S.marque.logo) : '';
  return h('section', { class: 'fiche', 'aria-label': 'Fiche de ' + l.w.prenom + ' ' + l.w.nom, style: couleurMarque() ? '--marque:' + couleurMarque() : null },
    h('div', { class: 'fiche-tete' },
      logo ? h('img', { class: 'fiche-logo', src: logo, alt: '' }) : null,
      h('div', { class: 'stack', style: 'gap:4px' },
        h('p', { class: 'muted' }, d.esat),
        h('h2', {}, 'Fiche de présence · ' + libelleMois(k.annee, k.mois)))),
    h('div', { class: 'fiche-id' },
      h('p', {}, h('strong', {}, 'Nom : '), l.w.nom),
      h('p', {}, h('strong', {}, 'Prénom : '), l.w.prenom),
      h('p', {}, h('strong', {}, 'Atelier : '), nomAtelier)),
    h('div', { class: 'fiche-jours-wrap' },
      tableJours(c.info.slice(0, moitie).map((x, i) => l.cells[i])),
      tableJours(c.info.slice(moitie).map((x, i) => l.cells[moitie + i]))),
    h('table', { class: 'tbl fiche-resume' },
      h('caption', { style: 'text-align:left;font-weight:700;padding:4px 0' }, 'Récapitulatif du mois'),
      h('tbody', {}, resume.map((r) => h('tr', {}, h('td', {}, r.label), h('td', { style: 'text-align:right;font-weight:700' }, r.n + (r.n > 1 ? ' jours' : ' jour')))))),
    h('div', { class: 'sign' },
      h('div', {}, 'Visa du moniteur'),
      h('div', {}, 'Visa de la direction')),
    h('p', { class: 'muted', style: 'font-size:13px' }, 'Édité le ' + new Date().toLocaleDateString('fr-FR') + ' avec Atelio. Document confidentiel : il contient des données de présence.'));
}

const moisDeCle = (c) => ({ annee: +c.slice(0, 4), mois: +c.slice(5, 7) - 1 });
const MAX_MOIS_FICHES = 12;

// Calcule, pour un mois, les lignes de chaque travailleur (même logique que le tableau de bord)
function calculMoisFiche(d, annee, mois, pres, lignesFermes) {
  const n = nbJours(annee, mois);
  const fermes = mapFermes(lignesFermes, [annee]);
  const parId = Object.fromEntries(d.statuts.map((st) => [st.id, st]));
  const now = new Date();
  let jusqua = 0;
  if (annee === now.getFullYear() && mois === now.getMonth()) jusqua = now.getDate() - 1;
  else if (annee < now.getFullYear() || (annee === now.getFullYear() && mois < now.getMonth())) jusqua = n;
  const info = Array.from({ length: n }, (_, i) => {
    const j = i + 1;
    const g = new Date(annee, mois, j).getDay();
    const iso = isoJour(annee, mois, j);
    const ferie = fermes[iso] || '';
    return { j, iso, lettre: JOURS_LETTRES[g], we: g === 0 || g === 6 || !!ferie, ferie };
  });
  const gens = d.travailleurs.filter((w) => w.actif || info.some((x) => pres[w.id + '|' + x.iso])).sort(parNomPrenom);
  const details = gens.map((w) => {
    const cpt = {};
    let manque = 0;
    const cells = info.map((x) => {
      const sid = pres[w.id + '|' + x.iso];
      const st = sid ? parId[sid] : null;
      const cr = creneau(w, x.iso);
      const off = !st && !x.we && !cr;
      if (st) cpt[st.id] = (cpt[st.id] || 0) + 1;
      else if (!x.we && !off && x.j <= jusqua) manque++;
      return { x, s: st, off, cr };
    });
    return { w, cells, cpt, manque };
  });
  return { annee, mois, info, details, jusqua, colsTot: d.calc.colsTot, somme: d.calc.somme };
}

// Charge les mois choisis (de « fDe » à « fA »), puis affiche les fiches
async function chargerFiches() {
  const d = S.d;
  if (d.fDe > d.fA) d.fA = d.fDe;
  const de = moisDeCle(d.fDe);
  const liste = [];
  for (let a = de.annee, m = de.mois; cleMois(a, m) <= d.fA && liste.length < MAX_MOIS_FICHES; m++) {
    if (m > 11) { m = 0; a++; }
    liste.push({ annee: a, mois: m });
  }
  d.fA = cleMois(liste[liste.length - 1].annee, liste[liste.length - 1].mois);
  d.fCharge = true;
  vueFiches();
  const debut = isoJour(liste[0].annee, liste[0].mois, 1);
  const dern = liste[liste.length - 1];
  const fin = isoJour(dern.annee, dern.mois, nbJours(dern.annee, dern.mois));
  const [pr, fe] = await Promise.all([
    toutLire(() => sb.from('presences').select('id, travailleur_id, jour, statut_id').gte('jour', debut).lte('jour', fin).order('id')),
    sb.from('jours_fermes').select('jour, motif').gte('jour', debut).lte('jour', fin)
  ]);
  if (pr.error) { d.fCharge = false; d.fErr = 'Chargement impossible : ' + pr.error.message; return vueFiches(); }
  const pres = {};
  pr.data.forEach((r) => { pres[r.travailleur_id + '|' + r.jour] = r.statut_id; });
  const fermes = fe && !fe.error ? fe.data : [];
  d.fMois = liste.map((x) => calculMoisFiche(d, x.annee, x.mois, pres,
    fermes.filter((f) => f.jour >= isoJour(x.annee, x.mois, 1) && f.jour <= isoJour(x.annee, x.mois, nbJours(x.annee, x.mois)))));
  d.fErr = '';
  d.fCharge = false;
  vueFiches();
}

function vueFiches() {
  const d = S.d;
  const mois = d.fMois || [];
  // Liste des travailleurs présents sur la période (un travailleur apparaît une seule fois)
  const vus = new Map();
  mois.forEach((k) => k.details.forEach((l) => { if (!vus.has(l.w.id)) vus.set(l.w.id, l.w); }));
  const tous = [...vus.values()].sort(parNomPrenom);

  if (d.fAtelier !== 'tous' && !d.ateliers.some((a) => a.id === d.fAtelier)) d.fAtelier = 'tous';
  const liste = tous.filter((w) => d.fAtelier === 'tous' || w.atelier_id === d.fAtelier);
  if (d.fTrav !== 'tous' && !liste.some((w) => w.id === d.fTrav)) d.fTrav = 'tous';
  const choisis = d.fTrav === 'tous' ? liste : liste.filter((w) => w.id === d.fTrav);
  const nomAtelier = (id) => (d.ateliers.find((a) => a.id === id) || {}).nom || '';
  const nbFiches = choisis.reduce((t, w) => t + mois.filter((k) => k.details.some((l) => l.w.id === w.id)).length, 0);

  const selA = h('select', { id: 'fAtelier', class: 'in', style: 'max-width:300px', onChange: (e) => { d.fAtelier = e.target.value; d.fTrav = 'tous'; vueFiches(); } },
    h('option', { value: 'tous' }, 'Tous les ateliers'), d.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  selA.value = d.fAtelier;
  const selT = h('select', { id: 'fTrav', class: 'in', style: 'max-width:300px', onChange: (e) => { d.fTrav = e.target.value; vueFiches(); } },
    h('option', { value: 'tous' }, 'Tous les travailleurs'), liste.map((w) => h('option', { value: w.id }, w.nom + ' ' + w.prenom)));
  selT.value = d.fTrav;

  // Choix de la période : de ... à ... (jusqu'à 12 mois)
  const now = new Date();
  const finListe = [cleMois(now.getFullYear(), now.getMonth()), cleMois(d.annee, d.mois), d.fA].sort().pop();
  const options = [];
  for (let i = 23; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    options.push(cleMois(dt.getFullYear(), dt.getMonth()));
  }
  [d.fDe, d.fA, cleMois(d.annee, d.mois)].forEach((c) => { if (!options.includes(c)) options.push(c); });
  options.sort();
  const optMois = () => options.map((c) => { const m = moisDeCle(c); return h('option', { value: c }, libelleMois(m.annee, m.mois)); });
  void finListe;
  const selDe = h('select', { id: 'fDe', class: 'in', style: 'max-width:240px', onChange: (e) => { d.fDe = e.target.value; if (d.fA < d.fDe) d.fA = d.fDe; chargerFiches(); } }, optMois());
  selDe.value = d.fDe;
  const selFin = h('select', { id: 'fA', class: 'in', style: 'max-width:240px', onChange: (e) => { d.fA = e.target.value; if (d.fDe > d.fA) d.fDe = d.fA; chargerFiches(); } }, optMois());
  selFin.value = d.fA;
  const titrePeriode = mois.length > 1
    ? libelleMois(mois[0].annee, mois[0].mois) + ' à ' + libelleMois(mois[mois.length - 1].annee, mois[mois.length - 1].mois)
    : (mois.length ? libelleMois(mois[0].annee, mois[0].mois) : '');

  const pages = [];
  choisis.forEach((w) => mois.forEach((k) => {
    const l = k.details.find((x) => x.w.id === w.id);
    if (l) pages.push(ficheTravailleur(d, l, nomAtelier(w.atelier_id), k));
  }));

  render(pageAvec([
    h('div', { class: 'noprint stack' },
      h('div', { class: 'stack', style: 'gap:6px' },
        h('p', { class: 'muted' }, d.esat),
        h('h1', {}, 'Fiches mensuelles' + (titrePeriode ? ' · ' + titrePeriode : ''))),
      h('p', { class: 'muted' }, 'Une page par travailleur et par mois. Choisissez un seul mois ou une période (par exemple septembre à octobre, 12 mois au maximum), puis cliquez sur « Imprimer ou enregistrer en PDF » : dans la fenêtre qui s’ouvre, choisissez votre imprimante, ou « Enregistrer au format PDF ».'),
      h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end' },
        h('div', {}, h('label', { class: 'lbl', for: 'fDe' }, 'Du mois de'), selDe),
        h('div', {}, h('label', { class: 'lbl', for: 'fA' }, 'Au mois de'), selFin),
        h('div', {}, h('label', { class: 'lbl', for: 'fAtelier' }, 'Atelier'), selA),
        h('div', {}, h('label', { class: 'lbl', for: 'fTrav' }, 'Travailleur'), selT)),
      d.fErr ? h('p', { class: 'err', role: 'alert' }, d.fErr) : null,
      h('div', { class: 'row', style: 'justify-content:flex-start' },
        h('button', { type: 'button', class: 'primary', disabled: d.fCharge || nbFiches === 0, onClick: () => window.print() },
          'Imprimer ou enregistrer en PDF' + (nbFiches > 1 ? ' (' + nbFiches + ' fiches)' : '')),
        h('button', { type: 'button', class: 'secondary', onClick: () => vueAdminEsat() }, '‹ Retour au tableau de bord'))),
    d.fCharge
      ? h('p', { class: 'noprint muted', role: 'status' }, 'Chargement des mois…')
      : (pages.length === 0
        ? h('p', { class: 'noprint' }, 'Aucun travailleur à afficher pour ce choix.')
        : h('div', { class: 'fiches' }, pages))
  ], false));
}

// ---------------------------------------------------------------------
// GÉRER L'ESAT (administrateur) : ateliers, travailleurs, import Excel
// ---------------------------------------------------------------------
const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const parNomPrenom = (a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr');

const navAdminEsat = (actif) => navPrincipale(actif);

// Écran « Statuts et motifs » de l'administrateur d'ESAT
async function chargerStatutsEsat(garder) {
  const eid = S.profil.esat_id;
  const [e, st] = await Promise.all([
    sb.from('esats').select('nom').eq('id', eid).maybeSingle(),
    sb.from('statuts').select('*').order('ordre').order('code')
  ]);
  const ko = [e, st].find((r) => r.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);
  const ancien = garder && S.t ? S.t : {};
  S.t = { esatId: eid, esat: e.data ? e.data.nom : '', statuts: st.data, couleur: ancien.couleur || COULEURS[0].hex, msgStatut: '', errStatut: '' };
  vueStatutsEsat();
}

function vueStatutsEsat() {
  render(pageAvec([
    navAdminEsat('statuts'),
    h('div', { class: 'stack', style: 'gap:6px' },
      h('p', { class: 'muted' }, S.t.esat),
      h('h1', {}, 'Statuts et ', h('em', {}, 'motifs'))),
    blocStatuts(CTX_T)
  ], false));
}

async function chargerGestion(garder, esatId) {
  const eid = esatId || (garder && S.g ? S.g.esatId : null) || S.profil.esat_id;
  const [e, at, pf] = await Promise.all([
    sb.from('esats').select('nom').eq('id', eid).maybeSingle(),
    sb.from('ateliers').select('id, nom').eq('esat_id', eid).order('nom'),
    sb.from('profils').select('id, email, role, atelier_id, actif').eq('esat_id', eid).order('email')
  ]);
  const tr = await toutLire(() => sb.from('travailleurs').select('*').eq('esat_id', eid).order('nom').order('id'));
  await chargerPeriodesH(eid);
  const ko = [e, at, pf, tr].find((r) => r.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);
  if (S.profil.role === 'admin_esat') S.msg = { ...(await lireMessages()), brouillon: (S.msg && S.msg.brouillon) || '', duree: S.msg && S.msg.duree, ok: S.msg && S.msg.ok, err: S.msg && S.msg.err };
  const ancien = garder ? (S.g || {}) : {};
  S.g = {
    esatId: eid, esat: e.data ? e.data.nom : '', ateliers: at.data, comptes: pf.data, identifiants: null, travailleurs: tr.data,
    filtre: ancien.filtre || 'tous', inactifs: !!ancien.inactifs,
    msg: '', err: '', import: ancien.import || null, occupe: false
  };
  vueGestion();
}

// Exécute une modification, recharge les données, puis affiche un message.
async function gestion(action, messageOk) {
  const { error } = await action();
  if (error) { S.g.err = 'Impossible : ' + error.message; S.g.msg = ''; return vueGestion(); }
  await chargerGestion(true);
  S.g.msg = messageOk;
  vueGestion();
}

function refuser(texte) { S.g.err = texte; S.g.msg = ''; S.g.msgCompte = ''; S.g.errCompte = ''; vueGestion(); }

// Message affiché DANS le bloc « Comptes » (le message du haut de page ne se voit pas quand on est en bas)
function retourCompte(texte, erreur) {
  const g = S.g;
  g.msg = ''; g.err = ''; g.msgCompte = erreur ? '' : texte; g.errCompte = erreur ? texte : '';
  vueGestion();
  const el = document.getElementById('g-comptes');
  if (el) el.scrollIntoView({ block: 'start' });
}

function ajouterAtelier(input) {
  const g = S.g;
  const nom = input.value.trim().slice(0, 100);
  if (!nom) return refuser('Renseignez le nom de l’atelier.');
  if (g.ateliers.some((a) => norm(a.nom) === norm(nom))) return refuser('Un atelier porte déjà ce nom.');
  return gestion(() => sb.from('ateliers').insert({ esat_id: S.g.esatId, nom }), 'Atelier « ' + nom + ' » ajouté.');
}

function renommerAtelier(atelier, valeur) {
  const g = S.g;
  const nom = valeur.trim().slice(0, 100);
  if (!nom) return refuser('Le nom de l’atelier ne peut pas être vide.');
  if (g.ateliers.some((a) => a.id !== atelier.id && norm(a.nom) === norm(nom))) return refuser('Un autre atelier porte déjà ce nom.');
  return gestion(() => sb.from('ateliers').update({ nom }).eq('id', atelier.id), 'Atelier renommé en « ' + nom + ' ».');
}

const GH = () => (S.gh = S.gh || { nv: HORAIRES_DEFAUT, ed: null, val: HORAIRES_DEFAUT });

function enregistrerHoraires(w) {
  const gh = GH(); const v = gh.val;
  gh.ed = null;
  return gestion(() => sb.from('travailleurs').update({ horaires: v === HORAIRES_DEFAUT ? null : v }).eq('id', w.id),
    'Horaires de ' + w.prenom + ' ' + w.nom + ' enregistrés.');
}

function ajouterTravailleur(nomIn, prenomIn, atelierSel) {
  const g = S.g;
  const nom = nomIn.value.trim().slice(0, 100);
  const prenom = prenomIn.value.trim().slice(0, 100);
  const atelierId = atelierSel.value;
  if (!g.ateliers.length) return refuser('Créez d’abord un atelier.');
  if (!nom || !prenom) return refuser('Renseignez le nom et le prénom.');
  if (g.travailleurs.some((w) => w.atelier_id === atelierId && norm(w.nom) === norm(nom) && norm(w.prenom) === norm(prenom))) {
    return refuser('Cette personne existe déjà dans cet atelier.');
  }
  const hr = GH().nv;
  const ligne = { esat_id: S.g.esatId, atelier_id: atelierId, nom, prenom };
  if (hr !== HORAIRES_DEFAUT) ligne.horaires = hr;
  GH().nv = HORAIRES_DEFAUT;
  return gestion(() => sb.from('travailleurs').insert(ligne), nom + ' ' + prenom + ' ajouté(e).');
}

function changerAtelier(w, atelierId) {
  if (atelierId === w.atelier_id) return null;
  return gestion(() => sb.from('travailleurs').update({ atelier_id: atelierId }).eq('id', w.id), w.nom + ' ' + w.prenom + ' a changé d’atelier.');
}

function basculerActif(w) {
  return gestion(() => sb.from('travailleurs').update({ actif: !w.actif }).eq('id', w.id),
    w.nom + ' ' + w.prenom + (w.actif ? ' est désactivé(e) : n’apparaît plus dans les saisies.' : ' est réactivé(e).'));
}

// --- Import d'une liste (Excel ou CSV) ---------------------------------
function lignesDepuisFeuille(aoa) {
  let debut = -1, cA = -1, cN = -1, cP = -1;
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const cellules = (aoa[i] || []).map(norm);
    const a = cellules.indexOf('atelier'), n = cellules.indexOf('nom'), pr = cellules.indexOf('prenom');
    if (a >= 0 && n >= 0 && pr >= 0) { debut = i; cA = a; cN = n; cP = pr; break; }
  }
  if (debut < 0) return { error: 'Colonnes introuvables : la première ligne du fichier doit contenir « Atelier », « Nom » et « Prénom ».' };
  const lignes = [];
  for (let i = debut + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    const val = (c) => String(r[c] == null ? '' : r[c]).trim().slice(0, 100);
    const l = { atelier: val(cA), nom: val(cN), prenom: val(cP) };
    if (/^exemple/i.test(l.atelier)) continue;   // ligne d'exemple du modèle
    if (l.atelier || l.nom || l.prenom) lignes.push(l);
  }
  return { lignes };
}

function analyserImport(lignes, g) {
  const nomsAteliers = new Set(g.ateliers.map((a) => norm(a.nom)));
  const parId = Object.fromEntries(g.ateliers.map((a) => [a.id, norm(a.nom)]));
  const vus = new Set(g.travailleurs.map((w) => parId[w.atelier_id] + '|' + norm(w.nom) + '|' + norm(w.prenom)));
  return lignes.map((l) => {
    if (!l.atelier || !l.nom || !l.prenom) return { ...l, etat: 'incomplet' };
    const k = norm(l.atelier) + '|' + norm(l.nom) + '|' + norm(l.prenom);
    if (vus.has(k)) return { ...l, etat: 'doublon' };
    vus.add(k);
    return { ...l, etat: 'nouveau', nouvelAtelier: !nomsAteliers.has(norm(l.atelier)) };
  });
}

async function lireFichier(fichier) {
  const g = S.g;
  if (!fichier) return;
  if (typeof XLSX === 'undefined') return refuser('Le lecteur de fichiers n’a pas pu se charger : rechargez la page.');
  if (fichier.size > 5 * 1024 * 1024) return refuser('Fichier trop volumineux (5 Mo maximum).');
  try {
    const buf = await fichier.arrayBuffer();
    let wb;
    if (/\.(csv|txt)$/i.test(fichier.name)) {
      // Les CSV d'Excel France sont souvent en Windows-1252 (accents) : on essaie UTF-8, sinon Windows-1252.
      let texte;
      try { texte = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { texte = new TextDecoder('windows-1252').decode(buf); }
      wb = XLSX.read(texte, { type: 'string' });
    } else {
      wb = XLSX.read(buf, { type: 'array' });
    }
    const nomFeuille = wb.SheetNames.find((n) => /travailleur/i.test(n)) || wb.SheetNames[0];   // la fiche de mise en route a plusieurs onglets
    const feuille = wb.Sheets[nomFeuille];
    const aoa = XLSX.utils.sheet_to_json(feuille, { header: 1, defval: '', raw: false });
    const r = lignesDepuisFeuille(aoa);
    if (r.error) return refuser(r.error);
    if (r.lignes.length > 2000) return refuser('Trop de lignes (2000 maximum par import).');
    g.import = { fichier: fichier.name, lignes: analyserImport(r.lignes, g) };
    g.err = ''; g.msg = '';
    vueGestion();
  } catch (e) {
    refuser('Ce fichier n’a pas pu être lu. Utilisez un fichier Excel (.xlsx) ou CSV.');
  }
}

async function confirmerImport() {
  const g = S.g;
  const p = { esat_id: g.esatId };
  const aImporter = g.import.lignes.filter((l) => l.etat === 'nouveau');
  if (!aImporter.length || g.occupe) return;
  g.occupe = true;
  vueGestion();
  const ids = new Map(g.ateliers.map((a) => [norm(a.nom), a.id]));
  const nouveaux = [];
  aImporter.forEach((l) => {
    if (!ids.has(norm(l.atelier)) && !nouveaux.some((n) => norm(n) === norm(l.atelier))) nouveaux.push(l.atelier);
  });
  if (nouveaux.length) {
    const { data, error } = await sb.from('ateliers').insert(nouveaux.map((nom) => ({ esat_id: p.esat_id, nom }))).select('id, nom');
    if (error) { g.occupe = false; return refuser('Création des ateliers impossible : ' + error.message); }
    data.forEach((a) => ids.set(norm(a.nom), a.id));
  }
  const lignes = aImporter.map((l) => ({ esat_id: p.esat_id, atelier_id: ids.get(norm(l.atelier)), nom: l.nom, prenom: l.prenom }));
  for (let i = 0; i < lignes.length; i += 500) {
    const { error } = await sb.from('travailleurs').insert(lignes.slice(i, i + 500));
    if (error) {
      await chargerGestion(true);
      return refuser('Import interrompu : ' + error.message + ' (les lignes précédentes ont été importées ; relancez le fichier, les doublons seront ignorés).');
    }
  }
  g.import = null;
  await chargerGestion(false, p.esat_id);
  S.g.msg = aImporter.length + ' travailleur(s) importé(s)' + (nouveaux.length ? ', ' + nouveaux.length + ' atelier(s) créé(s)' : '') + '.';
  vueGestion();
}

function telechargerModele() {
  if (typeof XLSX === 'undefined') return refuser('Le lecteur de fichiers n’a pas pu se charger : rechargez la page.');
  const ws = XLSX.utils.aoa_to_sheet([['Atelier', 'Nom', 'Prénom'], ['Exemple (à supprimer)', 'Exemple', 'Exemple']]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Travailleurs');
  XLSX.writeFile(wb, 'modele-import-atelio.xlsx');
}

// --- Comptes (accès à Atelio) -------------------------------------------
async function appelerComptes(corps) {
  const { data, error } = await sb.functions.invoke('bright-api', { body: corps }); // identifiant de la fonction « gerer-comptes » dans Supabase
  if (error) {
    let message = 'Le service des comptes est indisponible. Réessayez dans un instant.';
    try { const r = await error.context.json(); if (r && r.erreur) message = r.erreur; } catch (e) { /* message par défaut */ }
    return { erreur: message };
  }
  if (data && data.erreur) return { erreur: data.erreur };
  return { data };
}

async function creerCompte(emailIn, roleSel, atSel, mdpIn, prenomIn) {
  const g = S.g;
  if (g.occupe) return;
  const email = emailIn.value.trim();
  const role = roleSel ? roleSel.value : 'moniteur';
  const atelierId = role === 'moniteur' ? atSel.value : null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return refuser('Adresse e-mail invalide.');
  if (role === 'moniteur' && !atelierId) return refuser('Créez d’abord un atelier, puis choisissez celui du moniteur.');
  const mdp = mdpIn ? mdpIn.value : '';
  if (mdp.trim() !== '' && mdp.length < MDP_MIN) return refuser('Le mot de passe doit contenir au moins ' + MDP_MIN + ' caractères.');
  g.occupe = true; g.err = ''; g.msg = '';
  vueGestion();
  const corps = { action: 'inviter', email, role, esat_id: g.esatId, atelier_id: atelierId };
  if (mdp.trim() !== '') corps.mot_de_passe = mdp;
  const prenom = prenomIn ? prenomIn.value.trim().slice(0, 40) : '';
  if (prenom) corps.prenom = prenom;
  const r = await appelerComptes(corps);
  g.occupe = false;
  if (r.erreur) return refuser(r.erreur);
  await chargerGestion(true);
  S.g.identifiants = { titre: 'Compte créé. Transmettez ces informations à la personne :', email: r.data.email, mdp: r.data.mot_de_passe, role };
  vueGestion();
}

function ouvrirReinit(c) { S.g.reinit = c; S.g.identifiants = null; S.g.err = ''; S.g.msg = ''; vueGestion(); }

// mdp vide = mot de passe généré automatiquement
async function nouveauMotDePasse(c, mdpIn) {
  const g = S.g;
  if (g.occupe) return;
  const mdp = mdpIn ? mdpIn.value : '';
  if (mdp.trim() !== '' && mdp.length < MDP_MIN) return refuser('Le mot de passe doit contenir au moins ' + MDP_MIN + ' caractères.');
  g.occupe = true; g.err = ''; g.msg = '';
  vueGestion();
  const corps = { action: 'nouveau_mot_de_passe', user_id: c.id };
  if (mdp.trim() !== '') corps.mot_de_passe = mdp;
  const r = await appelerComptes(corps);
  g.occupe = false;
  if (r.erreur) return refuser(r.erreur);
  g.reinit = null;
  g.identifiants = { titre: 'Nouveau mot de passe enregistré. Transmettez-le à la personne :', email: r.data.email, mdp: r.data.mot_de_passe, role: c.role };
  vueGestion();
}

// Éditeur : changer l'atelier d'un moniteur. La base (policy « profils_gestion ») réserve l'écriture des profils à l'éditeur.
// Seuls les ateliers du même ESAT sont proposés. Le moniteur voit son nouvel atelier à sa prochaine ouverture de l'application.
async function changerAtelierCompte(c, atelierId) {
  const g = S.g;
  if (g.occupe || !atelierId || atelierId === c.atelier_id) return;
  if (S.profil.role !== 'super_admin' || c.role !== 'moniteur') return;
  const nouveau = g.ateliers.find((a) => a.id === atelierId);
  if (!nouveau) return retourCompte('Cet atelier n’appartient pas à cet ESAT.', true);
  const ancien = g.ateliers.find((a) => a.id === c.atelier_id);
  g.occupe = true; g.err = ''; g.msg = '';
  vueGestion();
  const r = await sb.from('profils').update({ atelier_id: atelierId }).eq('id', c.id).eq('esat_id', g.esatId).eq('role', 'moniteur').select('id');
  g.occupe = false;
  if (r.error) return retourCompte('Impossible de changer l’atelier : ' + r.error.message, true);
  if (!r.data || !r.data.length) return retourCompte('Le changement n’a pas été enregistré. Actualisez la page et réessayez.', true);
  await chargerGestion(true);
  retourCompte(c.email + ' est maintenant rattaché(e) à l’atelier « ' + nouveau.nom + ' »' + (ancien ? ' (avant : « ' + ancien.nom + ' »)' : '') + '. La personne verra son nouvel atelier en rouvrant Atelio ou en actualisant la page.');
}

async function basculerCompte(c) {
  const g = S.g;
  if (g.occupe) return;
  if (c.actif && !window.confirm('Désactiver l’accès de ' + c.email + ' ? Cette personne ne pourra plus se connecter (son historique est conservé).')) return;
  g.occupe = true; g.err = ''; g.msg = '';
  vueGestion();
  const r = await appelerComptes({ action: 'activer', user_id: c.id, actif: !c.actif });
  g.occupe = false;
  if (r.erreur) return refuser(r.erreur);
  await chargerGestion(true);
  S.g.msg = 'Accès de ' + c.email + (c.actif ? ' désactivé.' : ' réactivé.');
  vueGestion();
}

async function copierIdentifiants() {
  const i = S.g.identifiants;
  const temporaire = true;
  const texte = 'Bonjour,\n\nVotre accès à Atelio est prêt.\nAdresse du site : ' + window.location.origin +
    '\nIdentifiant : ' + i.email + '\nMot de passe' + (temporaire ? ' temporaire' : '') + ' : ' + i.mdp +
    (temporaire ? '\n\nÀ votre première connexion, vous choisirez votre propre mot de passe.' : '\n\nGardez-le précieusement : en cas d’oubli, demandez-en un nouveau à la direction de votre ESAT.');
  try {
    await navigator.clipboard.writeText(texte);
    S.g.msg = 'Message copié : collez-le dans un e-mail ou un SMS.'; S.g.err = '';
  } catch (e) {
    S.g.err = 'Copie impossible : recopiez les informations ci-dessus à la main.'; S.g.msg = '';
  }
  vueGestion();
}

// Première connexion avec un mot de passe temporaire : la personne en choisit un nouveau.
function vueChangerMdp(options) {
  const volontaire = !!(options && options.volontaire);
  const m1 = h('input', { id: 'mdp1', class: 'in', type: 'password', autocomplete: 'new-password', required: true });
  const m2 = h('input', { id: 'mdp2', class: 'in', type: 'password', autocomplete: 'new-password', required: true });
  const erreur = h('p', { class: 'err', role: 'alert' });
  const bouton = h('button', { type: 'submit', class: 'primary' }, 'Enregistrer mon mot de passe');
  const form = h('form', {
    class: 'card login',
    onSubmit: async (e) => {
      e.preventDefault();
      erreur.textContent = '';
      if (m1.value.length < MDP_MIN) { erreur.textContent = 'Le mot de passe doit contenir au moins ' + MDP_MIN + ' caractères.'; return; }
      if (m1.value !== m2.value) { erreur.textContent = 'Les deux mots de passe ne sont pas identiques.'; return; }
      bouton.disabled = true;
      const { error } = await sb.auth.updateUser({ password: m1.value, data: { mdp_temporaire: false } });
      if (error) {
        erreur.textContent = /different/i.test(error.message)
          ? 'Choisissez un mot de passe différent du mot de passe temporaire.'
          : 'Impossible de changer le mot de passe : ' + error.message;
        bouton.disabled = false;
        return;
      }
      S.mdpFait = true;
      await sb.auth.refreshSession();
      if (!volontaire) return demarrer();
      render(h('main', { class: 'center' }, h('section', { class: 'card login' },
        h('h1', {}, 'Mot de passe modifié'),
        h('p', { class: 'ok', role: 'status' }, 'Votre nouveau mot de passe est enregistré.'),
        h('button', { type: 'button', class: 'primary', onClick: demarrer }, 'Retour'))));
    }
  },
    h('img', { src: 'logo.png', alt: 'Atelio' }),
    h('h1', {}, volontaire ? 'Changer mon mot de passe' : 'Choisissez votre mot de passe'),
    h('p', { class: 'muted' }, volontaire
      ? 'Choisissez un nouveau mot de passe que vous seul connaissez (5 caractères minimum).'
      : 'C’est votre première connexion. Choisissez un mot de passe que vous seul connaissez (5 caractères minimum).'),
    champ('mdp1', 'Nouveau mot de passe', m1),
    champ('mdp2', 'Confirmez le mot de passe', m2),
    erreur,
    bouton,
    volontaire
      ? h('button', { type: 'button', class: 'linkbtn', onClick: demarrer }, 'Annuler')
      : h('button', { type: 'button', class: 'linkbtn', onClick: deconnexion }, 'Se déconnecter')
  );
  render(h('main', { class: 'center' }, form));
}

// ----- V29 : mi-temps thérapeutique (périodes d'horaires aménagés) dans « Gérer l'ESAT »
const MT_DEFAUT = 'MMMMM';   // proposition de départ : tous les matins

function ouvrirMiTemps(w) {
  const gh = GH();
  gh.ed = null;
  gh.mt = { id: w.id, debut: '', fin: '', val: MT_DEFAUT };
  vueGestion();
  const el = document.getElementById('mtPanneau');
  if (el) el.scrollIntoView({ block: 'center' });
}

function fermerMiTemps() { GH().mt = null; vueGestion(); }

function enregistrerMiTemps(w) {
  const g = S.g; const mt = GH().mt;
  if (!mt) return null;
  if (S.periodesHErreur) return refuser('La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v29.sql dans Supabase (SQL Editor).');
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  if (!ISO.test(mt.debut) || !ISO.test(mt.fin)) return refuser('Choisissez la date de début et la date de fin du mi-temps.');
  if (mt.fin < mt.debut) return refuser('La date de fin doit être le même jour ou après la date de début.');
  if (mt.val === horairesDe(w)) return refuser('Ces horaires sont les mêmes que les horaires habituels de ' + w.prenom + ' : choisissez ceux du mi-temps (par exemple « Tous les matins »).');
  const autre = (S.periodesH[w.id] || []).find((p) => !(mt.fin < p.debut || mt.debut > p.fin));
  if (autre) return refuser('Cette période en chevauche une autre (du ' + dateJMA(autre.debut) + ' au ' + dateJMA(autre.fin) + ') : supprimez-la ou changez les dates.');
  const ligne = { esat_id: g.esatId, travailleur_id: w.id, debut: mt.debut, fin: mt.fin, horaires: mt.val, cree_par: S.user.id };
  const texte = 'Mi-temps enregistré pour ' + w.prenom + ' ' + w.nom + ' : du ' + dateJMA(mt.debut) + ' au ' + dateJMA(mt.fin) + '.';
  mt.debut = ''; mt.fin = ''; mt.val = MT_DEFAUT;
  return gestion(() => sb.from('horaires_periodes').insert(ligne), texte).then(() => { const el = document.getElementById('mtPanneau'); if (el) el.scrollIntoView({ block: 'center' }); });
}

function supprimerMiTemps(w, periode) {
  return gestion(() => sb.from('horaires_periodes').delete().eq('id', periode.id),
    'Mi-temps du ' + dateJMA(periode.debut) + ' au ' + dateJMA(periode.fin) + ' supprimé pour ' + w.prenom + ' ' + w.nom + '.')
    .then(() => { const el = document.getElementById('mtPanneau'); if (el) el.scrollIntoView({ block: 'center' }); });
}

// Petit résumé sous « Modifier les horaires » : période en cours ou à venir
function resumeMiTemps(w) {
  if (!aFonction('mitemps')) return null;
  const ps = (S.periodesH[w.id] || []).filter((p) => etatPeriode(p) !== 'passee').sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const p = ps[0];
  return h('div', { class: 'stack', style: 'gap:6px;align-items:flex-start' },
    p ? h('span', { class: 'tag', title: resumeHoraires(p.horaires) },
      etatPeriode(p) === 'cours' ? 'Mi-temps en cours jusqu’au ' + dateJMA(p.fin) : 'Mi-temps du ' + dateJMA(p.debut) + ' au ' + dateJMA(p.fin)) : null,
    h('button', { type: 'button', class: 'linkbtn', 'aria-label': 'Mi-temps thérapeutique de ' + w.prenom + ' ' + w.nom, onClick: () => ouvrirMiTemps(w) }, 'Mi-temps thérapeutique'));
}

function panneauMiTemps(w) {
  const g = S.g; const mt = GH().mt;
  const periodes = (S.periodesH[w.id] || []).slice().sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const debut = h('input', { id: 'mtDebut', class: 'in', type: 'date', value: mt.debut, style: 'min-width:190px' });
  const fin = h('input', { id: 'mtFin', class: 'in', type: 'date', value: mt.fin, style: 'min-width:190px' });
  [[debut, 'debut'], [fin, 'fin']].forEach(([el, cle]) => ['input', 'change'].forEach((ev) => el.addEventListener(ev, () => { mt[cle] = el.value; })));
  const libEtat = { passee: 'Terminé', cours: 'En cours', avenir: 'À venir' };
  const liste = periodes.length
    ? h('ul', { class: 'list', style: 'gap:10px' }, periodes.map((p) => h('li', { class: 'row', style: 'justify-content:flex-start;gap:12px' },
        h('strong', {}, 'Du ' + dateJMA(p.debut) + ' au ' + dateJMA(p.fin)),
        h('span', { class: 'tag' }, libEtat[etatPeriode(p)]),
        h('span', {}, resumeHoraires(p.horaires)),
        h('button', { type: 'button', class: 'rm', style: 'min-height:44px', 'aria-label': 'Supprimer le mi-temps du ' + dateJMA(p.debut) + ' au ' + dateJMA(p.fin), onClick: () => supprimerMiTemps(w, p) }, 'Supprimer'))))
    : h('p', { class: 'muted' }, 'Aucun mi-temps enregistré pour ' + w.prenom + '.');
  return h('tr', { class: 'mt-edit' }, h('td', { colspan: '6' },
    h('div', { id: 'mtPanneau', class: 'card stack', role: 'group', 'aria-labelledby': 'mt-titre', style: 'background:#fff;box-shadow:inset 0 0 0 1px var(--encre)' },
      h('h3', { id: 'mt-titre' }, 'Mi-temps thérapeutique de ' + w.prenom + ' ' + w.nom),
      h('p', { class: 'muted' }, 'Pendant la période choisie, les horaires ci-dessous remplacent les horaires habituels. Horaires habituels de ' + w.prenom + ' : ' + resumeHoraires(horairesDe(w)) + '. Avant et après la période, ils s’appliquent de nouveau.'),
      S.periodesHErreur ? h('p', { class: 'err', role: 'alert' }, 'La base de données n’est pas encore à jour : lancez d’abord le fichier atelio-v29.sql dans Supabase (SQL Editor).') : null,
      liste,
      h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:14px' },
        h('h4', {}, 'Ajouter un mi-temps'),
        h('div', { class: 'fields' },
          h('div', { style: 'flex:1 1 200px' }, h('label', { class: 'lbl', for: 'mtDebut' }, 'Du (premier jour)'), debut),
          h('div', { style: 'flex:1 1 200px' }, h('label', { class: 'lbl', for: 'mtFin' }, 'Au (dernier jour)'), fin)),
        h('div', { class: 'stack', style: 'gap:8px' },
          h('span', { class: 'lbl' }, 'Horaires pendant cette période'),
          editeurHoraires(mt.val, (v, rafraichir) => { mt.val = v; if (rafraichir) vueGestion(); }, 'mt')),
        g.err ? h('p', { class: 'err' }, g.err) : null,
        g.msg ? h('p', { class: 'ok' }, g.msg) : null,
        h('div', { class: 'row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'primary', style: 'min-height:44px', onClick: () => enregistrerMiTemps(w) }, 'Enregistrer ce mi-temps'),
          h('button', { type: 'button', class: 'secondary', style: 'min-height:44px', onClick: fermerMiTemps }, 'Fermer'))))));
}

// Conserve ce qui est déjà tapé dans le formulaire d'ajout quand on clique sur un modèle d'horaires
function garderSaisieAjout() {
  const v = (id) => { const e = document.getElementById(id); return e ? e.value : ''; };
  S.gh.brouillon = { nom: v('nvNom'), prenom: v('nvPrenom'), at: v('nvAt') };
}

function vueGestion() {
  const g = S.g;

  // ----- Ateliers
  const nvAtelier = h('input', { id: 'nvAtelier', class: 'in', type: 'text', style: 'max-width:340px' });
  const blocAteliers = h('section', { class: 'card stack', 'aria-labelledby': 'g-ateliers' },
    h('h2', { id: 'g-ateliers' }, 'Ateliers'),
    g.ateliers.length === 0 ? h('p', { class: 'muted' }, 'Aucun atelier pour l’instant : créez le premier ci-dessous.') : null,
    h('ul', { class: 'list', style: 'gap:10px' }, g.ateliers.map((a) => {
      const champNom = h('input', { class: 'in', type: 'text', value: a.nom, 'aria-label': 'Nom de l’atelier ' + a.nom, style: 'max-width:340px' });
      const nb = g.travailleurs.filter((w) => w.atelier_id === a.id && w.actif).length;
      return h('li', { class: 'row', style: 'justify-content:flex-start' },
        champNom,
        h('span', { class: 'muted' }, nb + (nb > 1 ? ' travailleurs actifs' : ' travailleur actif')),
        h('button', { type: 'button', class: 'secondary', onClick: () => renommerAtelier(a, champNom.value) }, 'Enregistrer le nom'));
    })),
    h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
      champ('nvAtelier', 'Nouvel atelier', nvAtelier),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => ajouterAtelier(nvAtelier) }, 'Ajouter l’atelier'))));

  // ----- Travailleurs
  const filtre = h('select', { id: 'filtreAtelier', class: 'in', style: 'max-width:300px', onChange: (e) => { g.filtre = e.target.value; vueGestion(); } },
    h('option', { value: 'tous' }, 'Tous les ateliers'), g.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  filtre.value = g.filtre;
  const liste = g.travailleurs
    .filter((w) => (g.inactifs || w.actif) && (g.filtre === 'tous' || w.atelier_id === g.filtre))
    .filter((w) => !GH().rech || norm(w.nom + ' ' + w.prenom).includes(norm(GH().rech)))
    .sort(parNomPrenom);
  const LIMITE_TRAV = 6;
  const toutVoir = GH().tout;
  const visibles = toutVoir ? liste : liste.slice(0, LIMITE_TRAV);
  const lignes = visibles.flatMap((w) => {
    const sel = h('select', { class: 'in', style: 'min-width:170px', 'aria-label': 'Atelier de ' + w.prenom + ' ' + w.nom, onChange: (e) => changerAtelier(w, e.target.value) },
      g.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
    sel.value = w.atelier_id;
    const gh = GH();
    const enEdition = gh.ed === w.id;
    const ligneW = h('tr', { class: w.actif ? '' : 'off' },
      h('td', {}, w.nom), h('td', {}, w.prenom), h('td', {}, sel),
      h('td', {}, enEdition
        ? h('div', { class: 'stack', style: 'gap:10px;min-width:320px' },
            editeurHoraires(gh.val, (v, rafraichir) => { gh.val = v; if (rafraichir) vueGestion(); }, 'ed' + w.id),
            h('div', { class: 'row', style: 'justify-content:flex-start' },
              h('button', { type: 'button', class: 'primary', style: 'min-height:44px', onClick: () => enregistrerHoraires(w) }, 'Enregistrer'),
              h('button', { type: 'button', class: 'secondary', style: 'min-height:44px', onClick: () => { gh.ed = null; vueGestion(); } }, 'Annuler')))
        : h('div', { class: 'stack', style: 'gap:6px;align-items:flex-start' },
            h('span', {}, resumeHoraires(horairesDe(w))),
            h('button', { type: 'button', class: 'linkbtn', 'aria-label': 'Modifier les horaires de ' + w.prenom + ' ' + w.nom,
              onClick: () => { gh.ed = w.id; gh.mt = null; gh.val = horairesDe(w); vueGestion(); } }, 'Modifier les horaires'),
            resumeMiTemps(w))),
      h('td', {}, h('span', { class: 'tag' }, w.actif ? 'Actif' : 'Désactivé')),
      h('td', {}, h('button', { type: 'button', class: w.actif ? 'rm' : 'secondary', style: 'min-height:44px',
        'aria-label': (w.actif ? 'Désactiver ' : 'Réactiver ') + w.prenom + ' ' + w.nom, onClick: () => basculerActif(w) }, w.actif ? 'Désactiver' : 'Réactiver')));
    return gh.mt && gh.mt.id === w.id && aFonction('mitemps') ? [ligneW, panneauMiTemps(w)] : [ligneW];
  });

  const nvNom = h('input', { id: 'nvNom', class: 'in', type: 'text' });
  const nvPrenom = h('input', { id: 'nvPrenom', class: 'in', type: 'text' });
  const nvAt = h('select', { id: 'nvAt', class: 'in' }, g.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  if (g.filtre !== 'tous') nvAt.value = g.filtre;
  const br = GH().brouillon;
  if (br) { nvNom.value = br.nom; nvPrenom.value = br.prenom; if (br.at) nvAt.value = br.at; GH().brouillon = null; }

  const blocTravailleurs = h('section', { class: 'card stack', 'aria-labelledby': 'g-trav' },
    h('h2', { id: 'g-trav' }, 'Travailleurs'),
    h('p', { class: 'muted' }, 'Un travailleur désactivé n’apparaît plus dans les saisies des moniteurs, mais son historique reste dans le tableau de bord. Rien n’est jamais supprimé.'),
    h('div', { class: 'row', style: 'justify-content:flex-start' },
      h('div', {}, h('label', { class: 'lbl', for: 'filtreAtelier' }, 'Atelier'), filtre),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:48px;font-weight:700' },
        h('input', { type: 'checkbox', checked: g.inactifs, style: 'width:22px;height:22px', onChange: (e) => { g.inactifs = e.target.checked; vueGestion(); } }),
        'Afficher les travailleurs désactivés'),
      h('div', {}, h('label', { class: 'lbl', for: 'rechTrav' }, 'Rechercher'),
        h('input', { id: 'rechTrav', class: 'in', type: 'search', autocomplete: 'off', placeholder: 'Nom ou prénom', value: GH().rech || '', style: 'min-width:240px',
          onInput: (e) => { GH().rech = e.target.value; GH().tout = false; vueGestion(); const i = document.getElementById('rechTrav'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } }))),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('caption', { class: 'sr' }, 'Liste des travailleurs'),
      h('thead', {}, h('tr', {}, h('th', {}, 'Nom'), h('th', {}, 'Prénom'), h('th', {}, 'Atelier'), h('th', {}, 'Horaires'), h('th', {}, 'État'), h('th', {}, 'Action'))),
      h('tbody', {}, lignes.length ? lignes : h('tr', {}, h('td', { colspan: '6' }, 'Aucun travailleur à afficher.'))))),
    liste.length > LIMITE_TRAV
      ? h('div', { class: 'row', style: 'justify-content:flex-start' },
          h('p', { class: 'muted', role: 'status' }, toutVoir ? liste.length + ' travailleurs affichés.' : LIMITE_TRAV + ' travailleurs affichés sur ' + liste.length + '.'),
          h('button', { type: 'button', class: 'secondary', onClick: () => { GH().tout = !toutVoir; vueGestion(); } }, toutVoir ? 'Réduire la liste' : 'Voir tout (' + liste.length + ')'))
      : null,
    h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
      h('h3', {}, 'Ajouter un travailleur'),
      h('div', { class: 'fields' },
        h('div', { style: 'flex:1 1 180px' }, h('label', { class: 'lbl', for: 'nvNom' }, 'Nom'), nvNom),
        h('div', { style: 'flex:1 1 180px' }, h('label', { class: 'lbl', for: 'nvPrenom' }, 'Prénom'), nvPrenom),
        h('div', { style: 'flex:1 1 200px' }, h('label', { class: 'lbl', for: 'nvAt' }, 'Atelier'), nvAt)),
      h('div', { class: 'stack', style: 'gap:8px' },
        h('span', { class: 'lbl' }, 'Horaires de travail'),
        h('p', { class: 'muted' }, 'Par défaut : journée entière du lundi au vendredi. Choisissez matin ou après-midi, ou « Ne travaille pas » pour les jours d’absence habituels.'),
        editeurHoraires(GH().nv, (v, rafraichir) => { GH().nv = v; if (rafraichir) { garderSaisieAjout(); vueGestion(); } }, 'nv')),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => ajouterTravailleur(nvNom, nvPrenom, nvAt) }, 'Ajouter le travailleur'))));

  // ----- Comptes
  const estSuper = S.profil.role === 'super_admin';
  const nomAtelier = Object.fromEntries(g.ateliers.map((a) => [a.id, a.nom]));
  const cpEmail = h('input', { id: 'cpEmail', class: 'in', type: 'email', autocomplete: 'off' });
  const cpRole = estSuper
    ? h('select', { id: 'cpRole', class: 'in' }, h('option', { value: 'moniteur' }, 'Moniteur'), h('option', { value: 'admin_esat' }, 'Administrateur de l’ESAT'))
    : null;
  const cpPrenom = h('input', { id: 'cpPrenom2', class: 'in', type: 'text', maxlength: '40', autocomplete: 'off' });
  const cpMdp = h('input', { id: 'cpMdp', class: 'in', type: 'text', autocomplete: 'off', style: 'max-width:340px' });
  const cpAt = h('select', { id: 'cpAt', class: 'in' }, g.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  const selecteurAtelierCompte = (c) => {
    const sel = h('select', { class: 'in', style: 'min-width:170px', disabled: g.occupe, 'aria-label': 'Atelier de ' + c.email, onChange: (e) => changerAtelierCompte(c, e.target.value) },
      (g.ateliers.some((a) => a.id === c.atelier_id) ? [] : [h('option', { value: '' }, '— Choisir un atelier —')]).concat(g.ateliers.map((a) => h('option', { value: a.id }, a.nom))));
    sel.value = g.ateliers.some((a) => a.id === c.atelier_id) ? c.atelier_id : '';
    return sel;
  };
  const lignesComptes = g.comptes.map((c) => h('tr', { class: c.actif ? '' : 'off' },
    h('td', {}, c.email),
    h('td', {}, ROLES[c.role] || c.role),
    h('td', {}, c.role !== 'moniteur' ? '—' : (estSuper && g.ateliers.length ? selecteurAtelierCompte(c) : (nomAtelier[c.atelier_id] || '—'))),
    h('td', {}, h('span', { class: 'tag' }, c.actif ? 'Actif' : 'Désactivé')),
    h('td', {}, c.id === S.user.id ? 'Vous' : h('div', { class: 'row', style: 'gap:8px;justify-content:flex-start' },
      h('button', { type: 'button', class: 'secondary', style: 'min-height:44px', disabled: g.occupe,
        'aria-label': 'Nouveau mot de passe pour ' + c.email, onClick: () => ouvrirReinit(c) }, 'Nouveau mot de passe'),
      h('button', { type: 'button', class: c.actif ? 'rm' : 'secondary', style: 'min-height:44px', disabled: g.occupe,
        'aria-label': (c.actif ? 'Désactiver l’accès de ' : 'Réactiver l’accès de ') + c.email, onClick: () => basculerCompte(c) }, c.actif ? 'Désactiver' : 'Réactiver')))));
  const rzMdp = h('input', { id: 'rzMdp', class: 'in', type: 'text', autocomplete: 'off', style: 'max-width:340px' });
  const formReinit = g.reinit
    ? h('div', { class: 'card stack', role: 'group', 'aria-labelledby': 'rz-titre', style: 'background:#fff;box-shadow:inset 0 0 0 1px var(--encre)' },
        h('h3', { id: 'rz-titre' }, 'Nouveau mot de passe pour ' + g.reinit.email),
        h('div', {}, h('label', { class: 'lbl', for: 'rzMdp' }, 'Mot de passe (' + MDP_MIN + ' caractères minimum)'), rzMdp),
        h('p', { class: 'muted' }, 'Laissez vide pour que Atelio en génère un automatiquement. L’ancien mot de passe ne fonctionnera plus.'),
        h('div', { class: 'row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'primary', disabled: g.occupe, onClick: () => nouveauMotDePasse(g.reinit, rzMdp) }, g.occupe ? 'Un instant…' : 'Enregistrer'),
          h('button', { type: 'button', class: 'secondary', disabled: g.occupe, onClick: () => { g.reinit = null; vueGestion(); } }, 'Annuler')))
    : null;
  const identifiants = g.identifiants
    ? h('div', { class: 'banner', role: 'status', style: 'flex-direction:column;align-items:flex-start' },
        h('p', {}, g.identifiants.titre),
        h('p', { style: 'font-size:17px' }, 'Adresse e-mail : ', h('strong', {}, g.identifiants.email)),
        h('p', { style: 'font-size:17px' }, 'Mot de passe temporaire : ', h('strong', { style: 'font-family:monospace;font-size:21px;letter-spacing:1px' }, g.identifiants.mdp)),
        h('p', { class: 'muted', style: 'font-weight:400' }, 'Ce mot de passe ne sera plus affiché. La personne devra en choisir un nouveau à sa première connexion.'),
        h('button', { type: 'button', class: 'secondary', onClick: copierIdentifiants }, 'Copier le message à envoyer'))
    : null;
  const blocComptes = h('section', { class: 'card stack', 'aria-labelledby': 'g-comptes' },
    h('h2', { id: 'g-comptes' }, 'Comptes (accès à Atelio)'),
    h('p', { class: 'muted' }, 'Seules les personnes ajoutées ici peuvent se connecter. Un moniteur ne voit et ne remplit que son atelier.' + (estSuper ? ' Vous pouvez changer l’atelier d’un moniteur directement dans la colonne « Atelier ».' : '')),
    g.msgCompte ? h('p', { class: 'ok', role: 'status' }, g.msgCompte) : null,
    g.errCompte ? h('p', { class: 'err', role: 'alert' }, g.errCompte) : null,
    identifiants,
    formReinit,
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('caption', { class: 'sr' }, 'Liste des comptes'),
      h('thead', {}, h('tr', {}, h('th', {}, 'Adresse e-mail'), h('th', {}, 'Rôle'), h('th', {}, 'Atelier'), h('th', {}, 'État'), h('th', {}, 'Actions'))),
      h('tbody', {}, lignesComptes.length ? lignesComptes : h('tr', {}, h('td', { colspan: '5' }, 'Aucun compte pour l’instant.'))))),
    h('div', { class: 'stack', style: 'border-top:1px solid #d3d3d8;padding-top:18px' },
      h('h3', {}, 'Créer un accès'),
      h('div', { class: 'fields' },
        h('div', { style: 'flex:2 1 260px' }, h('label', { class: 'lbl', for: 'cpEmail' }, 'Adresse e-mail'), cpEmail),
        h('div', { style: 'flex:1 1 180px' }, h('label', { class: 'lbl', for: 'cpPrenom2' }, 'Prénom (facultatif)'), cpPrenom),
        cpRole ? h('div', { style: 'flex:1 1 200px' }, h('label', { class: 'lbl', for: 'cpRole' }, 'Rôle'), cpRole) : null,
        h('div', { style: 'flex:1 1 200px' }, h('label', { class: 'lbl', for: 'cpAt' }, estSuper ? 'Atelier (pour un moniteur)' : 'Atelier du moniteur'), cpAt)),
      h('div', {}, h('label', { class: 'lbl', for: 'cpMdp' }, 'Mot de passe (facultatif, ' + MDP_MIN + ' caractères minimum)'), cpMdp),
      h('div', {}, h('button', { type: 'button', class: 'primary', disabled: g.occupe, onClick: () => creerCompte(cpEmail, cpRole, cpAt, cpMdp, cpPrenom) },
        g.occupe ? 'Un instant…' : 'Créer l’accès')),
      h('p', { class: 'muted' }, 'Aucun e-mail n’est envoyé : vous choisissez le mot de passe (ou laissez le champ vide pour qu’Atelio en génère un), puis vous le transmettez à la personne. Chaque personne choisira son propre mot de passe à sa première connexion.')));

  // ----- Import
  let apercu = null;
  if (g.import) {
    const L = g.import.lignes;
    const n = (e) => L.filter((l) => l.etat === e).length;
    const aImporter = n('nouveau');
    const nbAteliers = new Set(L.filter((l) => l.etat === 'nouveau' && l.nouvelAtelier).map((l) => norm(l.atelier))).size;
    const etiquette = (l) => (l.etat === 'nouveau' ? (l.nouvelAtelier ? 'À importer (nouvel atelier)' : 'À importer')
      : l.etat === 'doublon' ? 'Déjà présent : ignoré' : 'Incomplet : ignoré');
    apercu = h('div', { class: 'stack' },
      h('p', { style: 'font-weight:700;font-size:18px' }, 'Fichier « ' + g.import.fichier + ' » : ' + L.length + ' ligne(s) lue(s)'),
      h('p', {}, aImporter + ' à importer' + (nbAteliers ? ' (dont ' + nbAteliers + ' nouvel(s) atelier(s) à créer)' : '') + ' · ' + n('doublon') + ' déjà présent(s) · ' + n('incomplet') + ' incomplète(s)'),
      h('div', { class: 'scroll', style: 'max-height:360px;overflow-y:auto' }, h('table', { class: 'tbl' },
        h('caption', { class: 'sr' }, 'Aperçu de l’import'),
        h('thead', {}, h('tr', {}, h('th', {}, 'Atelier'), h('th', {}, 'Nom'), h('th', {}, 'Prénom'), h('th', {}, 'Résultat'))),
        h('tbody', {}, L.map((l) => h('tr', { class: l.etat === 'nouveau' ? '' : 'off' },
          h('td', {}, l.atelier), h('td', {}, l.nom), h('td', {}, l.prenom), h('td', {}, h('span', { class: 'tag' }, etiquette(l)))))))),
      h('div', { class: 'row', style: 'justify-content:flex-start' },
        h('button', { type: 'button', class: 'primary', disabled: aImporter === 0 || g.occupe, onClick: confirmerImport },
          g.occupe ? 'Import en cours…' : 'Importer ' + aImporter + ' travailleur(s)'),
        h('button', { type: 'button', class: 'secondary', disabled: g.occupe, onClick: () => { g.import = null; vueGestion(); } }, 'Annuler')));
  }

  const blocImport = h('section', { class: 'card stack', 'aria-labelledby': 'g-import' },
    h('h2', { id: 'g-import' }, 'Importer une liste depuis Excel'),
    h('p', { class: 'muted' }, 'Votre fichier doit avoir trois colonnes : Atelier, Nom, Prénom. Les ateliers qui n’existent pas encore sont créés, et les personnes déjà présentes sont ignorées.'),
    h('div', { class: 'row', style: 'justify-content:flex-start' },
      h('button', { type: 'button', class: 'secondary', onClick: telechargerModele }, 'Télécharger le modèle Excel'),
      h('div', {}, h('label', { class: 'lbl', for: 'fichierImport' }, 'Choisir mon fichier (.xlsx ou .csv)'),
        h('input', { id: 'fichierImport', type: 'file', accept: '.xlsx,.xls,.csv', class: 'in', onChange: (e) => lireFichier(e.target.files[0]) }))),
    apercu);

  render(pageAvec([
    S.profil.role === 'super_admin'
      ? h('div', {}, h('button', { type: 'button', class: 'secondary', onClick: () => chargerAdmin(g.esatId) }, '‹ Retour à l’espace éditeur'))
      : navAdminEsat('gestion'),
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, g.esat), h('h1', {}, 'Gérer l’ESAT')),
    g.err ? h('p', { class: 'err', role: 'alert' }, g.err) : null,
    g.msg ? h('p', { class: 'ok', role: 'status' }, g.msg) : null,
    S.profil.role === 'admin_esat' && aFonction('messages') ? blocMessages(() => chargerGestion(true)) : null,
    blocAteliers, blocTravailleurs, blocComptes, blocImport
  ], true));
}

// ---------------------------------------------------------------------
// REPORTING (administrateur d'ESAT) + CLÔTURE DE MOIS
// ---------------------------------------------------------------------
const SVGNS = 'http://www.w3.org/2000/svg';
const NEUTRE = '#8a8e99';                 // gris des repères (barres « contexte »)
const MOIS_COURTS_NB = 6;                 // le reporting regarde les 6 derniers mois

function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const nf = (n, d) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const pct = (x, d) => nf(x * 100, d || 0) + ' %';
const cleMois = (a, m) => a + '-' + String(m + 1).padStart(2, '0');
const premierDuMois = (a, m) => isoJour(a, m, 1);
function jourCourt(iso) { return dateDepuisISO(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); }
function moisCourt(a, m, avecAnnee) {
  const t = new Date(a, m, 1).toLocaleDateString('fr-FR', { month: 'short' });
  return avecAnnee ? t + ' ' + String(a).slice(2) : t;
}
function minuscule(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
function texteSurFond(hex) { return contrasteBlanc(couleurSure(hex)) >= 4.5 ? '#ffffff' : '#17191c'; }

// Échelle « propre » : arrondit le maximum et choisit un pas lisible (0, 5, 10, 20...)
function echelle(max) {
  if (!(max > 0)) return { max: 4, pas: 1 };
  const brut = max / 4;
  const p = Math.pow(10, Math.floor(Math.log10(brut)));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= brut) || 10 * p;
  return { max: Math.ceil(max / pas) * pas, pas };
}

// Rectangle dont seul le bout « donnée » est arrondi (4 px) ; la base reste droite.
function rectBout(x, y, w, hh, cote) {
  const r = Math.max(0, Math.min(4, w / 2, hh / 2));
  if (hh <= 0 || w <= 0) return '';
  if (cote === 'haut') return `M${x},${y + hh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh}Z`;
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh - r}Q${x + w},${y + hh} ${x + w - r},${y + hh}H${x}Z`; // « droite »
}

// --- Zone de graphique : redessinée quand la largeur change, avec une bulle d'information
function graphique(dessiner, description) {
  const boite = h('div', { class: 'gr', role: 'group', 'aria-label': description });
  const bulle = h('div', { class: 'bulle', hidden: true, 'aria-hidden': 'true' });
  let largeur = 0;
  const outils = {
    montrer(x, y, titre, lignes, phrase) {
      bulle.replaceChildren(h('div', { class: 'bulle-t' }, titre),
        ...(lignes || []).map((l) => h('div', { class: 'bulle-l' },
          l.couleur ? h('i', { style: 'background:' + l.couleur }) : null,
          h('strong', {}, l.valeur), h('span', {}, ' ' + l.libelle))),
        phrase ? h('div', { class: 'bulle-p' }, phrase) : null);
      bulle.hidden = false;
      const bw = bulle.offsetWidth || 160;
      const W = boite.clientWidth || largeur;
      bulle.style.left = Math.max(0, Math.min(W - bw, x > W * 0.6 ? x - bw - 12 : x + 12)) + 'px';
      bulle.style.top = Math.max(0, y - 10) + 'px';
    },
    cacher() { bulle.hidden = true; }
  };
  const tracer = (force) => {
    const w = Math.max(300, Math.floor(boite.clientWidth || 640));
    if (!force && w === largeur) return;
    largeur = w;
    boite.replaceChildren(dessiner(w, outils), bulle);
  };
  tracer(true);
  if (window.ResizeObserver) new ResizeObserver(() => tracer(false)).observe(boite);
  return boite;
}

// Rend une marque sensible au survol ET au clavier
function sensible(el, montrer, outils) {
  el.setAttribute('tabindex', '0');
  const echelle = () => { const sv = el.closest('svg'); const r = sv.getBoundingClientRect(); return r.width && sv.clientWidth ? r.width / sv.clientWidth : 1; };   // tient compte du zoom de la page
  const bord = () => { const b = el.getBoundingClientRect(), p = el.closest('svg').getBoundingClientRect(), k = echelle(); return [(b.left - p.left + b.width / 2) / k, (b.top - p.top) / k]; };
  el.addEventListener('pointermove', (e) => { const p = el.closest('svg').getBoundingClientRect(), k = echelle(); montrer((e.clientX - p.left) / k, (e.clientY - p.top) / k); });
  el.addEventListener('pointerleave', outils.cacher);
  el.addEventListener('focus', () => { const [x, y] = bord(); montrer(x, y); });
  el.addEventListener('blur', outils.cacher);
}

function legendeStatuts(liste) {
  return h('div', { class: 'leg' }, liste.map((s) =>
    h('span', { class: 'leg-i' }, h('i', { style: 'background:' + couleurSure(s.couleur) }), s.code + ' · ' + s.nom)));
}

function donnees(entetes, lignes) {
  return h('details', { class: 'donnees' }, h('summary', {}, 'Voir les données en tableau'),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, entetes.map((t) => h('th', {}, t)))),
      h('tbody', {}, lignes.map((l) => h('tr', {}, l.map((c) => h('td', {}, c))))))));
}

// ---------------------------------------------------------------------
// Les 5 graphiques
// ---------------------------------------------------------------------
const M = { g: 46, d: 20, h: 22, b: 30 };

function axeY(svg, w, hauteur, echel, format) {
  const y = (v) => M.h + (hauteur - M.h - M.b) * (1 - v / echel.max);
  for (let v = 0; v <= echel.max + 1e-9; v += echel.pas) {
    svg.append(sv('line', { x1: M.g, x2: w - M.d, y1: y(v), y2: y(v), class: v === 0 ? 'gx base' : 'gx' }));
    svg.append(sv('text', { x: M.g - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'ax' }, format ? format(v) : nf(v, echel.pas < 1 ? 1 : 0)));
  }
  return y;
}

// 1. Taux de présence mois par mois (ligne)
function grapheTendance(r) {
  const serie = r.mois6.map((x) => ({ x, v: x.taux }));
  const connus = serie.filter((p) => p.v != null);
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const lo = connus.length ? Math.max(0, Math.floor((Math.min(...connus.map((p) => p.v)) * 100 - 6) / 10) * 10) : 0;
    const e = { max: 100 - lo, pas: (100 - lo) <= 20 ? 5 : 10 };
    const yy = (v) => M.h + (H - M.h - M.b) * (1 - (v * 100 - lo) / e.max);
    for (let v = lo; v <= 100; v += e.pas) {
      const py = yy(v / 100);
      svg.append(sv('line', { x1: M.g, x2: w - M.d, y1: py, y2: py, class: v === lo ? 'gx base' : 'gx' }));
      svg.append(sv('text', { x: M.g - 8, y: py + 4, 'text-anchor': 'end', class: 'ax' }, v + ' %'));
    }
    const bande = (w - M.g - M.d) / serie.length;
    const px = (i) => M.g + bande * (i + 0.5);
    serie.forEach((p, i) => svg.append(sv('text', { x: px(i), y: H - 8, 'text-anchor': 'middle', class: 'ax' }, moisCourt(p.x.a, p.x.m, p.x.m === 0 || i === 0))));
    const chemin = [];
    let ouvert = false;
    serie.forEach((p, i) => { if (p.v == null) { ouvert = false; return; } chemin.push((ouvert ? 'L' : 'M') + px(i) + ',' + yy(p.v)); ouvert = true; });
    const vert = couleurSure(r.couleurP);
    if (chemin.length) svg.append(sv('path', { d: chemin.join(''), fill: 'none', stroke: vert, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    const repere = sv('line', { y1: M.h, y2: H - M.b, class: 'cross', visibility: 'hidden' });
    svg.append(repere);
    serie.forEach((p, i) => {
      if (p.v == null) return;
      const dernier = i === serie.length - 1 || serie.slice(i + 1).every((q) => q.v == null);
      const sel = i === r.idxMois;
      svg.append(sv('circle', { cx: px(i), cy: yy(p.v), r: sel ? 6 : 4.5, fill: vert, stroke: '#fff', 'stroke-width': 2 }));
      if (dernier || sel) svg.append(sv('text', { x: px(i), y: yy(p.v) - 12, 'text-anchor': 'middle', class: 'val' }, pct(p.v, 0)));
    });
    const survol = (i) => {
      const p = serie[i]; const x = px(i);
      repere.setAttribute('x1', x); repere.setAttribute('x2', x); repere.setAttribute('visibility', 'visible');
      const m = p.x;
      o.montrer(x, p.v == null ? H / 2 : yy(p.v), libelleMois(m.a, m.m), p.v == null
        ? [{ valeur: '—', libelle: 'aucune saisie' }]
        : [{ couleur: vert, valeur: pct(p.v, 1), libelle: 'de présence' }, { valeur: nf(m.presents), libelle: 'présents sur ' + nf(m.saisies) + ' saisies' }],
      p.v == null ? 'Aucune présence n’a été saisie ce mois-là.'
        : 'En ' + minuscule(libelleMois(m.a, m.m)) + ', ' + nf(m.presents) + ' journées de présence sur ' + nf(m.saisies) + ' journées renseignées : le taux de présence est de ' + pct(p.v, 1) + '.');
    };
    const zone = sv('rect', { x: M.g, y: 0, width: w - M.g - M.d, height: H - M.b, fill: 'transparent' });
    zone.addEventListener('pointermove', (ev) => {
      const b = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(serie.length - 1, Math.floor(((ev.clientX - b.left) / ((b.width && svg.clientWidth) ? b.width / svg.clientWidth : 1) - M.g) / bande)));
      survol(i);
    });
    zone.addEventListener('pointerleave', () => { repere.setAttribute('visibility', 'hidden'); o.cacher(); });
    svg.append(zone);
    serie.forEach((p, i) => {
      if (p.v == null) return;
      const cible = sv('circle', { cx: px(i), cy: yy(p.v), r: 14, fill: 'transparent', tabindex: 0, 'aria-label': libelleMois(p.x.a, p.x.m) + ' : ' + pct(p.v, 1) });
      cible.addEventListener('focus', () => survol(i));
      cible.addEventListener('blur', () => { repere.setAttribute('visibility', 'hidden'); o.cacher(); });
      svg.append(cible);
    });
    return svg;
  }, 'Taux de présence sur les six derniers mois : ' + r.mois6.map((x) => libelleMois(x.a, x.m) + ' ' + (x.taux == null ? 'sans saisie' : pct(x.taux, 0))).join(', '));
}

// 2. Absences par motif, mois par mois (colonnes empilées)
function grapheAbsencesMois(r) {
  const mots = r.statutsAbs;
  const totaux = r.mois6.map((x) => mots.reduce((t, s) => t + (x.cpt[s.id] || 0), 0));
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const e = echelle(Math.max(...totaux, 0));
    const y = axeY(svg, w, H, e);
    const bande = (w - M.g - M.d) / r.mois6.length;
    const lc = Math.min(24, bande * 0.5);
    r.mois6.forEach((x, i) => {
      const cx = M.g + bande * (i + 0.5);
      svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, moisCourt(x.a, x.m, x.m === 0 || i === 0)));
      const segs = mots.map((s) => ({ s, n: x.cpt[s.id] || 0 })).filter((q) => q.n > 0);
      let bas = y(0);
      segs.forEach((q, k) => {
        const yh = y(segs.slice(0, k + 1).reduce((t, z) => t + z.n, 0));
        const hh = Math.max(1, bas - yh - (k < segs.length - 1 ? 2 : 0));
        const dernier = k === segs.length - 1;
        const fond = couleurSure(q.s.couleur);
        const el = dernier
          ? sv('path', { d: rectBout(cx - lc / 2, bas - hh, lc, hh, 'haut'), fill: fond })
          : sv('rect', { x: cx - lc / 2, y: bas - hh, width: lc, height: hh, fill: fond });
        sensible(el, (px, py) => o.montrer(px, py, libelleMois(x.a, x.m), segs.map((z) => ({ couleur: couleurSure(z.s.couleur), valeur: nf(z.n), libelle: z.s.nom + (z.s === q.s ? ' ◂' : '') }))
          .concat([{ valeur: nf(totaux[i]), libelle: 'jours d’absence au total' }]),
          'En ' + minuscule(libelleMois(x.a, x.m)) + ', « ' + q.s.nom + ' » représente ' + nf(q.n) + ' jour' + (q.n > 1 ? 's' : '') + ' d’absence sur ' + nf(totaux[i]) + ' au total.'), o);
        el.setAttribute('aria-label', libelleMois(x.a, x.m) + ' : ' + q.s.nom + ', ' + q.n);
        svg.append(el);
        if (hh >= 16 && q.s.code.length <= 2) svg.append(sv('text', { x: cx, y: bas - hh / 2 + 4, 'text-anchor': 'middle', class: 'seg', fill: texteSurFond(fond), 'pointer-events': 'none' }, q.s.code));
        bas = bas - hh - 2;
      });
      if (totaux[i] > 0) svg.append(sv('text', { x: cx, y: y(totaux[i]) - 8, 'text-anchor': 'middle', class: 'val' }, nf(totaux[i])));
    });
    return svg;
  }, 'Jours d’absence par motif sur six mois : ' + r.mois6.map((x, i) => libelleMois(x.a, x.m) + ' ' + totaux[i]).join(', '));
}

// 3. Taux de présence jour par jour dans le mois (colonnes)
function grapheJours(r) {
  const j = r.jours;
  const vert = couleurSure(r.couleurP);
  const orange = couleurSure(r.couleurA);
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const y = axeY(svg, w, H, { max: 100, pas: 25 }, (v) => v + ' %');
    const bande = (w - M.g - M.d) / Math.max(j.length, 1);
    const lc = Math.max(4, Math.min(24, bande * 0.62));
    const creux = j.length > 2 ? j.reduce((a, b) => (b.taux < a.taux ? b : a)) : null;
    const emphase = creux && creux.taux < 1 && j.some((q) => q.taux > creux.taux) ? creux : null;
    const pasEtiq = bande >= 22 ? 1 : (bande >= 12 ? 2 : 5);
    j.forEach((q, i) => {
      const cx = M.g + bande * (i + 0.5);
      if (i % pasEtiq === 0 || i === j.length - 1) svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, String(+q.iso.slice(8))));
      const hh = Math.max(2, y(0) - y(q.taux * 100));
      const el = sv('path', { d: rectBout(cx - lc / 2, y(0) - hh, lc, hh, 'haut'), fill: q === emphase ? orange : vert });
      sensible(el, (px, py) => o.montrer(px, py, jourCourt(q.iso), [
        { couleur: vert, valeur: pct(q.taux, 0), libelle: 'de présence' },
        { valeur: nf(q.presents) + ' / ' + nf(q.saisies), libelle: 'présents / renseignés' }],
        'Le ' + jourCourt(q.iso) + ', ' + nf(q.presents) + ' personne' + (q.presents > 1 ? 's étaient présentes' : ' était présente') + ' sur ' + nf(q.saisies) + ' renseignée' + (q.saisies > 1 ? 's' : '') + ' : ' + pct(q.taux, 0) + ' de présence.'), o);
      el.setAttribute('aria-label', jourCourt(q.iso) + ' : ' + pct(q.taux, 0));
      svg.append(el);
    });
    return svg;
  }, 'Taux de présence jour par jour en ' + libelleMois(r.annee, r.mois));
}

// 4. Comparaison des ateliers (barres horizontales à 100 %)
function grapheAteliers(r) {
  const liste = r.ateliersStats;
  const lignes = [{ s: r.statutP }].concat(r.statutsAbs.map((s) => ({ s })));
  return graphique((w, o) => {
    const pas = 40; const bh = 20; const G = 170; const D = 70;
    const H = liste.length * pas + 10;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const largeur = Math.max(40, w - G - D);
    liste.forEach((a, i) => {
      const y0 = 5 + i * pas + (pas - bh) / 2;
      const nom = a.nom.length > 23 ? a.nom.slice(0, 22) + '…' : a.nom;
      svg.append(sv('text', { x: G - 12, y: y0 + bh / 2 + 4, 'text-anchor': 'end', class: 'ax lab' }, nom, sv('title', {}, a.nom)));
      if (a.saisies === 0) {
        svg.append(sv('rect', { x: G, y: y0, width: largeur, height: bh, rx: 4, fill: 'var(--brume)' }));
        svg.append(sv('text', { x: G + 10, y: y0 + bh / 2 + 4, class: 'ax' }, 'Aucune saisie ce mois-ci'));
        return;
      }
      const segs = lignes.map((l) => ({ s: l.s, n: a.cpt[l.s.id] || 0 })).filter((q) => q.n > 0);
      let x = G;
      segs.forEach((q, k) => {
        const part = q.n / a.saisies;
        const lw = Math.max(1, part * largeur - (k < segs.length - 1 ? 2 : 0));
        const fond = couleurSure(q.s.couleur);
        const el = k === segs.length - 1
          ? sv('path', { d: rectBout(x, y0, lw, bh, 'droite'), fill: fond })
          : sv('rect', { x, y: y0, width: lw, height: bh, fill: fond });
        sensible(el, (px, py) => o.montrer(px, py, a.nom, [{ couleur: fond, valeur: nf(q.n) + ' (' + pct(part, 0) + ')', libelle: q.s.nom }, { valeur: nf(a.saisies), libelle: 'saisies au total' }],
          'Dans l’atelier ' + a.nom + ', « ' + q.s.nom + ' » représente ' + nf(q.n) + ' journée' + (q.n > 1 ? 's' : '') + ' sur ' + nf(a.saisies) + ' renseignées, soit ' + pct(part, 0) + '.'), o);
        el.setAttribute('aria-label', a.nom + ' : ' + q.s.nom + ' ' + pct(part, 0));
        svg.append(el);
        if (lw >= 40) svg.append(sv('text', { x: x + lw / 2, y: y0 + bh / 2 + 4, 'text-anchor': 'middle', class: 'seg', fill: texteSurFond(fond), 'pointer-events': 'none' }, pct(part, 0)));
        x += part * largeur;
      });
      svg.append(sv('text', { x: w - D + 14, y: y0 + bh / 2 + 5, class: 'val' }, pct(a.taux, 0)));
    });
    return svg;
  }, 'Répartition des statuts par atelier en ' + libelleMois(r.annee, r.mois));
}

// 5. Absences selon le jour de la semaine (emphase : le jour le plus touché)
function grapheSemaine(r) {
  const s = r.semaine;
  const orange = couleurSure(r.couleurA);
  const maxi = s.length ? s.reduce((a, b) => (b.taux > a.taux ? b : a)) : null;
  const pointe = maxi && maxi.taux > 0 && s.filter((q) => q.taux < maxi.taux).length > 0 ? maxi : null;
  return graphique((w, o) => {
    const H = 230;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const e = echelle(Math.max(...s.map((q) => q.taux * 100), 0));
    const y = axeY(svg, w, H, e, (v) => nf(v) + ' %');
    const bande = (w - M.g - M.d) / Math.max(s.length, 1);
    const lc = Math.min(24, bande * 0.45);
    s.forEach((q, i) => {
      const cx = M.g + bande * (i + 0.5);
      svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, q.nom));
      const hh = Math.max(2, y(0) - y(q.taux * 100));
      const fond = q === pointe ? orange : NEUTRE;
      const el = sv('path', { d: rectBout(cx - lc / 2, y(0) - hh, lc, hh, 'haut'), fill: fond });
      sensible(el, (px, py) => o.montrer(px, py, q.long, [
        { couleur: fond, valeur: pct(q.taux, 1), libelle: 'd’absence' },
        { valeur: nf(q.abs) + ' / ' + nf(q.saisies), libelle: 'absences / saisies' }],
        'Sur six mois, les ' + minuscule(q.long) + 's comptent ' + nf(q.abs) + ' absence' + (q.abs > 1 ? 's' : '') + ' sur ' + nf(q.saisies) + ' journées renseignées : ' + pct(q.taux, 1) + ' d’absence.'), o);
      el.setAttribute('aria-label', q.long + ' : ' + pct(q.taux, 1) + ' d’absence');
      svg.append(el);
      svg.append(sv('text', { x: cx, y: y(q.taux * 100) - 8, 'text-anchor': 'middle', class: 'val' }, pct(q.taux, 0)));
    });
    return svg;
  }, 'Taux d’absence selon le jour de la semaine, sur six mois');
}

// Petite courbe d'évolution dans une tuile
function miniCourbe(valeurs, couleur) {
  const pts = valeurs.map((v, i) => ({ v, i })).filter((p) => p.v != null);
  if (pts.length < 2) return null;
  const lo = Math.min(...pts.map((p) => p.v)); const hi = Math.max(...pts.map((p) => p.v));
  const W = 110; const Hh = 30;
  const px = (i) => 4 + (W - 8) * i / (valeurs.length - 1);
  const py = (v) => hi === lo ? Hh / 2 : 4 + (Hh - 8) * (1 - (v - lo) / (hi - lo));
  const dernier = pts[pts.length - 1];
  return sv('svg', { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}`, class: 'mini', 'aria-hidden': 'true' },
    sv('path', { d: pts.map((p, k) => (k ? 'L' : 'M') + px(p.i) + ',' + py(p.v)).join(''), fill: 'none', stroke: '#c3c5cc', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    sv('circle', { cx: px(dernier.i), cy: py(dernier.v), r: 4, fill: couleur, stroke: '#fff', 'stroke-width': 2 }));
}

// ---------------------------------------------------------------------
// Chargement + calculs
// ---------------------------------------------------------------------
async function chargerReporting(choix) {
  const p = S.profil;
  await chargerPeriodesH();
  const ancien = S.r || {};
  const now = new Date();
  let annee = choix && choix.annee != null ? choix.annee : (ancien.annee != null ? ancien.annee : now.getFullYear());
  let mois = choix && choix.mois != null ? choix.mois : (ancien.mois != null ? ancien.mois : now.getMonth());
  if (annee > now.getFullYear() || (annee === now.getFullYear() && mois > now.getMonth())) { annee = now.getFullYear(); mois = now.getMonth(); }
  const debutDt = new Date(annee, mois - (MOIS_COURTS_NB - 1), 1);
  const debut = premierDuMois(debutDt.getFullYear(), debutDt.getMonth());
  const fin = isoJour(annee, mois, nbJours(annee, mois));

  render(pageAvec([h('div', { class: 'noprint' }, navPrincipale('reporting')), h('p', { class: 'muted' }, 'Calcul des graphiques…')], true));
  const [e, at, st, tr, va, cl, fe] = await Promise.all([
    sb.from('esats').select('nom').eq('id', p.esat_id).maybeSingle(),
    sb.from('ateliers').select('id, nom').eq('esat_id', p.esat_id).order('nom'),
    sb.from('statuts').select('*').order('ordre').order('code'),
    sb.from('travailleurs').select('*').order('prenom'),
    toutLire(() => sb.from('journees_validees').select('atelier_id, jour').gte('jour', debut).lte('jour', fin).order('jour').order('atelier_id')),
    sb.from('mois_clotures').select('mois, cloture_le'),
    sb.from('jours_fermes').select('jour, motif').gte('jour', isoJour(annee, mois, 1)).lte('jour', fin)
  ]);
  const pr = await toutLire(() => sb.from('presences').select(colsPresences('id, travailleur_id, jour, statut_id')).gte('jour', debut).lte('jour', fin).order('id'));
  const prevision = aFonction('cantine') ? await chargerPrevisionRepas() : null;
  const ko = [e, at, st, tr, va, pr].find((x) => x.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);

  const clotures = {};
  (cl.data || []).forEach((x) => { clotures[String(x.mois).slice(0, 10)] = x.cloture_le || true; });
  S.r = {
    annee, mois, esat: e.data ? e.data.nom : '', ateliers: at.data, statuts: st.data, travailleurs: tr.data,
    validees: va.data, presences: pr.data, prevision, clotures, fermes: mapFermes(fe && !fe.error ? fe.data : [], [annee]), clotureIndispo: !!cl.error,
    confirmer: null, err: '', msg: ''
  };
  vueReporting();
}

function calculerReporting(r) {
  const parId = Object.fromEntries(r.statuts.map((s) => [s.id, s]));
  const statutP = r.statuts.find((s) => estDefaut(s, 'P')) || r.statuts[0];
  const statutA = r.statuts.find((s) => estDefaut(s, 'A'));
  const idsP = idsPresence(r.statuts);
  const statutsAbs = r.statuts.filter((s) => !idsP.has(s.id));
  const atelierDe = Object.fromEntries(r.travailleurs.map((w) => [w.id, w.atelier_id]));
  const persDe = Object.fromEntries(r.travailleurs.map((w) => [w.id, w]));

  const mois6 = Array.from({ length: MOIS_COURTS_NB }, (_, i) => {
    const dt = new Date(r.annee, r.mois - (MOIS_COURTS_NB - 1) + i, 1);
    return { a: dt.getFullYear(), m: dt.getMonth(), cle: cleMois(dt.getFullYear(), dt.getMonth()), saisies: 0, presents: 0, repas: 0, prime: 0, nbPrime: 0, cpt: {}, jours: new Set(), taux: null };
  });
  const primeStat = primesParStatut(r.statuts);      // { id du statut : montant par journée }
  const parPrime = {}; const atePrime = {}; const benef = new Set();
  const parCle = Object.fromEntries(mois6.map((x) => [x.cle, x]));
  const cible = cleMois(r.annee, r.mois);
  const jours = {}; const ateStat = {}; const persStat = {};
  const semBrut = Array.from({ length: 7 }, () => ({ saisies: 0, abs: 0 }));

  r.presences.forEach((p) => {
    const s = parId[p.statut_id];
    const k = String(p.jour).slice(0, 7);
    const mm = parCle[k];
    if (!s || !mm) return;
    const estP = idsP.has(p.statut_id);
    mm.saisies++; if (estP) mm.presents++;
    if (estP && p.cantine === true) mm.repas++;
    mm.cpt[s.id] = (mm.cpt[s.id] || 0) + 1;
    const mont = primeStat[s.id] || 0;
    if (mont) { mm.prime += mont; mm.nbPrime++; }
    mm.jours.add(p.jour);
    const g = dateDepuisISO(p.jour).getDay();
    semBrut[g].saisies++; if (!estP) semBrut[g].abs++;
    if (k !== cible) return;
    const j = jours[p.jour] || (jours[p.jour] = { iso: p.jour, saisies: 0, presents: 0, repas: 0 });
    j.saisies++; if (estP) j.presents++;
    if (estP && p.cantine === true) j.repas++;
    const at = atelierDe[p.travailleur_id];
    const a = ateStat[at] || (ateStat[at] = { saisies: 0, presents: 0, cpt: {} });
    a.saisies++; if (estP) a.presents++; a.cpt[s.id] = (a.cpt[s.id] || 0) + 1;
    if (mont) {
      const q = parPrime[s.id] || (parPrime[s.id] = { jours: 0, montant: 0 });
      q.jours++; q.montant += mont; benef.add(p.travailleur_id); atePrime[at] = (atePrime[at] || 0) + mont;
    }
    if (!estP) {
      const q = persStat[p.travailleur_id] || (persStat[p.travailleur_id] = { abs: 0, cpt: {} });
      q.abs++; q.cpt[s.id] = (q.cpt[s.id] || 0) + 1;
    }
  });
  mois6.forEach((x) => { x.taux = x.saisies ? x.presents / x.saisies : null; x.prime = arrondi2(x.prime); });
  const idxMois = mois6.length - 1;
  const courant = mois6[idxMois]; const precedent = mois6[idxMois - 1];

  const listeJours = Object.values(jours).sort((a, b) => a.iso.localeCompare(b.iso)).map((j) => ({ ...j, taux: j.presents / j.saisies }));

  // Ateliers : taux et saisie validée
  const valides = new Set(r.validees.filter((v) => String(v.jour).slice(0, 7) === cible).map((v) => v.atelier_id + '|' + v.jour));
  const joursActifs = Object.keys(jours).sort();
  const ateliersStats = r.ateliers.map((a) => {
    const s = ateStat[a.id] || { saisies: 0, presents: 0, cpt: {} };
    const effectif = r.travailleurs.filter((w) => w.atelier_id === a.id && w.actif).length;
    const attendues = effectif > 0 ? joursActifs : [];
    const nonValidees = attendues.filter((j) => !valides.has(a.id + '|' + j));
    return { id: a.id, nom: a.nom, effectif, saisies: s.saisies, presents: s.presents, cpt: s.cpt, taux: s.saisies ? s.presents / s.saisies : null, attendues: attendues.length, nonValidees: nonValidees.length };
  }).sort((a, b) => (b.taux == null ? -1 : b.taux) - (a.taux == null ? -1 : a.taux) || a.nom.localeCompare(b.nom, 'fr'));
  const attendues = ateliersStats.reduce((t, a) => t + a.attendues, 0);
  const nonValidees = ateliersStats.reduce((t, a) => t + a.nonValidees, 0);

  // Jours de semaine
  const ordre = [[1, 'lun.', 'Lundi'], [2, 'mar.', 'Mardi'], [3, 'mer.', 'Mercredi'], [4, 'jeu.', 'Jeudi'], [5, 'ven.', 'Vendredi'], [6, 'sam.', 'Samedi'], [0, 'dim.', 'Dimanche']];
  const semaine = ordre.filter(([g]) => g >= 1 && g <= 5 || semBrut[g].saisies > 0)
    .map(([g, nom, long]) => ({ nom, long, saisies: semBrut[g].saisies, abs: semBrut[g].abs, taux: semBrut[g].saisies ? semBrut[g].abs / semBrut[g].saisies : 0 }));

  // Travailleurs à suivre
  const suivi = Object.entries(persStat).map(([id, q]) => {
    const w = persDe[id]; if (!w) return null;
    const dom = Object.entries(q.cpt).sort((a, b) => b[1] - a[1])[0];
    const ate = r.ateliers.find((a) => a.id === w.atelier_id);
    const sDom = dom ? parId[dom[0]] : null;
    return { nom: w.prenom + ' ' + w.nom, atelier: ate ? ate.nom : '', abs: q.abs, motif: sDom ? (sDom === statutA ? 'Non précisé' : sDom.nom) : '' };
  }).filter(Boolean).sort((a, b) => b.abs - a.abs || a.nom.localeCompare(b.nom, 'fr')).slice(0, 6);

  // Jours du lundi au vendredi sans aucune saisie (déjà passés)
  const auj = aujourdhuiISO();
  const sansSaisie = [];
  for (let j = 1; j <= nbJours(r.annee, r.mois); j++) {
    const iso = isoJour(r.annee, r.mois, j);
    const g = new Date(r.annee, r.mois, j).getDay();
    if (iso < auj && g >= 1 && g <= 5 && !jours[iso] && !(r.fermes && r.fermes[iso])) sansSaisie.push(iso);
  }

  const now = new Date();
  const termine = r.annee < now.getFullYear() || (r.annee === now.getFullYear() && r.mois < now.getMonth());
  const premier = premierDuMois(r.annee, r.mois);

  return {
    ...r, mois6, idxMois, courant, precedent, statutP, statutA, statutsAbs, couleurP: statutP ? statutP.couleur : '#2F7B3A', couleurA: statutA ? statutA.couleur : '#B34700',
    avecPrime: Object.keys(primeStat).length > 0,
    primesStats: statutsPrime(r.statuts).map((s) => ({ s, jours: (parPrime[s.id] || {}).jours || 0, montant: arrondi2((parPrime[s.id] || {}).montant) })),
    primeAteliers: r.ateliers.map((a) => ({ id: a.id, nom: a.nom, montant: arrondi2(atePrime[a.id]) })).filter((x) => x.montant > 0).sort((a, b) => b.montant - a.montant || a.nom.localeCompare(b.nom, 'fr')),
    primeBenef: benef.size,
    prevision: calculerPrevisionRepas(r), jours: listeJours, ateliersStats, attendues, nonValidees, semaine, suivi, sansSaisie, termine, premier,
    cloture: r.clotures[premier] || null,
    nbAbs: courant.saisies - courant.presents, nbAbsPrec: precedent ? precedent.saisies - precedent.presents : null
  };
}

// ---------------------------------------------------------------------
// CANTINE : prévision du jour et graphiques de repas
// ---------------------------------------------------------------------
async function chargerPrevisionRepas() {
  try {
    const auj = aujourdhuiISO();
    const [hist, ap, fe] = await Promise.all([
      toutLire(() => sb.from('presences').select('id, travailleur_id, jour, statut_id, cantine').gte('jour', decalerJour(auj, -42)).lte('jour', auj).order('id')),
      sb.from('absences_prevues').select('travailleur_id, statut_id, debut, fin').gte('fin', auj),
      sb.from('jours_fermes').select('jour, motif').gte('jour', auj).lte('jour', decalerJour(auj, 21))
    ]);
    if (hist.error) return null;
    return { auj, hist: hist.data || [], prevues: ap.error ? [] : (ap.data || []), fermes: fe.error ? [] : (fe.data || []) };
  } catch (e) { return null; }
}

// Estimation des repas du prochain jour ouvré : pour chaque personne attendue (selon ses horaires, hors absences prévues),
// probabilité d'être présente x probabilité de manger à la cantine, d'après ses 6 dernières semaines, ajustées par sa journée d'hier.
function calculerPrevisionRepas(r) {
  const pv = r.prevision;
  if (!pv) return null;
  const idsP = idsPresence(r.statuts);
  const an = +pv.auj.slice(0, 4);
  const fermes = mapFermes(pv.fermes, [an, an + 1]);
  const ouvert = (iso) => { const g = dateDepuisISO(iso).getDay(); return g >= 1 && g <= 5 && !fermes[iso]; };
  let cible = pv.auj; let n = 0;
  while (!ouvert(cible) && n < 21) { cible = decalerJour(cible, 1); n++; }

  const parJour = {};
  pv.hist.forEach((q) => { if (q.jour < cible) (parJour[q.jour] = parJour[q.jour] || []).push(q); });
  const joursAvant = Object.keys(parJour).sort();
  const hierIso = joursAvant.length ? joursAvant[joursAvant.length - 1] : null;
  const hier = hierIso ? {
    iso: hierIso,
    presents: parJour[hierIso].filter((q) => idsP.has(q.statut_id)).length,
    repas: parJour[hierIso].filter((q) => idsP.has(q.statut_id) && q.cantine === true).length
  } : null;

  const parW = {};
  let cantTotal = 0; let cantVrai = 0;
  pv.hist.forEach((q) => {
    if (q.jour >= cible) return;
    const w = parW[q.travailleur_id] || (parW[q.travailleur_id] = { jours: 0, pres: 0, cs: 0, cv: 0, hierPres: null, hierCant: null });
    w.jours++;
    const estP = idsP.has(q.statut_id);
    if (estP) { w.pres++; if (typeof q.cantine === 'boolean') { w.cs++; cantTotal++; if (q.cantine) { w.cv++; cantVrai++; } } }
    if (q.jour === hierIso) { w.hierPres = estP ? 1 : 0; w.hierCant = estP && typeof q.cantine === 'boolean' ? (q.cantine ? 1 : 0) : null; }
  });
  if (!cantTotal) return { vide: true, cible, auj: pv.auj };
  const tauxGlobal = cantVrai / cantTotal;

  const absents = new Set(pv.prevues.filter((a) => a.debut <= cible && cible <= a.fin && !idsP.has(a.statut_id)).map((a) => a.travailleur_id));
  const ateliers = {}; let attendus = 0; let absPrevues = 0;
  r.travailleurs.filter((w) => w.actif && creneau(w, cible)).forEach((w) => {
    if (absents.has(w.id)) { absPrevues++; return; }
    const q = parW[w.id];
    let pPres = q && q.jours >= 3 ? q.pres / q.jours : 0.9;
    if (q && q.hierPres !== null) pPres = 0.5 * pPres + 0.5 * q.hierPres;
    let pCant = q && q.cs >= 3 ? q.cv / q.cs : tauxGlobal;
    if (q && q.hierCant !== null) pCant = 0.5 * pCant + 0.5 * q.hierCant;
    const a = ateliers[w.atelier_id] || (ateliers[w.atelier_id] = { attendus: 0, e: 0 });
    a.attendus++; a.e += pPres * pCant; attendus++;
  });
  const liste = r.ateliers.map((a) => ({ id: a.id, nom: a.nom, attendus: (ateliers[a.id] || {}).attendus || 0, repas: Math.round((ateliers[a.id] || { e: 0 }).e) })).filter((a) => a.attendus > 0);
  return { cible, auj: pv.auj, attendus, absPrevues, hier, ateliers: liste, total: liste.reduce((t, a) => t + a.repas, 0) };
}

function blocPrevisionRepas(c) {
  const pv = c.prevision;
  if (!pv) return h('p', { class: 'muted' }, 'La prévision n’est pas disponible pour le moment.');
  if (pv.vide) return h('p', { class: 'muted' }, 'Pas encore assez de saisies de cantine pour estimer les repas. Dès que les moniteurs auront précisé la cantine pendant quelques jours, la prévision apparaîtra ici.');
  const quand = pv.cible === pv.auj ? 'aujourd’hui' : minuscule(dateLongue(pv.cible));
  const max = Math.max(1, ...pv.ateliers.map((a) => a.repas));
  const pl = (k, un, plu) => (k > 1 ? plu : un);
  return h('div', { class: 'stack', style: 'gap:14px' },
    h('div', { class: 'row', style: 'justify-content:flex-start;align-items:baseline;gap:14px' }, h('span', { class: 'prev-n' }, String(pv.total)), h('span', { style: 'font-size:18px;font-weight:600' }, pl(pv.total, 'repas', 'repas') + ' à prévoir ' + quand)),
    h('ul', { class: 'list', style: 'gap:6px;font-weight:430' },
      h('li', {}, '• ' + nf(pv.attendus) + ' ' + pl(pv.attendus, 'personne attendue', 'personnes attendues') + ' selon les horaires' + (pv.absPrevues ? ', hors ' + nf(pv.absPrevues) + ' ' + pl(pv.absPrevues, 'absence prévue', 'absences prévues') : '') + '.'),
      pv.hier ? h('li', {}, '• Dernière journée saisie (' + dateLongue(pv.hier.iso) + ') : ' + nf(pv.hier.repas) + ' ' + pl(pv.hier.repas, 'repas', 'repas') + ' pour ' + nf(pv.hier.presents) + ' ' + pl(pv.hier.presents, 'présent', 'présents') + '.') : null),
    h('div', { class: 'stack', style: 'gap:10px' }, pv.ateliers.map((a) => h('div', { class: 'stack', style: 'gap:4px' },
      h('div', { class: 'row' }, h('span', {}, a.nom), h('strong', {}, String(a.repas))),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { style: 'width:' + Math.round((a.repas / max) * 100) + '%' }))))),
    h('p', { class: 'muted' }, 'Estimation : pour chaque personne attendue, sa fréquence de présence et de cantine sur les 6 dernières semaines, ajustée selon sa journée précédente, sans les absences prévues.'));
}

const COULEUR_REPAS = '#0B5CAD';
// Repas par mois (6 derniers mois)
function grapheRepasMois(r) {
  const totaux = r.mois6.map((x) => x.repas);
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const y = axeY(svg, w, H, echelle(Math.max(...totaux, 0)));
    const bande = (w - M.g - M.d) / r.mois6.length;
    const lc = Math.min(24, bande * 0.5);
    r.mois6.forEach((x, i) => {
      const cx = M.g + bande * (i + 0.5);
      svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, moisCourt(x.a, x.m, x.m === 0 || i === 0)));
      const hh = Math.max(x.repas > 0 ? 2 : 0, y(0) - y(x.repas));
      const el = sv('path', { d: rectBout(cx - lc / 2, y(0) - hh, lc, hh, 'haut'), fill: COULEUR_REPAS });
      sensible(el, (px, py) => o.montrer(px, py, libelleMois(x.a, x.m), [{ couleur: COULEUR_REPAS, valeur: nf(x.repas), libelle: 'repas' }],
        'En ' + minuscule(libelleMois(x.a, x.m)) + ', ' + nf(x.repas) + ' repas ont été pris à la cantine pour ' + nf(x.presents) + ' journées de présence.'), o);
      el.setAttribute('aria-label', libelleMois(x.a, x.m) + ' : ' + x.repas + ' repas');
      svg.append(el);
      if (x.repas > 0) svg.append(sv('text', { x: cx, y: y(x.repas) - 8, 'text-anchor': 'middle', class: 'val' }, nf(x.repas)));
    });
    return svg;
  }, 'Repas par mois sur six mois : ' + r.mois6.map((x) => libelleMois(x.a, x.m) + ' ' + x.repas).join(', '));
}

// Repas jour par jour dans le mois
function grapheRepasJours(r) {
  const j = r.jours;
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const y = axeY(svg, w, H, echelle(Math.max(...j.map((q) => q.repas), 0)));
    const bande = (w - M.g - M.d) / Math.max(j.length, 1);
    const lc = Math.max(4, Math.min(24, bande * 0.62));
    const pasEtiq = bande >= 22 ? 1 : (bande >= 12 ? 2 : 5);
    j.forEach((q, i) => {
      const cx = M.g + bande * (i + 0.5);
      if (i % pasEtiq === 0 || i === j.length - 1) svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, String(+q.iso.slice(8))));
      const hh = Math.max(q.repas > 0 ? 2 : 0, y(0) - y(q.repas));
      const el = sv('path', { d: rectBout(cx - lc / 2, y(0) - hh, lc, hh, 'haut'), fill: COULEUR_REPAS });
      sensible(el, (px, py) => o.montrer(px, py, jourCourt(q.iso), [
        { couleur: COULEUR_REPAS, valeur: nf(q.repas), libelle: 'repas' },
        { valeur: nf(q.presents), libelle: 'présents' }],
        'Le ' + jourCourt(q.iso) + ', ' + nf(q.repas) + ' repas ont été pris à la cantine pour ' + nf(q.presents) + ' ' + (q.presents > 1 ? 'personnes présentes' : 'personne présente') + '.'), o);
      el.setAttribute('aria-label', jourCourt(q.iso) + ' : ' + q.repas + ' repas');
      svg.append(el);
    });
    return svg;
  }, 'Repas jour par jour en ' + libelleMois(r.annee, r.mois));
}

// ---------------------------------------------------------------------
// PRIMES : indicateur, graphique par mois et détail du mois (statuts qui ouvrent droit à une prime)
// ---------------------------------------------------------------------
const COULEUR_PRIME = '#8A5A00';
const eurosCourt = (n) => (Number.isInteger(arrondi2(n)) ? nf(n, 0) + ' €' : euros(n));

// Primes par mois (6 derniers mois)
function graphePrimesMois(r) {
  const totaux = r.mois6.map((x) => x.prime);
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const y = axeY(svg, w, H, echelle(Math.max(...totaux, 0)));
    const bande = (w - M.g - M.d) / r.mois6.length;
    const lc = Math.min(24, bande * 0.5);
    r.mois6.forEach((x, i) => {
      const cx = M.g + bande * (i + 0.5);
      svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, moisCourt(x.a, x.m, x.m === 0 || i === 0)));
      const hh = Math.max(x.prime > 0 ? 2 : 0, y(0) - y(x.prime));
      const el = sv('path', { d: rectBout(cx - lc / 2, y(0) - hh, lc, hh, 'haut'), fill: COULEUR_PRIME });
      sensible(el, (px, py) => o.montrer(px, py, libelleMois(x.a, x.m), [{ couleur: COULEUR_PRIME, valeur: euros(x.prime), libelle: 'de primes' }],
        'En ' + minuscule(libelleMois(x.a, x.m)) + ', ' + euros(x.prime) + ' de primes pour ' + nf(x.nbPrime) + ' journée' + (x.nbPrime > 1 ? 's' : '') + ' avec prime.'), o);
      el.setAttribute('aria-label', libelleMois(x.a, x.m) + ' : ' + euros(x.prime) + ' de primes');
      svg.append(el);
      if (x.prime > 0) svg.append(sv('text', { x: cx, y: y(x.prime) - 8, 'text-anchor': 'middle', class: 'val' }, eurosCourt(x.prime)));
    });
    return svg;
  }, 'Primes par mois sur six mois : ' + r.mois6.map((x) => libelleMois(x.a, x.m) + ' ' + euros(x.prime)).join(', '));
}

// Détail du mois : par prime (journées et montant), puis par atelier
function blocPrimesDetail(c) {
  if (!c.courant.nbPrime) return h('p', { class: 'muted' }, 'Aucune prime ce mois-ci : aucune journée n’a été saisie avec un statut qui ouvre droit à une prime.');
  const max = Math.max(1, ...c.primeAteliers.map((a) => a.montant));
  return h('div', { class: 'stack', style: 'gap:14px' },
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['Prime', 'Statut', 'Journées', 'Montant'].map((t) => h('th', {}, t)))),
      h('tbody', {}, c.primesStats.map((q) => h('tr', {},
        h('td', {}, q.s.prime_nom || 'Prime'), h('td', {}, q.s.nom + ' · ' + euros(q.s.prime_montant) + ' / jour'), h('td', {}, nf(q.jours)), h('td', {}, euros(q.montant))))))),
    c.primeAteliers.length > 1 ? h('div', { class: 'stack', style: 'gap:10px' }, c.primeAteliers.map((a) => h('div', { class: 'stack', style: 'gap:4px' },
      h('div', { class: 'row' }, h('span', {}, a.nom), h('strong', {}, euros(a.montant))),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { style: 'width:' + Math.round((a.montant / max) * 100) + '%;background:' + COULEUR_PRIME }))))) : null);
}

function phrasesCles(c) {
  const p = [];
  const mc = c.courant; const lib = minuscule(libelleMois(c.annee, c.mois));
  if (!mc.saisies) return ['Aucune présence n’a été saisie en ' + lib + ' pour le moment.'];
  let t = 'En ' + lib + ', le taux de présence est de ' + pct(mc.taux, 0) + ' (' + nf(mc.presents) + ' journées de présence sur ' + nf(mc.saisies) + ' renseignées)';
  if (c.precedent && c.precedent.taux != null) {
    const ecart = (mc.taux - c.precedent.taux) * 100;
    t += Math.abs(ecart) < 0.5 ? ', stable par rapport au mois précédent.' : ', ' + (ecart > 0 ? 'en hausse' : 'en baisse') + ' de ' + nf(Math.abs(ecart), 1) + ' point' + (Math.abs(ecart) >= 2 ? 's' : '') + ' par rapport au mois précédent.';
  } else t += '.';
  p.push(t);
  const tousAbs = c.semaine.reduce((x, q) => x + q.abs, 0); const tousSaisies = c.semaine.reduce((x, q) => x + q.saisies, 0);
  if (tousSaisies >= 40 && tousAbs >= 8) {
    const moy = tousAbs / tousSaisies;
    const top = c.semaine.reduce((a, b) => (b.taux > a.taux ? b : a));
    if (top.taux >= moy * 1.25 && top.saisies >= 10) p.push('Sur six mois, le ' + top.long.toLowerCase() + ' est le jour le plus touché par les absences (' + pct(top.taux, 0) + ' des saisies, contre ' + pct(moy, 0) + ' en moyenne).');
  }
  const avecTaux = c.ateliersStats.filter((a) => a.taux != null);
  if (avecTaux.length >= 2) {
    const bas = avecTaux[avecTaux.length - 1]; const haut = avecTaux[0];
    if ((haut.taux - bas.taux) * 100 >= 5) p.push('L’atelier « ' + bas.nom + ' » a le taux de présence le plus bas du mois (' + pct(bas.taux, 0) + '), contre ' + pct(haut.taux, 0) + ' pour « ' + haut.nom + ' ».');
  }
  if (c.avecPrime && mc.nbPrime > 0) p.push('Les primes de ' + lib + ' s’élèvent à ' + euros(mc.prime) + ' (' + nf(mc.nbPrime) + ' journée' + (mc.nbPrime > 1 ? 's' : '') + ' avec prime, ' + nf(c.primeBenef) + ' personne' + (c.primeBenef > 1 ? 's' : '') + ').');
  if (c.nonValidees > 0) p.push(nf(c.nonValidees) + ' journée' + (c.nonValidees > 1 ? 's' : '') + ' d’atelier ' + (c.nonValidees > 1 ? 'restent' : 'reste') + ' à valider par les moniteurs.');
  return p;
}

// ---------------------------------------------------------------------
// Clôture / réouverture
// ---------------------------------------------------------------------
async function cloturerMois(c) {
  const r = S.r;
  const { error } = await sb.from('mois_clotures').insert({ esat_id: S.profil.esat_id, mois: c.premier, cloture_par: S.user.id });
  r.confirmer = null;
  if (error) r.err = 'Clôture impossible : ' + error.message;
  else { r.clotures[c.premier] = new Date().toISOString(); r.err = ''; r.msg = libelleMois(c.annee, c.mois) + ' est clôturé. Plus personne ne peut modifier ses présences.'; }
  vueReporting();
}

async function rouvrirMois(c) {
  const r = S.r;
  const { error } = await sb.from('mois_clotures').delete().eq('esat_id', S.profil.esat_id).eq('mois', c.premier);
  r.confirmer = null;
  if (error) r.err = 'Réouverture impossible : ' + error.message;
  else { delete r.clotures[c.premier]; r.err = ''; r.msg = libelleMois(c.annee, c.mois) + ' est rouvert : les présences peuvent de nouveau être modifiées.'; }
  vueReporting();
}

function blocCloture(c) {
  const r = S.r;
  const lib = libelleMois(c.annee, c.mois);
  const dateCl = c.cloture && c.cloture !== true ? new Date(c.cloture).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const pointsAttention = [];
  if (c.nonValidees > 0) pointsAttention.push(nf(c.nonValidees) + ' journée' + (c.nonValidees > 1 ? 's' : '') + ' d’atelier non validée' + (c.nonValidees > 1 ? 's' : ''));
  if (c.sansSaisie.length > 0) pointsAttention.push(nf(c.sansSaisie.length) + ' jour' + (c.sansSaisie.length > 1 ? 's' : '') + ' ouvré' + (c.sansSaisie.length > 1 ? 's' : '') + ' sans aucune saisie (' + c.sansSaisie.slice(0, 4).map((i) => +i.slice(8)).join(', ') + (c.sansSaisie.length > 4 ? '…' : '') + ') : jours fériés ou oubli ?');
  const historique = Object.keys(r.clotures).sort().reverse().slice(0, 6).map((k) => h('span', { class: 'tag' }, libelleMois(+k.slice(0, 4), +k.slice(5, 7) - 1)));

  let corps;
  if (r.clotureIndispo) {
    corps = [h('p', {}, 'La clôture de mois n’est pas encore activée sur votre base de données.'),
      h('p', { class: 'muted' }, 'Éditeur : exécutez le fichier atelio-cloture.sql dans Supabase (SQL Editor), puis rechargez la page.')];
  } else if (c.cloture) {
    corps = [h('p', {}, h('strong', {}, 'Mois clôturé'), dateCl ? ' le ' + dateCl : '', '. Les présences de ' + minuscule(lib) + ' ne peuvent plus être modifiées, ni par les moniteurs ni par la direction.'),
      r.confirmer === 'rouvrir'
        ? h('div', { class: 'stack', style: 'gap:10px' },
            h('p', { role: 'alert' }, 'Rouvrir ' + minuscule(lib) + ' permet de nouveau de modifier ses présences. Pensez à le clôturer à nouveau après vos corrections.'),
            h('div', { class: 'row', style: 'justify-content:flex-start' },
              h('button', { type: 'button', class: 'primary', onClick: () => rouvrirMois(c) }, 'Oui, rouvrir ce mois'),
              h('button', { type: 'button', class: 'secondary', onClick: () => { r.confirmer = null; vueReporting(); } }, 'Annuler')))
        : h('div', {}, h('button', { type: 'button', class: 'secondary', onClick: () => { r.confirmer = 'rouvrir'; r.msg = ''; vueReporting(); } }, 'Rouvrir ce mois'))];
  } else if (!c.termine) {
    corps = [h('p', {}, lib + ' n’est pas terminé : vous pourrez le clôturer à partir du 1er ' + minuscule(libelleMois(new Date(c.annee, c.mois + 1, 1).getFullYear(), new Date(c.annee, c.mois + 1, 1).getMonth())) + '.'),
      h('p', { class: 'muted' }, 'Clôturer un mois fige ses présences : une fois les paies faites, plus aucune modification n’est possible par erreur.')];
  } else {
    corps = [
      h('p', {}, 'Une fois les présences vérifiées et la paie préparée, clôturez ' + minuscule(lib) + ' : plus personne ne pourra modifier ses présences. Vous pourrez le rouvrir en cas de besoin.'),
      pointsAttention.length
        ? h('div', { class: 'stack', style: 'gap:6px' }, h('strong', {}, 'À vérifier avant de clôturer'), h('ul', { class: 'list', style: 'gap:4px;font-weight:430' }, pointsAttention.map((t) => h('li', {}, '• ' + t))))
        : h('p', { class: 'ok' }, '✓ Toutes les journées sont validées, rien à signaler.'),
      r.confirmer === 'cloturer'
        ? h('div', { class: 'stack', style: 'gap:10px' },
            h('p', { role: 'alert' }, pointsAttention.length ? 'Il reste des points à vérifier. Clôturer ' + minuscule(lib) + ' malgré tout ?' : 'Clôturer ' + minuscule(lib) + ' ?'),
            h('div', { class: 'row', style: 'justify-content:flex-start' },
              h('button', { type: 'button', class: 'primary', onClick: () => cloturerMois(c) }, 'Oui, clôturer ' + minuscule(lib)),
              h('button', { type: 'button', class: 'secondary', onClick: () => { r.confirmer = null; vueReporting(); } }, 'Annuler')))
        : h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => { r.confirmer = 'cloturer'; r.msg = ''; vueReporting(); } }, 'Clôturer ' + minuscule(lib)))
    ];
  }
  const verrou = c.cloture && !r.clotureIndispo;
  return h('section', { class: 'card stack cloture' + (verrou ? ' fermee' : ''), 'aria-labelledby': 't-cloture' },
    h('div', { class: 'row' },
      h('h2', { id: 't-cloture' }, 'Clôture du mois'),
      h('span', { class: 'tag' + (verrou ? ' verr' : '') }, r.clotureIndispo ? 'Indisponible' : (verrou ? '🔒 Clôturé' : (c.termine ? 'Ouvert' : 'En cours')))),
    r.err ? h('p', { class: 'err', role: 'alert' }, r.err) : null,
    r.msg ? h('p', { class: 'ok', role: 'status' }, r.msg) : null,
    corps,
    historique.length ? h('div', { class: 'stack', style: 'gap:8px' }, h('span', { class: 'muted' }, 'Derniers mois clôturés'), h('div', { class: 'chips' }, historique)) : null);
}

// ---------------------------------------------------------------------
// La page
// ---------------------------------------------------------------------
function tuile(libelle, valeur, delta, courbe, hero) {
  return h('div', { class: 'kpi' + (hero ? ' hero' : '') },
    h('span', { class: 'kpi-l' }, libelle),
    h('span', { class: 'kpi-v' }, valeur),
    delta ? h('span', { class: 'kpi-d ' + delta.sens }, delta.texte) : h('span', { class: 'kpi-d neutre' }, ' '),
    courbe || null);
}

function deltaTexte(ecart, unite, montePositif, precedentLib, decimales) {
  if (ecart == null) return null;
  if (Math.abs(ecart) < (decimales ? 0.05 : 0.5)) return { sens: 'neutre', texte: '→ stable vs ' + precedentLib };
  const bon = (ecart > 0) === montePositif;
  return { sens: bon ? 'bon' : 'mauvais', texte: (ecart > 0 ? '▲ +' : '▼ −') + nf(Math.abs(ecart), decimales || 0) + unite + ' vs ' + precedentLib };
}

function vueReporting() {
  const r = S.r;
  const c = calculerReporting(r);
  r.calc = c;
  const lib = libelleMois(c.annee, c.mois);
  const prevLib = c.precedent ? moisCourt(c.precedent.a, c.precedent.m, false) : '';
  const mc = c.courant;
  const maintenant = new Date();
  const dernierMois = c.annee === maintenant.getFullYear() && c.mois === maintenant.getMonth();
  const decaler = (delta) => { const dt = new Date(c.annee, c.mois + delta, 1); chargerReporting({ annee: dt.getFullYear(), mois: dt.getMonth() }); };

  const phrases = phrasesCles(c);
  const kpis = h('div', { class: 'kpis' },
    tuile('Taux de présence', mc.taux == null ? '—' : pct(mc.taux, 0),
      mc.taux != null && c.precedent && c.precedent.taux != null ? deltaTexte((mc.taux - c.precedent.taux) * 100, ' pt', true, prevLib, 1) : null,
      miniCourbe(c.mois6.map((x) => x.taux), couleurSure(c.couleurP)), true),
    tuile('Journées de présence', nf(mc.presents),
      c.termine && c.precedent && c.precedent.saisies ? deltaTexte(mc.presents - c.precedent.presents, '', true, prevLib, 0) : (c.termine ? null : { sens: 'neutre', texte: 'mois en cours' }),
      miniCourbe(c.mois6.map((x) => (x.saisies ? x.presents : null)), couleurSure(c.couleurP))),
    tuile('Journées d’absence', nf(c.nbAbs),
      c.termine && c.nbAbsPrec != null && c.precedent.saisies ? deltaTexte(c.nbAbs - c.nbAbsPrec, '', false, prevLib, 0) : (c.termine ? null : { sens: 'neutre', texte: 'mois en cours' }),
      miniCourbe(c.mois6.map((x) => (x.saisies ? x.saisies - x.presents : null)), couleurSure(c.couleurA))),
    aFonction('cantine') ? tuile('Repas servis', nf(mc.repas),
      c.termine && c.precedent && c.precedent.saisies ? deltaTexte(mc.repas - c.precedent.repas, '', true, prevLib, 0) : (c.termine ? null : { sens: 'neutre', texte: 'mois en cours' }),
      miniCourbe(c.mois6.map((x) => (x.saisies ? x.repas : null)), COULEUR_REPAS)) : null,
    c.avecPrime ? tuile('Primes du mois', euros(mc.prime),
      c.termine && c.precedent && c.precedent.saisies
        ? (Math.abs(mc.prime - c.precedent.prime) < 0.005 ? { sens: 'neutre', texte: '→ stable vs ' + prevLib } : { sens: 'neutre', texte: (mc.prime > c.precedent.prime ? '▲ +' : '▼ −') + euros(Math.abs(mc.prime - c.precedent.prime)) + ' vs ' + prevLib })
        : (c.termine ? null : { sens: 'neutre', texte: 'mois en cours' }),
      miniCourbe(c.mois6.map((x) => (x.saisies ? x.prime : null)), COULEUR_PRIME)) : null,
    tuile('Journées validées', c.attendues ? pct((c.attendues - c.nonValidees) / c.attendues, 0) : '—',
      c.attendues ? { sens: c.nonValidees ? 'mauvais' : 'bon', texte: c.nonValidees ? nf(c.nonValidees) + ' à valider' : '✓ tout est validé' } : null, null));

  const carte = (titre, sous, contenu, extra, classe) => h('section', { class: 'card g ' + (classe || 'c6') },
    h('div', { class: 'stack', style: 'gap:2px' }, h('h3', {}, titre), h('p', { class: 'muted' }, sous)), contenu, extra || null);

  const statutsAvecP = [c.statutP].concat(c.statutsAbs);
  const joursTable = donnees(['Jour', 'Présents', 'Renseignés', 'Taux de présence'], c.jours.map((j) => [jourCourt(j.iso), nf(j.presents), nf(j.saisies), pct(j.taux, 0)]));
  const tendanceTable = donnees(['Mois', 'Taux de présence', 'Présents', 'Saisies'], c.mois6.map((x) => [libelleMois(x.a, x.m), x.taux == null ? '—' : pct(x.taux, 1), nf(x.presents), nf(x.saisies)]));
  const absTable = donnees(['Mois'].concat(c.statutsAbs.map((s) => s.nom), ['Total']), c.mois6.map((x) =>
    [libelleMois(x.a, x.m)].concat(c.statutsAbs.map((s) => nf(x.cpt[s.id] || 0)), [nf(c.statutsAbs.reduce((t, s) => t + (x.cpt[s.id] || 0), 0))])));
  const atelierTable = donnees(['Atelier', 'Taux de présence'].concat(statutsAvecP.map((s) => s.nom + ' (jours)')), c.ateliersStats.map((a) =>
    [a.nom, a.taux == null ? '—' : pct(a.taux, 0)].concat(statutsAvecP.map((s) => nf(a.cpt[s.id] || 0)))));
  const semaineTable = donnees(['Jour', 'Absences', 'Saisies', 'Taux d’absence'], c.semaine.map((q) => [q.long, nf(q.abs), nf(q.saisies), pct(q.taux, 1)]));

  const vide = !mc.saisies;
  const repasJoursTable = donnees(['Jour', 'Repas', 'Présents'], c.jours.map((j) => [jourCourt(j.iso), nf(j.repas), nf(j.presents)]));
  const repasMoisTable = donnees(['Mois', 'Repas', 'Journées de présence'], c.mois6.map((x) => [libelleMois(x.a, x.m), nf(x.repas), nf(x.presents)]));
  const cartesCantine = aFonction('cantine') ? [
    carte('Repas à prévoir', 'Estimation d’après les présences et les habitudes', blocPrevisionRepas(c), null, 'c4'),
    carte('Repas servis par jour', lib + ' · jours avec saisie', grapheRepasJours(c), repasJoursTable, 'c8'),
    carte('Repas servis par mois', '6 derniers mois', grapheRepasMois(c), repasMoisTable, 'c12')] : [];
  const primeMoisTable = donnees(['Mois', 'Primes', 'Journées avec prime'], c.mois6.map((x) => [libelleMois(x.a, x.m), euros(x.prime), nf(x.nbPrime)]));
  const cartesPrime = c.avecPrime ? [
    carte('Primes par mois', 'Montant en euros, 6 derniers mois', graphePrimesMois(c), primeMoisTable, 'c6'),
    carte('Primes du mois', lib + ' · par prime et par atelier', blocPrimesDetail(c), null, 'c6')] : [];
  const graphes = vide
    ? h('div', { class: 'stack' }, h('section', { class: 'card' }, h('p', {}, 'Aucune présence n’a été saisie en ' + minuscule(lib) + '. Les graphiques apparaîtront dès les premières saisies des moniteurs.')),
        aFonction('cantine') ? h('div', { class: 'rgrid' }, carte('Repas à prévoir', 'Estimation d’après les présences et les habitudes', blocPrevisionRepas(c), null, 'c6')) : null)
    : h('div', { class: 'rgrid' },
        carte('Taux de présence par jour', lib + ' · jours avec saisie', grapheJours(c), joursTable, 'c8'),
        carte('Répartition des statuts', 'Tous ateliers · ' + minuscule(lib), h('div', { class: 'stack' },
          repartitionGlobale(c, statutsAvecP)), null, 'c4'),
        carte('Comparaison des ateliers', 'Part de chaque statut · ' + minuscule(lib) + ' · trié par taux de présence', grapheAteliers(c), h('div', { class: 'stack' }, legendeStatuts(statutsAvecP), atelierTable), 'c12'),
        carte('Évolution du taux de présence', '6 derniers mois', grapheTendance(c), tendanceTable, 'c6'),
        carte('Absences par motif', 'Jours d’absence, 6 derniers mois', grapheAbsencesMois(c), h('div', { class: 'stack' }, legendeStatuts(c.statutsAbs), absTable), 'c6'),
        carte('Absences selon le jour de la semaine', 'Part des saisies en absence · 6 derniers mois', grapheSemaine(c), semaineTable, 'c6'),
        carte('Personnes à accompagner', 'Les plus de jours d’absence en ' + minuscule(lib), tableauSuivi(c), null, 'c6'),
        ...cartesPrime,
        ...cartesCantine);

  render(pageAvec([
    h('div', { class: 'noprint' }, navPrincipale('reporting')),
    h('div', { class: 'rapport', style: couleurMarque() ? '--marque:' + couleurMarque() : null },
      S.marque && logoSur(S.marque.logo) ? h('div', { class: 'print-only' }, h('img', { class: 'fiche-logo', src: logoSur(S.marque.logo), alt: '' })) : null,
      h('div', { class: 'stack', style: 'gap:6px' },
        h('p', { class: 'muted' }, r.esat),
        h('h1', {}, 'Reporting · ', h('em', {}, lib))),
      h('div', { class: 'row noprint' },
        h('div', { class: 'row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'secondary', 'aria-label': 'Mois précédent', onClick: () => decaler(-1) }, '‹ Précédent'),
          h('h2', { style: 'min-width:170px;text-align:center', 'aria-live': 'polite' }, lib),
          h('button', { type: 'button', class: 'secondary', 'aria-label': 'Mois suivant', disabled: dernierMois, onClick: () => decaler(1) }, 'Suivant ›')),
        h('button', { type: 'button', class: 'secondary', onClick: () => window.print() }, 'Imprimer / PDF')),
      c.cloture && !r.clotureIndispo ? h('p', { class: 'verrou-ligne' }, '🔒 Mois clôturé : les présences ne sont plus modifiables.') : null,
      phrases.length ? h('section', { class: 'banner stack', 'aria-labelledby': 't-cles', style: 'align-items:flex-start' },
        h('h2', { id: 't-cles' }, 'À retenir'),
        h('ul', { class: 'list', style: 'gap:8px;font-weight:430;font-size:18px' }, phrases.map((t) => h('li', {}, '• ' + t)))) : null,
      kpis,
      graphes,
      h('div', { class: 'noprint' }, blocCloture(c)),
      h('p', { class: 'muted' }, 'Définitions : taux de présence = journées « Présent » ÷ journées renseignées. Seuls les jours où au moins une personne a été renseignée comptent. Les journées d’atelier à valider = jours avec saisie × ateliers ayant des travailleurs actifs.' + (c.avecPrime ? ' Primes = nombre de journées saisies avec un statut qui ouvre droit à une prime × le montant par journée défini pour ce statut (le montant actuel s’applique à tous les mois affichés).' : '')))
  ], true));
}

function repartitionGlobale(c, statuts) {
  const total = c.courant.saisies;
  const barre = graphique((w, o) => {
    const H = 34; const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const segs = statuts.map((s) => ({ s, n: c.courant.cpt[s.id] || 0 })).filter((q) => q.n > 0);
    let x = 0;
    segs.forEach((q, k) => {
      const part = q.n / total; const lw = Math.max(1, part * w - (k < segs.length - 1 ? 2 : 0));
      const fond = couleurSure(q.s.couleur);
      const el = k === segs.length - 1 ? sv('path', { d: rectBout(x, 6, lw, 22, 'droite'), fill: fond }) : sv('rect', { x, y: 6, width: lw, height: 22, fill: fond });
      sensible(el, (px, py) => o.montrer(px, py, q.s.nom, [{ couleur: fond, valeur: nf(q.n), libelle: 'jours (' + pct(part, 1) + ')' }],
        '« ' + q.s.nom + ' » : ' + nf(q.n) + ' jour' + (q.n > 1 ? 's' : '') + ' ce mois-ci, soit ' + pct(part, 1) + ' des journées renseignées.'), o);
      el.setAttribute('aria-label', q.s.nom + ' : ' + nf(q.n) + ' (' + pct(part, 1) + ')');
      svg.append(el);
      if (lw >= 34) svg.append(sv('text', { x: x + lw / 2, y: 21, 'text-anchor': 'middle', class: 'seg', fill: texteSurFond(fond), 'pointer-events': 'none' }, q.s.code));
      x += part * w;
    });
    return svg;
  }, 'Répartition des statuts : ' + statuts.map((s) => s.nom + ' ' + (c.courant.cpt[s.id] || 0)).join(', '));
  const liste = h('ul', { class: 'repart' }, statuts.map((s) => {
    const n = c.courant.cpt[s.id] || 0;
    return h('li', {}, h('i', { style: 'background:' + couleurSure(s.couleur) }), h('span', { class: 'rn' }, s.nom), h('strong', {}, nf(n)), h('span', { class: 'muted' }, pct(total ? n / total : 0, 0)));
  }));
  return [barre, liste];
}

function tableauSuivi(c) {
  if (!c.suivi.length) return h('p', { class: 'muted' }, 'Aucune absence enregistrée ce mois-ci.');
  return h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Personne'), h('th', {}, 'Atelier'), h('th', {}, 'Jours d’absence'), h('th', {}, 'Motif principal'))),
    h('tbody', {}, c.suivi.map((q) => h('tr', {}, h('td', {}, q.nom), h('td', {}, q.atelier), h('td', {}, h('strong', {}, nf(q.abs))), h('td', {}, q.motif))))));
}

// ---------------------------------------------------------------------
// V21 : IDENTITÉ DE L'ESAT, PLANNING, JOURNAL, AIDE
// ---------------------------------------------------------------------
const APP_VERSION = 'V1.0';   // première version en ligne (ancien suivi interne : V1 à V23)

// ---------------------------------------------------------------------
// V23 : HORAIRES DES TRAVAILLEURS (journée entière, matin, après-midi, jours non travaillés)
// Texte de 5 lettres, du lundi au vendredi : J = journée, M = matin, A = après-midi, - = ne travaille pas.
// ---------------------------------------------------------------------
const HORAIRES_DEFAUT = 'JJJJJ';
const JOURS_OUVRES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
const CRENEAUX = [['J', 'Journée'], ['M', 'Matin'], ['A', 'Après-midi'], ['-', 'Ne travaille pas']];
const horairesDe = (w) => (w && typeof w.horaires === 'string' && /^[JMA-]{5}$/.test(w.horaires) ? w.horaires : HORAIRES_DEFAUT);
// Créneau d'un travailleur un jour donné : 'J', 'M', 'A' ou '' (ne travaille pas). Le week-end n'a pas d'horaire : on ne change rien.
function creneau(w, iso) {
  const g = dateDepuisISO(iso).getDay();
  if (g < 1 || g > 5) return 'J';
  const c = horairesPour(w, iso)[g - 1];
  return c === '-' ? '' : c;
}

// ---------------------------------------------------------------------
// V29 : MI-TEMPS THÉRAPEUTIQUE (horaires aménagés d'une date à une date)
// Pendant une période, les horaires de la période remplacent les horaires habituels du travailleur.
// Avant et après la période, les horaires habituels s'appliquent de nouveau. Fonction activable par ESAT (« mitemps »).
// S.periodesH = { [travailleur_id]: [ { id, debut, fin, horaires } ] }, lu une fois par écran (voir chargerPeriodesH).
// ---------------------------------------------------------------------
function periodeDu(w, iso) {
  const ps = S.periodesH && w ? S.periodesH[w.id] : null;
  if (ps) for (let i = 0; i < ps.length; i++) if (ps[i].debut <= iso && iso <= ps[i].fin) return ps[i];
  return null;
}
function horairesPour(w, iso) {
  const p = periodeDu(w, iso);
  return p ? p.horaires : horairesDe(w);
}
async function chargerPeriodesH(esatId) {
  S.periodesH = {}; S.periodesHErreur = '';
  if (!S.profil || !aFonction('mitemps')) return;
  try {
    let q = sb.from('horaires_periodes').select('id, travailleur_id, debut, fin, horaires, cree_le').order('debut');
    if (esatId) q = q.eq('esat_id', esatId);
    else if (S.profil.role === 'super_admin') return;   // l'éditeur n'a pas d'ESAT propre : lu seulement dans « Gérer l'ESAT »
    const { data, error } = await q;
    if (error) { S.periodesHErreur = error.message || 'erreur'; return; }
    (data || []).forEach((r) => {
      if (!/^[JMA-]{5}$/.test(r.horaires || '')) return;
      (S.periodesH[r.travailleur_id] = S.periodesH[r.travailleur_id] || []).push({ id: r.id, debut: r.debut, fin: r.fin, horaires: r.horaires });
    });
  } catch (e) { S.periodesHErreur = String((e && e.message) || e); }
}
const dateJMA = (iso) => (iso ? dateDepuisISO(iso).toLocaleDateString('fr-FR') : '');
// Périodes d'un travailleur : passées, en cours ou à venir
function etatPeriode(p) {
  const auj = aujourdhuiISO();
  return p.fin < auj ? 'passee' : (p.debut > auj ? 'avenir' : 'cours');
}
const LIBELLE_CRENEAU = { J: 'Journée', M: 'Matin', A: 'Après-midi' };
function resumeHoraires(hr) {
  if (hr === HORAIRES_DEFAUT) return 'Temps plein (lundi au vendredi)';
  const jc = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
  const parts = [];
  [['J', 'Journée'], ['M', 'Matin'], ['A', 'Après-midi']].forEach(([k, lib]) => {
    const j = jc.filter((_, i) => hr[i] === k);
    if (j.length) parts.push(lib + ' : ' + j.join(', '));
  });
  const non = jc.filter((_, i) => hr[i] === '-');
  if (non.length) parts.push('Ne travaille pas : ' + non.join(', '));
  return parts.join(' · ');
}
// Petit éditeur : une liste par jour + modèles rapides. get/set lisent et écrivent la valeur de 5 lettres.
function editeurHoraires(valeur, onChange, prefixe) {
  const vals = valeur.split('');
  const selects = JOURS_OUVRES.map((nom, i) => {
    const id = prefixe + '-j' + i;
    const sel = h('select', { id, class: 'in', onChange: (e) => { vals[i] = e.target.value; onChange(vals.join('')); } },
      CRENEAUX.map(([k, lib]) => h('option', { value: k }, lib)));
    sel.value = vals[i];
    return h('div', { style: 'flex:1 1 130px' }, h('label', { class: 'lbl', for: id }, nom), sel);
  });
  const modele = (texte, v) => h('button', { type: 'button', class: 'linkbtn', onClick: () => onChange(v, true) }, texte);
  return h('div', { class: 'stack', style: 'gap:10px' },
    h('div', { class: 'fields' }, selects),
    h('div', { class: 'row', style: 'justify-content:flex-start;gap:14px' },
      h('span', { class: 'muted' }, 'Modèles :'),
      modele('Temps plein', 'JJJJJ'), modele('Tous les matins', 'MMMMM'), modele('Tous les après-midis', 'AAAAA'),
      modele('Lundi au jeudi', 'JJJJ-')));
}

const MAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Adresse de support : fournie par la base (moniteur -> son administrateur ; administrateur -> l'éditeur)
async function lireSupport() {
  try {
    const { data, error } = await sb.rpc('adresse_support');
    return !error && typeof data === 'string' && MAIL_OK.test(data) ? data : '';
  } catch (e) { return ''; }
}
const LOGO_OK = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const logoSur = (s) => (typeof s === 'string' && s.length < 450000 && LOGO_OK.test(s) ? s : '');
const couleurMarque = () => (S.marque && /^#[0-9A-Fa-f]{6}$/.test(S.marque.couleur || '') ? S.marque.couleur : null);
const isoDe = (dt) => isoJour(dt.getFullYear(), dt.getMonth(), dt.getDate());

async function chargerMarque() {
  S.marque = null;
  if (!S.profil || !S.profil.esat_id) return;
  try {
    const { data, error } = await sb.from('esats').select('*').eq('id', S.profil.esat_id).maybeSingle();
    if (!error && data) S.marque = data;
  } catch (e) { /* sans logo : l'application fonctionne quand même */ }
}

// ---------------------------------------------------------------------
// PARAMÈTRES : logo et couleur de l'ESAT, maquette de base
// ---------------------------------------------------------------------
function lireLogo(fichier) {
  return new Promise((resolve, reject) => {
    if (!fichier || !/^image\/(png|jpeg)$/.test(fichier.type)) return reject(new Error('Choisissez une image PNG ou JPEG.'));
    if (fichier.size > 5 * 1024 * 1024) return reject(new Error('Image trop lourde (5 Mo maximum).'));
    const lecteur = new FileReader();
    lecteur.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image illisible.'));
      img.onload = () => {
        const k = Math.min(1, 480 / img.width, 200 / img.height);
        const w = Math.max(1, Math.round(img.width * k)); const hh = Math.max(1, Math.round(img.height * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
        const cx = cv.getContext('2d');
        let sortie = null;
        if (fichier.type === 'image/png') { cx.drawImage(img, 0, 0, w, hh); sortie = cv.toDataURL('image/png'); }
        if (!sortie || sortie.length > 200000) { cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, hh); cx.drawImage(img, 0, 0, w, hh); sortie = cv.toDataURL('image/jpeg', 0.85); }
        if (sortie.length > 380000) return reject(new Error('Image trop détaillée : choisissez un logo plus simple.'));
        resolve(sortie);
      };
      img.src = lecteur.result;
    };
    lecteur.readAsDataURL(fichier);
  });
}

async function chargerParametres() {
  render(pageAvec([h('div', { class: 'noprint' }, navPrincipale('parametres')), h('p', { class: 'muted' }, 'Chargement…')], true));
  await chargerMarque();
  let sup = '';
  try { const r = await sb.from('esats').select('email_support').eq('id', S.profil.esat_id).maybeSingle(); if (!r.error && r.data) sup = r.data.email_support || ''; } catch (e) { /* colonne absente : V22 pas encore lancé */ }
  S.p = { logo: (S.marque && logoSur(S.marque.logo)) || '', couleur: (S.marque && S.marque.couleur) || '', support: sup, msg: '', err: '' };
  vueParametres();
}

async function enregistrerSupport() {
  const p = S.p; const v = (p.support || '').trim();
  if (v && !MAIL_OK.test(v)) { p.msg = ''; p.err = 'Adresse e-mail invalide.'; return vueParametres(); }
  const { error } = await sb.rpc('maj_support_esat', { p_email: v || null });
  if (error) {
    p.msg = '';
    p.err = /maj_support|does not exist|schema cache/i.test(error.message)
      ? 'Cette option n’est pas encore activée : l’éditeur doit exécuter le fichier atelio-v22.sql.'
      : 'Enregistrement impossible : ' + error.message;
  } else {
    p.err = ''; p.support = v;
    p.msg = v ? 'Adresse de support enregistrée.' : 'Adresse retirée : vos moniteurs verront votre adresse de compte.';
  }
  vueParametres();
}

async function enregistrerMarque() {
  const p = S.p;
  const { error } = await sb.rpc('maj_marque', { p_logo: p.logo || null, p_couleur: p.couleur || null });
  if (error) {
    p.msg = '';
    p.err = /maj_marque|does not exist|schema cache/i.test(error.message)
      ? 'Cette option n’est pas encore activée sur votre base de données : l’éditeur doit exécuter le fichier atelio-v21.sql.'
      : 'Enregistrement impossible : ' + error.message;
  } else {
    S.marque = { ...(S.marque || {}), logo: p.logo || null, couleur: p.couleur || null };
    p.err = '';
    p.msg = 'Identité enregistrée. Elle apparaît dans l’en-tête, sur les fiches mensuelles et dans les exports Excel.';
  }
  vueParametres();
}

function vueParametres() {
  const p = S.p;
  const nom = (S.marque && S.marque.nom) || '';
  const apercu = h('div', { class: 'apercu-logo' }, p.logo
    ? h('img', { src: p.logo, alt: 'Logo de l’ESAT' })
    : h('span', { class: 'muted' }, 'Aucun logo pour l’instant'));
  const fichier = h('input', {
    id: 'fichierLogo', type: 'file', accept: 'image/png,image/jpeg', class: 'sr',
    onChange: async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { p.logo = await lireLogo(f); p.err = ''; p.msg = ''; } catch (er) { p.err = er.message; p.msg = ''; }
      vueParametres();
    }
  });
  const pastilles = COULEURS.map((c) => h('button', {
    type: 'button', class: 'sw' + (p.couleur.toLowerCase() === c.hex.toLowerCase() ? ' on' : ''), style: '--c:' + c.hex,
    title: c.nom, 'aria-label': c.nom, 'aria-pressed': String(p.couleur.toLowerCase() === c.hex.toLowerCase()),
    onClick: () => { p.couleur = c.hex; p.msg = ''; vueParametres(); }
  }));
  render(pageAvec([
    h('div', { class: 'noprint' }, navPrincipale('parametres')),
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, nom), h('h1', {}, 'Paramètres')),
    p.err ? h('p', { class: 'err', role: 'alert' }, p.err) : null,
    p.msg ? h('p', { class: 'ok', role: 'status' }, p.msg) : null,
    h('section', { class: 'card stack', 'aria-labelledby': 't-ident' },
      h('h2', { id: 't-ident' }, 'Identité de l’ESAT'),
      h('p', { class: 'muted' }, 'Le logo et la couleur personnalisent l’en-tête de l’application, les fiches mensuelles, les exports Excel et les fiches mensuelles.'),
      h('div', { class: 'row', style: 'justify-content:flex-start;align-items:center;gap:20px' },
        apercu,
        h('div', { class: 'stack', style: 'gap:10px' },
          fichier,
          h('div', { class: 'row', style: 'justify-content:flex-start' },
            h('label', { for: 'fichierLogo', class: 'secondary btnlabel', tabindex: '0',
              onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fichier.click(); } } }, p.logo ? 'Changer le logo' : 'Choisir un logo'),
            p.logo ? h('button', { type: 'button', class: 'linkbtn', onClick: () => { p.logo = ''; p.msg = ''; vueParametres(); } }, 'Retirer le logo') : null),
          h('p', { class: 'muted', style: 'font-size:14px' }, 'PNG ou JPEG. L’image est réduite automatiquement ; un logo sur fond transparent ou blanc rend mieux.'))),
      h('div', { class: 'stack', style: 'gap:8px' },
        h('span', { class: 'lbl' }, 'Couleur de l’ESAT'),
        h('div', { class: 'swatches', role: 'group', 'aria-label': 'Couleur de l’ESAT' }, pastilles,
          p.couleur ? h('button', { type: 'button', class: 'linkbtn', onClick: () => { p.couleur = ''; p.msg = ''; vueParametres(); } }, 'Aucune couleur') : null)),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: enregistrerMarque }, 'Enregistrer l’identité'))),
    h('section', { class: 'card stack', 'aria-labelledby': 't-sup' },
      h('h2', { id: 't-sup' }, 'Adresse de support de vos moniteurs'),
      h('p', { class: 'muted' }, 'Dans « Aide et support », vos moniteurs peuvent écrire à cette adresse. Si vous la laissez vide, ils écrivent à l’adresse de connexion d’un administrateur de l’ESAT.'),
      h('div', {}, h('label', { class: 'lbl', for: 'supEsat' }, 'Adresse e-mail'),
        h('input', { id: 'supEsat', type: 'email', autocomplete: 'off', placeholder: 'ex. direction@monesat.fr', value: p.support || '',
          onInput: (e) => { p.support = e.target.value; } })),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: enregistrerSupport }, 'Enregistrer l’adresse')))
  ], true));
}

async function chargerMaquette() {
  const p = S.profil;
  const [at, tr, st] = await Promise.all([
    sb.from('ateliers').select('id, nom').eq('esat_id', p.esat_id).order('nom'),
    sb.from('travailleurs').select('id, prenom, nom, atelier_id, actif').eq('esat_id', p.esat_id).order('nom'),
    sb.from('statuts').select('*').order('ordre').order('code')
  ]);
  const ko = [at, tr, st].find((x) => x.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);
  const now = new Date();
  S.q = { ateliers: at.data, travailleurs: tr.data, statuts: st.data, atelier: '', mois: now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'), lignes: 20, avecMois: true };
  vueMaquette();
}

function vueMaquette() {
  const q = S.q;
  const marque = S.marque || {};
  const couleur = couleurMarque() || '#17191c';
  const [aa, mm] = q.mois ? q.mois.split('-').map(Number) : [0, 0];
  const nbJ = q.avecMois && aa ? nbJours(aa, mm - 1) : 31;
  const atelier = q.ateliers.find((a) => a.id === q.atelier);
  const gens = atelier ? q.travailleurs.filter((w) => w.atelier_id === atelier.id && w.actif).sort(parNomPrenom) : [];
  const nbLignes = atelier ? gens.length + 2 : q.lignes;

  const selAt = h('select', { id: 'qAtelier', class: 'in', style: 'max-width:320px', onChange: (e) => { q.atelier = e.target.value; vueMaquette(); } },
    h('option', { value: '' }, 'Atelier à écrire à la main'), q.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  selAt.value = q.atelier;
  const champMois = h('input', { id: 'qMois', class: 'in', type: 'month', value: q.mois, style: 'width:auto;min-width:190px', onChange: (e) => { q.mois = e.target.value; q.avecMois = !!e.target.value; vueMaquette(); } });
  const selLignes = h('select', { id: 'qLignes', class: 'in', style: 'width:auto', disabled: !!atelier, onChange: (e) => { q.lignes = +e.target.value; vueMaquette(); } },
    [10, 15, 20, 25, 30].map((n) => h('option', { value: String(n) }, n + ' lignes')));
  selLignes.value = String(q.lignes);

  const entetesJours = Array.from({ length: nbJ }, (_, i) => {
    const g = q.avecMois && aa ? new Date(aa, mm - 1, i + 1).getDay() : -1;
    return h('th', { class: 'jr' + (g === 0 || g === 6 ? ' we' : '') }, h('div', {}, g >= 0 ? JOURS_LETTRES[g] : ''), h('div', {}, String(i + 1)));
  });
  const lignes = Array.from({ length: nbLignes }, (_, i) => {
    const w = gens[i];
    return h('tr', {}, h('td', { class: 'nm' }, w ? w.nom : ''), h('td', { class: 'nm' }, w ? w.prenom : ''),
      Array.from({ length: nbJ }, (_, j) => {
        const g = q.avecMois && aa ? new Date(aa, mm - 1, j + 1).getDay() : -1;
        return h('td', { class: g === 0 || g === 6 ? 'we' : '' });
      }), h('td', { class: 'tt' }));
  });
  const baseStatuts = q.statuts.filter((s) => !s.esat_id || s.esat_id === S.profil.esat_id);

  render(pageAvec([
    h('div', { class: 'noprint stack' },
      h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, marque.nom || ''), h('h1', {}, 'Maquette de ', h('em', {}, 'feuille de présence'))),
      h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end' },
        h('div', {}, h('label', { class: 'lbl', for: 'qAtelier' }, 'Atelier'), selAt),
        h('div', {}, h('label', { class: 'lbl', for: 'qMois' }, 'Mois (facultatif)'), champMois),
        h('div', {}, h('label', { class: 'lbl', for: 'qLignes' }, 'Lignes vides'), selLignes)),
      h('div', { class: 'row', style: 'justify-content:flex-start' },
        h('button', { type: 'button', class: 'primary', onClick: () => window.print() }, 'Imprimer ou enregistrer en PDF'),
        h('button', { type: 'button', class: 'secondary', onClick: () => chargerParametres() }, '‹ Retour aux paramètres')),
      !logoSur(marque.logo) ? h('p', { class: 'muted' }, 'Astuce : ajoutez le logo de l’ESAT dans les paramètres pour qu’il figure sur la maquette.') : null),
    h('div', { class: 'maquette', style: '--marque:' + couleur },
      h('div', { class: 'maq-tete' },
        logoSur(marque.logo) ? h('img', { src: logoSur(marque.logo), alt: '', class: 'maq-logo' }) : null,
        h('div', { class: 'stack', style: 'gap:2px' }, h('strong', { class: 'maq-nom' }, marque.nom || ''), h('span', { class: 'maq-titre' }, 'Feuille de présence mensuelle'))),
      h('div', { class: 'maq-ids' },
        h('p', {}, h('strong', {}, 'Atelier : '), atelier ? atelier.nom : '…………………………………'),
        h('p', {}, h('strong', {}, 'Mois : '), q.avecMois && aa ? libelleMois(aa, mm - 1) : '…………………………………'),
        h('p', {}, h('strong', {}, 'Moniteur : '), '…………………………………')),
      h('div', { class: 'maq-scroll' }, h('table', { class: 'maq-table' },
        h('thead', {}, h('tr', {}, h('th', { class: 'nm' }, 'Nom'), h('th', { class: 'nm' }, 'Prénom'), entetesJours, h('th', { class: 'tt' }, 'Total'))),
        h('tbody', {}, lignes))),
      h('p', { class: 'maq-leg' }, h('strong', {}, 'Codes : '), baseStatuts.map((s) => s.code + ' = ' + s.nom).join(' · ')),
      h('div', { class: 'sign' }, h('div', {}, 'Visa du moniteur'), h('div', {}, 'Visa de la direction')),
      h('p', { class: 'muted', style: 'font-size:12px' }, 'Maquette éditée avec Atelio le ' + new Date().toLocaleDateString('fr-FR') + '.'))
  ], true));
}

// ---------------------------------------------------------------------
// PLANNING : jours fériés / fermetures + absences prévues
// ---------------------------------------------------------------------
function paques(an) { // algorithme de Meeus/Jones/Butcher
  const a = an % 19; const b = Math.floor(an / 100); const c = an % 100; const d = Math.floor(b / 4); const e = b % 4;
  const f = Math.floor((b + 8) / 25); const g = Math.floor((b - f + 1) / 3); const hh = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4); const k = c % 4; const l = (32 + 2 * e + 2 * i - hh - k) % 7;
  const m = Math.floor((a + 11 * hh + 22 * l) / 451); const t = hh + l - 7 * m + 114;
  return new Date(an, Math.floor(t / 31) - 1, (t % 31) + 1);
}
function feriesFrance(an) {
  const p = paques(an);
  const plus = (n) => new Date(an, p.getMonth(), p.getDate() + n);
  return [[new Date(an, 0, 1), 'Jour de l’An'], [plus(1), 'Lundi de Pâques'], [new Date(an, 4, 1), 'Fête du Travail'], [new Date(an, 4, 8), 'Victoire 1945'],
    [plus(39), 'Ascension'], [plus(50), 'Lundi de Pentecôte'], [new Date(an, 6, 14), 'Fête nationale'], [new Date(an, 7, 15), 'Assomption'],
    [new Date(an, 10, 1), 'Toussaint'], [new Date(an, 10, 11), 'Armistice 1918'], [new Date(an, 11, 25), 'Noël']]
    .map(([dt, motif]) => ({ jour: isoDe(dt), motif, semaine: dt.getDay() >= 1 && dt.getDay() <= 5 }));
}
// Jours fermés = jours fériés français (automatiques, sauf si l'ESAT travaille ce jour-là) + fermetures ajoutées par l'ESAT.
// Une ligne dont le motif commence par « ! » signifie « l'ESAT travaille ce jour férié ».
const OUVERT = '!ouvert';
function mapFermes(lignes, annees) {
  const m = {};
  const ouverts = new Set((lignes || []).filter((x) => String(x.motif || '').startsWith('!')).map((x) => String(x.jour).slice(0, 10)));
  annees.forEach((an) => feriesFrance(an).forEach((f) => { if (!ouverts.has(f.jour)) m[f.jour] = f.motif; }));
  (lignes || []).forEach((x) => { if (!String(x.motif || '').startsWith('!')) m[String(x.jour).slice(0, 10)] = x.motif || 'Fermeture'; });
  return m;
}

function prochainOuvre(iso) {
  let d = dateDepuisISO(iso);
  do { d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  return isoDe(d);
}
function grouperFermetures(liste) {
  const g = [];
  liste.forEach((x) => {
    const dern = g[g.length - 1];
    if (dern && dern.motif === x.motif && prochainOuvre(dern.fin) === x.jour) dern.fin = x.jour;
    else g.push({ debut: x.jour, fin: x.jour, motif: x.motif });
  });
  return g;
}
function periodeTexte(debut, fin) {
  const a = dateDepuisISO(debut); const b = dateDepuisISO(fin);
  if (debut === fin) return a.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const sameAn = a.getFullYear() === b.getFullYear();
  return 'du ' + a.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: sameAn ? undefined : 'numeric' }) + ' au ' + b.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Messages du bloc « absences prévues » : conservés quand la page se recharge après une action
function ctxAbsences(base) {
  if (!S.abs) S.abs = { flash: '', erreur: '' };
  return { ...base, get flash() { return S.abs.flash; }, set flash(v) { S.abs.flash = v; }, get erreur() { return S.abs.erreur; }, set erreur(v) { S.abs.erreur = v; } };
}

async function chargerPlanning(garderMessages) {
  if (!garderMessages) S.abs = null;
  const p = S.profil;
  const ancien = garderMessages && S.pl ? S.pl : {};
  const auj = new Date();
  const debutFermes = isoJour(auj.getFullYear(), 0, 1);
  const [at, tr, st, ab, fe] = await Promise.all([
    sb.from('ateliers').select('id, nom').eq('esat_id', p.esat_id).order('nom'),
    sb.from('travailleurs').select('id, prenom, nom, atelier_id, actif').eq('esat_id', p.esat_id).order('nom'),
    sb.from('statuts').select('*').order('ordre').order('code'),
    sb.from('absences_prevues').select('id, travailleur_id, statut_id, debut, fin, note').gte('fin', aujourdhuiISO()).order('debut'),
    sb.from('jours_fermes').select('id, jour, motif').gte('jour', debutFermes).order('jour')
  ]);
  const ko = [at, tr, st].find((x) => x.error);
  if (ko) return vueMessage('Chargement impossible', ko.error.message);
  S.pl = {
    ateliers: at.data, travailleurs: tr.data, statuts: st.data,
    absences: ab.error ? [] : ab.data, fermes: fe.error ? [] : fe.data, indispo: !!(ab.error || fe.error),
    msg: ancien.msg || '', err: ancien.err || '', annee: ancien.annee || auj.getFullYear()
  };
  vuePlanning();
}

async function ajouterFermetures(lignes, texteOk) {
  const pl = S.pl;
  const rows = lignes.map((x) => ({ esat_id: S.profil.esat_id, jour: x.jour, motif: x.motif }));
  if (!rows.length) { pl.err = 'Aucun jour ouvré à ajouter.'; pl.msg = ''; return vuePlanning(); }
  S.abs = null;
  const { error } = await sb.from('jours_fermes').upsert(rows, { onConflict: 'esat_id,jour', ignoreDuplicates: true });
  if (error) { pl.err = 'Enregistrement impossible : ' + error.message; pl.msg = ''; return vuePlanning(); }
  pl.err = ''; pl.msg = texteOk;
  return chargerPlanning(true);
}

async function basculerFerie(f, travaille) {
  const pl = S.pl;
  S.abs = null;
  const requete = travaille
    ? sb.from('jours_fermes').upsert([{ esat_id: S.profil.esat_id, jour: f.jour, motif: OUVERT }], { onConflict: 'esat_id,jour' })
    : sb.from('jours_fermes').delete().eq('esat_id', S.profil.esat_id).eq('jour', f.jour);
  const { error } = await requete;
  if (error) { pl.err = 'Enregistrement impossible : ' + error.message; pl.msg = ''; return vuePlanning(); }
  pl.err = ''; pl.msg = travaille ? f.motif + ' : l’ESAT travaille ce jour-là, il n’est plus compté comme fermé.' : f.motif + ' : jour férié rétabli.';
  return chargerPlanning(true);
}

async function retirerFermeture(g) {
  const pl = S.pl;
  S.abs = null;
  const { error } = await sb.from('jours_fermes').delete().eq('esat_id', S.profil.esat_id).gte('jour', g.debut).lte('jour', g.fin);
  if (error) { pl.err = 'Suppression impossible : ' + error.message; pl.msg = ''; return vuePlanning(); }
  pl.err = ''; pl.msg = 'Fermeture retirée.';
  return chargerPlanning(true);
}

// Bloc réutilisable : prévoir des absences à l'avance (administrateur : tout l'ESAT ; moniteur : son atelier)
function blocAbsencesPrevues(c) {
  const parId = Object.fromEntries(c.statuts.map((s) => [s.id, s]));
  const parTrav = Object.fromEntries(c.workers.map((w) => [w.id, w]));
  const nomAtelier = (id) => (c.ateliers.find((a) => a.id === id) || {}).nom || '';
  const motifs = c.statuts.filter((s) => !estDefaut(s, 'P'));
  const sansP = (s) => (estDefaut(s, 'A') ? 'Absent (non précisé)' : s.nom);
  const actifs = c.workers.filter((w) => w.actif).sort(parNomPrenom);
  const auj = aujourdhuiISO();

  const selTrav = h('select', { id: 'apTrav', class: 'in' }, h('option', { value: '' }, 'Choisir…'),
    c.ateliers.length > 1 && c.parAtelier
      ? c.ateliers.map((a) => h('optgroup', { label: a.nom }, actifs.filter((w) => w.atelier_id === a.id).map((w) => h('option', { value: w.id }, w.nom + ' ' + w.prenom))))
      : actifs.map((w) => h('option', { value: w.id }, w.nom + ' ' + w.prenom)));
  const selMotif = h('select', { id: 'apStatut', class: 'in' }, motifs.map((s) => h('option', { value: s.id }, sansP(s))));
  const champDebut = h('input', { id: 'apDebut', class: 'in', type: 'date', min: isoDe(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)) });
  const champFin = h('input', { id: 'apFin', class: 'in', type: 'date' });
  const champNote = h('input', { id: 'apNote', class: 'in', type: 'text', maxlength: '80', placeholder: 'Ex. rendez-vous médical (facultatif)' });

  const ajouter = async () => {
    const trav = selTrav.value; const st = selMotif.value; const debut = champDebut.value; const fin = champFin.value || debut;
    const refus = (t) => { c.flash = ''; c.erreur = t; c.redessiner(); };
    if (!trav) return refus('Choisissez la personne concernée.');
    if (!st) return refus('Choisissez le motif.');
    if (!debut) return refus('Indiquez le premier jour de l’absence.');
    if (fin < debut) return refus('La date de fin ne peut pas être avant la date de début.');
    const { error } = await sb.from('absences_prevues').insert({
      esat_id: S.profil.esat_id, travailleur_id: trav, statut_id: st, debut, fin, note: champNote.value.trim() || null, cree_par: S.user.id
    });
    if (error) return refus(/absences_prevues|does not exist|schema cache/i.test(error.message) ? 'Cette option n’est pas encore activée : l’éditeur doit exécuter atelio-v21.sql.' : 'Enregistrement impossible : ' + error.message);
    c.erreur = ''; c.flash = 'Absence prévue enregistrée.';
    await c.recharger();
  };
  const retirer = async (it) => {
    const { error } = await sb.from('absences_prevues').delete().eq('id', it.id);
    if (error) { c.flash = ''; c.erreur = 'Suppression impossible : ' + error.message; return c.redessiner(); }
    c.erreur = ''; c.flash = 'Absence prévue retirée.';
    await c.recharger();
  };

  const items = c.items.filter((it) => it.fin >= auj && parTrav[it.travailleur_id]);
  const liste = items.length === 0
    ? h('p', { class: 'muted' }, 'Aucune absence prévue pour le moment.')
    : h('ul', { class: 'list', style: 'gap:8px' }, items.map((it) => {
        const w = parTrav[it.travailleur_id]; const s = parId[it.statut_id];
        const enCours = it.debut <= auj && auj <= it.fin;
        return h('li', { class: 'prevue' },
          h('div', { class: 'stack', style: 'gap:2px;min-width:0' },
            h('strong', {}, w.prenom + ' ' + w.nom, c.parAtelier ? h('span', { class: 'muted', style: 'font-weight:430' }, ' · ' + nomAtelier(w.atelier_id)) : null),
            h('span', { class: 'muted' }, periodeTexte(it.debut, it.fin), it.note ? ' · ' + it.note : '')),
          h('div', { class: 'row', style: 'justify-content:flex-end;gap:10px;flex-wrap:nowrap' },
            enCours ? h('span', { class: 'tag' }, 'En cours') : null,
            s ? h('span', { class: 'pill', style: '--c:' + couleurSure(s.couleur) }, s.nom) : null,
            h('button', { type: 'button', class: 'rm', 'aria-label': 'Retirer l’absence prévue de ' + w.prenom + ' ' + w.nom, onClick: () => retirer(it) }, 'Retirer')));
      }));

  return h('section', { class: 'card stack', 'aria-labelledby': 't-prevues' },
    h('h2', { id: 't-prevues' }, 'Absences prévues'),
    h('p', { class: 'muted' }, 'Congés, rendez-vous, formations… Prévenez Atelio à l’avance : le jour venu, l’absence apparaît déjà dans la saisie du moniteur, qui n’a plus qu’à la confirmer.'),
    c.erreur ? h('p', { class: 'err', role: 'alert' }, c.erreur) : null,
    c.flash ? h('p', { class: 'ok', role: 'status' }, c.flash) : null,
    h('div', { class: 'fields' },
      h('div', { style: 'flex:2 1 220px' }, h('label', { class: 'lbl', for: 'apTrav' }, 'Personne'), selTrav),
      h('div', { style: 'flex:1 1 180px' }, h('label', { class: 'lbl', for: 'apStatut' }, 'Motif'), selMotif),
      h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'apDebut' }, 'Du'), champDebut),
      h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'apFin' }, 'Au (inclus)'), champFin),
      h('div', { style: 'flex:2 1 240px' }, h('label', { class: 'lbl', for: 'apNote' }, 'Précision'), champNote)),
    h('div', {}, h('button', { type: 'button', class: 'primary', onClick: ajouter }, 'Prévoir cette absence')),
    liste);
}

function vuePlanning() {
  const pl = S.pl;
  const annee = new Date().getFullYear();
  const choixAnnee = h('select', { id: 'anneeFeries', class: 'in', style: 'width:auto', onChange: (e) => { pl.annee = +e.target.value; vuePlanning(); } },
    [annee, annee + 1].map((a) => h('option', { value: String(a) }, String(a))));
  choixAnnee.value = String(pl.annee || annee);
  const ouverts = new Set(pl.fermes.filter((x) => String(x.motif || '').startsWith('!')).map((x) => String(x.jour).slice(0, 10)));
  const feries = feriesFrance(pl.annee || annee);
  const nomsFeries = new Set(feries.map((f) => f.jour + '|' + f.motif));
  const champDu = h('input', { id: 'fermeDu', class: 'in', type: 'date' });
  const champAu = h('input', { id: 'fermeAu', class: 'in', type: 'date' });
  const champMotif = h('input', { id: 'fermeMotif', class: 'in', type: 'text', maxlength: '60', placeholder: 'Ex. Journée pédagogique, pont, fermeture de fin d’année' });
  const groupes = grouperFermetures(pl.fermes
    .filter((x) => !String(x.motif || '').startsWith('!') && !nomsFeries.has(String(x.jour).slice(0, 10) + '|' + x.motif))
    .map((x) => ({ ...x, jour: String(x.jour).slice(0, 10) }))
    .sort((a, b) => a.jour.localeCompare(b.jour)));

  const ajouterPlage = () => {
    const du = champDu.value; const au = champAu.value || du; const motif = champMotif.value.trim() || 'Fermeture';
    if (!du) { pl.err = 'Indiquez le premier jour de fermeture.'; pl.msg = ''; return vuePlanning(); }
    if (au < du) { pl.err = 'La date de fin ne peut pas être avant la date de début.'; pl.msg = ''; return vuePlanning(); }
    const jours = [];
    for (let d = dateDepuisISO(du), n = 0; isoDe(d) <= au && n < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), n++) {
      if (d.getDay() >= 1 && d.getDay() <= 5) jours.push({ jour: isoDe(d), motif });
    }
    if (jours.length > 120) { pl.err = 'Période trop longue (120 jours ouvrés au maximum à la fois).'; pl.msg = ''; return vuePlanning(); }
    return ajouterFermetures(jours, 'Ajouté (' + jours.length + ' jour' + (jours.length > 1 ? 's' : '') + ' ouvré' + (jours.length > 1 ? 's' : '') + ').');
  };

  render(pageAvec([
    h('div', { class: 'noprint' }, navPrincipale('planning')),
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, (S.marque && S.marque.nom) || ''), h('h1', {}, 'Planning')),
    pl.indispo ? h('p', { class: 'err', role: 'alert' }, 'Le planning n’est pas encore activé sur votre base de données : l’éditeur doit exécuter le fichier atelio-v21.sql dans Supabase.') : null,
    pl.err ? h('p', { class: 'err', role: 'alert' }, pl.err) : null,
    pl.msg ? h('p', { class: 'ok', role: 'status' }, pl.msg) : null,
    h('section', { class: 'card stack', 'aria-labelledby': 't-fermes' },
      h('h2', { id: 't-fermes' }, 'Jours fériés et journées banalisées'),
      h('p', { class: 'muted' }, 'Les jours fermés sont grisés comme les week-ends dans le tableau de bord, les fiches et les exports, et ne comptent pas dans « Non saisi ».'),
      h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end' },
        h('div', {}, h('label', { class: 'lbl', for: 'anneeFeries' }, 'Jours fériés français (déjà pris en compte)'), choixAnnee)),
      h('ul', { class: 'list', style: 'gap:6px' }, feries.map((f) => {
        const travaille = ouverts.has(f.jour);
        return h('li', { class: 'prevue' + (f.semaine ? '' : ' discret') },
          h('div', { class: 'stack', style: 'gap:2px;min-width:0' }, h('strong', {}, f.motif),
            h('span', { class: 'muted' }, periodeTexte(f.jour, f.jour) + (f.semaine ? '' : ' · tombe un week-end'))),
          f.semaine
            ? (travaille
                ? h('div', { class: 'row', style: 'justify-content:flex-end;gap:10px;flex-wrap:nowrap' }, h('span', { class: 'tag' }, 'L’ESAT travaille'),
                    h('button', { type: 'button', class: 'linkbtn', onClick: () => basculerFerie(f, false) }, 'Rétablir le férié'))
                : h('button', { type: 'button', class: 'linkbtn', 'aria-label': 'L’ESAT travaille le ' + f.motif, onClick: () => basculerFerie(f, true) }, 'L’ESAT travaille ce jour-là'))
            : null);
      })),
      h('h3', { style: 'margin-top:8px' }, 'Journées banalisées et fermetures de votre ESAT'),
      h('p', { class: 'muted' }, 'Journée pédagogique, pont, fermeture de fin d’année… ajoutez ici les jours où votre ESAT est fermé en plus des jours fériés.'),
      h('div', { class: 'fields' },
        h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'fermeDu' }, 'Du'), champDu),
        h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'fermeAu' }, 'Au (inclus, facultatif)'), champAu),
        h('div', { style: 'flex:2 1 260px' }, h('label', { class: 'lbl', for: 'fermeMotif' }, 'Motif'), champMotif)),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: ajouterPlage }, 'Ajouter')),
      groupes.length === 0
        ? h('p', { class: 'muted' }, 'Aucune journée banalisée ni fermeture ajoutée.')
        : h('ul', { class: 'list', style: 'gap:8px' }, groupes.map((g) => h('li', { class: 'prevue' },
            h('div', { class: 'stack', style: 'gap:2px;min-width:0' }, h('strong', {}, g.motif || 'Fermeture'), h('span', { class: 'muted' }, periodeTexte(g.debut, g.fin))),
            h('button', { type: 'button', class: 'rm', 'aria-label': 'Retirer : ' + (g.motif || 'fermeture') + ', ' + periodeTexte(g.debut, g.fin), onClick: () => retirerFermeture(g) }, 'Retirer'))))),
    blocAbsencesPrevues(ctxAbsences({
      workers: pl.travailleurs, ateliers: pl.ateliers, statuts: pl.statuts, items: pl.absences, parAtelier: true,
      redessiner: () => vuePlanning(), recharger: () => { S.pl.msg = ''; S.pl.err = ''; return chargerPlanning(true); }
    }))
  ], true));
}

// ---------------------------------------------------------------------
// JOURNAL DES MODIFICATIONS (administrateur d'ESAT)
// ---------------------------------------------------------------------
const TYPES_JOURNAL = { tous: 'Tout', presence: 'Présences', validation: 'Validations de journée', cloture: 'Clôtures de mois' };
const GROUPE_TYPE = { presence: 'presence', validation: 'validation', reouverture: 'validation', cloture: 'cloture', reouverture_mois: 'cloture' };

async function chargerJournal(options) {
  const ancien = S.j || {};
  const o = { periode: 30, type: 'tous', atelier: 'tous', texte: '', limite: 500, ...ancien, ...(options || {}) };
  render(pageAvec([h('div', { class: 'noprint' }, navPrincipale('journal')), h('p', { class: 'muted' }, 'Chargement…')], true));
  const depuis = new Date(Date.now() - o.periode * 86400000).toISOString();
  const [jr, at] = await Promise.all([
    sb.from('journal').select('id, quand, user_id, user_email, user_role, type, jour, atelier_id, cible, avant, apres').gte('quand', depuis).order('quand', { ascending: false }).limit(o.limite),
    sb.from('ateliers').select('id, nom').eq('esat_id', S.profil.esat_id).order('nom')
  ]);
  S.j = { ...o, ateliers: at.error ? [] : at.data, lignes: jr.error ? [] : jr.data, indispo: !!jr.error, erreur: jr.error ? jr.error.message : '' };
  vueJournal();
}

function regrouperJournal(lignes) {
  const sortie = [];
  lignes.forEach((e) => {
    const g = sortie[sortie.length - 1];
    if (e.type === 'presence' && g && g.type === 'presence' && g.user_id === e.user_id && g.jour === e.jour
      && (g.apres || '') === (e.apres || '') && (g.avant || '') === (e.avant || '') && String(g.quand).slice(0, 16) === String(e.quand).slice(0, 16)) g.membres.push(e);
    else sortie.push({ ...e, membres: [e] });
  });
  return sortie.flatMap((g) => (g.type === 'presence' && g.membres.length >= 4 ? [g] : g.membres.map((m) => ({ ...m, membres: [m] }))));
}

function decrireJournal(e) {
  const mois = (c) => (/^\d{4}-\d{2}$/.test(c || '') ? libelleMois(+c.slice(0, 4), +c.slice(5, 7) - 1) : c);
  if (e.type === 'presence') {
    if (e.membres && e.membres.length >= 4) return [h('strong', {}, nf(e.membres.length) + ' présences enregistrées d’un coup : '), (e.apres || 'supprimées'),
      h('details', { class: 'donnees' }, h('summary', {}, 'Voir les noms'), h('p', { class: 'muted' }, e.membres.map((m) => m.cible).join(', ')))];
    if (e.avant == null) return [h('strong', {}, e.cible), ' : saisie « ' + e.apres + ' »'];
    if (e.apres == null) return [h('strong', {}, e.cible), ' : saisie supprimée (c’était « ' + e.avant + ' »)'];
    return [h('strong', {}, e.cible), ' : ' + e.avant + ' → ', h('strong', {}, e.apres)];
  }
  if (e.type === 'validation') return ['Journée validée · atelier ', h('strong', {}, e.cible || '')];
  if (e.type === 'reouverture') return ['Journée rouverte pour correction · atelier ', h('strong', {}, e.cible || '')];
  if (e.type === 'cloture') return [h('strong', {}, 'Mois clôturé'), ' : ' + mois(e.cible)];
  if (e.type === 'reouverture_mois') return [h('strong', {}, 'Mois rouvert'), ' : ' + mois(e.cible)];
  return e.type;
}

function vueJournal() {
  const j = S.j;
  const q = norm(j.texte);
  const filtres = j.lignes.filter((e) => (j.type === 'tous' || GROUPE_TYPE[e.type] === j.type)
    && (j.atelier === 'tous' || e.atelier_id === j.atelier)
    && (!q || norm((e.cible || '') + ' ' + (e.user_email || '')).includes(q)));
  const lignes = regrouperJournal(filtres);
  const selP = h('select', { id: 'jPeriode', class: 'in', style: 'width:auto', onChange: (e) => chargerJournal({ periode: +e.target.value }) },
    [[7, '7 derniers jours'], [30, '30 derniers jours'], [90, '90 derniers jours'], [365, '12 derniers mois']].map(([v, t]) => h('option', { value: String(v) }, t)));
  selP.value = String(j.periode);
  const selT = h('select', { id: 'jType', class: 'in', style: 'width:auto', onChange: (e) => { j.type = e.target.value; vueJournal(); } },
    Object.entries(TYPES_JOURNAL).map(([v, t]) => h('option', { value: v }, t)));
  selT.value = j.type;
  const selA = h('select', { id: 'jAtelier', class: 'in', style: 'width:auto;max-width:260px', onChange: (e) => { j.atelier = e.target.value; vueJournal(); } },
    h('option', { value: 'tous' }, 'Tous les ateliers'), j.ateliers.map((a) => h('option', { value: a.id }, a.nom)));
  selA.value = j.atelier;
  const champ = h('input', { id: 'jTexte', class: 'in', type: 'search', value: j.texte, placeholder: 'Nom ou e-mail', style: 'min-width:200px',
    onInput: (e) => { j.texte = e.target.value; clearTimeout(j.t); j.t = setTimeout(() => { vueJournal(); const c2 = document.getElementById('jTexte'); if (c2) { c2.focus(); c2.setSelectionRange(c2.value.length, c2.value.length); } }, 250); } });

  const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const table = h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('caption', { class: 'sr' }, 'Journal des modifications'),
    h('thead', {}, h('tr', {}, h('th', {}, 'Quand'), h('th', {}, 'Qui'), h('th', {}, 'Jour concerné'), h('th', {}, 'Modification'))),
    h('tbody', {}, lignes.map((e) => h('tr', {},
      h('td', { style: 'white-space:nowrap' }, quand(e.quand)),
      h('td', {}, e.user_email || 'Système', e.user_role && ROLES[e.user_role] ? h('div', { class: 'muted', style: 'font-size:13px' }, ROLES[e.user_role]) : null),
      h('td', { style: 'white-space:nowrap' }, e.jour ? (e.type === 'cloture' || e.type === 'reouverture_mois' ? '—' : jourCourt(e.jour)) : '—'),
      h('td', {}, decrireJournal(e)))))));

  render(pageAvec([
    h('div', { class: 'noprint' }, navPrincipale('journal')),
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, (S.marque && S.marque.nom) || ''), h('h1', {}, 'Journal des ', h('em', {}, 'modifications'))),
    h('p', { class: 'muted' }, 'Qui a saisi, modifié ou validé quoi, et quand. Ce journal s’écrit tout seul : personne ne peut le modifier ni l’effacer, pas même un administrateur.'),
    j.indispo
      ? h('p', { class: 'err', role: 'alert' }, 'Le journal n’est pas encore activé sur votre base de données : l’éditeur doit exécuter le fichier atelio-v21.sql dans Supabase.')
      : [h('div', { class: 'row', style: 'justify-content:flex-start;align-items:flex-end' },
          h('div', {}, h('label', { class: 'lbl', for: 'jPeriode' }, 'Période'), selP),
          h('div', {}, h('label', { class: 'lbl', for: 'jType' }, 'Type'), selT),
          h('div', {}, h('label', { class: 'lbl', for: 'jAtelier' }, 'Atelier'), selA),
          h('div', {}, h('label', { class: 'lbl', for: 'jTexte' }, 'Rechercher'), champ)),
        lignes.length === 0 ? h('p', { class: 'card' }, 'Aucune modification sur cette période avec ces filtres.') : table,
        j.lignes.length >= j.limite ? h('div', {}, h('button', { type: 'button', class: 'secondary', onClick: () => chargerJournal({ limite: j.limite + 500 }) }, 'Afficher plus (anciennes modifications)')) : null]
  ], true));
}

// ---------------------------------------------------------------------
// DATA (éditeur) : activité des ESAT clients, pastilles, pistes d'accompagnement, carnet de suivi, bilan imprimable (V31)
// Les chiffres viennent de la fonction sécurisée « data_esat » (atelio-v31.sql) : des totaux et des dates,
// jamais un nom de travailleur, un statut personnel, une présence individuelle ni une adresse e-mail.
// État : S.dt = { esats, bruts, carnet, vue: 'apercu' | 'esat' | 'bilan', sel, type, ref, brut, calc, choix, form, ... }
// ---------------------------------------------------------------------
const SEUILS_DATA = { vert: 0.9, orange: 0.7, joursOrange: 7, joursRouge: 14, jourCloture: 10, rattrapage: 0.4, fenetre: 30 };
const PERIODES_DATA = { mois: { libelle: 'Mois', n: 1 }, trimestre: { libelle: 'Trimestre', n: 3 }, semestre: { libelle: 'Semestre', n: 6 } };
const NIVEAUX_DATA = {
  vert: { libelle: 'En forme', couleur: '#2F7B3A' },
  orange: { libelle: 'À surveiller', couleur: '#B34700' },
  rouge: { libelle: 'À contacter', couleur: '#A12D2D' },
  gris: { libelle: 'Pas encore démarré', couleur: '#476788' }
};
const OFFRES_DATA = { moniteurs: 'Formation moniteurs', administrateur: 'Formation administrateur', import: 'Aide à l’import des travailleurs', cantine: 'Paramétrage de la cantine' };
const COULEUR_MEME_JOUR = '#004EBA';
const COULEUR_RATTRAPAGE = '#8FB3E8';

const jour10 = (iso) => String(iso).slice(0, 10);
const dateFr = (iso) => dateDepuisISO(jour10(iso)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const dateFrCourte = (iso) => dateDepuisISO(jour10(iso)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
// Nombre de jours (calendaires) entre une date ou un horodatage et aujourd'hui
function joursDepuis(ts) {
  if (!ts) return null;
  const d = new Date(ts);
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const n = new Date(); const b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.max(0, Math.round((b - a) / 86400000));
}
const ilYa = (n) => (n == null ? 'jamais' : n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : 'il y a ' + n + ' jours');
const pluriel = (n, un, plusieurs) => nf(n) + ' ' + (n > 1 ? plusieurs : un);

// Bornes du mois, du trimestre ou du semestre civil qui contient la date « refIso »
function bornesPeriode(type, refIso) {
  const d = dateDepuisISO(refIso);
  const n = PERIODES_DATA[type].n;
  const m0 = Math.floor(d.getMonth() / n) * n;
  return { debut: isoJour(d.getFullYear(), m0, 1), fin: isoDe(new Date(d.getFullYear(), m0 + n, 0)), annee: d.getFullYear(), m0, n };
}
const decalerPeriode = (type, refIso, delta) => { const b = bornesPeriode(type, refIso); return isoDe(new Date(b.annee, b.m0 + delta * b.n, 1)); };
function libellePeriode(type, b) {
  if (type === 'mois') return libelleMois(b.annee, b.m0);
  if (type === 'trimestre') return 'T' + (b.m0 / 3 + 1) + ' ' + b.annee + ' (' + moisCourt(b.annee, b.m0) + ' à ' + moisCourt(b.annee, b.m0 + 2) + ')';
  return (b.m0 === 0 ? '1er' : '2e') + ' semestre ' + b.annee;
}

// Fonction activée pour cet ESAT ? (même règle que aFonction, mais pour l'ESAT dont on lit les chiffres)
function fonctionEsat(brut, cle) {
  const f = brut && brut.esat && brut.esat.fonctions;
  if (f && typeof f[cle] === 'boolean') return f[cle];
  const d = FONCTIONS.find((x) => x.cle === cle);
  return d ? d.defaut : false;
}
const anneesEntre = (debut, fin) => { const r = []; for (let a = +debut.slice(0, 4); a <= +fin.slice(0, 4); a++) r.push(a); return r; };

// Jours attendus : du lundi au vendredi, hors jours fériés et fermetures de l'ESAT
function joursOuvres(debut, fin, fermes) {
  const out = [];
  for (let iso = debut; iso <= fin; iso = decalerJour(iso, 1)) {
    const g = dateDepuisISO(iso).getDay();
    if (g >= 1 && g <= 5 && !fermes[iso]) out.push(iso);
  }
  return out;
}

// Activité d'un ESAT sur [debut, fin] (la fin est plafonnée à hier : la journée en cours n'est pas comptée).
// Un atelier compte à partir de son premier jour d'activité ; sans travailleur actif ou jamais utilisé, il est signalé à part.
function activiteSur(brut, debut, fin, fermes, auj) {
  const hier = decalerJour(auj, -1);
  const f = fin < hier ? fin : hier;
  const jours = f >= debut ? joursOuvres(debut, f, fermes) : [];
  const ateliers = (brut.ateliers || []).map((a) => {
    const base = { id: a.id, nom: a.nom, travailleurs: a.travailleurs_actifs || 0, derniereSaisie: a.derniere_saisie || null, attendus: 0, valides: 0, rattrapage: 0, taux: null };
    if (!base.travailleurs) return { ...base, etat: 'sans-travailleur' };
    if (!a.premiere_activite) return { ...base, etat: 'pas-demarre' };
    const attendus = jours.filter((j) => j >= jour10(a.premiere_activite));
    const set = new Set(attendus);
    let valides = 0; let rattrapage = 0;
    (brut.validations || []).forEach((v) => {
      if (v.atelier_id !== a.id || !set.has(jour10(v.jour))) return;
      valides++;
      if (jour10(v.le) > jour10(v.jour)) rattrapage++;
    });
    return { ...base, etat: 'actif', attendus: attendus.length, valides, rattrapage, taux: attendus.length ? valides / attendus.length : null };
  });
  const somme = (k) => ateliers.reduce((t, a) => t + a[k], 0);
  const attendus = somme('attendus'); const valides = somme('valides'); const rattrapage = somme('rattrapage');
  return {
    debut, fin: f, ateliers, attendus, valides, rattrapage,
    taux: attendus ? valides / attendus : null,
    partMemeJour: valides ? (valides - rattrapage) / valides : null
  };
}

// Mois par mois sur les « nb » derniers mois se terminant dans le mois de « finIso »
function serieMensuelle(brut, finIso, nb, fermes, auj) {
  const d = dateDepuisISO(finIso);
  const out = [];
  for (let i = nb - 1; i >= 0; i--) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const debut = isoDe(dt); const fin = isoDe(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
    out.push({ a: dt.getFullYear(), m: dt.getMonth(), ...activiteSur(brut, debut, fin, fermes, auj) });
  }
  return out;
}

// Mois terminés d'une période et état de leur clôture (à temps = avant le 10 du mois suivant)
function cloturesPeriode(brut, b, auj) {
  const mois = [];
  for (let k = 0; k < b.n; k++) {
    const dt = new Date(b.annee, b.m0 + k, 1);
    const debut = isoDe(dt); const fin = isoDe(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
    if (fin >= auj) break;
    if (!(brut.ateliers || []).some((a) => a.premiere_activite && jour10(a.premiere_activite) <= fin)) continue;
    const c = (brut.clotures || []).find((x) => jour10(x.mois) === debut);
    const limite = isoDe(new Date(dt.getFullYear(), dt.getMonth() + 1, SEUILS_DATA.jourCloture));
    mois.push({ a: dt.getFullYear(), m: dt.getMonth(), cloture: !!c, le: c ? jour10(c.cloture_le) : null, aTemps: !!c && jour10(c.cloture_le) <= limite, enRetard: !c && auj > limite });
  }
  return { mois, cloturesNb: mois.filter((x) => x.cloture).length, aTempsNb: mois.filter((x) => x.aTemps).length };
}

// Le mois précédent aurait dû être clôturé : on est après le 10 et il ne l'est pas (si la clôture est activée pour l'ESAT)
function clotureEnRetard(brut, auj) {
  if (!fonctionEsat(brut, 'reporting')) return null;
  const d = dateDepuisISO(auj);
  if (d.getDate() <= SEUILS_DATA.jourCloture) return null;
  const dt = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const debut = isoDe(dt); const fin = isoDe(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
  if (!(brut.ateliers || []).some((a) => a.premiere_activite && jour10(a.premiere_activite) <= fin)) return null;
  if ((brut.clotures || []).some((x) => jour10(x.mois) === debut)) return null;
  return { a: dt.getFullYear(), m: dt.getMonth() };
}

// Pastille : vert, orange, rouge, ou gris si l'ESAT n'a encore rien saisi. Seuils dans SEUILS_DATA.
function evaluerEsat(brut, auj) {
  const fermes = mapFermes(brut.jours_fermes, anneesEntre(decalerJour(auj, -SEUILS_DATA.fenetre - 31), auj));
  const act = activiteSur(brut, decalerJour(auj, -SEUILS_DATA.fenetre), decalerJour(auj, -1), fermes, auj);
  const comptes = brut.comptes || {};
  const jamaisSaisi = !(brut.ateliers || []).some((a) => a.premiere_activite);
  const jamais = !comptes.derniere_activite;
  const sansActivite = jamais ? null : joursDepuis(comptes.derniere_activite);
  const retard = clotureEnRetard(brut, auj);
  const raisons = [];
  let niveau = 'vert';
  const monter = (n) => { const ordre = ['vert', 'orange', 'rouge']; if (ordre.indexOf(n) > ordre.indexOf(niveau)) niveau = n; };
  if (jamaisSaisi && jamais) {
    return { niveau: 'gris', raisons: ['Aucune saisie ni connexion pour l’instant.'], act, fermes, sansActivite, retard, comptes };
  }
  if (act.taux != null) {
    if (act.taux < SEUILS_DATA.orange) { monter('rouge'); raisons.push('Seulement ' + pct(act.taux) + ' des journées validées sur 30 jours.'); }
    else if (act.taux < SEUILS_DATA.vert) { monter('orange'); raisons.push(pct(act.taux) + ' des journées validées sur 30 jours (objectif ' + pct(SEUILS_DATA.vert) + ').'); }
  }
  if (jamais || sansActivite > SEUILS_DATA.joursRouge) { monter('rouge'); raisons.push(jamais ? 'Aucun compte n’a jamais été utilisé.' : 'Aucune activité depuis ' + sansActivite + ' jours.'); }
  else if (sansActivite > SEUILS_DATA.joursOrange) { monter('orange'); raisons.push('Aucune activité depuis ' + sansActivite + ' jours.'); }
  if (retard) { monter('rouge'); raisons.push('Le mois de ' + minuscule(libelleMois(retard.a, retard.m)) + ' n’est pas encore clôturé.'); }
  if (!raisons.length) raisons.push(act.taux != null ? pct(act.taux) + ' des journées validées sur 30 jours, activité récente.' : 'Activité récente.');
  return { niveau, raisons, act, fermes, sansActivite, retard, comptes };
}

// Pistes d'accompagnement : une phrase pour l'éditeur, une phrase pour le client (bilan), et l'offre concernée
function pistesData(brut, ev, act, auj) {
  const p = [];
  const comptes = brut.comptes || {};
  const ateliers = brut.ateliers || [];
  const total = ateliers.reduce((t, a) => t + (a.travailleurs_actifs || 0), 0);
  const ajouter = (id, offre, interne, client) => p.push({ id, offre, interne, client });
  if (!total) {
    ajouter('sans-travailleur', 'import', 'Aucun travailleur actif n’est enregistré : proposer une aide à l’import des travailleurs (fichier Excel).',
      'Aucun travailleur n’est encore enregistré : nous pouvons vous aider à importer votre liste depuis un fichier Excel.');
  } else {
    ateliers.filter((a) => !a.travailleurs_actifs).forEach((a) => ajouter('atelier-vide-' + a.id, 'import',
      'L’atelier « ' + a.nom + ' » n’a aucun travailleur actif : vérifier avec l’administrateur, une aide à l’import est possible.',
      'L’atelier « ' + a.nom + ' » n’a pas encore de travailleur : nous pouvons vous aider à compléter la liste.'));
  }
  if (comptes.admins_jamais > 0) {
    ajouter('admin-jamais', 'administrateur', 'Le compte administrateur n’a jamais été utilisé : proposer une formation administrateur.',
      'Le compte administrateur n’a pas encore été utilisé : une formation administrateur vous permettrait de prendre en main le tableau de bord, les exports et la clôture.');
  }
  if (comptes.moniteurs_jamais > 0) {
    const n = comptes.moniteurs_jamais;
    ajouter('moniteurs-jamais', 'moniteurs', pluriel(n, 'compte moniteur n’a', 'comptes moniteurs n’ont') + ' jamais été utilisé' + (n > 1 ? 's' : '') + ' : vérifier que l’identifiant et le mot de passe provisoire ont bien été transmis, puis proposer une formation moniteurs.',
      pluriel(n, 'compte moniteur n’a', 'comptes moniteurs n’ont') + ' pas encore été utilisé' + (n > 1 ? 's' : '') + ' : une courte formation moniteurs permettrait de ' + (n > 1 ? 'les lancer' : 'le lancer') + '.');
  }
  if (ev.sansActivite != null && ev.sansActivite > SEUILS_DATA.joursRouge) {
    ajouter('inactif', 'moniteurs', 'Aucune activité depuis ' + ev.sansActivite + ' jours : reprendre contact ; une formation moniteurs peut relancer l’usage.',
      'L’activité a ralenti (aucune saisie depuis ' + ev.sansActivite + ' jours) : une formation moniteurs peut relancer l’usage.');
  }
  if (act.taux != null && act.taux < SEUILS_DATA.orange) {
    ajouter('taux-bas', 'moniteurs', 'Seulement ' + pct(act.taux) + ' des journées sont validées : rappeler le geste « Valider la journée » lors d’une formation moniteurs.',
      'Seulement ' + pct(act.taux) + ' des journées sont validées : une formation moniteurs rappellerait comment valider chaque journée.');
  }
  if (act.valides >= 10 && act.partMemeJour != null && 1 - act.partMemeJour >= SEUILS_DATA.rattrapage) {
    ajouter('rattrapage', 'moniteurs', pct(1 - act.partMemeJour) + ' des journées sont validées après coup : rappeler les rappels personnels (« Mon compte ») et le geste du jour, en formation moniteurs.',
      'Une journée sur ' + nf(Math.round(1 / (1 - act.partMemeJour))) + ' environ est validée après coup : un rappel des bons gestes (et des rappels personnels) peut aider.');
  }
  if (act.taux != null && act.taux >= 0.8) {
    act.ateliers.filter((a) => a.etat === 'actif' && a.taux != null && a.taux < SEUILS_DATA.orange && a.attendus >= 5).slice(0, 2).forEach((a) => ajouter('atelier-bas-' + a.id, 'moniteurs',
      'L’atelier « ' + a.nom + ' » valide moins que les autres (' + pct(a.taux) + ') : en parler avec l’administrateur, former le moniteur.',
      'L’atelier « ' + a.nom + ' » valide moins souvent ses journées (' + pct(a.taux) + ') : un temps de formation avec son moniteur peut aider.'));
  }
  if (ev.retard) {
    const mois = minuscule(libelleMois(ev.retard.a, ev.retard.m));
    ajouter('cloture-retard', 'administrateur', 'Le mois de ' + mois + ' n’est pas clôturé : proposer une formation administrateur (Reporting, clôture et exports).',
      'Le mois de ' + mois + ' n’est pas encore clôturé : une formation administrateur vous guide pas à pas (Reporting, clôture, exports pour la paie).');
  }
  if (!fonctionEsat(brut, 'cantine')) {
    ajouter('cantine', 'cantine', 'La cantine n’est pas activée : à proposer si l’ESAT a une cantine (paramétrage de la cantine).',
      'Si votre ESAT a une cantine, nous pouvons vous aider à activer et paramétrer le suivi des repas.');
  }
  return p;
}

// Points forts à valoriser en rendez-vous
function pointsForts(brut, ev, act, cl) {
  const f = [];
  const comptes = brut.comptes || {};
  if (act.taux != null && act.taux >= SEUILS_DATA.vert) f.push(pct(act.taux) + ' des journées attendues sont validées.');
  if (act.partMemeJour != null && act.valides >= 10 && act.partMemeJour >= 0.7 && act.taux != null && act.taux >= SEUILS_DATA.orange) f.push('La plupart des journées sont validées le jour même (' + pct(act.partMemeJour) + ').');
  const totalComptes = (comptes.admins || 0) + (comptes.moniteurs || 0);
  if (totalComptes > 0 && comptes.actifs_30j === totalComptes) f.push('Tous les comptes ont été utilisés ces 30 derniers jours.');
  if (cl && cl.mois.length && cl.aTempsNb === cl.mois.length) f.push(cl.mois.length > 1 ? 'Tous les mois ont été clôturés dans les temps.' : 'Le mois a été clôturé dans les temps.');
  return f;
}

// Tout ce qu'il faut pour afficher la page d'un ESAT (et son bilan)
function calculerDataEsat(dt) {
  const auj = aujourdhuiISO();
  const brut = dt.brut;
  const b = bornesPeriode(dt.type, dt.ref);
  const prec = bornesPeriode(dt.type, decalerPeriode(dt.type, dt.ref, -1));
  const fermes = mapFermes(brut.jours_fermes, anneesEntre(decalerJour(auj, -800), auj));
  const act = activiteSur(brut, b.debut, b.fin, fermes, auj);
  const actPrec = activiteSur(brut, prec.debut, prec.fin, fermes, auj);
  const serie = serieMensuelle(brut, b.fin < auj ? b.fin : auj, 6, fermes, auj);
  const cl = cloturesPeriode(brut, b, auj);
  const ev = evaluerEsat(brut, auj);
  return { auj, b, prec, fermes, act, actPrec, serie, cl, ev, pistes: pistesData(brut, ev, act, auj), forts: pointsForts(brut, ev, act, cl), enCours: b.fin >= auj };
}

// ---------------------------------------------------------------------
// Chargement
// ---------------------------------------------------------------------
const lireDataEsat = (esatId, debut, fin) => sb.rpc('data_esat', { p_esat: esatId, p_debut: debut, p_fin: fin });
const dataIndispo = (error) => !!error && /data_esat|csm_suivi|schema cache|does not exist|could not find/i.test(error.message || '');
const MSG_DATA_INDISPO = 'L’onglet Data n’est pas encore activé sur votre base de données : exécutez d’abord le fichier atelio-v31.sql dans Supabase (SQL Editor).';

async function chargerData(opts) {
  navPrincipale('data');
  render(pageAvec([h('p', { class: 'muted' }, 'Chargement…')], true));
  const auj = aujourdhuiISO();
  const es = await sb.from('esats').select('id, nom, cree_le').order('cree_le');
  if (es.error) return vueMessage('Chargement impossible', es.error.message);
  const ancien = S.dt || {};
  const dt = { esats: es.data || [], bruts: {}, erreurs: {}, carnet: [], indispo: false, vue: 'apercu', sel: null, type: ancien.type || 'trimestre', ref: auj, form: { jour: auj, note: '', action: '', prochain: '' }, choix: {}, msg: '', err: '' };
  const [res, cn] = await Promise.all([
    Promise.all(dt.esats.map((e) => lireDataEsat(e.id, decalerJour(auj, -45), auj))),
    sb.from('csm_suivi').select('*').order('jour', { ascending: false })
  ]);
  res.forEach((r, i) => {
    if (r.error) { dt.erreurs[dt.esats[i].id] = r.error.message; if (dataIndispo(r.error)) dt.indispo = true; }
    else dt.bruts[dt.esats[i].id] = r.data;
  });
  if (cn.error) { if (dataIndispo(cn.error)) dt.indispo = true; } else dt.carnet = cn.data || [];
  S.dt = dt;
  if (opts && opts.esat && !dt.indispo) return ouvrirDataEsat(opts.esat);
  vueData();
}

// Ouvre la page d'un ESAT : une seule lecture couvre la période choisie, la précédente, six mois de courbe et les 30 derniers jours
async function ouvrirDataEsat(id, opts) {
  const dt = S.dt;
  const auj = aujourdhuiISO();
  if (opts && opts.type) dt.type = opts.type;
  if (opts && opts.ref) dt.ref = opts.ref;
  const b = bornesPeriode(dt.type, dt.ref);
  const prec = bornesPeriode(dt.type, decalerPeriode(dt.type, dt.ref, -1));
  const dFin = dateDepuisISO(b.fin < auj ? b.fin : auj);
  const debutSerie = isoDe(new Date(dFin.getFullYear(), dFin.getMonth() - 5, 1));
  let debut = [prec.debut, debutSerie, decalerJour(auj, -45)].sort()[0];
  const plancher = decalerJour(auj, -790);
  if (debut < plancher) debut = plancher;
  dt.sel = id; dt.vue = 'esat'; dt.chargement = true;
  vueDataEsat();
  const r = await lireDataEsat(id, debut, auj);
  dt.chargement = false;
  if (r.error) {
    dt.err = dataIndispo(r.error) ? MSG_DATA_INDISPO : 'Lecture impossible : ' + r.error.message;
    dt.brut = null; dt.calc = null;
  } else {
    dt.err = '';
    dt.brut = r.data;
    dt.calc = calculerDataEsat(dt);
    if (!dt.choix[id]) dt.choix[id] = {};
  }
  vueDataEsat();
}

// Carnet de suivi (visible de l'éditeur seul)
async function ajouterNoteCsm() {
  const dt = S.dt; const f = dt.form;
  const note = (f.note || '').trim(); const action = (f.action || '').trim();
  const echec = (t) => { dt.err = t; dt.msg = ''; vueDataEsat(); };
  if (!note && !action && !f.prochain) return echec('Écrivez une note, une action ou une date de prochain rendez-vous.');
  if (note.length > 2000) return echec('La note est limitée à 2 000 signes.');
  if (action.length > 300) return echec('L’action est limitée à 300 signes.');
  const ligne = { esat_id: dt.sel, jour: f.jour || aujourdhuiISO(), note: note || null, action: action || null, prochain_rdv: f.prochain || null };
  const { data, error } = await sb.from('csm_suivi').insert(ligne).select('*');
  if (error) return echec(dataIndispo(error) ? MSG_DATA_INDISPO : 'Enregistrement impossible : ' + error.message);
  if (!data || !data.length) return echec('La note n’a pas été enregistrée (droits insuffisants).');
  dt.carnet = [data[0], ...dt.carnet];
  dt.form = { jour: aujourdhuiISO(), note: '', action: '', prochain: '' };
  dt.err = ''; dt.msg = 'Note ajoutée au carnet de suivi.';
  vueDataEsat();
}
async function supprimerNoteCsm(n) {
  const dt = S.dt;
  const { data, error } = await sb.from('csm_suivi').delete().eq('id', n.id).select('id');
  if (error || !data || !data.length) { dt.err = 'Suppression impossible' + (error ? ' : ' + error.message : '.'); dt.msg = ''; return vueDataEsat(); }
  dt.carnet = dt.carnet.filter((x) => x.id !== n.id);
  dt.err = ''; dt.msg = 'Note supprimée.';
  vueDataEsat();
}

// ---------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------
function pastilleData(niveau, grande) {
  const n = NIVEAUX_DATA[niveau];
  return h('span', { class: 'pastille-data', style: 'display:inline-flex;align-items:center;gap:8px;font-weight:700;color:' + n.couleur + (grande ? ';font-size:17px' : '') },
    h('span', { 'aria-hidden': 'true', style: 'width:' + (grande ? 16 : 13) + 'px;height:' + (grande ? 16 : 13) + 'px;border-radius:50%;background:' + n.couleur + ';display:inline-block' }), n.libelle);
}

function notesDe(dt, esatId) { return (dt.carnet || []).filter((n) => n.esat_id === esatId).sort((a, b) => String(b.jour).localeCompare(String(a.jour)) || String(b.cree_le || '').localeCompare(String(a.cree_le || ''))); }

function vueData() {
  const dt = S.dt;
  const auj = aujourdhuiISO();
  navPrincipale('data');
  const cartes = dt.esats.map((e) => {
    const brut = dt.bruts[e.id];
    const notes = notesDe(dt, e.id);
    const prochain = notes.map((n) => n.prochain_rdv).filter((d) => d && jour10(d) >= auj).sort()[0];
    const dernier = notes[0];
    if (!brut) {
      return h('div', { class: 'card stack' }, h('h2', {}, e.nom), h('p', { class: 'err', role: 'alert' }, dataIndispo({ message: dt.erreurs[e.id] }) ? MSG_DATA_INDISPO : 'Lecture impossible : ' + (dt.erreurs[e.id] || 'erreur inconnue')));
    }
    const ev = evaluerEsat(brut, auj);
    const c = brut.comptes || {};
    const totalComptes = (c.admins || 0) + (c.moniteurs || 0);
    return h('div', { class: 'card stack', 'data-esat': e.nom },
      h('div', { class: 'row', style: 'align-items:flex-start' }, h('h2', {}, e.nom), pastilleData(ev.niveau, true)),
      h('ul', { class: 'stack', style: 'gap:4px;padding-left:20px;margin:0' }, ev.raisons.map((r) => h('li', { class: 'muted' }, r))),
      h('dl', { class: 'cols', style: 'gap:10px 28px;margin:0' },
        [['Journées validées (30 j)', ev.act.taux == null ? '—' : pct(ev.act.taux)],
          ['Comptes actifs (30 j)', totalComptes ? nf(c.actifs_30j || 0) + ' sur ' + nf(totalComptes) : '—'],
          ['Dernière activité', c.derniere_activite ? ilYa(joursDepuis(c.derniere_activite)) : 'aucune'],
          ['Dernier rendez-vous', dernier ? dateFrCourte(dernier.jour) : '—'],
          ['Prochain rendez-vous', prochain ? dateFrCourte(prochain) : '—']].map(([l, v]) =>
          h('div', {}, h('dt', { class: 'muted', style: 'font-size:14px' }, l), h('dd', { style: 'margin:0;font-weight:700;font-size:18px' }, v)))),
      h('div', {}, h('button', { type: 'button', class: 'primary', onClick: () => ouvrirDataEsat(e.id) }, 'Ouvrir le détail et le bilan')));
  });
  render(pageAvec([
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, 'Espace éditeur'), h('h1', {}, h('em', {}, 'Data'), ' : l’activité des ESAT')),
    h('p', { class: 'muted' }, 'Des chiffres d’activité pour préparer vos points avec chaque ESAT : journées validées, comptes utilisés, clôtures. Jamais de nom de travailleur, de présence ni de statut personnel. Pastille : vert = en forme, orange = à surveiller, rouge = à contacter, sur les 30 derniers jours.'),
    dt.indispo ? h('p', { class: 'err', role: 'alert' }, MSG_DATA_INDISPO) : null,
    dt.esats.length === 0 ? h('p', { class: 'card' }, 'Aucun ESAT pour l’instant : créez-en un dans « Espace éditeur ».') : h('div', { class: 'stack', style: 'gap:16px' }, cartes)
  ], true));
}

// Graphique : % de journées validées par mois, en deux parties (validées le jour même / après coup)
function grapheValidation(serie) {
  return graphique((w, o) => {
    const H = 250;
    const svg = sv('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'svg' });
    const y = axeY(svg, w, H, { max: 100, pas: 25 }, (v) => v + ' %');
    const bande = (w - M.g - M.d) / serie.length;
    const lc = Math.min(34, bande * 0.55);
    serie.forEach((x, i) => {
      const cx = M.g + bande * (i + 0.5);
      svg.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ax' }, moisCourt(x.a, x.m, x.m === 0 || i === 0)));
      if (!x.attendus) {
        svg.append(sv('text', { x: cx, y: y(0) - 8, 'text-anchor': 'middle', class: 'ax' }, '—'));
        return;
      }
      const meme = (x.valides - x.rattrapage) / x.attendus * 100; const tard = x.rattrapage / x.attendus * 100;
      const h1 = Math.max(meme > 0 ? 2 : 0, y(0) - y(meme)); const h2 = Math.max(tard > 0 ? 2 : 0, y(0) - y(tard));
      const el = sv('g', {});
      if (h1) el.append(tard > 0 ? sv('rect', { x: cx - lc / 2, y: y(0) - h1, width: lc, height: h1, fill: COULEUR_MEME_JOUR }) : sv('path', { d: rectBout(cx - lc / 2, y(0) - h1, lc, h1, 'haut'), fill: COULEUR_MEME_JOUR }));
      if (h2) el.append(sv('path', { d: rectBout(cx - lc / 2, y(0) - h1 - h2, lc, h2, 'haut'), fill: COULEUR_RATTRAPAGE }));
      const total = x.valides / x.attendus;
      sensible(el, (px, py) => o.montrer(px, py, libelleMois(x.a, x.m), [
        { couleur: COULEUR_MEME_JOUR, valeur: nf(x.valides - x.rattrapage), libelle: 'validées le jour même' },
        { couleur: COULEUR_RATTRAPAGE, valeur: nf(x.rattrapage), libelle: 'validées après coup' },
        { valeur: nf(x.attendus), libelle: 'journées attendues' }],
      pct(total) + ' des journées attendues sont validées.'), o);
      el.setAttribute('aria-label', libelleMois(x.a, x.m) + ' : ' + pct(total) + ' des journées validées');
      svg.append(el);
      svg.append(sv('text', { x: cx, y: y(total * 100) - 8, 'text-anchor': 'middle', class: 'val' }, pct(total)));
    });
    return svg;
  }, 'Journées validées par mois : ' + serie.map((x) => libelleMois(x.a, x.m) + ' ' + (x.attendus ? pct(x.valides / x.attendus) : 'aucune journée attendue')).join(', '));
}
const legendeValidation = () => h('div', { class: 'leg' },
  h('span', { class: 'leg-i' }, h('i', { style: 'background:' + COULEUR_MEME_JOUR }), 'Validées le jour même'),
  h('span', { class: 'leg-i' }, h('i', { style: 'background:' + COULEUR_RATTRAPAGE }), 'Validées après coup'));

function tableauAteliers(act) {
  const etat = { 'sans-travailleur': 'Aucun travailleur actif', 'pas-demarre': 'Pas encore utilisé' };
  return h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('thead', {}, h('tr', {}, ['Atelier', 'Travailleurs actifs', 'Journées attendues', 'Validées', '% validées', 'Dont après coup', 'Dernière saisie'].map((t) => h('th', {}, t)))),
    h('tbody', {}, act.ateliers.length ? act.ateliers.map((a) => h('tr', {},
      h('td', {}, a.nom), h('td', {}, nf(a.travailleurs)),
      a.etat === 'actif'
        ? [h('td', {}, nf(a.attendus)), h('td', {}, nf(a.valides)), h('td', {}, h('strong', {}, a.taux == null ? '—' : pct(a.taux))), h('td', {}, nf(a.rattrapage))]
        : h('td', { colspan: '4', class: 'muted' }, etat[a.etat]),
      h('td', {}, a.derniereSaisie ? dateFrCourte(a.derniereSaisie) : '—'))) : h('tr', {}, h('td', { colspan: '7' }, 'Aucun atelier.')))));
}

function blocComptesData(brut) {
  const c = brut.comptes || {};
  const total = (c.admins || 0) + (c.moniteurs || 0);
  if (!total) return h('p', { class: 'muted' }, 'Aucun compte actif pour cet ESAT.');
  return h('div', { class: 'kpis' },
    tuile('Comptes actifs (30 j)', nf(c.actifs_30j || 0) + ' / ' + nf(total), { sens: (c.actifs_30j || 0) === total ? 'bon' : 'neutre', texte: pluriel(c.actifs_7j || 0, 'actif', 'actifs') + ' sur 7 jours' }),
    tuile('Administrateurs', nf(c.admins || 0), { sens: c.admins_jamais ? 'mauvais' : 'neutre', texte: c.admins_jamais ? pluriel(c.admins_jamais, 'jamais utilisé', 'jamais utilisés') : 'tous utilisés' }),
    tuile('Moniteurs', nf(c.moniteurs || 0), { sens: c.moniteurs_jamais ? 'mauvais' : 'neutre', texte: c.moniteurs_jamais ? pluriel(c.moniteurs_jamais, 'jamais utilisé', 'jamais utilisés') : 'tous utilisés' }),
    tuile('Dernière activité', c.derniere_activite ? ilYa(joursDepuis(c.derniere_activite)) : 'aucune', { sens: 'neutre', texte: 'connexion, saisie ou validation' }));
}

function tuilesData(calc, brut) {
  const { act, actPrec, cl } = calc;
  const nbCl = cl.mois.length;
  return h('div', { class: 'kpis' },
    tuile('Journées validées', act.taux == null ? '—' : pct(act.taux),
      act.taux != null && actPrec.taux != null ? deltaTexte((act.taux - actPrec.taux) * 100, ' pt', true, 'période précédente', 1) : { sens: 'neutre', texte: calc.enCours ? 'période en cours' : 'période terminée' }, null, true),
    tuile('Validées le jour même', act.partMemeJour == null ? '—' : pct(act.partMemeJour), { sens: 'neutre', texte: act.valides ? nf(act.rattrapage) + ' après coup sur ' + nf(act.valides) : 'aucune journée validée' }),
    tuile('Mois clôturés', nbCl ? nf(cl.cloturesNb) + ' / ' + nf(nbCl) : '—', { sens: nbCl && cl.aTempsNb === nbCl ? 'bon' : 'neutre', texte: nbCl ? nf(cl.aTempsNb) + ' dans les temps (avant le ' + SEUILS_DATA.jourCloture + ')' : 'aucun mois terminé' }),
    tuile('Comptes actifs (30 j)', (() => { const c = brut.comptes || {}; const t = (c.admins || 0) + (c.moniteurs || 0); return t ? nf(c.actifs_30j || 0) + ' / ' + nf(t) : '—'; })(), { sens: 'neutre', texte: 'connexion, saisie ou validation' }));
}

function blocPistes(dt, calc) {
  const choix = dt.choix[dt.sel] || (dt.choix[dt.sel] = {});
  const liste = calc.pistes;
  return h('div', { class: 'stack', style: 'gap:12px' },
    calc.forts.length ? h('div', { class: 'stack', style: 'gap:6px' }, h('strong', {}, 'À valoriser'), h('ul', { class: 'stack', style: 'gap:4px;padding-left:20px;margin:0' }, calc.forts.map((t) => h('li', {}, t)))) : null,
    h('strong', {}, 'Pistes d’accompagnement'),
    liste.length === 0
      ? h('p', { class: 'muted' }, 'Rien de particulier à proposer pour l’instant.')
      : h('ul', { class: 'stack', style: 'gap:10px;list-style:none;padding:0;margin:0' }, liste.map((p) => h('li', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-start;flex-wrap:nowrap' },
        h('input', { type: 'checkbox', class: 'coche', id: 'piste-' + p.id, checked: choix[p.id] !== false, 'aria-label': 'Inclure dans le bilan : ' + p.interne, onChange: (e) => { choix[p.id] = e.target.checked; } }),
        h('label', { for: 'piste-' + p.id, class: 'stack', style: 'gap:4px' }, h('span', {}, p.interne), h('span', { class: 'tag', style: 'align-self:flex-start' }, OFFRES_DATA[p.offre]))))),
    liste.length ? h('p', { class: 'muted' }, 'Les pistes cochées sont reprises dans le bilan à présenter (avec une formulation adaptée au client).') : null);
}

function blocCarnet(dt) {
  const f = dt.form;
  const notes = notesDe(dt, dt.sel);
  const saisie = (id, cle, attrs) => { const el = h('input', { id, class: 'in', ...attrs, value: f[cle] || '' }); el.addEventListener('input', () => { f[cle] = el.value; }); return el; };
  const zone = (id, cle, max, ph) => { const el = h('textarea', { id, class: 'in', rows: '3', maxlength: String(max), placeholder: ph }, f[cle] || ''); el.addEventListener('input', () => { f[cle] = el.value; }); return el; };
  return h('div', { class: 'stack' },
    h('p', { class: 'muted' }, 'Vos notes de rendez-vous : visibles de vous seul, jamais dans le bilan.'),
    h('div', { class: 'fields' },
      h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'csmJour' }, 'Date du rendez-vous'), saisie('csmJour', 'jour', { type: 'date' })),
      h('div', { style: 'flex:1 1 160px' }, h('label', { class: 'lbl', for: 'csmProchain' }, 'Prochain rendez-vous'), saisie('csmProchain', 'prochain', { type: 'date' }))),
    h('div', {}, h('label', { class: 'lbl', for: 'csmNote' }, 'Notes'), zone('csmNote', 'note', 2000, 'Ce qui a été dit, ce que l’ESAT a demandé…')),
    h('div', {}, h('label', { class: 'lbl', for: 'csmAction' }, 'Action à faire'), zone('csmAction', 'action', 300, 'Ex. envoyer le fichier modèle des travailleurs')),
    h('div', {}, h('button', { type: 'button', class: 'primary', onClick: ajouterNoteCsm }, 'Ajouter au carnet')),
    notes.length === 0 ? h('p', { class: 'muted' }, 'Aucune note pour cet ESAT pour l’instant.') : h('ul', { class: 'stack', style: 'gap:12px;list-style:none;padding:0;margin:0', id: 'listeCarnet' }, notes.map((n) => h('li', { class: 'card stack', style: 'gap:6px;padding:16px' },
      h('div', { class: 'row' }, h('strong', {}, dateFr(n.jour)), h('button', { type: 'button', class: 'rm', 'aria-label': 'Supprimer la note du ' + dateFr(n.jour), onClick: () => { if (window.confirm('Supprimer cette note ?')) supprimerNoteCsm(n); } }, 'Supprimer')),
      n.note ? h('p', { style: 'white-space:pre-wrap;margin:0' }, n.note) : null,
      n.action ? h('p', { style: 'margin:0' }, h('strong', {}, 'Action : '), n.action) : null,
      n.prochain_rdv ? h('p', { class: 'muted', style: 'margin:0' }, 'Prochain rendez-vous : ' + dateFr(n.prochain_rdv)) : null))));
}

function vueDataEsat() {
  const dt = S.dt;
  const esat = dt.esats.find((e) => e.id === dt.sel);
  navPrincipale('data');
  const retour = h('div', { class: 'noprint' }, h('button', { type: 'button', class: 'secondary', onClick: () => { dt.vue = 'apercu'; dt.err = ''; dt.msg = ''; chargerData(); } }, '‹ Tous les ESAT'));
  if (dt.chargement || !dt.calc) {
    return render(pageAvec([retour, h('h1', {}, esat ? esat.nom : 'ESAT'),
      dt.err ? h('p', { class: 'err', role: 'alert' }, dt.err) : h('p', { class: 'muted' }, 'Chargement des chiffres…')], true));
  }
  const calc = dt.calc; const brut = dt.brut;
  // On ne remonte pas avant le début de l'ESAT : sa création ou, si elle est plus ancienne, sa première activité
  const dates = [esat && esat.cree_le ? jour10(esat.cree_le) : null, ...(brut.ateliers || []).map((a) => (a.premiere_activite ? jour10(a.premiere_activite) : null))].filter(Boolean).sort();
  const debutEsat = dates[0] || '0000-00-00';
  const auj = calc.auj;
  const peutPrec = calc.b.debut > debutEsat && calc.b.debut > decalerJour(auj, -700);
  const peutSuiv = calc.b.fin < auj;
  const choisir = (type) => ouvrirDataEsat(dt.sel, { type, ref: dt.ref });
  const selType = h('select', { id: 'dataType', class: 'in', style: 'width:auto', 'aria-label': 'Durée de la période', onChange: (e) => choisir(e.target.value) },
    Object.keys(PERIODES_DATA).map((k) => h('option', { value: k, selected: dt.type === k }, PERIODES_DATA[k].libelle)));
  const sensibleBtn = (txt, actif, delta) => h('button', { type: 'button', class: 'secondary', disabled: !actif, onClick: () => ouvrirDataEsat(dt.sel, { ref: decalerPeriode(dt.type, dt.ref, delta) }) }, txt);
  render(pageAvec([
    retour,
    h('div', { class: 'row', style: 'align-items:flex-start' },
      h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, 'Data'), h('h1', {}, esat ? esat.nom : 'ESAT')),
      h('div', { class: 'stack', style: 'gap:4px;align-items:flex-end' }, pastilleData(calc.ev.niveau, true), calc.ev.raisons.map((r) => h('span', { class: 'muted', style: 'font-size:14px' }, r)))),
    dt.err ? h('p', { class: 'err', role: 'alert' }, dt.err) : null,
    dt.msg ? h('p', { class: 'ok', role: 'status' }, dt.msg) : null,
    h('div', { class: 'row', style: 'justify-content:flex-start;gap:12px;align-items:flex-end' },
      h('div', {}, h('label', { class: 'lbl', for: 'dataType' }, 'Période'), selType),
      sensibleBtn('‹ Précédente', peutPrec, -1),
      h('strong', { id: 'libellePeriode', style: 'font-size:18px;padding:0 6px' }, libellePeriode(dt.type, calc.b) + (calc.enCours ? ' · en cours' : '')),
      sensibleBtn('Suivante ›', peutSuiv, 1),
      h('button', { type: 'button', class: 'primary', onClick: () => { dt.vue = 'bilan'; window.scrollTo(0, 0); vueDataBilan(); } }, 'Préparer le bilan à présenter')),
    h('div', { class: 'card stack' }, h('h2', {}, 'En chiffres'), tuilesData(calc, brut)),
    h('div', { class: 'card stack' }, h('h2', {}, 'Journées validées, mois par mois'),
      h('p', { class: 'muted' }, 'Part des journées attendues qui ont été validées par le moniteur, sur les six derniers mois.'),
      grapheValidation(calc.serie), legendeValidation(),
      donnees(['Mois', 'Journées attendues', 'Validées', 'Dont après coup', '% validées'], calc.serie.map((x) => [libelleMois(x.a, x.m), nf(x.attendus), nf(x.valides), nf(x.rattrapage), x.attendus ? pct(x.valides / x.attendus) : '—']))),
    h('div', { class: 'card stack' }, h('h2', {}, 'Par atelier'), h('p', { class: 'muted' }, 'Sur la période choisie. Aucun nom de travailleur : seulement des totaux.'), tableauAteliers(calc.act)),
    h('div', { class: 'card stack' }, h('h2', {}, 'Comptes'), blocComptesData(brut)),
    h('div', { class: 'card stack' }, h('h2', {}, 'À proposer à cet ESAT'), blocPistes(dt, calc)),
    h('div', { class: 'card stack' }, h('h2', {}, 'Carnet de suivi'), blocCarnet(dt)),
    h('details', { class: 'card faq' }, h('summary', {}, 'Comment ces chiffres sont calculés'),
      h('div', { class: 'stack', style: 'gap:8px;padding:8px 0' },
        h('p', {}, 'Journées attendues : du lundi au vendredi, hors jours fériés et fermetures déclarés par l’ESAT, pour chaque atelier qui a au moins un travailleur actif, à partir du premier jour où l’atelier a servi. La journée en cours n’est pas comptée.'),
        h('p', {}, 'Une journée est « validée » quand le moniteur (ou l’administrateur) l’a validée ; « le jour même » veut dire validée à la date de la journée, « après coup » validée plus tard.'),
        h('p', {}, 'Un compte est « actif » s’il s’est connecté, a saisi ou a validé une journée dans les 7 ou 30 derniers jours (la connexion seule ne suffit pas à repérer un usage sur téléphone).'),
        h('p', {}, 'Pastille : verte si au moins ' + pct(SEUILS_DATA.vert) + ' des journées sont validées sur 30 jours et qu’il y a eu de l’activité cette semaine ; orange en dessous de ' + pct(SEUILS_DATA.vert) + ' ou après ' + SEUILS_DATA.joursOrange + ' jours sans activité ; rouge en dessous de ' + pct(SEUILS_DATA.orange) + ', après ' + SEUILS_DATA.joursRouge + ' jours sans activité, ou si le mois précédent n’est pas clôturé après le ' + SEUILS_DATA.jourCloture + '. Un ESAT fermé (vacances) peut passer au rouge : c’est un signal pour appeler, pas un verdict.')))
  ], true));
}

// Bilan à présenter au client : chiffres, points forts, pistes retenues. Sans notes privées, sans pastille.
function vueDataBilan() {
  const dt = S.dt;
  const esat = dt.esats.find((e) => e.id === dt.sel);
  const calc = dt.calc; const brut = dt.brut;
  navPrincipale('data');
  const choix = dt.choix[dt.sel] || {};
  const pistes = calc.pistes.filter((p) => choix[p.id] !== false);
  const c = brut.comptes || {};
  const totalComptes = (c.admins || 0) + (c.moniteurs || 0);
  render(pageAvec([
    h('div', { class: 'row noprint' },
      h('button', { type: 'button', class: 'secondary', onClick: () => { dt.vue = 'esat'; vueDataEsat(); } }, '‹ Retour aux chiffres'),
      h('button', { type: 'button', class: 'primary', onClick: () => window.print() }, 'Imprimer ou enregistrer en PDF')),
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, 'Bilan d’activité Atelio'), h('h1', {}, esat ? esat.nom : ''), h('p', { class: 'muted', id: 'bilanPeriode' }, libellePeriode(dt.type, calc.b) + (calc.enCours ? ' · période en cours, chiffres au ' + dateFr(calc.auj) : ''))),
    h('p', {}, 'Ce bilan résume l’activité de votre ESAT dans Atelio : journées validées, comptes utilisés, clôtures de mois. Il ne contient aucune donnée sur les travailleurs.'),
    h('div', { class: 'card g' }, h('h2', {}, 'En chiffres'), tuilesData(calc, brut)),
    h('div', { class: 'card g' }, h('h2', {}, 'Journées validées, mois par mois'), grapheValidation(calc.serie), legendeValidation()),
    h('div', { class: 'card g' }, h('h2', {}, 'Par atelier'), tableauAteliers(calc.act)),
    totalComptes ? h('div', { class: 'card g' }, h('h2', {}, 'Utilisation des comptes'),
      h('p', {}, nf(c.actifs_30j || 0) + ' compte' + ((c.actifs_30j || 0) > 1 ? 's' : '') + ' sur ' + nf(totalComptes) + ' utilisé' + ((c.actifs_30j || 0) > 1 ? 's' : '') + ' ces 30 derniers jours (' + pluriel(c.admins || 0, 'administrateur', 'administrateurs') + ', ' + pluriel(c.moniteurs || 0, 'moniteur', 'moniteurs') + ').')) : null,
    calc.forts.length ? h('div', { class: 'card g' }, h('h2', {}, 'Points forts'), h('ul', { class: 'stack', style: 'gap:6px;padding-left:20px;margin:0' }, calc.forts.map((t) => h('li', {}, t)))) : null,
    h('div', { class: 'card g', id: 'bilanPistes' }, h('h2', {}, 'Pour aller plus loin'),
      pistes.length ? h('ul', { class: 'stack', style: 'gap:8px;padding-left:20px;margin:0' }, pistes.map((p) => h('li', {}, p.client, ' ', h('strong', {}, '(' + OFFRES_DATA[p.offre] + ')'))))
        : h('p', {}, 'Rien de particulier à proposer pour l’instant : continuez ainsi.')),
    h('p', { class: 'muted', style: 'font-size:12px' }, 'Bilan édité avec Atelio le ' + dateFr(calc.auj) + '.')
  ], true));
}

// ---------------------------------------------------------------------
// AIDE ET SUPPORT
// ---------------------------------------------------------------------
async function vueAide() {
  const SUPPORT_EMAIL = await lireSupport();
  const role = S.profil ? S.profil.role : '';
  const q = (titre, ...contenu) => h('details', { class: 'faq' }, h('summary', {}, titre), h('div', { class: 'stack', style: 'gap:8px;padding:4px 0 12px' }, contenu.map((c) => (typeof c === 'string' ? h('p', {}, c) : c))));
  const etapes = (liste) => h('ol', { class: 'etapes' }, liste.map((t) => h('li', {}, t)));

  const moniteur = [
    q('Comment saisir la présence du jour ?', etapes(['Ouvrez « Saisie du jour ».', 'Pour chaque personne, cliquez sur « Présent » ou « Absent ». Si elle est absente, choisissez le motif dans la liste (congés payés, maladie…). Si elle est présente pour une raison particulière (formation, stage…), choisissez-la dans la liste à côté de « Présent ».', 'Quand tout le monde est renseigné, cliquez sur « Valider la journée ».']),
      'Astuce : « Tout le monde est présent » remplit toute la liste d’un coup, puis vous corrigez les absents.'),
    q('Je me suis trompé, comment corriger ?', 'Si la journée n’est pas encore validée, cliquez simplement sur le bon statut. Si elle est validée, cliquez sur « Modifier la saisie », corrigez, puis validez à nouveau.',
      'Pour un jour passé, utilisez « Jour précédent » ou le calendrier (jusqu’à 3 mois en arrière).'),
    q('Que veut dire « Prévu : Congés payés » sur une ligne ?', 'La direction (ou vous) avez prévu cette absence à l’avance. Cliquez sur « Confirmer » pour l’enregistrer, ou sur « Présent » si la personne est finalement là. Le bouton « Appliquer les absences prévues » les confirme toutes d’un coup.'),
    q('Comment prévoir une absence à l’avance ?', 'En bas de la page « Saisie du jour », remplissez « Absences prévues » : la personne, le motif et les dates. Le jour venu, l’absence est déjà proposée.'),
    q('Que veut dire « Ne travaille pas ce jour » ou « Matin » / « Après-midi » ?', 'Chaque travailleur a des horaires réglés par la direction (jours travaillés, matin ou après-midi). Les personnes qui ne travaillent pas ce jour-là sont grisées et ne comptent pas dans les personnes à renseigner. Si elles sont venues exceptionnellement, la direction peut modifier leurs horaires.'),
    q('Pourquoi tout est grisé avec un cadenas 🔒 ?', 'Le mois a été clôturé par la direction : les présences de ce mois ne peuvent plus être modifiées. Si une correction est nécessaire, demandez à la direction de rouvrir le mois.'),
    q('J’ai oublié mon mot de passe', 'Demandez un nouveau mot de passe à la direction de votre ESAT : elle peut le réinitialiser dans « Gérer l’ESAT ».'),
    q('Qui voit mon activité ?', 'La direction de votre ESAT voit ce que vous saisissez et valide (c’est son rôle). L’éditeur d’Atelio, lui, ne voit que des totaux d’activité de votre ESAT : combien de journées sont validées, combien de comptes sont utilisés. Il ne voit ni les noms des travailleurs, ni leurs présences, ni les motifs d’absence, ni votre adresse e-mail.')
  ];
  const admin = [
    q('Comment lire le tableau de bord ?', 'Chaque ligne grisée résume un atelier (présents sur effectif). Une bordure verte signifie que le moniteur a validé la journée. Cliquez sur le nom d’un atelier pour voir le détail de chaque travailleur.',
      'Les week-ends et les jours fermés sont grisés. « Non saisi » compte les jours ouvrés sans statut.'),
    q('Comment exporter pour la paie ?', 'Dans le tableau de bord, choisissez le mois et l’atelier (ou tous), puis « Exporter (Excel) ». Le fichier a les mêmes colonnes que le tableau de bord (totaux par statut, « Non saisi », et « Repas » et « Prime » si ces fonctions sont activées). Vous pouvez le trier de A à Z ou le filtrer avec les flèches de la ligne de titres : la ligne de total reste en dessous. « Fiches mensuelles (PDF) » donne une page par travailleur à signer.'),
    q('Puis-je saisir la présence à la place d’un moniteur ?', 'Oui. Ouvrez « Saisie de présence », choisissez l’atelier et le jour, puis cliquez sur « Présent » ou « Absent » comme le ferait le moniteur. Vous pouvez aussi corriger une journée déjà validée, sans la rouvrir. Chaque modification est enregistrée à votre nom (voir le Journal). Un mois clôturé reste verrouillé : rouvrez-le d’abord dans « Reporting ».'),
    q('À quoi sert le Reporting ?', 'Il résume le mois en chiffres et en graphiques : taux de présence, absences par motif, comparaison des ateliers, jours de la semaine les plus touchés, personnes à accompagner. Le bouton « Imprimer / PDF » en sort une page propre.'),
    q('Comment clôturer un mois ?', etapes(['Ouvrez « Reporting » et choisissez le mois terminé.', 'Vérifiez les points d’attention (journées non validées…).', 'Cliquez sur « Clôturer », puis confirmez.']),
      'Plus personne ne peut alors modifier les présences de ce mois. Vous pouvez le rouvrir au même endroit si besoin.'),
    q('Jours fériés, journées banalisées, absences prévues', 'Les jours fériés français sont déjà pris en compte automatiquement. Dans « Planning », ajoutez les journées banalisées ou fermetures propres à votre ESAT (pont, journée pédagogique, fin d’année) : ces jours sont grisés et ne comptent plus dans « Non saisi ». Si votre ESAT travaille un jour férié, indiquez-le au même endroit. Vous pouvez aussi prévoir les congés ou rendez-vous à l’avance : le moniteur n’a plus qu’à les confirmer.'),
    q('À quoi sert le Journal ?', 'Il garde la trace de chaque saisie, modification, validation et clôture : qui, quand, avant/après. Il s’écrit automatiquement et personne ne peut l’effacer : utile en cas de question ou de contrôle.'),
    q('Créer un compte moniteur ou réinitialiser un mot de passe', etapes(['Ouvrez « Gérer l’ESAT », section « Comptes ».', 'Saisissez l’e-mail, choisissez le rôle (et l’atelier pour un moniteur).', 'Notez le mot de passe temporaire affiché et transmettez-le à la personne.']),
      'Le mot de passe que vous donnez est temporaire : à sa première connexion, la personne en choisit un nouveau que vous ne connaîtrez pas. En cas d’oubli, recréez un mot de passe temporaire dans « Gérer l’ESAT ».'),
    q('Statuts et motifs d’absence', 'Dans « Statuts et motifs », ajoutez les statuts propres à votre ESAT (ex. Formation, Rendez-vous médical) avec une couleur et un code court (7 signes au maximum, ex. FORM, STAGE). Cochez « Compte comme une présence » quand la personne est bien présente (ex. Formation) : le moniteur la trouvera à côté de « Présent ». Sinon le statut est un motif d’absence, à côté de « Absent ».'),
    q('Horaires des travailleurs (demi-journées, jours non travaillés)', 'Dans « Gérer l’ESAT », à l’ajout d’un travailleur ou avec « Modifier les horaires », choisissez pour chaque jour du lundi au vendredi : journée, matin, après-midi ou « Ne travaille pas ». Les jours non travaillés sont grisés dans le tableau de bord, les fiches et les exports, et ne comptent pas dans « Non saisi ». Les matins et après-midis sont repérés par M et A (ou « matin » / « après-midi »).'),
    ...(aFonction('mitemps') ? [q('Mi-temps thérapeutique (horaires aménagés)', 'Dans « Gérer l’ESAT », cliquez sur « Mi-temps thérapeutique » sous les horaires du travailleur. Choisissez la date de début et la date de fin, puis les horaires pour chaque jour (journée, matin, après-midi ou « Ne travaille pas »), avec les modèles rapides. Pendant cette période, ces horaires remplacent les horaires habituels dans la saisie des moniteurs, le tableau de bord et les exports ; avant et après, les horaires habituels reviennent. Vous pouvez supprimer une période à tout moment.')] : []),
    q('Logo et couleur de l’ESAT', 'Dans « Paramètres », ajoutez le logo et choisissez une couleur : ils apparaissent dans l’en-tête, les fiches et les exports Excel.'),
    q('Que voit l’éditeur d’Atelio sur mon ESAT ?', 'Pour vous accompagner (prise en main, formations, aide à l’import), l’éditeur consulte des chiffres d’activité de votre ESAT : part des journées validées par mois et par atelier, nombre de comptes utilisés, date de la dernière activité, mois clôturés. Il ne voit jamais les noms des travailleurs, leurs présences, leurs statuts ni les motifs d’absence, et il n’a pas accès à vos adresses e-mail dans cet écran. Ces chiffres servent à vous présenter un bilan et à vous proposer de l’aide, jamais à contrôler les personnes.')
  ];
  const editeur = [
    q('Créer un ESAT client', etapes(['Dans « Espace éditeur », saisissez le nom de l’ESAT et ajoutez-le.', 'Ouvrez-le avec « Gérer cet ESAT » pour créer ses ateliers et importer ses travailleurs.', 'Créez ensuite le compte de son administrateur.'])),
    q('Ce que vous voyez (et ne voyez pas)', 'En tant qu’éditeur, vous gérez les ESAT, les comptes et les statuts. Vous ne voyez jamais les présences, les statuts personnels ni les motifs d’absence des travailleurs, ni leurs noms dans l’onglet « Data » : ce sont des données sensibles qui restent entre l’ESAT et ses moniteurs.'),
    q('L’onglet « Data » : à quoi sert-il ?', 'Il montre, pour chaque ESAT client, des chiffres d’activité : part des journées validées (le jour même ou après coup), comptes utilisés, mois clôturés, avec une pastille verte, orange ou rouge pour repérer qui a besoin d’un coup de main. Vous pouvez y noter vos rendez-vous (carnet de suivi, visible de vous seul) et préparer un bilan à imprimer ou enregistrer en PDF pour présenter l’activité à l’ESAT chaque trimestre ou semestre. Cet usage est annoncé aux ESAT dans leur aide. Il nécessite d’avoir exécuté atelio-v31.sql.'),
    q('Mettre à jour Atelio', 'Les nouveautés arrivent en deux temps : d’abord le script SQL (Supabase > SQL Editor), puis le dépôt du nouveau site (Netlify > Deploys), suivi d’un rechargement forcé (Ctrl + F5).')
  ];
  const sujets = role === 'moniteur' ? moniteur : (role === 'super_admin' ? editeur : admin);
  const mail = SUPPORT_EMAIL
    ? 'mailto:' + SUPPORT_EMAIL + '?subject=' + encodeURIComponent('Atelio ' + APP_VERSION + ' — besoin d’aide') + '&body=' + encodeURIComponent('Bonjour,\n\nMon problème :\n\n\n---\nVersion : ' + APP_VERSION + '\nRôle : ' + (ROLES[role] || '') + '\n')
    : '';

  render(pageAvec([
    S.profil ? h('div', { class: 'noprint' }, navPrincipale('')) : null,
    h('div', { class: 'stack', style: 'gap:6px' }, h('p', { class: 'muted' }, 'Atelio ' + APP_VERSION), h('h1', {}, 'Aide et ', h('em', {}, 'support'))),
    h('section', { class: 'card stack', 'aria-labelledby': 't-faq' },
      h('h2', { id: 't-faq' }, 'Questions fréquentes'),
      h('div', { class: 'faqs' }, sujets)),
    h('section', { class: 'card stack', 'aria-labelledby': 't-supp' },
      h('h2', { id: 't-supp' }, 'Une question, un souci ?'),
      mail
        ? h('div', { class: 'stack' },
            h('p', {}, 'Écrivez-nous : nous vous répondons dès que possible. Indiquez ce que vous faisiez et ce que vous voyez à l’écran.'),
            h('div', {}, h('a', { class: 'primary btnlink', href: mail }, 'Écrire au support')))
        : h('p', {}, role === 'moniteur'
            ? 'Parlez-en à la direction de votre ESAT : elle pourra vous aider ou contacter l’éditeur d’Atelio.'
            : 'Contactez l’éditeur d’Atelio en précisant ce que vous faisiez et ce que vous voyez à l’écran (une capture d’écran aide beaucoup).')),
    h('div', {}, h('button', { type: 'button', class: 'secondary', onClick: () => chargerAccueil() }, '‹ Retour à l’accueil'))
  ], false));
}

// ---------------------------------------------------------------------
// C'est parti
// ---------------------------------------------------------------------
demarrer();
