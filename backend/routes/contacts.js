import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { store } from '../models/store.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const contactSchema = z.object({ name: z.string().trim().min(2).max(80), relationship: z.string().trim().min(2).max(50), phone: z.string().trim().min(6).max(30), email: z.string().email().optional().or(z.literal('')), preference: z.literal('push').default('push'), priority: z.coerce.number().int().min(1).max(20), selected: z.boolean().optional() });
router.use(requireAuth);
router.get('/', (req, res) => res.json({ contacts: store.contactsFor(req.user.id) }));
router.post('/', validate(contactSchema), asyncHandler(async (req, res) => {
  const contact = await store.mutate(['contacts'], () => store.addContact(req.user.id, req.body));
  res.status(201).json({ contact });
}));
router.put('/:id', validate(contactSchema.partial()), asyncHandler(async (req, res) => {
  if (!store.contact(req.params.id, req.user.id)) return res.status(404).json({ error: 'Contact not found.' });
  const contact = await store.mutate(['contacts'], () => store.updateContact(req.params.id, req.user.id, req.body));
  return res.json({ contact });
}));
router.delete('/:id', asyncHandler(async (req, res) => {
  if (!store.contact(req.params.id, req.user.id)) return res.status(404).json({ error: 'Contact not found.' });
  await store.mutate(['contacts'], () => store.deleteContact(req.params.id, req.user.id));
  return res.status(204).end();
}));
export default router;
