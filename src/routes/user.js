const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { db, saveDb, filleulsParNiveau, RISTOURNES } = require('../database');

// GET /user/profil
router.get('/profil', authMiddleware, (req, res) => {
  const user = db.users.find(u => u.id === req.userId);
  const membre = db.membres.find(m => m.userId === req.userId);

  if (!user || !membre) return res.status(404).json({ erreur: 'Utilisateur introuvable.' });

  res.json({
    id: user.id,
    nom: user.nom,
    prenom: user.prenom,
    email: user.email,
    telephone: user.telephone,
    referralCode: user.referralCode,
    parainId: user.parainId,
    membre: {
      categorie: membre.categorie,
      echelon: membre.echelon,
      totalRistournes: membre.totalRistournes,
      cotisation: membre.cotisation || 0,
      statut: membre.statut,
      nbFilleulsDirects: membre.filleuls.length
    }
  });
});

// GET /user/echelons
router.get('/echelons', authMiddleware, (req, res) => {
  const membre = db.membres.find(m => m.userId === req.userId);
  if (!membre) return res.status(404).json({ erreur: 'Membre introuvable.' });

  const niveaux = filleulsParNiveau(req.userId);

  // Construire la progression des échelons
  const progression = [];
  const cat = membre.categorie;
  const echelonsData = RISTOURNES[cat];

  for (const [echelon, ristourne] of Object.entries(echelonsData)) {
    const echelonNum = parseInt(echelon);
    const requis = Math.pow(3, echelonNum <= 6 ? echelonNum : echelonNum - 6);
    progression.push({
      echelon: echelonNum,
      categorie: cat,
      ristourne,
      atteint: membre.echelon >= echelonNum,
      actuel: membre.echelon === echelonNum
    });
  }

  res.json({
    categorieActuelle: membre.categorie,
    echelonActuel: membre.echelon,
    totalRistournes: membre.totalRistournes,
    cotisation: membre.cotisation || 0,
    niveaux,
    progression
  });
});

// GET /user/reseau
router.get('/reseau', authMiddleware, (req, res) => {
  function construireReseau(userId, profondeur = 3) {
    if (profondeur === 0) return null;
    const user = db.users.find(u => u.id === userId);
    const membre = db.membres.find(m => m.userId === userId);
    if (!user || !membre) return null;

    return {
      id: userId,
      nom: `${user.prenom} ${user.nom}`,
      categorie: membre.categorie,
      echelon: membre.echelon,
      filleuls: membre.filleuls
        .map(fId => construireReseau(fId, profondeur - 1))
        .filter(Boolean)
    };
  }

  const reseau = construireReseau(req.userId);
  const niveaux = filleulsParNiveau(req.userId);
  const totalReseau = Object.values(niveaux).reduce((a, b) => a + b, 0);

  res.json({ reseau, niveaux, totalReseau });
});

// GET /user/transactions
router.get('/transactions', authMiddleware, (req, res) => {
  const transactions = db.transactions
    .filter(t => t.userId === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(transactions);
});

// GET /user/notifications
router.get('/notifications', authMiddleware, (req, res) => {
  const notifications = db.notifications
    .filter(n => n.userId === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(notifications);
});

// PUT /user/notifications/:id/lire
router.put('/notifications/:id/lire', authMiddleware, (req, res) => {
  const notif = db.notifications.find(n => n.id === req.params.id && n.userId === req.userId);
  if (!notif) return res.status(404).json({ erreur: 'Notification introuvable.' });
  notif.lu = true;
  saveDb();
  res.json({ message: 'Notification marquée comme lue.' });
});

// PUT /user/notifications/lire-tout
router.put('/notifications/lire-tout', authMiddleware, (req, res) => {
  db.notifications
    .filter(n => n.userId === req.userId)
    .forEach(n => { n.lu = true; });
  saveDb();
  res.json({ message: 'Toutes les notifications marquées comme lues.' });
});

module.exports = router;
