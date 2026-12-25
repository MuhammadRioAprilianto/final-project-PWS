const express = require('express');
const env = require('../config/env');
const validate = require('../middlewares/validate');
const { authenticate, optionalAuth, authorize } = require('../middlewares/auth');
const { limiter } = require('../middlewares/rateLimit');
const { idParams } = require('../validators/common');
const authSchema = require('../validators/auth.validator');
const eventSchema = require('../validators/event.validator');
const { registrationBody } = require('../validators/registration.validator');
const { chatBody } = require('../validators/ai.validator');
const auth = require('../controllers/auth.controller');
const events = require('../controllers/event.controller');
const categories = require('../controllers/category.controller');
const registrations = require('../controllers/registration.controller');
const ai = require('../controllers/ai.controller');

const router = express.Router();
const admin = [authenticate, authorize('admin')];
const peserta = [authenticate, authorize('peserta')];
const id = validate({ params: idParams });

// Pembatas ketat terhadap percobaan menebak password.
const authLimiter = limiter(env.rate.auth);

router.post('/auth/register', authLimiter, validate({ body: authSchema.register }), auth.register);
router.post('/auth/login', authLimiter, validate({ body: authSchema.login }), auth.login);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/logout', auth.logout);
router.post('/auth/logout-all', authenticate, auth.logoutAll);
router.get('/auth/me', authenticate, auth.me);

router.get('/categories', categories.list);
router.post('/categories', admin, validate({ body: eventSchema.categoryBody }), categories.create);
router.put('/categories/:id', admin, validate({ params: idParams, body: eventSchema.categoryBody }), categories.update);
router.delete('/categories/:id', admin, id, categories.remove);

router.get('/events', validate({ query: eventSchema.listQuery }), events.list);
router.get('/events/:id', id, events.detail);
router.post('/events', admin, validate({ body: eventSchema.eventBody }), events.create);
router.put('/events/:id', admin, validate({ params: idParams, body: eventSchema.eventBody }), events.update);
router.delete('/events/:id', admin, id, events.remove);
router.get('/events/:id/registrations', admin, id, events.participants);
router.post('/events/:id/registrations', peserta, validate({ params: idParams, body: registrationBody }), registrations.create);

router.get('/registrations/me', peserta, registrations.listMine);
router.get('/registrations/:id', peserta, id, registrations.detail);
router.put('/registrations/:id', peserta, validate({ params: idParams, body: registrationBody }), registrations.update);
router.delete('/registrations/:id', peserta, id, registrations.remove);

router.post('/ai/chat', limiter(env.rate.ai), optionalAuth, validate({ body: chatBody }), ai.chat);

module.exports = router;
