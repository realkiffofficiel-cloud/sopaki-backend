const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { db, saveDb, enregistrerMembre, genererReferralCode } = require('../database');

const JWT_SECRET = process.env.JWT_SECRET || 'sopaki_secret_2024';

// POST /auth/inscription
router.post('/inscription', async (req, res) => {
  try {
    const { nom, prenom, email, telephone, password, referralCode } = req.body;

    if (!nom || !prenom || !email || !telephone || !password) {
      return res.status(400).json({ erreur: 'Tous les champs sont requis.' });
    }

    // Vérifier email unique
    if (db.users.find(u => u.email === email)) {
      return res.status(409).json({ erreur: 'Email déjà utilisé.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = uuidv4();
    const userReferralCode = genererReferralCode(prenom, nom);

    const nouvelUser = {
      id: userId,
      nom,
      prenom,
      email,
      telephone,
      passwordHash,
      referralCode: userReferralCode,
      parainId: null,
      role: 'user',
      createdAt: new Date().toISOString()
    };

    db.users.push(nouvelUser);
    saveDb();

    // Enregistre dans le système de parrainage (appelle saveDb en interne)
    enregistrerMembre(userId, referralCode);

    const token = jwt.sign({ userId, role: 'user' }, JWT_SECRET, { expiresIn: '30d' });

    res.status(201).json({
      message: 'Inscription réussie !',
      token,
      user: {
        id: userId,
        nom,
        prenom,
        email,
        telephone,
        referralCode: userReferralCode
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: 'Erreur serveur.' });
  }
});

// POST /auth/connexion
router.post('/connexion', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = db.users.find(u => u.email === email);
    if (!user) {
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    }

    const valide = await bcrypt.compare(password, user.passwordHash);
    if (!valide) {
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: '30d' });

    res.json({
      message: 'Connexion réussie !',
      token,
      user: {
        id: user.id,
        nom: user.nom,
        prenom: user.prenom,
        email: user.email,
        telephone: user.telephone,
        referralCode: user.referralCode,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur.' });
  }
});

module.exports = router;
