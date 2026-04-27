require('dotenv').config();
const express = require('express');
const cors = require('cors');

const { initDb } = require('./database');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const commandesRoutes = require('./routes/commandes');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

app.use('/auth', authRoutes);
app.use('/user', userRoutes);
app.use('/commandes', commandesRoutes);
app.use('/admin', adminRoutes);

app.get('/ping', (req, res) => res.json({
  status: 'ok',
  app: 'SOPAKI API',
  version: '1.0.0',
  timestamp: new Date().toISOString()
}));

app.use((req, res) => res.status(404).json({ erreur: 'Route introuvable.' }));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ erreur: 'Erreur interne du serveur.' });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`\n🌊 SOPAKI API démarrée sur http://localhost:${PORT}`);
      console.log(`✅ Base de données PostgreSQL connectée et persistante`);
    });
  })
  .catch(err => {
    console.error('❌ Erreur initialisation DB:', err.message);
    process.exit(1);
  });

module.exports = app;
