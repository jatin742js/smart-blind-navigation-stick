export function validate(schema, property = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[property]);
    if (!parsed.success) return res.status(422).json({ error: 'Invalid request.', details: parsed.error.flatten() });
    req[property] = parsed.data;
    next();
  };
}
