const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'sopaki_secret_2024';

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ erreur: 'Token manquant.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    next();
  } catch {
    return res.status(401).json({ erreur: 'Token invalide.' });
  }
}

function adminMiddleware(req, res, next) {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ erreur: 'Accès refusé.' });
  }
  next();
}

module.exports = { authMiddleware, adminMiddleware };
