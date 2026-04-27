require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const commandesRoutes = require('./routes/commandes');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors({ origin: '*' }));
app.use(express.json());

// Logging simple
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/auth', authRoutes);
app.use('/user', userRoutes);
app.use('/commandes', commandesRoutes);
app.use('/admin', adminRoutes);

// Health check
app.get('/ping', (req, res) => res.json({ 
  status: 'ok', 
  app: 'SOPAKI API',
  version: '1.0.0',
  timestamp: new Date().toISOString()
}));

// 404
app.use((req, res) => {
  res.status(404).json({ erreur: 'Route introuvable.' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ erreur: 'Erreur interne du serveur.' });
});

app.listen(PORT, () => {
  console.log(`\n🌊 SOPAKI API démarrée sur http://localhost:${PORT}`);
  console.log(`📋 Documentation des endpoints:`);
  console.log(`   POST   /auth/inscription`);
  console.log(`   POST   /auth/connexion`);
  console.log(`   GET    /user/profil`);
  console.log(`   GET    /user/echelons`);
  console.log(`   GET    /user/reseau`);
  console.log(`   GET    /user/transactions`);
  console.log(`   GET    /user/notifications`);
  console.log(`   GET    /commandes/packs`);
  console.log(`   POST   /commandes`);
  console.log(`   GET    /commandes`);
  console.log(`   GET    /admin/stats`);
  console.log(`   GET    /admin/users`);
  console.log(`   GET    /admin/commandes`);
  console.log(`\n🔐 Admin: admin@sopaki.cm / admin123`);
});

module.exports = app;
