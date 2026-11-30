const mongoose = require('mongoose');

const FOOD_CATS = ['Breakfast & bread', 'Rice & meals', 'Meat & protein', 'Dairy', 'Fruits & nuts', 'Drinks', 'Snacks & sweets', 'Basics'];
const num = (max) => ({ type: Number, min: [0, 'Numbers cannot be negative'], max: [max, 'Number is too large'], default: 0 });

// The food library every member sees under "Browse foods". Values are for `quantity` x `unit`.
const foodSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Food name is required'], trim: true, minlength: [2, 'Food name is too short'], maxlength: 80 },
    nameKey: { type: String, unique: true, index: true }, // lower-case name: no duplicates
    category: { type: String, enum: { values: FOOD_CATS, message: 'Choose a valid category' }, default: 'Rice & meals' },
    quantity: { type: Number, min: [0.01, 'Quantity must be more than 0'], max: 100000, default: 1 },
    unit: { type: String, required: [true, 'Unit is required'], trim: true, maxlength: 20 },
    calories: num(10000), protein: num(1000), carbs: num(1000), fat: num(1000),
    aliases: { type: [{ type: String, trim: true, lowercase: true, maxlength: 40 }], default: [] },
  },
  { timestamps: true }
);
foodSchema.pre('validate', function (next) { this.nameKey = String(this.name || '').trim().toLowerCase(); next(); });

module.exports = mongoose.model('Food', foodSchema);
module.exports.FOOD_CATS = FOOD_CATS;
