const { default: mongoose } = require("mongoose");
const Cart = require('../models/Cart');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  preferences: {
    waterFootprint: { type: Number, required: false },
    carbonFootprint: { type: Number, required: false },
    disposal: { type: Number, required: false },
    usage: { type: Number, required: false },
    transportation: { type: Number, required: false },
    manufacturing: { type: Number, required: false },
    rawMaterial: { type: Number, required: false }, // Changed to Number type
  },
  categories: [{ type: String }],
  embedding: [{ type: Number }],
  eco_score: { type: Number, default: 0 },
  cart: { type: mongoose.Schema.Types.ObjectId, ref: 'Cart', default: null }, 
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('User', userSchema);
