const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { db, saveDb, PACK_EAU, creerCommande } = require('../database');

// GET /commandes/packs - Liste des packs disponibles
router.get('/packs', (req, res) => {
  res.json(Object.values(PACK_EAU));
});

// POST /commandes - Créer une commande
router.post('/', authMiddleware, (req, res) => {
  const { packId, adresseLivraison } = req.body;

  if (!packId || !adresseLivraison) {
    return res.status(400).json({ erreur: 'Pack et adresse de livraison requis.' });
  }

  const commande = creerCommande(req.userId, packId, adresseLivraison);
  if (!commande) {
    return res.status(400).json({ erreur: 'Pack invalide.' });
  }

  res.status(201).json({
    message: 'Commande créée avec succès !',
    commande
  });
});

// GET /commandes - Mes commandes
router.get('/', authMiddleware, (req, res) => {
  const commandes = db.commandes
    .filter(c => c.userId === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(commandes);
});

// GET /commandes/:id
router.get('/:id', authMiddleware, (req, res) => {
  const commande = db.commandes.find(
    c => c.id === req.params.id && c.userId === req.userId
  );
  if (!commande) return res.status(404).json({ erreur: 'Commande introuvable.' });
  res.json(commande);
});

// PUT /commandes/:id/annuler
router.put('/:id/annuler', authMiddleware, (req, res) => {
  const commande = db.commandes.find(
    c => c.id === req.params.id && c.userId === req.userId
  );
  if (!commande) return res.status(404).json({ erreur: 'Commande introuvable.' });
  if (commande.statut !== 'en_attente') {
    return res.status(400).json({ erreur: 'Cette commande ne peut plus être annulée.' });
  }
  commande.statut = 'annulee';
  commande.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ message: 'Commande annulée.', commande });
});

module.exports = router;
