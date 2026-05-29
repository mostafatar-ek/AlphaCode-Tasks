const Datastore = require('@seald-io/nedb');
const path = require('path');

const dir = path.join(__dirname, 'data');
require('fs').mkdirSync(dir, { recursive: true });

const db = {
  users:     new Datastore({ filename: path.join(dir, 'users.db'),    autoload: true }),
  products:  new Datastore({ filename: path.join(dir, 'products.db'), autoload: true }),
  cartItems: new Datastore({ filename: path.join(dir, 'cart.db'),     autoload: true }),
  orders:    new Datastore({ filename: path.join(dir, 'orders.db'),   autoload: true }),
};

db.users.ensureIndexAsync({ fieldName: 'email', unique: true });
db.cartItems.ensureIndexAsync({ fieldName: 'user_id' });

// Normalize _id → id for clean API responses
function normalize(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}
function normalizeAll(docs) { return docs.map(normalize); }

// Seed products once
async function seed() {
  const count = await db.products.countAsync({});
  if (count > 0) return;
  await db.products.insertAsync([
    { name: 'Wireless Headphones',  description: 'Premium noise-cancelling over-ear headphones with 30h battery life.',     price: 89.99,  image_url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400', category: 'Electronics', stock: 15 },
    { name: 'Mechanical Keyboard',  description: 'Compact TKL keyboard with RGB backlighting and tactile switches.',         price: 119.99, image_url: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400', category: 'Electronics', stock: 10 },
    { name: 'Running Shoes',        description: 'Lightweight and responsive running shoes for everyday training.',           price: 69.99,  image_url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400', category: 'Footwear',    stock: 30 },
    { name: 'Backpack',             description: 'Durable 30L daypack with laptop compartment and water-resistant shell.',   price: 49.99,  image_url: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400', category: 'Bags',        stock: 20 },
    { name: 'Smart Watch',          description: 'Fitness-focused smartwatch with heart rate monitor and GPS.',               price: 199.99, image_url: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=400', category: 'Electronics', stock: 8  },
    { name: 'Sunglasses',           description: 'Polarised UV400 sunglasses with lightweight titanium frame.',              price: 39.99,  image_url: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=400', category: 'Accessories', stock: 25 },
    { name: 'Yoga Mat',             description: 'Non-slip 6mm thick yoga mat with printed alignment lines.',                price: 29.99,  image_url: 'https://images.unsplash.com/photo-1601925228516-6e8c9c8c00e4?w=400', category: 'Sports',      stock: 40 },
    { name: 'Coffee Maker',         description: 'Programmable 12-cup drip coffee maker with thermal carafe.',               price: 59.99,  image_url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400', category: 'Kitchen',     stock: 18 },
  ]);
  console.log('Products seeded.');
}

seed();

module.exports = { db, normalize, normalizeAll };
