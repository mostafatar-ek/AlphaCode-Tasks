const express = require('express');
const { db, normalize } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    const items = await db.cartItems.findAsync({ user_id: req.user.id });
    const enriched = await Promise.all(items.map(async ci => {
      const p = await db.products.findOneAsync({ _id: ci.product_id });
      if (!p) return null;
      return {
        id: ci._id,
        product_id: p._id,
        name: p.name,
        price: p.price,
        image_url: p.image_url,
        stock: p.stock,
        quantity: ci.quantity,
        subtotal: +(p.price * ci.quantity).toFixed(2),
      };
    }));
    const valid = enriched.filter(Boolean);
    const total = +(valid.reduce((s, i) => s + i.subtotal, 0)).toFixed(2);
    res.json({ items: valid, total });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/add', async (req, res) => {
  try {
    const { product_id, quantity = 1 } = req.body;
    if (!product_id) return res.status(400).json({ error: 'product_id is required' });

    const product = await db.products.findOneAsync({ _id: product_id });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const existing = await db.cartItems.findOneAsync({ user_id: req.user.id, product_id });
    const newQty = (existing ? existing.quantity : 0) + quantity;
    if (newQty > product.stock) return res.status(400).json({ error: 'Not enough stock' });

    if (existing) {
      await db.cartItems.updateAsync({ _id: existing._id }, { $set: { quantity: newQty } });
    } else {
      await db.cartItems.insertAsync({ user_id: req.user.id, product_id, quantity });
    }
    res.json({ message: 'Added to cart' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/update', async (req, res) => {
  try {
    const { product_id, quantity } = req.body;
    if (!product_id || quantity == null) return res.status(400).json({ error: 'product_id and quantity required' });

    if (quantity <= 0) {
      await db.cartItems.removeAsync({ user_id: req.user.id, product_id }, {});
      return res.json({ message: 'Item removed' });
    }

    const product = await db.products.findOneAsync({ _id: product_id });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    if (quantity > product.stock) return res.status(400).json({ error: 'Not enough stock' });

    await db.cartItems.updateAsync({ user_id: req.user.id, product_id }, { $set: { quantity } });
    res.json({ message: 'Cart updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/remove/:product_id', async (req, res) => {
  try {
    await db.cartItems.removeAsync({ user_id: req.user.id, product_id: req.params.product_id }, {});
    res.json({ message: 'Item removed' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/clear', async (req, res) => {
  try {
    await db.cartItems.removeAsync({ user_id: req.user.id }, { multi: true });
    res.json({ message: 'Cart cleared' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
