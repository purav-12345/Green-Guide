const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
  product_id: { type: String, required: true, unique: true },
  product_name: { type: String, required: true },
  price: { type: Number, required: true },
  brand_name: { type: String, required: true },
  category: { type: String, required: true },
  water_footprint: { type: Number, required: true },
  carbon_footprint: { type: Number, required: true },
  total_impact_score: { type: Number, required: true },
  disposal_score: { type: Number, required: true },
  usage_score: { type: Number, required: true },
  transportation_score: { type: Number, required: true },
  manufacturing_score: { type: Number, required: true },
  raw_materials_score: { type: Number, required: true },
  raw_materials: { type: String, required: true },
  quantity: { type: Number, default: 1 },
});

const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: [cartItemSchema],
});

module.exports = mongoose.model('Cart', cartSchema);
