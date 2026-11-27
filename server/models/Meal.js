const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Food name is required'], trim: true, maxlength: 100 },
    quantity: { type: Number, min: 0, default: 1 },
    unit: { type: String, trim: true, default: 'serving', maxlength: 20 },
    calories: { type: Number, min: 0, default: 0 }, // total kcal for this quantity
    protein: { type: Number, min: 0, default: 0 }, // grams
    carbs: { type: Number, min: 0, default: 0 },
    fat: { type: Number, min: 0, default: 0 },
  },
  { _id: true }
);

const mealSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: [true, 'Date is required'], match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'] },
    mealType: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack'], required: [true, 'Meal type is required'] },
    items: { type: [itemSchema], validate: [(v) => v.length > 0, 'Add at least one food item'] },
    notes: { type: String, default: '', maxlength: 300 },
    totals: {
      calories: { type: Number, default: 0 },
      protein: { type: Number, default: 0 },
      carbs: { type: Number, default: 0 },
      fat: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

const r1 = (n) => Math.round(n * 10) / 10;

mealSchema.pre('validate', function (next) {
  const t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  (this.items || []).forEach((i) => {
    t.calories += i.calories || 0; t.protein += i.protein || 0; t.carbs += i.carbs || 0; t.fat += i.fat || 0;
  });
  this.totals = { calories: r1(t.calories), protein: r1(t.protein), carbs: r1(t.carbs), fat: r1(t.fat) };
  next();
});

mealSchema.index({ user: 1, date: -1 });

module.exports = mongoose.model('Meal', mealSchema);
