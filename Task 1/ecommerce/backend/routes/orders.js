const express = require('express');
const { db, normalize, normalizeAll } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.post('/', async (req, res) => {
  try {
    const { shipping_address } = req.body;
    if (!shipping_address) return res.status(400).json({ error: 'Shipping address is required' });

    const cartItems = await db.cartItems.findAsync({ user_id: req.user.id });
    if (!cartItems.length) return res.status(400).json({ error: 'Cart is empty' });

    const enriched = await Promise.all(cartItems.map(async ci => {
      const p = await db.products.findOneAsync({ _id: ci.product_id });
      return { ...ci, product: p };
    }));

    for (const item of enriched) {
      if (!item.product) return res.status(400).json({ error: 'A product is unavailable' });
      if (item.quantity > item.product.stock)
        return res.status(400).json({ error: `Insufficient stock for "${item.product.name}"` });
    }

    const orderItems = enriched.map(i => ({
      product_id: i.product._id,
      name:       i.product.name,
      price:      i.product.price,
      image_url:  i.product.image_url,
      quantity:   i.quantity,
    }));

    const total = +(orderItems.reduce((s, i) => s + i.price * i.quantity, 0)).toFixed(2);

    const order = await db.orders.insertAsync({
      user_id: req.user.id,
      total,
      status: 'pending',
      shipping_address,
      items: orderItems,
      created_at: new Date().toISOString(),
    });

    // Deduct stock and clear cart
    await Promise.all([
      ...enriched.map(i =>
        db.products.updateAsync({ _id: i.product._id }, { $set: { stock: i.product.stock - i.quantity } })
      ),
      db.cartItems.removeAsync({ user_id: req.user.id }, { multi: true }),
    ]);

    res.status(201).json({ message: 'Order placed successfully', order_id: order._id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/', async (req, res) => {
  try {
    const orders = await db.orders.findAsync({ user_id: req.user.id });
    orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(orders.map(o => ({ ...normalize(o), items: o.items })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const order = await db.orders.findOneAsync({ _id: req.params.id, user_id: req.user.id });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ ...normalize(order), items: order.items });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
