const express = require('express');
const router = express.Router();
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { db, saveDb, mettreAJourEchelon } = require('../database');

// Toutes les routes admin nécessitent auth + admin
router.use(authMiddleware, adminMiddleware);

// GET /admin/stats - Tableau de bord
router.get('/stats', (req, res) => {
  const totalUsers = db.users.filter(u => u.role !== 'admin').length;
  const totalCommandes = db.commandes.length;
  const commandesLivrees = db.commandes.filter(c => c.statut === 'livree').length;
  const chiffreAffaires = db.commandes
    .filter(c => c.statut !== 'annulee')
    .reduce((sum, c) => sum + c.montant, 0);
  const totalRistournes = db.membres
    .reduce((sum, m) => sum + (m.totalRistournes || 0), 0);

  // Répartition par catégorie/échelon
  const parCategorie = { A: 0, B: 0 };
  db.membres.forEach(m => { parCategorie[m.categorie] = (parCategorie[m.categorie] || 0) + 1; });

  res.json({
    totalUsers,
    totalCommandes,
    commandesLivrees,
    chiffreAffaires,
    totalRistournes,
    parCategorie
  });
});

// GET /admin/users - Liste des utilisateurs
router.get('/users', (req, res) => {
  const users = db.users
    .filter(u => u.role !== 'admin')
    .map(u => {
      const membre = db.membres.find(m => m.userId === u.id);
      return {
        id: u.id,
        nom: u.nom,
        prenom: u.prenom,
        email: u.email,
        telephone: u.telephone,
        referralCode: u.referralCode,
        createdAt: u.createdAt,
        membre: membre ? {
          categorie: membre.categorie,
          echelon: membre.echelon,
          totalRistournes: membre.totalRistournes,
          nbFilleuls: membre.filleuls.length
        } : null
      };
    });
  res.json(users);
});

// GET /admin/commandes - Toutes les commandes
router.get('/commandes', (req, res) => {
  const commandes = db.commandes
    .map(c => {
      const user = db.users.find(u => u.id === c.userId);
      return {
        ...c,
        client: user ? `${user.prenom} ${user.nom}` : 'Inconnu',
        telephone: user?.telephone
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(commandes);
});

// PUT /admin/commandes/:id/statut - Changer statut commande
router.put('/commandes/:id/statut', (req, res) => {
  const { statut } = req.body;
  const statutsValides = ['en_attente', 'confirmee', 'livree', 'annulee'];

  if (!statutsValides.includes(statut)) {
    return res.status(400).json({ erreur: 'Statut invalide.' });
  }

  const commande = db.commandes.find(c => c.id === req.params.id);
  if (!commande) return res.status(404).json({ erreur: 'Commande introuvable.' });

  commande.statut = statut;
  commande.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ message: 'Statut mis à jour.', commande });
});

// POST /admin/forcer-echelon/:userId - Forcer recalcul échelon
router.post('/forcer-echelon/:userId', (req, res) => {
  mettreAJourEchelon(req.params.userId);
  const membre = db.membres.find(m => m.userId === req.params.userId);
  res.json({ message: 'Échelon recalculé.', membre });
});

module.exports = router;
