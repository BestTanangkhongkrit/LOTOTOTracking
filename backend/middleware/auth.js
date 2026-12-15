/**
 * JWT Authentication & Role-Based Access Control Middleware
 */

const jwt = require('jsonwebtoken');

function signToken(user, authConfig) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role
    },
    authConfig.jwtSecret,
    {
      expiresIn: authConfig.jwtExpiresIn || '12h'
    }
  );
}

function createAuthMiddleware({ db, config }) {
  async function requireAuth(req, res, next) {
    if (!config.isAuthConfigured) {
      return res.status(503).json({
        success: false,
        message: 'ระบบยังไม่ได้ตั้งค่า JWT_SECRET ใน Environment Variables'
      });
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ'
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'ไม่พบ Token ยืนยันตัวตน'
      });
    }

    try {
      const decoded = jwt.verify(token, config.auth.jwtSecret);
      const user = await db.findUserById(decoded.sub, false);
      if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({
          success: false,
          message: 'บัญชีผู้ใช้งานไม่พร้อมใช้งานหรือถูกระงับสิทธิ์'
        });
      }
      req.user = user;
      return next();
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่'
      });
    }
  }

  function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'ไม่มีสิทธิ์ดำเนินการ เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น'
      });
    }
    return next();
  }

  return { requireAuth, requireAdmin };
}

module.exports = { signToken, createAuthMiddleware };
