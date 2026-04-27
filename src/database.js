const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

// === CONNEXION POSTGRESQL ===
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// === CONSTANTES MÉTIER ===
const RISTOURNES = {
  A: { 1: 0, 2: 0, 3: 0, 4: 23500, 5: 47000, 6: 94000 },
  B: { 7: 150000, 8: 250000, 9: 400000, 10: 650000, 11: 1000000, 12: 1500000 }
};

const PACK_EAU = {
  NORMAL: {
    id: 'pack_normal',
    nom: 'Pack Normal',
    prix: 1000,
    quantite: 50,
    unite: 'sachets',
    image: '/images/pack_sachets.jpg',
    description: '50 sachets d\'eau purifiée SOPAKI.',
    cotisation: 0
  },
  GOLD: {
    id: 'pack_gold',
    nom: 'Pack Gold',
    prix: 2500,
    quantite: 50,
    unite: 'sachets',
    image: '/images/pack_gold.jpg',
    description: '50 sachets d\'eau purifiée SOPAKI + 1 000 FCFA sauvegardés en cotisation à chaque achat.',
    cotisation: 1000
  }
};

// === BASE EN MÉMOIRE (synchronisée avec PostgreSQL) ===
const db = {
  users: [],
  membres: [],
  commandes: [],
  transactions: [],
  notifications: [],
};

// === PERSISTANCE POSTGRESQL ===
async function saveDb() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const key of ['users', 'membres', 'commandes', 'transactions', 'notifications']) {
      await client.query(
        `INSERT INTO sopaki_store (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = $2`,
        [key, JSON.stringify(db[key])]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erreur sauvegarde DB:', err.message);
  } finally {
    client.release();
  }
}

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sopaki_store (
      key VARCHAR(50) PRIMARY KEY,
      value JSONB NOT NULL DEFAULT '[]'
    )
  `);

  for (const key of ['users', 'membres', 'commandes', 'transactions', 'notifications']) {
    await pool.query(
      `INSERT INTO sopaki_store (key, value) VALUES ($1, '[]') ON CONFLICT (key) DO NOTHING`,
      [key]
    );
  }

  const result = await pool.query('SELECT key, value FROM sopaki_store');
  for (const row of result.rows) {
    if (db[row.key] !== undefined) db[row.key] = row.value;
  }

  console.log(`📂 Base de données chargée (${db.users.length} utilisateurs)`);

  if (!db.users.find(u => u.email === 'admin@sopaki.cm')) {
    const adminHash = bcrypt.hashSync('admin123', 10);
    db.users.push({
      id: 'admin-001',
      nom: 'KITIO',
      prenom: 'Christian',
      email: 'admin@sopaki.cm',
      telephone: '+237600000000',
      passwordHash: adminHash,
      referralCode: 'SOPAKI-ADMIN',
      parainId: null,
      role: 'admin',
      createdAt: new Date().toISOString()
    });
    db.membres.push({
      userId: 'admin-001',
      categorie: 'B',
      echelon: 12,
      filleuls: [],
      totalRistournes: 0,
      cotisation: 0,
      statut: 'actif'
    });
    await saveDb();
    console.log('👤 Compte admin créé : admin@sopaki.cm / admin123');
  }
}

// ===========================
// LOGIQUE PARRAINAGE / ÉCHELON
// ===========================

function filleulsParNiveau(userId) {
  const niveaux = {};
  function parcourir(id, niveau) {
    const m = db.membres.find(m => m.userId === id);
    if (!m) return;
    for (const fId of m.filleuls) {
      niveaux[niveau] = (niveaux[niveau] || 0) + 1;
      parcourir(fId, niveau + 1);
    }
  }
  parcourir(userId, 1);
  return niveaux;
}

function mettreAJourEchelon(userId) {
  const membre = db.membres.find(m => m.userId === userId);
  if (!membre) return;

  const niveaux = filleulsParNiveau(userId);
  let nouvelEchelon = membre.echelon;

  if (membre.categorie === 'A') {
    if ((niveaux[1] || 0) >= 3 && membre.echelon < 2) nouvelEchelon = 1;
    if ((niveaux[1] || 0) >= 3 && (niveaux[2] || 0) >= 9 && membre.echelon < 3) nouvelEchelon = 2;
    if ((niveaux[1] || 0) >= 3 && (niveaux[2] || 0) >= 9 && (niveaux[3] || 0) >= 27 && membre.echelon < 4) nouvelEchelon = 3;
    if ((niveaux[3] || 0) >= 27 && (niveaux[4] || 0) >= 81 && membre.echelon < 5) nouvelEchelon = 4;
    if ((niveaux[4] || 0) >= 81 && (niveaux[5] || 0) >= 243 && membre.echelon < 6) nouvelEchelon = 5;
    if ((niveaux[5] || 0) >= 243 && (niveaux[6] || 0) >= 729 && membre.echelon < 7) nouvelEchelon = 6;

    if (nouvelEchelon >= 6 && membre.echelon < 6) {
      membre.categorie = 'B';
      membre.echelon = 7;
      ajouterNotification(userId, '🎉 Félicitations ! Vous êtes passé en Catégorie B, Échelon 7 !');
      crediterRistourne(userId, RISTOURNES.B[7]);
      return;
    }
  } else if (membre.categorie === 'B') {
    const n = { 1: niveaux[1] || 0, 2: niveaux[2] || 0, 3: niveaux[3] || 0 };
    if (n[1] >= 3 && membre.echelon === 7) nouvelEchelon = 8;
    if (n[1] >= 3 && n[2] >= 9 && membre.echelon === 8) nouvelEchelon = 9;
    if (n[2] >= 9 && n[3] >= 27 && membre.echelon === 9) nouvelEchelon = 10;
    if (n[3] >= 27 && membre.echelon === 10) nouvelEchelon = 11;
    if (membre.echelon === 11) nouvelEchelon = 12;
  }

  if (nouvelEchelon !== membre.echelon) {
    membre.echelon = nouvelEchelon;
    const ristourne = RISTOURNES[membre.categorie]?.[nouvelEchelon] || 0;
    if (ristourne > 0) crediterRistourne(userId, ristourne);
    ajouterNotification(userId,
      `🚀 Échelon ${nouvelEchelon} (Catégorie ${membre.categorie}) atteint !${ristourne > 0 ? ` Ristourne : ${ristourne.toLocaleString()} FCFA` : ''}`
    );
  }
}

function crediterRistourne(userId, montant) {
  const membre = db.membres.find(m => m.userId === userId);
  if (!membre) return;
  membre.totalRistournes = (membre.totalRistournes || 0) + montant;
  db.transactions.push({
    id: uuidv4(),
    userId,
    type: 'ristourne',
    montant,
    description: `Gain parrainage — +${montant.toLocaleString()} FCFA`,
    createdAt: new Date().toISOString()
  });
}

function ajouterNotification(userId, message) {
  db.notifications.push({
    id: uuidv4(),
    userId,
    message,
    lu: false,
    createdAt: new Date().toISOString()
  });
}

function enregistrerMembre(userId, referralCode) {
  const parrain = db.users.find(u => u.referralCode === referralCode);

  db.membres.push({
    userId,
    categorie: 'A',
    echelon: 0,
    filleuls: [],
    totalRistournes: 0,
    cotisation: 0,
    statut: 'actif'
  });

  if (parrain) {
    const user = db.users.find(u => u.id === userId);
    if (user) user.parainId = parrain.id;

    const membreParrain = db.membres.find(m => m.userId === parrain.id);
    if (membreParrain) {
      membreParrain.filleuls.push(userId);
      const nbFilleuls = membreParrain.filleuls.length;

      if (nbFilleuls >= 3) {
        crediterRistourne(parrain.id, 1300);
        ajouterNotification(parrain.id, `🎉 Filleul #${nbFilleuls} parrainé ! +1 300 FCFA ajoutés.`);
      } else {
        ajouterNotification(parrain.id, `👥 Nouveau filleul inscrit ! (${nbFilleuls}/3 avant vos premiers gains)`);
      }

      mettreAJourEchelon(parrain.id);
      remonterEchelons(parrain.id);
    }
  }

  saveDb();
}

function remonterEchelons(userId) {
  const user = db.users.find(u => u.id === userId);
  if (user?.parainId) {
    mettreAJourEchelon(user.parainId);
    remonterEchelons(user.parainId);
  }
}

function genererReferralCode(prenom, nom) {
  const base = `${prenom.slice(0,2)}${nom.slice(0,2)}`.toUpperCase();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SPK-${base}-${suffix}`;
}

function creerCommande(userId, packId, adresseLivraison) {
  const pack = Object.values(PACK_EAU).find(p => p.id === packId);
  if (!pack) return null;

  const commande = {
    id: uuidv4(),
    userId,
    packId,
    packDetails: pack,
    montant: pack.prix,
    statut: 'en_attente',
    adresseLivraison,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.commandes.push(commande);
  db.transactions.push({
    id: uuidv4(),
    userId,
    type: 'achat',
    montant: -pack.prix,
    description: `Achat - ${pack.nom}`,
    createdAt: new Date().toISOString()
  });

  if (pack.cotisation > 0) {
    const membre = db.membres.find(m => m.userId === userId);
    if (membre) {
      membre.cotisation = (membre.cotisation || 0) + pack.cotisation;
      db.transactions.push({
        id: uuidv4(),
        userId,
        type: 'cotisation',
        montant: pack.cotisation,
        description: `Cotisation sauvegardée - Pack Gold`,
        createdAt: new Date().toISOString()
      });
      ajouterNotification(userId, `💰 1 000 FCFA sauvegardés en cotisation ! Total : ${membre.cotisation.toLocaleString()} FCFA`);
    }
  }

  saveDb();
  return commande;
}

module.exports = {
  db,
  saveDb,
  initDb,
  PACK_EAU,
  RISTOURNES,
  enregistrerMembre,
  genererReferralCode,
  creerCommande,
  mettreAJourEchelon,
  filleulsParNiveau,
  ajouterNotification,
  crediterRistourne
};
