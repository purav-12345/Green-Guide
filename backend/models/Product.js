const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    product_id: {
        type: String,
        required: true,
        unique: true
    },
    product_name: {
        type: String,
        required: true
    },
    raw_materials: {
        type: String,
        required: true
    },
    raw_materials_score: {
        type: Number,
        required: true
    },
    manufacturing_score: {
        type: Number,
        required: true
    },
    transportation_score: {
        type: Number,
        required: true
    },
    usage_score: {
        type: Number,
        required: true
    },
    disposal_score: {
        type: Number,
        required: true
    },
    total_impact_score: {
        type: Number,
        required: true
    },
    carbon_footprint: {
        type: Number,
        required: true
    },
    water_footprint: {
        type: Number,
        required: true
    },
    category: {
        type: String,
        required: true
    },
    brand_name: {
        type: String,
        required: true
    },
    price: {
        type: Number,
        required: true
    },
    views: {
        type: Number,
        required: true
    }
});

module.exports = mongoose.model('Product', productSchema);
